"""Verify the visible muscle editor, geometry exports and actual CAD text editing."""
import json
import math
import os
import struct
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
source = os.getenv('ANATOMY_URL', (root / 'anatomy.html').as_uri())
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
    errors = []

    def save(tab, sel, filename):
        with tab.expect_download() as dl:
            tab.click(sel)
        path = Path(tmp) / filename
        dl.value.save_as(path)
        return path

    for w,h in [(1365,850),(390,844),(320,720)]:
        page = browser.new_page(viewport=dict(width=w,height=h),has_touch=w<500,locale='ja-JP')
        page.on('pageerror',lambda err: errors.append(str(err)))
        page.set_default_timeout(12000)
        page.goto(source)
        page.mouse.move(w/2,h/2)
        page.evaluate("""window.coords=[[innerWidth/2,innerHeight/2]];window.taps=0;window.scrolls=0;
            addEventListener('pointermove',e=>coords.push([e.clientX,e.clientY]));
            addEventListener('click',()=>taps++);addEventListener('scroll',()=>scrolls++,true)""")
        click = page.tap if w<500 else page.click
        click('[data-tab=muscle]')
        assert page.locator('#muscleList option').count()==104
        assert page.locator('[data-number^=muscle-]').count()==19
        assert page.inner_text('#mm-belly')=='253.7 mm'
        assert page.evaluate('document.body.scrollWidth<=innerWidth')
        click('#openMuscleSheet')
        assert '筋部品図' in page.text_content('#paper')
        trace,taps,scrolls = page.evaluate('[coords,taps,scrolls]')
        print(w,'open muscle drawing',taps,'clicks/taps',scrolls,'scrolls',
              round(sum(math.dist(a,b) for a,b in zip(trace,trace[1:])),1) if w>500 else '',flush=True)
        page.keyboard.press('Escape')
        before = page.locator('#viewport canvas').screenshot()
        page.fill('[data-number=motion-Lelbow]','90')
        page.press('[data-number=motion-Lelbow]','Tab')
        assert page.inner_text('#mm-belly')=='209.7 mm'
        assert page.inner_text('#mm-prox')=='73.0 mm'
        assert '32.9' in page.inner_text('#bellyChange')
        after = page.locator('#viewport canvas').screenshot()
        assert before!=after
        click('[data-muscle-view=bones]')
        assert '上腕骨' in page.text_content('#labels')
        click('[data-muscle-view=shell]')
        assert page.locator('#viewport canvas').screenshot()!=after
        if w>500:
            for mode,n in [('shell',3),('fibres',18)]:
                click('[data-muscle-view='+mode+']')
                click('#export')
                data=save(page,'[data-save=glb]',mode+'.glb').read_bytes()
                length=struct.unpack_from('<I',data,12)[0]
                names=[node['name'] for node in json.loads(data[20:20+length])['nodes']]
                assert len(names)==n and len(set(names))==n
                assert any('起始腱' in s for s in names)
            click('#openMuscleSheet')
            click('#sheetExport')
            drawing=save(page,'[data-save=cad]','biceps.cad.json')
            d=json.loads(drawing.read_text())
            field=next(f for f in d['muscleSheet']['fields'] if f['key']=='width')
            cad=browser.new_page(viewport=dict(width=w,height=h),locale='ja-JP')
            cad.on('pageerror',lambda err:errors.append(str(err)))
            cad.goto((root/'index.html').as_uri())
            cad.click('#cad-mode')
            cad.set_input_files('#cad-file',drawing)
            cad.wait_for_function('document.querySelector("#cad-hint").textContent.includes("読み込みました")')
            label='#cad-entities [data-entity="'+str(field['entity'])+'"] text'
            assert cad.text_content(label)=='30'
            cad.click(label)
            cad.fill('input[aria-label="文字"]','44')
            cad.press('input[aria-label="文字"]','Tab')
            edited=save(cad,'#cad-save','edited.cad.json')
            page.set_input_files('#muscleCAD',edited)
            page.wait_for_function('document.querySelector("#status").textContent.includes("読み込みました")')
            assert page.input_value('[data-number=muscle-width]')=='44'
            assert '48.3' in page.inner_text('#bellyChange')
            click('#undo')
            assert page.input_value('[data-number=muscle-width]')=='30'
            click('#redo')
            design=save(page,'#save','edited.json')
            click('#resetMuscle')
            assert page.input_value('[data-number=muscle-width]')=='30'
            page.set_input_files('#file',design)
            page.wait_for_function('document.querySelector("#status").textContent.includes("復元")')
            assert page.input_value('[data-number=muscle-width]')=='44'
            page.select_option('#muscleList','Rbiceps')
            page.set_input_files('#muscleCAD',edited)
            page.wait_for_selector('#status.error')
            assert page.input_value('[data-number=muscle-width]')=='30'
            cad.close()
        page.close()
    assert not errors,errors
    browser.close()
    print('Visible muscle controls, separate GLB nodes, CAD edit, save/restore, undo and wrong side OK')
