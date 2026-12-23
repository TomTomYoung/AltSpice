"""Run in Chromium against the live, integrity-checked module or a local copy."""
import csv
import math
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

URL = os.getenv('ALTSPICE_URL', (Path(__file__).resolve().parents[1]/'index.html').as_uri())
wasm = os.getenv('NGSPICE_JS')

def check(browser, width, height):
    page = browser.new_page(viewport={'width':width,'height':height}, locale='ja-JP',
                            ignore_https_errors=os.getenv('TEST_PROXY_TLS') == '1')
    page.set_default_timeout(12000)
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    if wasm:
        page.route('https://**/ngspice.js', lambda r:r.fulfill(path=wasm,
            headers={'Access-Control-Allow-Origin':'*', 'Content-Type':'application/javascript'}))
    page.goto(URL)
    page.mouse.move(width//2,height//2)
    page.evaluate("""window.pathPx=0; window.clicks=0; window.xy=[innerWidth/2,innerHeight/2];
        document.addEventListener('pointermove',e=>{
          pathPx+=Math.hypot(e.clientX-xy[0],e.clientY-xy[1]); xy=[e.clientX,e.clientY];
        });
        document.addEventListener('pointerdown',()=>clicks++);""")
    def click(selector):
        box=page.locator(selector).first.bounding_box()
        page.mouse.move(box['x']+box['width']/2,box['y']+box['height']/2,steps=15)
        page.mouse.down()
        page.mouse.up()
    def text(sel):
        return page.inner_text('#sim-'+sel)
    def wait(engine):
        page.wait_for_function("document.querySelector('#sim-run').textContent==='再計算'", timeout=55000)
        assert page.is_visible('#sim-results'), text('status')+text('log')
        assert engine in text('status'), text('status')
        assert page.eval_on_selector('#sim-body','e=>e.scrollWidth<=e.clientWidth+1')
    def stats(label):
        print(width,label,page.evaluate('[clicks, Math.round(pathPx),scrollY,document.querySelector("#sim-body").scrollTop]'))
    def data():
        with page.expect_download() as download:
            page.click('#sim-csv')
        return list(csv.reader(download.value.path().read_text().splitlines()))

    click('#simulate')
    wait('ngspice 46')
    assert text('name')=='V(OUT)' and '164.571 mV' in text('reading')
    stats('initial calculation')
    click('#sim-learn')
    wait('独自計算')
    assert '差の絶対値' in text('compare') and 'KCL' in text('matrix')
    stats('comparison')
    page.click('#sim-stamps summary')
    page.locator('#sim-stamps div').filter(has_text='R1').wait_for()
    page.click('#sim-eliminate summary')
    page.locator('#sim-eliminate div').filter(has_text='行 1').wait_for()
    page.select_option('#sim-scale','phase')
    page.locator('#sim-slider').press('Home')
    assert '10 Hz' in text('at')
    page.locator('#sim-list button').filter(has_text='V(MID)').click()
    assert text('name')=='V(MID)'
    rows=data()
    assert len(rows)==202 and 'V(OUT) [V] Im' in rows[0]
    page.click('#sim-ng')
    wait('ngspice')
    page.keyboard.press('Escape')
    page.wait_for_selector('#sim',state='hidden')

    for key,reading in [('divider','2.5 V'),('charge','V'),('sweep','629.44'),('cell','172.745'),('bjt','5 V')]:
        page.select_option('#examples',key)
        page.click('#simulate')
        wait('ngspice')
        assert reading in text('reading'), (key,text('reading'))
        if key=='divider':
            rows=data()
            assert float(rows[1][rows[0].index('I(V1) [A]')])==-0.00025
            page.select_option('#sim-mode','dc')
            wait('ngspice')
            page.locator('#sim-slider').press('End')
            assert '2.5 V' in text('reading')
            page.locator('#sim-fields input').nth(1).fill('10')
            assert page.is_disabled('#sim-csv')
            page.click('#sim-run')
            wait('ngspice')
            page.locator('#sim-slider').press('End')
            assert '5 V' in text('reading')
        if key in ('charge','sweep','cell','bjt'):
            page.click('#sim-learn')
            if key=='bjt':
                assert '対象外' in text('status')
                assert page.is_hidden('#sim-results')
            else:
                wait('独自計算')
                assert page.is_visible('#sim-compare')
                if key=='charge':
                    assert '線形補間' in text('compare')
                    rows=data()
                    assert len(rows)==1002
                    assert math.isclose(float(rows[101][rows[0].index('V(OUT) [V]')]),5*(1-(1/1.01)**100))
                if key=='sweep':
                    assert '回目' in text('newton') and '629.44' in text('reading')
            page.click('#sim-ng')
            wait('ngspice')
        page.click('#sim-close')
    page.select_option('#examples','rc')
    page.click('[data-panel="nets"]')
    page.locator('[data-network="MID"]').first.click()
    page.click('#simulate')
    wait('ngspice')
    assert text('name')=='V(MID)'
    page.click('#sim-close')
    page.click('#draw-mode')
    page.click('#draft-sample')
    page.click('#draft-simulate')
    wait('ngspice')
    assert text('reading')=='2.5 V'
    page.click('#sim-learn')
    wait('独自計算')
    assert '差の絶対値 0 V' in text('compare')
    assert not errors, errors
    page.close()

def offline(browser):
    page=browser.new_page(ignore_https_errors=os.getenv('TEST_PROXY_TLS')=='1')
    page.route('https://**/ngspice.js', lambda r:r.abort())
    page.goto(URL)
    page.click('#simulate')
    page.wait_for_selector('#sim-status.warn')
    assert page.is_hidden('#sim-results')
    page.click('#sim-learn')
    page.wait_for_selector('#sim-results')
    assert '164.571 mV' in page.inner_text('#sim-reading')
    page.click('#sim-close')
    page.fill('#spice-code','V1 in 0 1\nR1 in 0 1k\n.control\n.endc\n.end')
    page.click('#simulate')
    assert '制御命令' in page.inner_text('#sim-status')
    page.close()

with sync_playwright() as pw:
    options = {}
    if os.getenv('TEST_PROXY'):
        options['proxy']={'server':os.environ['TEST_PROXY'],'bypass':'127.0.0.1'}
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None, **options)
    check(b,1366,820)
    check(b,390,844)
    offline(b)
    print('Browser simulation and offline fallback OK', b.version)
    b.close()
