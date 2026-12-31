"""Check assembled head controls, an actual change of silhouette and restorable settings."""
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
        p.set_default_timeout(12000)
        p.goto(url)
        click = p.tap if w<500 else p.click
        if w>500:
            p.mouse.move(w/2,h/2)
        p.evaluate("""window.coords=[[innerWidth/2,innerHeight/2]];window.actions=0;window.scrolls=0;
            addEventListener('pointermove',e=>coords.push([e.clientX,e.clientY]));
            addEventListener(innerWidth<500?'touchstart':'click',()=>actions++);
            addEventListener('scroll',e=>{if(e.target.id!=='tree')scrolls++},true)""")
        click('[data-tab=skull]')
        assert p.locator('#cranialList option').count()==22
        assert p.locator('[data-number^=skull-]').count()==7
        assert p.inner_text('#measure')=='表示 54 点'
        assert p.evaluate('document.body.scrollWidth<=innerWidth && editor.scrollWidth<=editor.clientWidth')
        assert '後頭骨' not in p.text_content('#labels')
        click('[data-view="90"]')
        trace,actions,scrolls=p.evaluate('[coords,actions,scrolls]')
        assert actions==2 and scrolls==0
        print(w,'profile view',actions,'clicks/taps',scrolls,'scrolls',
              round(sum(math.dist(a,b) for a,b in zip(trace,trace[1:])),1) if w>500 else '', flush=True)
        before = p.locator('#model').screenshot()
        old = p.inner_text('#skullSize')
        slider = p.locator('[data-param=skull-crown]')
        box = slider.bounding_box()
        click('[data-param=skull-crown]',position=dict(x=box['width']*.15,y=box['height']/2))
        value = float(p.input_value('[data-number=skull-crown]'))
        assert value<6
        assert p.locator('#model').screenshot()!=before
        height = lambda s:float(s.split(' × ')[1])
        assert height(p.inner_text('#skullSize'))-height(old)>5
        click('#undo')
        assert p.inner_text('#skullSize')==old
        if w>500:
            click('#redo')
            with p.expect_download() as dl:
                click('#save')
            path=Path(tmp)/'saved.json'
            dl.value.save_as(path)
            assert json.loads(path.read_text())['values']['crown']==value
            click('#panel button:text-is("輪郭を戻す")')
            assert p.inner_text('#skullSize')==old
            p.set_input_files('#file',path)
            p.wait_for_function('document.getElementById("status").textContent.includes("復元")')
            assert float(p.input_value('[data-number=skull-crown]'))==value
            p.select_option('#cranialList','occipital')
            click('#panel button:text-is("斜め 45°")')
            assert p.locator('[data-number=shape-plateScale]').count()==1
            click('#openCranialSection')
            assert '断面の通過長' in p.text_content('#paper')
            click('#sheetExport')
            with p.expect_download() as dl:
                click('[data-save=cad]')
            sheet=Path(tmp)/'local.json'
            dl.value.save_as(sheet)
            local=json.loads(sheet.read_text())['skullSheet']
            assert local['id']=='occipital' and len(local['sections'])==3 and local['sections'][0]['length']>0
            click('#panel button:text-is("部品図を開く")')
            assert '外後頭隆起' in p.text_content('#paper')
            p.keyboard.press('Escape')
            click('#export')
            with p.expect_download() as dl:
                click('[data-save=glb]')
            glb=Path(tmp)/'head.glb'
            dl.value.save_as(glb)
            data=glb.read_bytes()
            length=struct.unpack_from('<I',data,12)[0]
            assert len(json.loads(data[20:20+length])['nodes'])==54
            click('#panel button:text-is("単独で編集")')
            assert p.input_value('#boneList')=='occipital'
            assert p.inner_text('#measure')=='表示 1 点'
            click('[data-tab=skull]')
            assert p.input_value('#cranialList')=='occipital'
            click('#focus')
            assert p.inner_text('#measure')=='表示 290 点'
            p.goto(url+'#skull')
            p.wait_for_function('document.getElementById("measure").textContent.includes("54 点")')
        p.close()
    browser.close()
    assert not errors,errors
    print('Skull controls, profile deformation, GLB, CAD, history and touch passed')
