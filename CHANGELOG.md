# 更新日志

[全部版本](https://github.com/agtaguero/Fangcun-Web/releases) · [路线图](docs/ROADMAP.md)

## [2.0.0]

方寸办公网页版作为独立项目发布。下载单个 HTML 即可在浏览器中离线使用。

### 两表对账

- 读取 CSV、TSV 和 XLSX，可分别指定工作表并用多列匹配。支持逐笔计算手续费、退款退费、按组应用金额容差和单独核对笔数。
- 按差异类型或订单号筛选，展开原始行核实交易。可下载完整 Excel、差异 CSV 和异常定位 CSV。
- 导出列名和核对规则，兼容桌面版 1.1 的单步 `sheet_reconcile` 流程。流程文件不含账单明细。

### 本地工具与验证

- 提供表格合并去重、文本清洗和静态图片压缩，均在当前页面运行。
- 内置 8 组模拟订单。另附 [万组模拟基准](first-order/benchmark/results/实测报告.md)，用于核对网页版导出与桌面版参考结果。
- GitHub Actions 运行 Node.js 单元测试、重建 HTML 并比较文件，再用离线 Chromium 验证交互和报告。

[2.0.0]: https://github.com/agtaguero/Fangcun-Web/releases/tag/v2.0.0
