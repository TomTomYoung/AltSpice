"""Exercise the public UI and the worker in an HTTP or single-file build."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

url = os.getenv('ANATOMY_URL', (Path(__file__).resolve().parents[1] / 'anatomy.html').as_uri())
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
    p = browser.new_page(viewport={'width':1365, 'height':900})
    p.set_default_timeout(45000)
    errors, workers = [], []
    p.on('pageerror', lambda e: errors.append(str(e)))
    p.on('worker', lambda w: workers.append(w))
    p.goto(url+'#alchan')
    ready = p.locator('[data-guard=ready]')
    assert '310' in ready.inner_text()
    if url.startswith('http') or not p.locator('script[data-fit]').first.get_attribute('src'):
        assert workers
    assert p.locator('[data-style=dress]').get_attribute('aria-pressed')=='true'
    original = p.locator('#model').screenshot()
    p.click('#portrait')
    assert original != p.locator('#model').screenshot()
    p.click('#fit')
    p.click('[data-style=sport]')
    assert original != p.locator('#model').screenshot()
    p.click('[data-style=dress]')
    p.click('[data-phys=soft]')
    for param,n in [('hem',110),('flare',155),('tension',150),('softness',130)]:
        field=p.locator(f'[data-number=soft-{param}]')
        field.fill(str(n))
        field.press('Tab')
        assert '310' in ready.inner_text()
    assert original != p.locator('#model').screenshot()
    p.click('[data-motion=walk]')
    p.wait_for_selector('[data-guard=preview]')
    p.wait_for_timeout(380)
    p.click('[data-motion=bend]')
    p.fill('#motionSeek','500')
    assert p.inner_text('#motionPlay')=='再生'
    p.wait_for_timeout(130)
    p.click('[data-motion=bend]')
    assert '310' in ready.inner_text()
    with p.expect_download() as saved:
        p.click('#save')
    design=json.loads(saved.value.path().read_text())
    assert design['values']['Lknee']==121
    assert design['tissue']==dict(hem=110,flare=155,tension=150,softness=130,style='dress')
    p.click('#export')
    with p.expect_download() as export:
        p.click('[data-save=glb]')
    raw=export.value.path().read_bytes()
    assert raw[:4]==b'glTF'
    size=int.from_bytes(raw[12:16],'little')
    glb=json.loads(raw[20:20+size])
    assert len(glb['nodes'])>70
    attrs=[m['primitives'][0]['attributes'] for m in glb['meshes']]
    assert 'COLOR_0' in attrs[0] and 'COLOR_0' in attrs[-1]
    p.click('[data-style=form]')
    p.click('#skinLoad')
    assert p.locator('#skinLoad').get_attribute('aria-pressed')=='true'
    p.click('[data-motion=bend]')
    p.wait_for_selector('[data-guard=preview]')
    p.click('[data-tab=pose]')
    p.wait_for_selector('[data-guard=ready]')
    p.click('[data-tab=physique]')
    p.set_input_files('#file',saved.value.path())
    p.wait_for_selector('[data-style=dress][aria-pressed=true]')
    p.wait_for_selector('[data-guard=ready]')
    assert not errors, errors
    print('Al-chan motion, fitted guard, outfit, heat overlay, JSON and GLB OK', len(glb['nodes']))
    browser.close()
