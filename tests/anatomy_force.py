"""CHROMIUM=/path/to/chromium python tests/anatomy_force.py"""
import csv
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
    for w,h in [(1365,850),(390,844),(320,720)]:
        p = browser.new_page(viewport=dict(width=w,height=h),has_touch=w<500,locale='ja-JP')
        p.on('pageerror',lambda err:errors.append(str(err)))
        p.set_default_timeout(20000)
        p.goto(url)
        click=p.tap if w<500 else p.click
        if w>500:
            p.mouse.move(w/2,h/2)
        p.evaluate("""window.coords=[[innerWidth/2,innerHeight/2]];window.actions=0;window.scrolls=0;
            addEventListener('pointermove',e=>coords.push([e.clientX,e.clientY]));
            addEventListener(innerWidth<500?'touchstart':'click',()=>actions++);
            addEventListener('scroll',e=>{if(e.target.id!=='tree')scrolls++},true)""")
        click('[data-tab=force]')
        assert p.locator('.node.ligament').count()==32
        assert p.locator('[data-number^="pdl-"]').count()==8
        assert p.evaluate('document.body.scrollWidth<=innerWidth && editor.scrollWidth<=editor.clientWidth')
        def metric(key):
            return float(p.inner_text('#force-'+key).split()[0])
        total=metric('total')
        assert 90<total<105 and 10<metric('sink')<25
        click('#loadReport')
        trace,actions,scrolls=p.evaluate('[coords,actions,scrolls]')
        assert actions==2
        print(w,'force report',actions,'clicks/taps',scrolls,'scrolls',
              round(sum(math.dist(a,b) for a,b in zip(trace,trace[1:])),1) if w>500 else '',flush=True)
        assert p.locator('#forceTable tbody tr').count()==32
        assert p.evaluate("document.querySelector('#forceReport').scrollWidth<=document.querySelector('#forceReport').clientWidth")
        if w>500:
            with p.expect_download() as dl:
                click('#forceCSV')
            path=Path(tmp)/'data.csv'
            dl.value.save_as(path)
            with path.open(encoding='utf-8-sig') as f:
                rows=list(csv.reader(f))
            assert len(rows)==33
            for part in [rows[1:17],rows[17:]]:
                assert abs(sum(float(r[2]) for r in part)-total)<.01
                assert abs(sum(float(r[4]) for r in part)-100)<.001
        click('#forceReport .close')
        click('#panel button:text-is("脱力")')
        assert metric('total')==0
        click('#panel button:text-is("左右均等")')
        assert metric('total')==total
        if w>500:
            click('[data-force-view=joint]')
            assert '39 点' in p.inner_text('#measure')
            assert '80.9 N' in p.text_content('#labels')
            click('[data-force-view=load]')
            assert '32 点' in p.inner_text('#measure')
            click('#panel button:text-is("右だけ")')
            right=metric('load')
            click('[data-load-tooth="26"]')
            assert right>metric('load')
            click('[data-load-tooth="16"]')
            click('#panel button:text-is("左右均等")')
            click('[data-force-view=layer]')
            assert '1 点' in p.inner_text('#measure')
            click('#export')
            with p.expect_download() as dl:
                click('[data-save=glb]')
            path=Path(tmp)/'16.glb'
            dl.value.save_as(path)
            buf=path.read_bytes()
            meta=json.loads(buf[20:20+struct.unpack_from('<I',buf,12)[0]])
            assert len(meta['nodes'])==1 and '歯根膜' in meta['nodes'][0]['name']
            assert 'COLOR_0' in meta['meshes'][0]['primitives'][0]['attributes']
            k='[data-number=pdl-modulus]'
            p.fill(k,'0.2')
            p.press(k,'Tab')
            assert metric('sink')>35
            click('#undo')
            assert metric('sink')<25
            click('#redo')
            with p.expect_download() as dl:
                click('#save')
            path=Path(tmp)/'case.json'
            dl.value.save_as(path)
            assert json.loads(path.read_text())['edits']['tooth16']['pdl']['modulus']==.2
            click('#panel button:text-is("この膜を戻す")')
            assert metric('sink')<25
            p.set_input_files('#file',path)
            p.wait_for_function("document.querySelector('#status').textContent.includes('復元')")
            assert metric('sink')>35
            click('#panel button:text-is("この膜を戻す")')
            click('[data-solver=cycle]')
            assert metric('total')==0
            def sample(n):
                p.locator('#cycleTime').evaluate("(el,n)=>{el.value=n;el.dispatchEvent(new Event('input'))}",n)
                return metric('sink')
            assert 0<sample(8)<sample(20)
            assert sample(28)>sample(40) and metric('total')==0
            click('#runCycle')
            p.wait_for_function("document.querySelector('#cycleTime').value==='40'&&document.querySelector('#runCycle').textContent==='再生'")
            click('[data-solver=steady]')
            click('[data-tab=teeth]')
            click('#openJaw')
            click('[data-tab=force]')
            assert metric('total')==0
            click('#clenchJaw')
            assert metric('total')==total
            click('[data-filter=ligament]')
            assert p.locator('.node').count()==32
            click('[data-id=pdl18]')
            assert '親知らず' in p.inner_text('#title')
            p.goto(url+'#bite')
            p.wait_for_function("document.querySelector('[data-tab=force]').getAttribute('aria-pressed')==='true'")
        p.close()
    browser.close()
    assert not errors,errors
    print('Force report, membranes, CSV/GLB, time integration, touch, undo and reload passed')
