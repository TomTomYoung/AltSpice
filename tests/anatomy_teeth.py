"""Verify dental assembly, CAD round trip, bite states, downloads and touch."""
import json
import math
import os
import struct
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

url = os.getenv('ANATOMY_URL', (Path(__file__).resolve().parents[1] / 'anatomy.html').as_uri())
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
    errors = []
    for w, h in [(1365,850),(390,844),(320,720)]:
        p = browser.new_page(viewport=dict(width=w, height=h),has_touch=w<500,locale='ja-JP')
        p.on('pageerror',lambda err:errors.append(str(err)))
        p.set_default_timeout(18000)
        p.goto(url)
        click = p.tap if w<500 else p.click
        if w>500:
            p.mouse.move(w/2,h/2)
        p.evaluate("""window.coords=[[innerWidth/2,innerHeight/2]];window.actions=0;window.scrolls=0;
            addEventListener('pointermove',e=>coords.push([e.clientX,e.clientY]));
            addEventListener(innerWidth<500?'touchstart':'click',()=>actions++);
            addEventListener('scroll',e=>{if(e.target.id!=='tree')scrolls++},true)""")
        click('[data-tab=teeth]')
        assert p.locator('[data-fdi]').count()==32
        assert p.inner_text('#measure')=='表示 35 点'
        assert '12 組' in p.inner_text('#nearCount') and '0 組' in p.inner_text('#interfereCount')
        assert p.evaluate('document.body.scrollWidth<=innerWidth && editor.scrollWidth<=editor.clientWidth')
        before=p.locator('#model').screenshot()
        click('[data-fdi="48"]')
        click('[data-dental=single]')
        trace,actions,scrolls=p.evaluate('[coords,actions,scrolls]')
        print(w,'inspect wisdom tooth',actions,'clicks/taps',scrolls,'scrolls',
              round(sum(math.dist(a,b) for a,b in zip(trace,trace[1:])),1) if w>500 else '',flush=True)
        assert actions==3 and scrolls==0
        assert p.inner_text('#measure')=='表示 1 点' and '親知らず' in p.inner_text('#title')
        assert p.locator('[data-number^=tooth-r]').count()==2
        click('[data-dental=upper]')
        assert p.inner_text('#measure')=='表示 16 点' and p.inner_text('#title').startswith('18')
        assert p.locator('[data-number^=tooth-r]').count()==3
        click('[data-dental=jaws]')
        click('[data-fdi="16"]')
        click('#inspectBite')
        assert '上 16' in p.inner_text('#probe') and '下 46' in p.inner_text('#probe')
        assert p.locator('#antagonists .contact').count()==12
        click('#antagonists button:first-child')
        assert '0.05 mm' in p.inner_text('#probe')
        assert p.evaluate('occlusal.scrollWidth<=occlusal.clientWidth')
        click('#occlusal .close')
        click('#openJaw')
        assert float(p.inner_text('#gap').split()[0])>3
        assert p.locator('#model').screenshot()!=before and p.is_disabled('#firstBite')
        click('#panel button:text-is("閉じる")')
        click('#firstBite')
        assert abs(float(p.inner_text('#gap').split()[0]))<.01
        click('#undo')
        if w>500:
            def export(kind):
                click('#export')
                with p.expect_download() as out:
                    click('[data-save='+kind+']')
                path=Path(tmp)/out.value.suggested_filename
                out.value.save_as(path)
                return path
            click('#openToothSheet')
            assert '近心頬側咬頭' in p.text_content('#paper') and '口蓋根尖' in p.text_content('#paper')
            p.keyboard.press('Escape')
            sheet=export('cad')
            data=json.loads(sheet.read_text())
            cell=next(f['entity'] for f in data['toothSheet']['fields'] if f['key']=='height')
            next(e for e in data['items'] if e['id']==cell)['text']='8.6'
            sheet.write_text(json.dumps(data))
            p.set_input_files('#toothCAD',sheet)
            p.wait_for_function("document.querySelector('#status').textContent.includes('取り込みました')")
            assert p.locator('[data-fdi="46"]').get_attribute('class')=='overlap'
            assert float(p.inner_text('#gap').split()[0])<-.8
            with p.expect_download() as out:
                click('#save')
            saved=Path(tmp)/'model.json'
            out.value.save_as(saved)
            click('#undo')
            assert p.inner_text('#gap')=='0.05 mm'
            p.set_input_files('#file',saved)
            p.wait_for_function("document.querySelector('#status').textContent.includes('復元')")
            assert p.input_value('[data-number=tooth-height]')=='8.6'
            click('[data-fdi="26"]')
            assert p.input_value('[data-number=tooth-height]')=='7.6'
            p.set_input_files('#toothCAD',sheet)
            p.wait_for_function("document.querySelector('#status').classList.contains('error')")
            click('[data-dental=arches]')
            raw=export('glb').read_bytes()
            assert len(json.loads(raw[20:20+struct.unpack_from('<I',raw,12)[0]])['nodes'])==32
            click('[data-tab=skull]')
            assert p.inner_text('#measure')=='表示 54 点'
            p.goto(url+'#teeth')
            p.wait_for_function('document.getElementById("measure").textContent.includes("35 点")')
        p.close()
    browser.close()
    assert not errors,errors
    print('Dental view, bite, history, GLB and tooth CAD exchange passed')
