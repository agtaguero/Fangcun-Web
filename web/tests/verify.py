"""Regression tests for the generated HTML. All browser profiles are temporary."""

import csv
import hashlib
import io
import json
import os
from collections import Counter
from pathlib import Path
import shutil
import tempfile

from openpyxl import load_workbook, Workbook
from PIL import Image
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
EXAMPLE = ROOT.parent / "first-order/benchmark/results"
SHOTS = ROOT / "screenshots"


def rows(path):
    book = load_workbook(path, read_only=True, data_only=False)
    output = {}
    for sheet in book:
        data = []
        for row in sheet.rows:
            assert all(c.data_type != "f" for c in row)
            values = tuple(c.value for c in row)
            if data:
                values += (None,) * (len(data[0]) - len(values))
            data.append(values)
        output[sheet.title] = data
    book.close()
    return output


def compare(path):
    actual = rows(path)
    desktop = rows(EXAMPLE / "两表对账.xlsx")
    assert set(actual) == set(desktop)
    for name, sheet in actual.items():
        ref = desktop[name]
        assert sheet[0] == ref[0], (name, sheet[0], ref[0])
        assert Counter(sheet[1:]) == Counter(ref[1:]), name
    return {name: len(sheet) - 1 for name, sheet in actual.items()}


def exercise(tmp):
    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path=shutil.which("chromium"), headless=True
        )
        context = browser.new_context(
            offline=True, viewport={"width": 1340, "height": 900}, locale="zh-CN"
        )
        page = context.new_page()
        errors = []
        page.on("pageerror", lambda err: errors.append(str(err)))
        page.on(
            "request",
            lambda req: (
                errors.append(req.url)
                if req.url.startswith(("http:", "https:"))
                else None
            ),
        )
        page.set_default_timeout(30000)

        def click(key):
            page.locator("#" + key).click()

        def pick(key, value):
            import mimetypes

            page.locator("#" + key).set_input_files(
                {
                    "name": value.name,
                    "mimeType": mimetypes.guess_type(value.name)[0]
                    or "application/octet-stream",
                    "buffer": value.read_bytes(),
                }
            )

        def export(key):
            with page.expect_download() as waiting:
                click(key)
            path = tmp / waiting.value.suggested_filename
            waiting.value.save_as(path)
            return path

        def shot(name):
            page.screenshot(path=SHOTS / (name + ".png"), full_page=True)

        page.set_content((ROOT / "index.html").read_text(encoding="utf-8"))
        print("Offline Chromium", browser.version, flush=True)
        shot("home")
        for width in [320, 390, 768, 890, 1000, 1340]:
            page.set_viewport_size({"width": width, "height": 900})
            assert page.evaluate(
                "document.documentElement.scrollWidth <= window.innerWidth"
            ), width
            if width == 390:
                shot("mobile")
        click("demo")
        assert (
            json.loads(export("exportFlow").read_text())["steps"][0]["options"][
                "left_amount"
            ]
            == "金额"
        )
        click("run")
        assert page.locator("#totalRows").inner_text() == "共 4 组"
        assert len(rows(export("book"))["异常定位"]) == 8
        page.locator("#details button").nth(1).click()
        assert "第 5 行" in page.locator("dialog").inner_text()
        click("close")
        shot("sample")
        click("back")
        click("reset")
        if EXAMPLE.exists():
            pick("flow", EXAMPLE / "flow.json")
            page.locator("#flowStatus").wait_for()
            pick("leftFile", EXAMPLE / "模拟订单.csv")
            page.locator("#leftSlot .filename").wait_for()
            pick("rightFile", EXAMPLE / "模拟到账.csv")
            click("run")
            assert "5,267.16" in page.locator("#metrics").inner_text()
            page.locator("#query").fill("SIM0001")
            shot("benchmark")
            assert (
                len(
                    list(
                        csv.reader(
                            io.StringIO(
                                export("diffCSV").read_text(encoding="utf-8-sig")
                            )
                        )
                    )
                )
                == 271
            )
            assert (
                len(
                    list(
                        csv.reader(
                            io.StringIO(
                                export("traceCSV").read_text(encoding="utf-8-sig")
                            )
                        )
                    )
                )
                == 551
            )
            checked = compare(export("book"))
            print("Matched the desktop Excel report:", checked, flush=True)
            assert checked == {
                "差异明细": 270,
                "全部明细": 10000,
                "对账概览": 20,
                "异常定位": 550,
            }
            summary = {
                "chromium": browser.version,
                "offline": True,
                "source": str(EXAMPLE.relative_to(ROOT.parent)),
                "verified_rows": checked,
                "desktop_report_sha256": hashlib.sha256(
                    (EXAMPLE / "两表对账.xlsx").read_bytes()
                ).hexdigest(),
                "html_sha256": hashlib.sha256(
                    (ROOT / "index.html").read_bytes()
                ).hexdigest(),
            }
            (ROOT / "verification.json").write_text(
                json.dumps(summary, ensure_ascii=False, indent=2) + "\n"
            )
            click("back")
            click("reset")
        # Read an independently compressed XLSX. Preserve text-like keys and reject formula execution.
        workbook = Workbook()
        workbook.active.append(["订单号", "金额"])
        workbook.active.append(["0001", 7.05])
        sheet = workbook.create_sheet("其他")
        sheet.append(["订单号", "金额"])
        sheet.append(["@name", 10])
        workbook.save(tmp / "a.xlsx")
        pick("leftFile", tmp / "a.xlsx")
        page.locator("#leftSheet").wait_for()
        page.locator("#leftSheet").select_option("其他")
        page.get_by_text("@name", exact=True).wait_for()
        pick("rightFile", tmp / "a.xlsx")
        click("run")
        assert len(rows(export("book"))["差异明细"]) == 3
        assert "'@name" in export("diffCSV").read_text(encoding="utf8")
        page.locator("[data-view=merge]").click()
        danger = tmp / "危险.csv"
        danger.write_text("标题,数量\n=2+3,4\n=2+3,4\n", encoding="utf8")
        pick("mergeFiles", danger)
        click("mergeGo")
        assert rows(export("mergeBook"))["合并结果"][1][0] == "=2+3"
        page.locator("[data-view=text]").click()
        click("textSample")
        assert len(export("txtDown").read_text().splitlines()) == 3
        page.locator("[data-view=image]").click()
        pick("photo", SHOTS / "home.png")
        page.locator("#pictures").wait_for()
        page.locator("#limit").fill("420")
        click("resize")
        assert Image.open(export("picSave")).width == 420
        assert not errors, errors
        print(
            "All tests passed including XLSX, CSV, workflow, utilities and responsive layouts."
        )
        browser.close()


if __name__ == "__main__":
    SHOTS.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(dir=ROOT) as folder:
        exercise(Path(folder))
