#!/usr/bin/env python3
"""Vignettes des organes, rendues par l'application elle-meme (Playwright + Pillow).
usage : thumbs.py <AnatomiaMD.html> <dossier des vignettes> [identifiants...]
"""
import io
import pathlib
import sys
import time

from PIL import Image
from playwright.sync_api import sync_playwright

page, out = (pathlib.Path(a).resolve() for a in sys.argv[1:3])
wanted = sys.argv[3:]
out.mkdir(parents=True, exist_ok=True)
with sync_playwright() as p:
    browser = p.chromium.launch(args=["--use-gl=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"])
    pg = browser.new_page(viewport={"width": 900, "height": 900})
    pg.goto(page.as_uri())
    pg.wait_for_function("window.atlas", timeout=180000)
    pg.evaluate("document.querySelectorAll('dialog[open]').forEach(d => d.close())")
    pg.evaluate("window.atlas.setMode('studio')")
    pg.add_style_tag(content="#top,#organ-list,#studio-info,#studio-dock,#tip,#s-compass,#legal,#s-labels,#s-lines,#toast{display:none!important}")
    listed = pg.evaluate("Array.from(document.querySelectorAll('#organ-list button')).map(b => b.dataset.id)")
    for organ in wanted or listed:
        pg.evaluate(f"window.atlas.studio.open('{organ}')")
        time.sleep(7)
        image = Image.open(io.BytesIO(pg.screenshot())).convert("RGB")
        image.crop((90, 90, 810, 810)).resize((112, 112), Image.LANCZOS).save(out / f"{organ}.jpg", quality=86)
    browser.close()
