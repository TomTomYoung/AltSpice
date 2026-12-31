"""Exercise individual shape controls, real rendering, JSON and history in Chromium."""
import json
import math
import os
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

source = os.getenv('ANATOMY_URL', (Path(__file__).resolve().parents[1] / 'anatomy.html').as_uri())
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
    for width, height in [(1365, 850), (390, 844), (320, 720)]:
        mobile = width < 500
        page = browser.new_page(viewport=dict(width=width, height=height), has_touch=mobile, locale='ja-JP')
        errors = []
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.set_default_timeout(7000)
        page.goto(source, timeout=30000)
        click = page.tap if mobile else page.click
        def pixels():
            return page.eval_on_selector('#model', """c=>{
              const rgba=c.getContext('2d').getImageData(0,0,c.width,c.height).data;
              let area=0, orange=0;
              for(let i=0;i<rgba.length;i+=4)if(rgba[i+3]){
                area++;
                if(rgba[i]===255&&rgba[i+1]===151&&rgba[i+2]===38)orange++;
              }
              return [area,orange];
            }""")
        if not mobile:
            page.mouse.move(width/2, height/2)
        page.evaluate("""window.events=[0,0,0]; window.track=[[innerWidth/2,innerHeight/2]];
            addEventListener('click',()=>events[0]++);addEventListener('touchstart',()=>events[1]++);
            addEventListener('scroll',e=>{if(e.target.id!=='tree')events[2]++},true);
            addEventListener('pointermove',e=>track.push([e.clientX,e.clientY]))""")
        click('[data-tab=bone]')
        assert page.input_value('#boneList') == 'Lfemur'
        assert page.locator('#boneList option').count() == 206
        assert page.locator('.shapeFields .row').count() == 19
        assert '大転子' in page.text_content('#labels')
        assert page.inner_text('#measure') == '表示 1 点'
        assert page.evaluate('document.body.scrollWidth<=innerWidth && editor.scrollWidth<=editor.clientWidth')
        base = pixels()
        slider = page.locator('[data-param=shape-headDia]')
        box = slider.bounding_box()
        pos = dict(x=box['width']*.86, y=box['height']/2)
        if mobile:
            slider.tap(position=pos)
        else:
            slider.click(position=pos)
        number = '[data-number=shape-headDia]'
        value = int(page.input_value(number))
        assert value > 46 and pixels()[0] > base[0], (value, pixels(), base)
        counts, path = page.evaluate('[events,track]')
        assert counts[1 if mobile else 0] == 2 and counts[2] == 0, counts
        print(width, 'head diameter', value, 'clicks, taps, user scrolls', counts)
        if not mobile:
            print('Pointer CSS px', sum(math.dist(a,b) for a,b in zip(path,path[1:])))
        click('#undo')
        assert page.input_value(number) == '46' and pixels() == base
        click('#redo')
        assert int(page.input_value(number)) == value
        click('#outline')
        assert pixels()[1] > 80
        click('#mirrorBone')
        page.select_option('#boneList', 'Rfemur')
        assert int(page.input_value(number)) == value
        with page.expect_download() as download:
            click('#save')
        file = Path(tmp)/'model.json'
        download.value.save_as(file)
        saved = json.loads(file.read_text())
        assert saved['edits']['Lfemur']['shape']['headDia'] == value
        assert saved['edits']['Rfemur']['shape']['headDia'] == value
        click('#resetBone')
        assert page.input_value(number) == '46'
        page.set_input_files('#file',file)
        page.wait_for_function("document.getElementById('status').textContent.includes('復元')")
        assert int(page.input_value(number)) == value
        click('#outline')
        page.select_option('#boneList','Lumb3')
        click('#topView')
        assert '椎孔' in page.text_content('#labels')
        assert page.eval_on_selector('#model', "c=>!c.getContext('2d').getImageData(c.width/2,c.height/2,1,1).data[3]")
        page.select_option('#boneList','Lpelvis')
        assert '閉鎖孔' in page.text_content('#labels')
        click('#fit')
        assert page.inner_text('#measure') == '表示 290 点'
        assert not errors, errors
        page.close()
    browser.close()
    print('Bone editing, overlay, bilateral copy, JSON, undo, superior view and assembly OK')
