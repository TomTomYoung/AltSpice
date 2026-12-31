"""CHROMIUM=/path/to/chromium python tests/anatomy_e2e.py"""
import json
import math
import os
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
url = os.getenv('ANATOMY_URL', (root / 'anatomy.html').as_uri())

with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
    errors = []
    for width, height in [(1365, 850), (390, 844)]:
        phone = width < 500
        page = browser.new_page(viewport=dict(width=width, height=height), has_touch=phone, locale='ja-JP')
        page.set_default_timeout(5000)
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.goto(url, timeout=18000)
        assert page.locator('.node').count() == 374
        assert page.evaluate('document.body.scrollWidth<=innerWidth')
        assert '384.5' in page.inner_text('#length')

        def click(sel):
            if phone:
                page.locator(sel).tap()
            else:
                page.locator(sel).click()

        def save(sel, name):
            with page.expect_download() as download:
                click(sel)
            f = Path(tmp) / name
            download.value.save_as(f)
            return f

        def fill(sel, value):
            page.fill(sel, str(value))
            page.press(sel, 'Tab')

        if not phone:
            page.mouse.move(width/2, height/2)
            page.evaluate("""window.track=[[innerWidth/2,innerHeight/2]];
                addEventListener('pointermove',e=>track.push([e.clientX,e.clientY]))""")
        page.evaluate("""window.nClicks=0; window.nScroll=0;window.nTouch=0;addEventListener("touchstart",()=>nTouch++);
            addEventListener('click',()=>nClicks++);addEventListener('scroll',()=>nScroll++,true)""")
        click('[data-tab=pose]')
        slider = page.locator('[data-param=Lelbow]')
        box = slider.bounding_box()
        pos = dict(x=box['width']*.715, y=box['height']/2)
        if phone:
            slider.tap(position=pos)
        else:
            slider.click(position=pos)
        angle = float(page.input_value('[data-number=Lelbow]'))
        assert angle > 60 and float(page.inner_text('#length').split()[0]) < 360
        print(width, 'elbow', angle, 'clicks/taps, scroll events', page.evaluate('[nTouch||nClicks,nScroll]'))
        if not phone:
            path = page.evaluate('track')
            print('Pointer distance, CSS px', sum(math.dist(a,b) for a,b in zip(path,path[1:])))
        click('#undo')
        assert page.input_value('[data-number=Lelbow]') == '0'
        click('#redo')
        assert float(page.input_value('[data-number=Lelbow]')) == angle
        fill('[data-number=Lelbow]', 90)
        assert '340.8' in page.inner_text('#length')
        click('[data-tab=size]')
        fill('[data-number=arm]', 340)
        assert float(page.inner_text('#length').split()[0]) > 370
        click('[data-tab=links]')
        click('#focus')
        assert page.locator('#labels').text_content().find('停止') >= 0
        fill('[aria-label="停止位置"]', 19)
        assert page.locator('select[aria-label="停止の骨"]').input_value() == 'Lradius'
        click('[data-tab=draft]')
        fill('[aria-label="断面4幅"]', 43)
        assert '43.0' in page.inner_text('#width')
        data = save('#save', 'body.json')
        click('#undo')
        assert '30.0' in page.inner_text('#width')
        page.set_input_files('#file', data)
        page.wait_for_function('document.querySelector("#width").innerText.includes("43.0")')
        invalid = Path(tmp) / 'bad.json'
        invalid.write_text('{}')
        page.set_input_files('#file', invalid)
        page.wait_for_selector('#status.error')
        assert '43.0' in page.inner_text('#width')
        click('#fit')
        if phone:
            click('#browse')
        page.fill('#search','上腕骨')
        click('[data-id=Lhumerus]')
        assert '左 上腕骨' == page.inner_text('#title')
        assert page.evaluate('document.body.scrollWidth<=innerWidth')
        if phone:
            continue
        click('#drawing button')
        assert page.locator('#paper svg').is_visible()
        page.keyboard.press('Escape')
        orig = save('button:text-is("原図を保存")', 'sections.cad.json')
        drawing = json.loads(orig.read_text())
        width_id = drawing['sectionSource']['tracks'][0][1]
        curve = next(i for i in drawing['items'] if i['id'] == width_id)
        curve['p'][1][1] -= 15
        orig.write_text(json.dumps(drawing))
        cad = browser.new_page(viewport=dict(width=1365,height=850))
        cad.set_default_timeout(5000)
        cad.goto((root / 'index.html').as_uri())
        cad.click('#cad-mode')
        assert cad.locator('#cad-bar a[href="anatomy.html"]').is_visible()
        cad.set_input_files('#cad-file', orig)
        cad.wait_for_function('document.querySelector("#cad-hint").textContent.includes("読み込みました")')
        with cad.expect_download() as save_back:
            cad.click('#cad-save')
        edited = Path(tmp) / 'edited.cad.json'
        save_back.value.save_as(edited)
        page.set_input_files('#panel input[type=file]', edited)
        page.wait_for_function('document.querySelector("#width").innerText.includes("65.0")')
        click('#export')
        transfer = save('[data-save=solid]', 'part.3d.json')
        cad.click('#solid-mode')
        cad.set_input_files('#s-file', transfer)
        cad.wait_for_function('document.querySelector("#s-info").textContent.includes("上腕骨")')
        assert '65' in cad.locator('#s-panel [data-field=profile]').input_value()
        cad.click('#s-clear')
        cad.click('#s-add button:text-is("多断面掃引")')
        assert '多断面掃引' in cad.inner_text('#s-info')
        cad.close()
        for kind in ['cad','svg','dxf','atlas','glb','all']:
            click('#export')
            f = save('[data-save='+kind+']',kind)
            assert f.stat().st_size > 500
            if kind in ('glb','all'):
                assert f.read_bytes()[:4] == b'glTF'
        for mode in ['both','muscle','bone','split']:
            click('[data-layer='+mode+']')
        click('[data-view="180"]')
        click('#fit')
        assert not errors, errors
    assert not errors, errors
    browser.close()
    print('Anatomy UI, history, native CAD round trip, exports and touch controls OK')
