"""Run with playwright installed. Set CHROMIUM to the browser path if necessary."""
from pathlib import Path
import csv, json, os, sys, math
from playwright.sync_api import sync_playwright

target=Path(sys.argv[1] if len(sys.argv)>1 else 'embryo.html').resolve().as_uri()
with sync_playwright() as p:
    for width,height,webgl in [(1360,930,True),(390,844,False)]:
        options={'args':['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']+([] if webgl else ['--disable-webgl'])}
        if os.environ.get('CHROMIUM'):options['executable_path']=os.environ['CHROMIUM']
        b=p.chromium.launch(**options)
        page=b.new_page(viewport={'width':width,'height':height},device_scale_factor=1,has_touch=not webgl)
        errors=[]
        page.on('pageerror',lambda e:errors.append(str(e)))
        page.on('console',lambda msg:errors.append(msg.text) if msg.type=='error' else None)
        page.set_default_timeout(30000)
        page.goto(target)
        page.wait_for_selector('#scene[data-renderer]')
        sel=page.locator
        print(width,sel('#scene').get_attribute('data-renderer'))
        assert sel('#scene').get_attribute('data-renderer')==('webgl2' if webgl else 'canvas')
        assert sel('#clock').inner_text()=='02:46:00'
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        if webgl:
            page.mouse.move(width/2,height/2)
            page.evaluate('window.pathLog=[]; window.addEventListener("pointermove",e=>pathLog.push([e.clientX,e.clientY]))')
        for css in ('[data-step="5"]','[data-view="cut"]'):
            if webgl: sel(css).click()
            else: sel(css).tap()
        assert page.evaluate('scrollY')==0
        assert '47.4' in sel('#qty').inner_text()
        if webgl:
            pts=page.evaluate('pathLog')
            dist=sum(math.dist(a,c) for a,c in zip([[width/2,height/2]]+pts,pts))
            print('Observed pointer events',pts,'travel',round(dist,1))
        if os.environ.get('CAPTURE'):page.screenshot(path='ref/cut'+str(width)+'.png',full_page=True)
        sel('#force').press('Home')
        assert '0.0' in sel('#qty').inner_text()
        sel('#force').press('End')
        assert '52.1' in sel('#qty').inner_text()
        sel('[data-step="0"]').click()
        assert sel('#notes').is_visible() and '376' in sel('#summary').inner_text()
        if os.environ.get('CAPTURE') and webgl:page.screenshot(path='ref/modal.png')
        sel('#close').click()
        sel('[data-step="1"]').click()
        assert sel('#count').inner_text()=='1'
        sel('[data-step="2"]').click()
        assert sel('#count').inner_text()=='760'
        sel('[data-step="3"]').click()
        sel('[data-step="4"]').click()
        assert sel('#count').inner_text()=='6,078'
        sel('#showObs').uncheck()
        sel('#showRNA').check()
        assert '入力RNA' in sel('#plotdesc').inner_text()
        sel('[data-field="bcd"]').click()
        assert not sel('#showRNA').is_visible()
        with page.expect_download() as info:sel('#export').click()
        rows=list(csv.DictReader(Path(info.value.path()).read_text().splitlines()))
        assert len(rows)==99 and sum(bool(r['computed_Eve']) for r in rows)==58
        sel('#speed').select_option('12')
        sel('#begin').click()
        page.wait_for_function('Number(document.querySelector("#time").value)>0.05')
        sel('#play').click()
        assert float(sel('#time').input_value())<200
        sel('#time').press('End')
        assert sel('#clock').inner_text()=='04:00:00'
        sel('#play').click()
        page.wait_for_function('Number(document.querySelector("#time").value)<20')
        sel('#play').click()
        assert not errors,errors
        print('PASS all 6 stages, clipping, load, RNA, CSV, playback and restart')
        b.close()
