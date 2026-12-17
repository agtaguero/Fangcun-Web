<p align="center">
  <img src="web/src/logo.svg" width="76" alt="方寸办公标志">
</p>
<h1 align="center">方寸办公 · 网页版</h1>
<p align="center">一份离线 HTML，核对订单与到账明细。账单只在你的浏览器中处理。</p>

<p align="center">
  <a href="https://github.com/agtaguero/Fangcun-Web/actions/workflows/ci.yml"><img src="https://github.com/agtaguero/Fangcun-Web/actions/workflows/ci.yml/badge.svg?branch=main" alt="持续集成状态"></a>
  <a href="https://github.com/agtaguero/Fangcun-Web/releases/latest"><img src="https://img.shields.io/github/v/release/agtaguero/Fangcun-Web" alt="最新版本"></a>
</p>

<p align="center">
  <a href="https://github.com/agtaguero/Fangcun-Web/releases/download/v2.0.0/Fangcun-Web-2.0.0.html"><strong>下载 v2.0.0 离线版</strong></a> ·
  <a href="https://github.com/agtaguero/Fangcun-Web/releases">历史版本</a> ·
  <a href="web/README.md">使用手册</a> ·
  <a href="https://github.com/agtaguero/Fangcun">Linux 桌面版</a>
</p>

## 用一组模拟订单试试

1. 将 [Fangcun-Web-2.0.0.html](https://github.com/agtaguero/Fangcun-Web/releases/download/v2.0.0/Fangcun-Web-2.0.0.html) 保存到本机，用允许打开本地 HTML 的现代浏览器打开。无需安装、注册或联网。
2. 点「载入练习样例」，再点「开始对账」。两张表合计都是 **826.20 元**，8 组订单中却有 **4 组需复核**。
3. 展开 A003 的「查看 3 笔」。左表有一笔 186.50 元的付款和一笔 20 元的退款，右表合并到账 166.50 元。净额相同，笔数差一笔。

![模拟订单的对账结果和原始行](web/screenshots/sample.png)

[首页](web/screenshots/home.png) · [手机布局](web/screenshots/mobile.png) · [万组订单结果](web/screenshots/benchmark.png)

## 核对自己的账单

| 步骤 | 操作 |
| --- | --- |
| 选表 | 左边选订单，右边选到账。支持 CSV、TSV 和 XLSX，先确认币种、账期与业务范围相同。 |
| 设规则 | 按订单号匹配。若多家店铺共用订单号，可再加店铺列。选择金额列，按结算规则设置手续费率和容差。 |
| 查差异 | 差额等于左表原额减手续费再减右表到账。正数表示少到，负数表示多到。展开原始行，回查交易凭据。 |
| 留存结果 | 下载完整 Excel 或差异 CSV。导出流程可复用列名与参数，流程不含账单明细。 |

每张表最多 15 MB、10 万行、256 列及 60 万个单元格。旧版 XLS 请先转存为 XLSX 或 CSV。分组核对通过仍可能存在单笔差异，逐笔核实时可增加流水号。页面还提供表格合并去重、文本清洗和图片压缩。

刷新或关闭页面会清除当前任务。已下载的报告仍保存在本机。公开反馈问题时请仅使用模拟数据。

## 验证与开发

[模拟基准](first-order/benchmark/results/实测报告.md) 包含 10,160 笔订单和 10,050 笔到账。离线 Chromium 导出的 Excel 与桌面版参考报告逐行比对，10,000 组明细、270 组差异、550 条异常定位和 20 项概览均一致。详见[核验记录](web/verification.json)。

源码已附 [web/index.html](web/index.html)。在仓库根目录运行以下命令即可测试核对规则并重建页面。

```sh
node web/tests/ledger.test.js
python3 web/build.py
```

[开发指南](docs/DEVELOPMENT.md) · [路线图](docs/ROADMAP.md) · [更新日志](CHANGELOG.md) · [下载校验值](https://github.com/agtaguero/Fangcun-Web/releases/download/v2.0.0/SHA256SUMS)

## 许可

软件使用和分发遵循项目权利人与使用方之间的许可约定。项目未另行指定开源许可证。详见[许可与来源](web/LICENSE.txt)。

## 项目维护

[开发指南](docs/DEVELOPMENT.md) · [路线图](docs/ROADMAP.md) · [贡献流程](CONTRIBUTING.md) · [安全反馈](SECURITY.md) · [发布流程](docs/RELEASING.md) · [更新日志](CHANGELOG.md)
