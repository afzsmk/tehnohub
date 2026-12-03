#!/usr/bin/env python3
"""Собирает единый автономный bender-3d.html из index.html + src/ + vendor/."""
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def read_text(rel_path):
    with open(os.path.join(ROOT, rel_path), "r", encoding="utf-8") as f:
        return f.read()


def build(out_path=None):
    if out_path is None:
        out_path = os.path.join(ROOT, "bender-3d.html")

    html = read_text("index.html")

    def inline_css(m):
        href = m.group(1)
        return f"<style>\n/* {href} */\n{read_text(href)}\n</style>"

    def inline_js(m):
        src = m.group(1)
        content = read_text(src).replace("</script>", "<\\/script>")
        return f"<script>\n/* {src} */\n{content}\n</script>"

    html = re.sub(r'<link\s+rel="stylesheet"\s+href="([^"]+)">', inline_css, html)
    html = re.sub(r'<script\s+src="([^"]+)"></script>', inline_js, html)

    banner = "<!-- GENERATED FILE by tools/build.py. Source: index.html + src/ + vendor/ -->\n"
    html = banner + html

    with open(out_path, "w", encoding="utf-8") as f:
        f.write(html)
    print(f"Built {out_path} ({len(html.encode('utf-8')):,} bytes)")


if __name__ == "__main__":
    out = sys.argv[1] if len(sys.argv) > 1 else None
    build(out)
