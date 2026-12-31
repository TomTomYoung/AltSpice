"""Check navigation previews and final, full-resolution rendering in Chromium."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

source = os.getenv('ANATOMY_URL', (Path(__file__).resolve().parents[1] / 'anatomy.html').as_uri())
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
    page = browser.new_page(viewport={'width': 1365, 'height': 850})
    page.set_default_timeout(18000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    page.goto(source+'#skull')
    canvas = page.locator('#model')
    full = canvas.evaluate('c=>c.width')
    assert full > canvas.bounding_box()['width']
    assert page.inner_text('#measure') == '表示 54 点'
    assert page.locator('.node').count() == 374
    original = canvas.screenshot()
    page.mouse.move(620, 410)
    page.mouse.down()
    page.mouse.move(696, 434, steps=4)
    page.wait_for_function('w=>document.querySelector("#model").width<w', arg=full)
    page.mouse.up()
    page.wait_for_function('w=>document.querySelector("#model").width===w', arg=full)
    assert canvas.screenshot() != original
    page.click('[data-view="0"]')
    assert original == canvas.screenshot()

    # A wheel burst must not leave a preview or a stale picking buffer behind.
    page.mouse.move(620, 410)
    for _ in range(6):
        page.mouse.wheel(0, -40)
    page.wait_for_function('w=>document.querySelector("#model").width===w', arg=full)
    assert canvas.screenshot() != original
    page.click('#panel button:text-is("斜め 45°")')
    page.click('[data-view="0"]')
    assert canvas.screenshot() == original

    # Several input events in the same animation frame commit exactly once.
    page.locator('[data-param=shape-plateScale]').evaluate('''el=>{
      for (const n of [98,85,114,121]) {
        el.value=n;
        el.dispatchEvent(new Event('input'));
      }
      el.dispatchEvent(new Event('change'));
    }''')
    assert page.input_value('[data-number=shape-plateScale]') == '121'
    assert canvas.screenshot() != original
    page.click('#undo')
    assert page.input_value('[data-number=shape-plateScale]') == '100'
    assert canvas.screenshot() == original
    page.click('#redo')
    assert page.input_value('[data-number=shape-plateScale]') == '121'
    page.click('#focus')
    page.wait_for_function('document.querySelector("#measure").textContent.includes("290 点")')
    page.click('[data-layer=both]')
    assert page.inner_text('#measure') == '表示 342 点'
    assert not errors, errors
    print('Head direct entry, preview, full render, wheel, last slider value, history and full assembly passed')
    browser.close()
