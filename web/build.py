"""Bundle the portable HTML from local, dependency-free sources."""

import argparse
import base64
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import urlparse

root = Path(__file__).resolve().parent
src = root / "src"
parser = argparse.ArgumentParser()
parser.add_argument(
    "--desktop-url", default="", help="Optional HTTPS or relative URL to customer ZIP"
)
args = parser.parse_args()
url = args.desktop_url
if url and (
    urlparse(url).scheme not in ("", "https")
    or url.startswith("//")
    or "\\" in url
    or any(ord(c) < 32 for c in url)
):
    parser.error("Use a relative URL or HTTPS")


def encode(s):
    return base64.b64encode(s).decode()


samples = [
    (root / "samples" / f).read_text(encoding="utf-8-sig")
    for f in ("订单.csv", "结算.csv")
]
app = (
    "const samples="
    + json.dumps(samples, ensure_ascii=False)
    + ";\nconst desktopURL="
    + json.dumps(url)
    + ";\n"
)
app += "\n".join((src / n).read_text() for n in ["ledger.js", "workbook.js", "app.js"])
app = re.sub(r"</script", r"<\\/script", app, flags=re.I)
html = (src / "index.html").read_text()
html = re.sub(
    r"@icon-([a-z]+)", r'<svg aria-hidden="true"><use href="#i-\1"/></svg>', html
)
html = html.replace(
    "@@LOGO@@", "data:image/svg+xml;base64," + encode((src / "logo.svg").read_bytes())
)
html = (
    html.replace("@@CSS@@", (src / "style.css").read_text())
    .replace("@@SHA@@", encode(hashlib.sha256(app.encode()).digest()))
    .replace("@@APP@@", app)
)
(root / "index.html").write_bytes(html.encode())
print("index.html", len(html.encode()), hashlib.sha256(html.encode()).hexdigest())
