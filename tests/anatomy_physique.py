"""End-to-end body controls, history, offline GLB and touch layout."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

source = os.getenv('ANATOMY_URL', (Path(__file__).resolve().parents[1] / 'anatomy.html').as_uri())
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
    for width in [1365, 390, 320]:
        p = browser.new_page(viewport={'width':width,'height':850 if width>350 else 720},
                             has_touch=width<500, locale='ja-JP')
        p.set_default_timeout(22000)
        errors = []
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.goto(source+'#physique')
        click = p.click if width>500 else p.tap
        def edit(key, n):
            item = p.locator('[data-number="'+key+'"]')
            item.fill(str(n))
            item.press('Tab')
        def value(key):
            return float(p.input_value('[data-number="'+key+'"]'))
        def fits():
            assert p.evaluate('''()=>document.body.scrollWidth<=innerWidth &&
                editor.scrollWidth<=editor.clientWidth &&
                [...document.querySelectorAll('#stage button')].every(el=>{
                    const r=el.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth
                })''')
        assert p.locator('[data-layer=skin]').get_attribute('aria-pressed')=='true'
        fits()
        base = p.locator('#model').screenshot()
        click('[data-preset=athletic]')
        assert value('region-arm')==145
        assert base != p.locator('#model').screenshot()
        edit('region-arm',152)
        click('[data-phys-side=R]')
        assert value('region-arm')==152
        click('#physLink')
        edit('region-arm',90)
        click('[data-phys-side=L]')
        assert value('region-arm')==152
        click('[data-phys-side=R]')
        assert value('region-arm')==90
        click('#undo')
        assert value('region-arm')==152
        click('#redo')
        assert value('region-arm')==90
        click('.physSides .link')
        click('[data-phys-side=L]')
        assert value('region-arm')==90
        click('[data-phys=layers]')
        fits()
        click('[data-preset=heavy]')
        assert value('fat')==52
        old = p.inner_text('#width')
        edit('belly',90)
        assert old != p.inner_text('#width')
        click('[data-girth="0"]')
        assert p.locator('.physCross polygon').count()==3
        assert '胸囲' in p.locator('.physCross svg').get_attribute('aria-label')
        click('[data-phys=frame]')
        fits()
        edit('height',182)
        assert '182.0' in p.inner_text('#length')
        edit('shoulders',408)
        click('[data-tab=pose]')
        shot = p.locator('#model').screenshot()
        edit('Lelbow',90)
        assert shot != p.locator('#model').screenshot()
        click('[data-tab=physique]')
        if width>500:
            with p.expect_download() as saved:
                click('#save')
            data = saved.value.path()
            design=json.loads(data.read_text())
            assert design['values']['Lelbow']==90 and design['physique']['belly']==90
            click('[data-preset=standard]')
            p.set_input_files('#file',data)
            p.wait_for_function("document.querySelector('[data-number=fat]').value==='52'")
            assert value('shoulders')==408
            click('#export')
            with p.expect_download() as exported:
                click('[data-save=glb]')
            raw=exported.value.path().read_bytes()
            size=int.from_bytes(raw[12:16],'little')
            assert raw[:4]==b'glTF' and len(json.loads(raw[20:20+size])['nodes'])==20
            click('[data-layer=muscle]')
            assert '104 点' in p.inner_text('#measure')
            click('[data-layer=both]')
            assert '342 点' in p.inner_text('#measure')
            click('[data-layer=skin]')
            assert '182.0' in p.inner_text('#length')
            click('[data-tab=muscle]')
            assert p.locator('#muscleList').is_visible()
        assert not errors,errors
        print('Physique controls OK',width,flush=True)
        p.close()
    browser.close()
