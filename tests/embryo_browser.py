"""Run with playwright installed. Set CHROMIUM to the browser path if necessary."""
from pathlib import Path
import csv, os, sys, math
from playwright.sync_api import sync_playwright

target=Path(sys.argv[1] if len(sys.argv)>1 else 'embryo.html').resolve().as_uri()
with sync_playwright() as p:
    for width,height,webgl in [(1360,930,True),(390,844,False)]:
        options={'args':['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader']+([] if webgl else ['--disable-webgl'])}
        if os.environ.get('CHROMIUM'):options['executable_path']=os.environ['CHROMIUM']
        b=p.chromium.launch(**options)
        page=b.new_page(viewport={'width':width,'height':height},device_scale_factor=1,has_touch=not webgl)
        errors=[]
        page.on('pageerror',lambda e:errors.append(e.stack))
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

        def click(css):
            if webgl:sel(css).click()
            else:sel(css).tap()
        def settle():
            page.wait_for_function('document.getElementById("waiting").hidden')
            assert not errors, errors
        def download(css):
            with page.expect_download() as info:click(css)
            return list(csv.DictReader(Path(info.value.path()).read_text(encoding='utf-8-sig').splitlines()))
        def capture(label):
            if os.environ.get('CAPTURE'):
                page.screenshot(path='ref/'+label+str(width)+'.png')
        def step(i):
            click('[data-step="'+str(i)+'"]')
            if i:
                assert int(sel('#number').inner_text().split('/')[0])==i+1
                assert page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        click('#formation')
        assert sel('#clock').inner_text()=='12:50:00'
        assert '577.3' in sel('#live').inner_text()
        capture('gut')
        click('#finish')
        assert sel('#clock').inner_text()=='21:02:30' and '100%' in sel('#qty').inner_text()
        assert page.evaluate('scrollY')==0
        if webgl:
            pts=page.evaluate('pathLog')
            dist=sum(math.dist(a,c) for a,c in zip([[width/2,height/2]]+pts,pts))
            print('Formation → hatch, two clicks',pts,round(dist,1),'CSS px')
        click('#inspect')
        assert '1262.5' in sel('#currentStats').inner_text()
        assert page.evaluate('document.querySelector("#checks").scrollWidth<=document.querySelector("#checks").clientWidth')
        cellrows=download('#savePoints')
        assert len(cellrows)==6078 and cellrows[-1]['material_id']=='6077'
        click('#dismiss')
        click('#seam')
        assert sel('#clock').inner_text()=='04:00:00'
        step(11)
        assert '幼虫' in sel('#phase').inner_text()
        assert sel('#lateGraph').is_visible()
        capture('end')
        click('#errors')
        assert page.evaluate('scrollY')==0
        if webgl:
            pts=page.evaluate('pathLog')
            dist=sum(math.dist(a,c) for a,c in zip([[width/2,height/2]]+pts,pts))
            print('Observed pointer events',pts,'travel',round(dist,1))
        assert '0.193' in sel('#metrics').inner_text()
        capture('report')
        click('#transfer summary')
        assert '孵化の完了' in sel('#impact').inner_text()
        assert page.evaluate('report.scrollWidth<=report.clientWidth')
        report=download('#saveReport')
        assert any(r['項目']=='孵化完了' and float(r['計算'])==1262.5 for r in report)
        assert any(r['項目']=='Eve rmse' for r in report)
        comparison=[r for r in report if r['区分']=='標準計算との比較']
        assert len(comparison)==14 and all(r['標準計算'] and not r['文献下限'] for r in comparison)
        click('#closeReport')
        rows=download('#export')
        assert len(rows)>1000 and float(rows[-1]['exit'])==1
        click('#organs')
        click('#organs')
        step(5)
        click('[data-view="cut"]')
        assert '53.7' in sel('#qty').inner_text()
        capture('section')
        sel('#force').press('Home')
        settle()
        assert '0.0' in sel('#qty').inner_text()
        assert '未到達' in sel('#simstate').inner_text()
        step(11)
        assert '未到達' in sel('#phase').inner_text() and sel('#clock').inner_text()=='24:00:00'
        click('#errors')
        assert '未到達' in sel('#reportText').inner_text()
        click('#closeReport')
        click('#restore')
        settle()
        assert '21時間02分' in sel('#simstate').inner_text()
        step(0)
        assert sel('#notes').is_visible() and '376' in sel('#summary').inner_text()
        click('#close')
        step(1)
        assert sel('#count').inner_text()=='1'
        step(2)
        assert sel('#count').inner_text()=='760'
        step(3)
        step(4)
        assert sel('#count').inner_text()=='6,078'
        sel('#showObs').uncheck()
        sel('#showRNA').check()
        assert '入力RNA' in sel('#plotdesc').inner_text()
        click('[data-field="bcd"]')
        assert not sel('#showRNA').is_visible()
        rows=download('#export')
        assert len(rows)==99 and sum(bool(r['computed_Eve']) for r in rows)==58
        assert all(r['flow']=='1' for r in rows)
        click('#flow')
        settle()
        assert all(r['flow']=='0' for r in download('#export'))
        click('#restore')
        settle()
        sel('#diff').press('Home')
        settle()
        assert '21時間14分' in sel('#simstate').inner_text()
        sel('#diff').press('End')
        settle()
        assert '20時間59分' in sel('#simstate').inner_text()
        click('#compare')
        assert sel('#impact').is_visible()
        assert '-2.75' in sel('#impact').inner_text()
        click('#closeReport')
        click('#restore')
        settle()
        click('#span')
        assert sel('#time').get_attribute('max')=='240'
        sel('#time').press('End')
        assert sel('#clock').inner_text()=='04:00:00'
        for i in [6,7,8,9,10,11]:
            step(i)
            if i==8:capture('back')
        assert sel('#time').get_attribute('max')=='1268'
        sel('#time').press('End')
        assert '100%' in sel('#qty').inner_text()
        click('#play')
        page.wait_for_function('Number(document.querySelector("#time").value)<30')
        click('#play')
        sel('#speed').select_option('12')
        click('#begin')
        page.wait_for_function('Number(document.querySelector("#time").value)>0.05')
        click('#play')
        assert float(sel('#time').input_value())<200
        assert not errors,errors
        print('PASS 12 sections, clipping, navigation, propagation, unhatched, four CSVs, playback and restart')
        b.close()
