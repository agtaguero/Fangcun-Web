"""Generate synthetic orders, run the release CLI three times and verify every Excel row."""
import argparse
from collections import Counter
import csv
from datetime import datetime, timezone
from decimal import Decimal
import hashlib
import json
from pathlib import Path
import platform
import shutil
import statistics
import subprocess
import tempfile
import time

import openpyxl

from report import write_report

APP = "Fangcun-1.1.0-x86_64.AppImage"
RELEASE_HASH = "3835770b067187b5ef77380f21842c04c53b24e2af83efa8832c8abd9bc82823"
LEFT, RIGHT = "模拟订单.csv", "模拟到账.csv"
FLOW = {
    "name": "订单与到账核对（逐笔手续费 0.6%）",
    "steps": [{"id": "sheet_reconcile", "options": {
        "left_key": "订单号", "right_key": "商户单号",
        "left_amount": "交易金额", "right_amount": "到账金额",
        "fee_rate": "0.6", "tolerance": "0", "trace": True,
    }}],
}
DETAIL = ("订单号", "核对结果", "左表笔数", "右表笔数", "左表金额", "右表金额",
          "差额（左减右）", "左表手续费", "左表扣费后", "差额（扣费后减右）")
TRACE = ("订单号", "核对结果", "来源", "文件名", "工作表", "原始行号",
         "原始金额", "左表手续费", "左表扣费后")


def sha(path):
    return hashlib.sha256(path.read_bytes()).hexdigest()


def save_json(path, data):
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def money(cents):
    return f"{Decimal(cents) / 100:.2f}"


