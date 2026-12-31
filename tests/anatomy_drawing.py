"""Exercise a small open part and its editable dimensions through the actual CAD text UI."""
import json
import math
import os
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
source = os.getenv('ANATOMY_URL', (root / 'anatomy.html').as_uri())
with sync_playwright() as pw, tempfile.TemporaryDirectory() as tmp:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
    errors = []
    page, cad = [browser.new_page(viewport=dict(width=1365, height=850), locale='ja-JP') for _ in range(2)]
    for tab in (page, cad):
        tab.set_default_timeout(10000)
        tab.on('pageerror', lambda err: errors.append(str(err)))
    page.goto(source)
    page.mouse.move(682, 425)
    page.evaluate("""window.nodes=[[682,425]];window.clicks=0;
        addEventListener('pointermove',e=>nodes.push([e.clientX,e.clientY]));
        addEventListener('click',()=>clicks++)""")
    page.click('[data-tab=bone]')
    page.select_option('#boneList','Lstapes')
    page.click('#topView')
    assert '脚間孔' in page.text_content('#labels')
    page.click('#openBoneSheet')
    page.wait_for_selector('#paper svg')
    trace, count = page.evaluate('[nodes,clicks]')
    print('Drawing, clicks excluding select', count, 'CSS px', sum(math.dist(a,b) for a,b in zip(trace,trace[1:])))
    assert 'アーチ高' in page.text_content('#paper')
    page.click('#sheetExport')
    def save(tab, sel, filename):
        with tab.expect_download() as dl:
            tab.click(sel)
        path = Path(tmp)/filename
        dl.value.save_as(path)
        return path
    before = save(page,'[data-save=cad]','bone.cad.json')
    d = json.loads(before.read_text())
    field = next(f for f in d['boneSheet']['fields'] if f['key'] == 'arch')
    cad.goto((root/'index.html').as_uri())
    cad.click('#cad-mode')
    cad.set_input_files('#cad-file', before)
    cad.wait_for_function('document.querySelector("#cad-hint").textContent.includes("読み込みました")')
    title = '#cad-entities [data-entity="'+str(field['entity'])+'"] text'
    assert cad.text_content(title) == '2.6'
    cad.click(title)
    cad.fill('input[aria-label="文字"]', '3.1')
    cad.press('input[aria-label="文字"]', 'Tab')
    assert cad.text_content(title) == '3.1'
    after = save(cad,'#cad-save','new.cad.json')
    extent = page.inner_text('#extent')
    page.set_input_files('#boneCAD', after)
    page.wait_for_function("document.querySelector('#status').textContent.includes('取り込みました')")
    assert page.input_value('[data-number=shape-arch]') == '3.1'
    assert page.inner_text('#extent') != extent
    page.click('#undo')
    assert page.inner_text('#extent') == extent
    page.select_option('#boneList','Rstapes')
    page.set_input_files('#boneCAD', after)
    page.wait_for_selector('#status.error')
    assert page.input_value('[data-number=shape-arch]') == '2.6'
    assert not errors, errors
    browser.close()
    print('Stapes CAD dimension round trip, undo and wrong-side protection OK')
