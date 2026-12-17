"""Render the measured data. All monetary values in the input JSON are integer cents."""
from decimal import Decimal


def write_report(out, stats):
    seconds = "、".join(f"{run['wall_seconds']:.3f}" for run in stats["runs"])
    amount = {k: f"{Decimal(v) / 100:,.2f}" for k, v in stats["amounts_cny_cents"].items()}
    groups = stats["groups"]
    quota = stats["cpu_max"]
    quota_info = ""
    if quota and not quota.startswith("max"):
        limit, period = map(int, quota.split())
        quota_info = f"，容器 CPU 配额相当于 {limit / period:g} 核"
    warmup = "正式计时前有一次校验器调试调用，未计入统计。" if stats.get("prior_debug_calls") else ""
    text = f"""# 方寸 1.1.0 万单模拟对账

**10,000 个模拟订单号中，{groups["一致"]:,} 组一致，{stats["exceptions"]} 组需复核。**
三次运行均逐组核对通过。CLI 分别用时 {seconds} 秒，中位数 **{stats["median_seconds"]:.3f} 秒**。

| 需复核的原因 | 订单组数 |
| --- | ---: |
| 订单表有记录，到账表缺失 | {groups["仅左表"]} |
| 到账表有记录，订单表缺失 | {groups["仅右表"]} |
| 金额不符 | {groups["金额不符"]} |
| 笔数不符 | {groups["笔数不符"]} |
| 金额、笔数均不符 | {groups["金额和笔数不符"]} |

[模拟订单](模拟订单.csv)含 {stats["left_records"]:,} 笔，交易原额合计 {amount["左表金额"]} 元。
逐笔按 0.6% 计费，四舍五入到分，退款按相同比例退费。手续费净额 {amount["左表手续费"]} 元，扣费后应收 {amount["左表扣费后"]} 元。
[模拟到账](模拟到账.csv)含 {stats["right_records"]:,} 笔，实收 {amount["右表金额"]} 元。
原额减实收为 {amount["差额（左减右）"]} 元，扣费后减实收为 **{amount["差额（扣费后减右）"]} 元**。金额容差为零。

## 一对相抵的差异

在[第三轮原始 Excel](两表对账.xlsx)中查找 SIM00009 和 SIM00010。两单分别多到、少到 1 元，合计相抵。SIM00019 将支付和退款合并到账，净额一致但笔数不同。可用「异常定位」回查原始 CSV 行号，表头计作第 1 行。

## 实测范围

全部数据由固定公式生成，无真实订单。每 1,000 个编号设置 5 组仅左、3 组仅右、10 组正负各半的 1 元偏差、6 组合并退款和 3 组合并退款且少到 1 分。另设 10 组双边均分列退款，其余按正常单笔到账。

用[同一工作流](flow.json)连续调用发版 AppImage 三次。另用整数分算出预期值，每轮核对全部 10,000 组的状态、笔数、金额、手续费及差额，逐条验证 {stats["exceptions"]} 条差异、{stats["trace_records"]} 条原始定位和 {stats["verified_per_run"]["对账概览"]} 项概览。核验按完整记录及出现次数比对。

{stats["started_utc"][:10]}（UTC），{stats["system"]}，{stats["cpu"]}{quota_info}。{warmup}计时从调用 CLI 到进程退出，含启动、读取和写入 Excel，排除数据生成及独立校验。结果仅代表本次环境和样本。详见[统计与校验值](stats.json)。
"""
    (out / "实测报告.md").write_text(text, encoding="utf-8")
