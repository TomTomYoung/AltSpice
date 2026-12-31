"""Check the terminal editor in the app or an offline ANATOMY_URL."""
from pathlib import Path
import json
import os
from playwright.sync_api import sync_playwright

url = os.getenv('ANATOMY_URL', (Path(__file__).resolve().parents[1] / 'anatomy.html').as_uri())
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
    for w,h in [(1365,850),(390,844),(320,720)]:
        p = browser.new_page(viewport=dict(width=w,height=h),has_touch=w<500,locale='ja-JP')
        errors = []
        p.on('pageerror',lambda err: errors.append(str(err)))
        p.set_default_timeout(45000)
        p.goto(url + ('#ends' if w>500 else ''))
        click = p.tap if w<500 else p.click
        if w<500:
            click('[data-tab=ends]')
        assert p.locator('#endPart option').count()==310
        assert p.locator('[data-site]').count()==2
        assert p.evaluate('document.body.scrollWidth<=innerWidth && editor.scrollWidth<=editor.clientWidth')
        click('[data-site="1"]')
        click('[data-end-view=surface]')
        assert 'mm²' in p.inner_text('#endSize')
        area=p.inner_text('#endSize')
        surface=p.locator('#model').screenshot()
        click('[data-end-view=bundles]')
        assert p.locator('#model').screenshot()!=surface and '16 束' in p.inner_text('#endSize')
        click('[data-end-view=detail]')
        if w>500:
            with p.expect_download() as dl:
                click('#endSave')
            drawing=json.loads(dl.value.path().read_text())
            key=next(i['entity'] for i in drawing['endSheet']['fields'] if i['key']=='depth')
            next(e for e in drawing['items'] if e['id']==key)['text']='12'
            def load():
                p.set_input_files('#endFile',dict(name='part.cad.json',mimeType='application/json',
                                  buffer=json.dumps(drawing).encode()))
            load()
            p.wait_for_function('document.querySelector("[data-number=end-depth]").value==="12"')
            assert p.inner_text('#endSize')!=area
            click('#endMirror')
            p.select_option('#endPart','Rbiceps')
            click('[data-site="1"]')
            assert p.input_value('[data-number=end-depth]')=='12'
            click('#undo')
            assert p.input_value('[data-number=end-depth]')!='12'
            load()
            p.locator('#status.error').wait_for()
        p.select_option('#endPart','Lfemur')
        assert p.locator('[data-site]').count()==6
        click('[data-site="5"]')
        assert '膝蓋面' in p.inner_text('#endName')
        before=p.locator('#model').screenshot()
        p.fill('[data-number=end-relief]','0')
        p.press('[data-number=end-relief]','Tab')
        assert p.locator('#model').screenshot()!=before
        click('#endSheet')
        assert '等深線' in p.text_content('#paper')
        p.keyboard.press('Escape')
        click('[data-tab=teeth]')
        click('[data-tab=ends]')
        assert '大腿骨' in p.inner_text('#title')
        assert not errors,errors
        print(w,'terminal controls, rendering and sheets passed',flush=True)
        p.close()
    browser.close()
