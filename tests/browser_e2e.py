"""Offline Chromium acceptance checks. Run from the repository with Playwright."""
import os
import struct
from pathlib import Path
from xml.etree import ElementTree

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent


def drag(page, selector, dx, dy):
    box = page.locator(selector).first.bounding_box()
    x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    page.mouse.move(x, y)
    page.mouse.down()
    page.mouse.move(x + dx, y + dy, steps=6)
    page.mouse.up()


def download(page, selector):
    with page.expect_download() as event:
        page.click(selector)
    return event.value.path().read_bytes()


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM") or None)
        page = browser.new_page(viewport={"width": 1366, "height": 820})
        page.set_default_timeout(5000)
        errors, requests = [], []
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.route("https://**", lambda route: (requests.append(route.request.url), route.abort()))
        page.goto((ROOT / "index.html").as_uri())
        assert page.locator("#component-count").inner_text() == "6"
        page.click('[data-row="C1"]')
        assert page.locator('.hot[data-net="MID"]').count()
        page.click('#inspector .linkset button')
        assert "R1" in page.locator("#inspector").inner_text()
        page.keyboard.press("Escape")

        geometry = "lastSchematicGeometry.obstacles.find(b => b.id === 'C1').x1"
        initial = page.evaluate(geometry)
        drag(page, '.part[data-component="C1"]', 66, 0)
        changed = page.evaluate(geometry)
        assert changed > initial and page.evaluate("lastSchematicRoutingStats.obstructedRoutes === 0")
        page.click("#undo")
        assert page.evaluate(geometry) == initial
        page.click("#redo")
        assert page.evaluate(geometry) == changed
        page.click("#reset-positions-button")
        assert page.evaluate(geometry) == initial

        page.click("#zoom-in")
        page.mouse.move(650, 200)
        page.mouse.wheel(0, -250)
        page.mouse.down()
        page.mouse.move(775, 290, steps=4)
        page.mouse.up()
        page.click('[data-row="R1"]')
        svg = download(page, "#export-svg-button")
        drawing = ElementTree.fromstring(svg)
        assert drawing[0].get("transform") is None
        assert b"muted" not in svg and b"hot" not in svg and b"part-target" not in svg
        assert len(drawing.findall('.//*[@class="part"]')) == 6
        png = download(page, "#export-png-button")
        assert png.startswith(b"\x89PNG\r\n\x1a\n")
        assert struct.unpack(">II", png[16:24]) == tuple(2 * int(drawing.get(k)) for k in ["width", "height"])
        assert download(page, "#save").decode() == page.input_value("#spice-code")
        page.click("#reset-view")
        assert download(page, "#export-svg-button") == svg

        # Change appearances and add marks after panning and zooming.
        original = page.input_value("#spice-code")
        page.click('[data-row="R1"]')
        page.select_option('#part-style', 'resistor-zig')
        page.click('#symbols')
        assert page.locator('.sl-list button').count() >= 284
        page.fill('#symbol-library [type=search]', 'ＬＥＤ')
        page.click('[data-symbol=led]')
        page.click('.sl-angle')
        page.select_option('.sl-anchor', 'A')
        page.click('.sl-place')
        sheet = page.locator('#circuit-svg').bounding_box()
        x, y = round(sheet['x']) + 120, round(sheet['y']) + 120
        page.mouse.move(x, y)
        assert b'move-preview' not in page.evaluate('exportDrawing().blob.text()').encode()
        page.keyboard.down('Shift')
        page.mouse.click(x, y)
        page.keyboard.up('Shift')
        page.mouse.click(x + 200, y)
        assert page.locator('[data-mark]').count() == 2
        led = page.locator('[data-mark] g').first
        assert page.evaluate("""([x,y]) => {
            const p = new DOMPoint(-32,0).matrixTransform(document.querySelector('[data-mark] g').getScreenCTM());
            return Math.hypot(p.x-x, p.y-y)<1;
        }""", [x, y])
        start = led.get_attribute('transform')
        drag(page, '[data-mark]', 44, 30)
        assert led.get_attribute('transform') != start
        page.click('#inspector .delete-mark')
        assert page.locator('[data-mark]').count() == 1
        page.click('#undo')
        assert page.locator('[data-mark]').count() == 2
        page.click('#redo')
        saved = download(page, "#export-svg-button")
        assert b'data-symbol-id="led"' in saved and b'data-part-style="resistor-zig"' in saved
        assert b'part-target' not in saved and b'move-preview' not in saved
        assert download(page, '#save').decode() == original
        page.select_option("#layout-type", "grid")
        assert page.is_disabled('#symbols') and not page.locator('[data-mark]').count()
        page.select_option("#layout-type", "schematic")
        assert page.locator('[data-mark]').count() == 1
        page.click('#symbols')
        page.click('.sl-place')
        page.keyboard.press('Escape')
        assert not page.locator('.move-preview').count()
        page.once("dialog", lambda dialog: dialog.dismiss())
        page.select_option('#examples', 'divider')
        assert page.input_value('#spice-code') == original and page.locator('[data-mark]').count() == 1
        page.once("dialog", lambda dialog: dialog.accept())
        page.select_option('#examples', 'divider')
        assert not page.locator('[data-mark]').count() and page.input_value('#spice-code') != original

        for key in ["legacy", "bjt", "rc", "divider", "dependent", "cell"]:
            page.select_option("#examples", key)
            stats = page.evaluate("lastSchematicRoutingStats")
            assert stats["obstructedRoutes"] == 0 and not stats["ambiguousContacts"], (key, stats)
            assert page.evaluate("lastSchematicGeometry.terminals.length === lastSchematicRoutingStats.routes")
        page.check("#expand")
        page.click('[data-row="X1/R2"]')
        assert "4000" in page.locator("#inspector").inner_text()
        page.uncheck("#expand")
        assert page.locator(".subcircuit-instance").count() == 1

        for layout in ("grid", "force", "manual"):
            page.select_option("#layout-type", layout)
            assert page.locator("#circuit-svg g").count()
        before = page.locator(".node-handle").first.get_attribute("cx")
        drag(page, ".node-handle", 35, 0)
        assert page.locator(".node-handle").first.get_attribute("cx") != before
        assert not requests, requests
        page.select_option("#layout-type", "library")
        page.wait_for_function("document.querySelector('#library-note').textContent.includes('内蔵')")
        page.select_option("#layout-type", "schematic")
        page.set_input_files("#file", {"name": "trial.cir", "mimeType": "text/plain",
                                      "buffer": b"V1 p 0 5\nR1 p 0 1k\nK1 L1 L2 0.7"})
        page.wait_for_function("document.querySelector('#issue-count').textContent === '1'")
        page.click('[data-panel="issues"]')
        page.click("#issues .entry")
        assert page.evaluate("ui('spice-code').selectionStart") == len("V1 p 0 5\nR1 p 0 1k\n")
        page.fill("#spice-code", "R1 bad")
        assert page.is_disabled("#export-svg-button")
        page.keyboard.press("Control+Enter")
        assert page.is_visible("#error") and page.is_disabled("#export-png-button")
        page.fill("#spice-code", "V1 p 0 3\nR1 p 0 10k")
        page.keyboard.press("Control+Enter")
        assert not page.is_disabled("#export-svg-button")
        for width in (390, 820, 1440):
            page.set_viewport_size({"width": width, "height": 840})
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        assert not errors, errors
        print("Chromium", browser.version, "OK")
        browser.close()


if __name__ == "__main__":
    main()
