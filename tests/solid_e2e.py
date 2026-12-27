"""Offline Chromium. Run with CHROMIUM=/path/to/chromium python tests/solid_e2e.py."""
from pathlib import Path
import math,os,tempfile
from playwright.sync_api import sync_playwright

with sync_playwright() as pw, tempfile.TemporaryDirectory() as td:
    b=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None,args=['--enable-unsafe-swiftshader'])
    for w,h in [(1365,850),(390,844)]:
        p=b.new_page(viewport=dict(width=w,height=h),has_touch=w<500,locale='ja-JP')
        errors=[]
        p.on('pageerror',lambda e:errors.append(str(e)))
        p.set_default_timeout(4000)
        p.goto(os.getenv('ALTSPICE_URL',(Path(__file__).resolve().parents[1]/'index.html').as_uri()))
        clicks=[]
        def click(s):
            l=p.locator(s).first
            l.scroll_into_view_if_needed()
            r=l.bounding_box()
            clicks.append((r['x']+r['width']/2,r['y']+r['height']/2))
            if w<500:l.tap()
            else:l.click()
        def button(label):
            click('#solid button:text-is("'+label+'")')
        def fill(sel,v):
            p.locator(sel).first.fill(str(v))
            p.locator(sel).first.press('Tab')
        click('#solid-mode')
        assert p.locator('#s-canvas canvas').is_visible(),errors
        assert '糸巻き' in p.inner_text('#s-info')
        button('押し出し')
        assert '押し出し' in p.inner_text('#s-info')
        print(w,'3D → extrude',clicks,sum(math.dist(a,b) for a,b in zip([(w/2,h/2)]+clicks,clicks)))
        fill('[data-field="height"]',31)
        assert '31' in p.inner_text('#s-info')
        click('#s-undo')
        assert '31' not in p.inner_text('#s-info')
        for name in ['回転体','掃引','ロフト']:
            button(name)
            assert name in p.inner_text('#s-info'),p.inner_text('#s-status')
        with p.expect_download() as f:click('#s-save')
        path=Path(td)/'test.json'
        f.value.save_as(path)
        click('#s-clear')
        p.set_input_files('#s-file',path)
        p.wait_for_function('document.querySelector("#s-parts").options.length===5')
        assert p.evaluate('document.body.scrollWidth<=innerWidth'),(w,p.evaluate('document.body.scrollWidth'))
        click('#s-clear')
        button('回転体')
        if os.getenv('CAPTURE'):p.screenshot(path=os.getenv('CAPTURE')+str(w)+'.png')
        click('#s-clear')
        button('押し出し')
        button('加工')
        button('角丸')
        assert not p.locator('#s-status.error').count(),p.inner_text('#s-status')
        button('穴をあける')
        assert p.locator('#s-panel').get_by_text('穴 1 を解除').count(),p.inner_text('#s-status')
        p.select_option('[aria-label="寸法付き作例"]',label='中空円筒')
        old=p.inner_text('#s-info')
        fill('[data-param="穴径"]',26)
        assert p.inner_text('#s-info')!=old,p.inner_text('#s-status')
        p.select_option('[aria-label="寸法付き作例"]',label='穴付きプレート')
        assert '穴付き' in p.inner_text('#s-info')
        button('図面')
        assert p.locator('#s-sheet svg').count(),p.inner_text('#s-status')
        if os.getenv('CAPTURE'):p.screenshot(path=os.getenv('CAPTURE')+'sheet'+str(w)+'.png')
        button('製図で編集')
        assert p.locator('#cad').is_visible()
        click('#solid-mode')
        button('外観')
        p.select_option('#s-panel select',label='ガラス')
        fill('[data-finish="alpha"]',.46)
        for ext in ['glb','stl']:
            with p.expect_download() as download:button(ext.upper()+' 保存')
            assert download.value.suggested_filename=='AltSpice.'+ext
            download.value.save_as(Path(os.getenv('SOLID_OUT',td))/('AltSpice.'+ext))
        p.select_option('[aria-label="寸法付き作例"]',label='アーム機構')
        assert '干渉なし' in p.inner_text('#s-panel')
        button('可動範囲を17点検査')
        assert 'ストッパー' in p.inner_text('#s-panel')
        fill('[data-joint=value]',17.5)
        assert 'mm³' in p.inner_text('#s-panel')
        if os.getenv('CAPTURE'):p.screenshot(path=os.getenv('CAPTURE')+'arm'+str(w)+'.png')
        assert not errors,errors
        p.close()
    b.close()