def fee(cents):
    # Independent integer arithmetic, including negative half-cent refunds.
    return (-1 if cents < 0 else 1) * ((abs(cents) * 6 + 500) // 1000)


def generate(root):
    orders, payments, all_rows, trace = [], [], [], []
    for n in range(1, 10001):
        key = f"SIM{n:05d}"
        slot = (n - 1) % 1000 + 1
        gross = 2500 + (7919 * n) % 47501
        refund = -(250 + 500 * (n % 4))
        left = [gross]
        right = [gross - fee(gross)]
        status = "一致"
        if slot <= 5:
            status, right = "仅左表", []
        elif slot <= 8:
            status, left = "仅右表", []
        elif slot <= 18:
            status = "金额不符"
            right[0] += 100 if slot % 2 else -100
        elif slot <= 37:
            left.append(refund)
            net_refund = refund - fee(refund)
            if slot <= 24:
                status = "笔数不符"
                right[0] += net_refund
            elif slot <= 27:
                status = "金额和笔数不符"
                right[0] += net_refund - 1
            else:
                right.append(net_refund)
        total, paid, fees = sum(left), sum(right), sum(map(fee, left))
        all_rows.append((key, status, len(left), len(right), total, paid, total - paid,
                         fees, total - fees, total - fees - paid))
        for side, filename, values, rows in (("左表", LEFT, left, orders), ("右表", RIGHT, right, payments)):
            for c in values:
                if status != "一致":
                    charge = (fee(c), c - fee(c)) if side == "左表" else (None, None)
                    trace.append((key, status, side, filename, "CSV", len(rows) + 2, c, *charge))
                rows.append((key, money(c)))
    for filename, columns, rows in ((LEFT, ("订单号", "交易金额"), orders),
                                    (RIGHT, ("商户单号", "到账金额"), payments)):
        with (root / filename).open("w", newline="", encoding="utf-8-sig") as stream:
            writer = csv.writer(stream)
            writer.writerow(columns)
            writer.writerows(rows)
    save_json(root / "flow.json", FLOW)
    diff = [row for row in all_rows if row[1] != "一致"]
    counts = Counter(row[1] for row in all_rows)
    totals = {DETAIL[i]: sum(row[i] for row in all_rows) for i in range(4, 10)}
    overview = {
        "左表": LEFT, "右表": RIGHT, "左表笔数": len(orders), "右表笔数": len(payments),
        "匹配值总组数": len(all_rows), "一致组数": counts["一致"], "差异组数": len(diff),
        "左表费率": "0.6%", "允许的金额差": 0,
        **{name + "组数": count for name, count in counts.items()},
        **{(name + "合计" if "差额" not in name else "总" + name): amount
           for name, amount in totals.items()},
    }
    return all_rows, diff, trace, overview, counts, totals


def to_cents(value):
    if value is None:
        return None
    cents = Decimal(str(value)) * 100
    if cents != int(cents):
        raise ValueError(f"金额超出分币精度 {value}")
    return int(cents)


def equal(label, expected, actual):
    if expected != actual:
        raise ValueError(f"{label} 核验失败，预期 {expected!r}，实际 {actual!r}")


def verify(path, expected):
    rows, diff, trace, overview, _, _ = expected
    book = openpyxl.load_workbook(path, read_only=True, data_only=True)
    try:
        equal("工作表", {"全部明细", "差异明细", "异常定位", "对账概览"}, set(book.sheetnames))
        for name, header, result, start in (("全部明细", DETAIL, rows, 4),
                                             ("差异明细", DETAIL, diff, 4),
                                             ("异常定位", TRACE, trace, 6)):
            stream = book[name].values
            equal(name, header, next(stream))
            needed = Counter(result)
            for line, row in enumerate(stream, 2):
                row = row + (None,) * (len(header) - len(row))
                item = row[:start] + tuple(map(to_cents, row[start:]))
                if not needed[item]:
                    raise ValueError(f"{name} 第 {line} 行未匹配或重复 {item}")
                needed[item] -= 1
            equal(name + "未匹配行数", 0, sum(needed.values()))
        stream = book["对账概览"].values
        equal("概览表头", ("项目", "结果"), next(stream))
        seen = set()
        for key, value in stream:
            if key in seen or key not in overview:
                raise ValueError(f"概览项目重复或未知 {key}")
            seen.add(key)
            if key == "允许的金额差" or "差额" in key or "合计" in key:
                value = to_cents(value)
            equal(key, overview[key], value)
        equal("概览项目", set(overview), seen)
    finally:
        book.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--appimage", type=Path, default=Path(__file__).resolve().parents[2] / "release/v1.1.0" / APP)
    parser.add_argument("--out", type=Path, default=Path(__file__).resolve().parent / "results")
    args = parser.parse_args()
    app, out = args.appimage.resolve(), args.out.resolve()
    equal("发版 AppImage SHA-256", RELEASE_HASH, sha(app))
    if out.exists() and any(out.iterdir()):
        parser.error("请指定空的 --out 目录，避免覆盖已有结果。")
    runs = []
    stamp = datetime.now(timezone.utc).isoformat(timespec="seconds")
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp)
        expected = generate(root)
        rows, diff, trace, summary, counts, totals = expected
        for i in range(1, 4):
            folder = root / f"run-{i}"
            cmd = [str(app), "cli", "--flow", str(root / "flow.json"), "-o", str(folder),
                   str(root / LEFT), str(root / RIGHT)]
            start = time.perf_counter_ns()
            result = subprocess.run(cmd, cwd=root, text=True, capture_output=True, timeout=360)
            elapsed = time.perf_counter_ns() - start
            if result.returncode:
                raise RuntimeError(result.stderr or result.stdout)
            report, = folder.glob("*.xlsx")
            verify(report, expected)
            seconds = round(elapsed / 1e9, 3)
            runs.append({"run": i, "wall_seconds": seconds, "verified": True,
                         "xlsx_sha256": sha(report), "xlsx_bytes": report.stat().st_size})
            print(f"第 {i} 轮通过，耗时 {seconds:.3f} 秒", flush=True)
        out.mkdir(parents=True, exist_ok=True)
        for file in (root / LEFT, root / RIGHT, root / "flow.json", report):
            shutil.copyfile(file, out / file.name)
        times = [r["wall_seconds"] for r in runs]
        median = statistics.median(times)
        system = platform.freedesktop_os_release().get("PRETTY_NAME", "Linux")
        cpu = next((s.split(":", 1)[1].strip() for s in Path("/proc/cpuinfo").read_text().splitlines()
                    if s.startswith("model name")), "x86_64")
        quota_path = Path("/sys/fs/cgroup/cpu.max")
        quota = quota_path.read_text().strip() if quota_path.exists() else None
        stats = {
            "synthetic": True, "started_utc": stamp, "version": "1.1.0", "appimage_sha256": RELEASE_HASH,
            "system": system, "arch": platform.machine(), "cpu": cpu, "cpu_max": quota,
            "openpyxl": openpyxl.__version__, "cli": "cli --flow flow.json -o 输出 模拟订单.csv 模拟到账.csv",
            "left_records": summary["左表笔数"], "right_records": summary["右表笔数"],
            "distinct_orders": len(rows), "exceptions": len(diff), "trace_records": len(trace),
            "groups": counts, "amounts_cny_cents": totals, "fee_percent": "0.6", "tolerance_cents": 0,
            "verified_per_run": {"全部明细": len(rows), "差异明细": len(diff), "异常定位": len(trace),
                                 "对账概览": len(summary)},
            "runs": runs, "median_seconds": median,
            "retained_sha256": {name: sha(out / name) for name in (LEFT, RIGHT, report.name, "flow.json")},
        }
        save_json(out / "stats.json", stats)
        write_report(out, stats)


if __name__ == "__main__":
    main()
