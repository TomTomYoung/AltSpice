"""Exercise the new motions, recorded pose and rendered estimates in Chromium."""
import json
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

url = os.getenv('ANATOMY_URL', (Path(__file__).resolve().parents[1] / 'anatomy.html').as_uri())
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
    for width in [1365,390,320]:
        page=browser.new_page(viewport={'width':width,'height':900 if width>350 else 720},has_touch=width<500)
        page.set_default_timeout(40000)
        errors=[]
        page.on('pageerror',lambda e: errors.append(str(e)))
        page.goto(url+'#alchan-run')
        click=page.click if width>500 else page.tap
        page.wait_for_selector('[data-guard=preview]')
        assert page.inner_text('[data-motion=run]')=='ここで停止'
        click('#motionSpeed')
        assert page.locator('#motionSpeed').get_attribute('aria-pressed')=='true'
        images=set()
        for mode in ['run','squat','sit','jump','power','straight']:
            if mode!='run':
                click('[data-motion='+mode+']')
            page.fill('#motionSeek','260' if mode=='run' else '500')
            assert page.inner_text('#motionPlay')=='再生'
            assert '12%超' in page.inner_text('#fabricReadout')
            if mode in ('power','straight'):
                click('#powerPeak')
                w=float(page.inner_text('#peakAll').split()[0])
                line=float(page.inner_text('#peakLine').split()[0])
                assert w>line>0
                assert 250<int(page.input_value('#motionSeek'))<490
                assert page.locator('#powerTrace').is_visible()
            assert page.evaluate('document.body.scrollWidth<=innerWidth && editor.scrollWidth<=editor.clientWidth')
            images.add(page.locator('#model').screenshot())
        assert len(images)==6
        if width>500:
            click('[data-motion=power]')
            click('#powerPeak')
            click('[data-motion=power]')
            page.wait_for_selector('[data-guard=ready]')
            with page.expect_download() as save:
                click('#save')
            values=json.loads(save.value.path().read_text())['values']
            assert values['grip']==100 and abs(values['pivot'])>1 and abs(values['Rstep'])>0
            click('[data-motion=sit]')
            page.fill('#motionSeek','500')
            click('[data-motion=sit]')
            page.wait_for_selector('[data-guard=ready]')
            with page.expect_download() as saved:
                click('#save')
            values=json.loads(saved.value.path().read_text())['values']
            assert values['stool']==1 and values['Lknee']==90 and values['riseY']< -200
            page.set_input_files('#file',save.value.path())
            page.wait_for_selector('[data-guard=ready]')
            click('[data-tab=pose]')
            assert float(page.input_value('[data-number=grip]'))==100
        assert not errors,errors
        print('Six motions, comparison and seeking OK',width,w,line,flush=True)
        page.close()
    browser.close()
