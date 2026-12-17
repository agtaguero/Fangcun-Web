# Fangcun-Web 开发指南

在仓库根目录执行下列命令。运行成品只需要现代浏览器。构建使用 Python 标准库，单元测试使用 Node.js 内置模块。

## 源码和构建

| 文件 | 维护内容 |
| --- | --- |
| [ledger.js](../web/src/ledger.js) | CSV 解析、以分为单位的金额计算、分组核对和流程校验 |
| [workbook.js](../web/src/workbook.js) | ZIP 和 XLSX 读写 |
| [app.js](../web/src/app.js) | 文件选择、结果筛选、下载和辅助工具 |
| [页面模板](../web/src/index.html)、[样式](../web/src/style.css)、[标志](../web/src/logo.svg) | 页面结构、响应式布局和图标 |
| [构建脚本](../web/build.py) | 将源码与[练习数据](../web/samples/)内联，生成脚本的 CSP 哈希并写出 HTML |

```sh
node web/tests/ledger.test.js
python3 web/build.py
git diff --exit-code -- web/index.html
```

修改源码后，检查生成的差异并将 `web/index.html` 和源码一起提交。干净检出时最后一条命令应无输出。静态托管只需提供该文件，使用 UTF-8，避免服务器重写脚本导致 CSP 校验失败。配置可选的 Linux 桌面版下载地址见[使用手册](../web/README.md)。

## 浏览器回归

CI 使用 Python 3.12 和 Node.js 24。Linux 可在独立环境安装测试依赖。初次安装需要网络，测试时浏览器上下文离线。

```sh
python3 -m venv ../fangcun-web-venv
. ../fangcun-web-venv/bin/activate
python -m pip install 'playwright>=1.56,<2' openpyxl==3.1.5 'Pillow>=11,<14'
python -m playwright install --with-deps chromium
python web/tests/verify.py
```

[测试脚本](../web/tests/verify.py) 优先使用系统路径中的 `chromium`。它直接载入成品 HTML，检查页面是否发出 HTTP 请求，并验证 320 至 1340 像素布局、导入流程、Excel 读写、CSV 的公式文本防护及三个辅助工具。这种测试不覆盖操作系统双击打开文件的权限设置。

请保留 [first-order/benchmark/results](../first-order/benchmark/results/) 中的模拟输入和桌面版参考文件。缺少目录时脚本会跳过万组比对，CI 会提前报错。成功时控制台应显示四张表分别有 270、10,000、20、550 条数据。比对保留重复项次数，忽略行序。脚本会更新 `web/screenshots/` 和 `web/verification.json`，提交前请检查变动并确认只含模拟数据。

## 分支和发布

- 从 `main` 创建 `feat/主题` 或 `fix/主题` 分支。提交说明写明改动范围和原因，随功能更新测试、使用手册及更新日志。用虚构数据复现问题，避免提交密钥、客户文件及临时输出。
- 发布时同步 [VERSION](../VERSION)、页面版本、桌面包链接、许可说明、README 下载链接和[更新日志](../CHANGELOG.md)。版本文件仅写三段数字，例如 `2.0.0`。默认参数重建并复核 HTML。
- [CI](../.github/workflows/ci.yml) 在主分支推送、拉取请求和手动运行时检查版本，测试并构建。通过后生成名为 `source` 的产物，包含完整源码 ZIP、离线 HTML、许可文件和 `SHA256SUMS`。
- 发布工作流复用 CI。正式标签在版本号前加 `v`，如 `v2.0.0`。保留历史标签和 [GitHub Releases](https://github.com/agtaguero/Fangcun-Web/releases)，修订已有版本时递增版本号。

下载同一版本的上述四份文件，放入同一目录，在 Linux 下执行 `sha256sum --check SHA256SUMS`，确认三项结果均为 `OK`。GitHub 自动生成的源代码归档与项目提供的 `Fangcun-Web-2.0.0-source.zip` 文件名不同，校验时使用项目提供的 ZIP。
