"""Run with CHROMIUM=/path/to/chromium python tests/linkage_e2e.py."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import json, math, os, tempfile

base = (Path(__file__).resolve().parents[1] / 'index.html').as_uri()
url = os.getenv('LINKAGE_URL', base+'#solid-umbrella')
with sync_playwright() as pw, tempfile.TemporaryDirectory() as td:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None, args=['--enable-unsafe-swiftshader'])
    for w,h in [(1365,850),(390,844)]:
        mobile = w<500
        p=browser.new_page(viewport=dict(width=w,height=h),has_touch=mobile,locale='ja-JP')
        errors=[]
        p.on('pageerror',lambda err:errors.append(str(err)))
        p.set_default_timeout(15000)
        p.goto(url)
        p.wait_for_selector('#s-grip')
        steps=[]
        def click(loc):
            if isinstance(loc,str):loc=p.locator(loc)
            if mobile:loc.tap()
            else:loc.click()
        def button(label):
            click(p.locator('#solid').get_by_role('button',name=label,exact=True))
        def state():
            return p.evaluate('AltSolid.ui.rows.motion')
        def entry(sel,number):
            p.locator(sel).fill(str(number))
            p.locator(sel).press('Tab')
        def sample(name):
            p.select_option('[aria-label="寸法付き作例"]',label=name)
        def check():
            assert not errors,errors
            assert not p.locator('#s-status.error').count(),p.inner_text('#s-status')
            assert p.evaluate('document.body.scrollWidth<=innerWidth')
        check()
        assert abs(state()['span']-1060)<1e-6
        if not mobile:
            p.mouse.move(w/2,h/2)
        p.evaluate("""()=>{
          window.moves=[];window.scrolls=0;window.taps=0;
          addEventListener('mousemove',e=>moves.push([e.clientX,e.clientY]));
          addEventListener('pointerdown',()=>taps++);
          addEventListener('scroll',()=>scrolls++,true);
        }""")
        if mobile:
            button('閉じる')
        else:
            rect=p.locator('#s-grip').bounding_box()
            x,y=rect['x']+rect['width']/2,rect['y']+rect['height']/2
            p.mouse.move(x,y,steps=10)
            p.mouse.down()
            p.mouse.move(x,y+165,steps=15)
            p.mouse.up()
        assert state()['t']==0,state()['t']
        assert abs(state()['span']-66.5)<.1
        rect=p.locator('#s-motion button').nth(2).bounding_box()
        if not mobile:
            p.mouse.move(rect['x']+rect['width']/2,rect['y']+rect['height']/2,steps=10)
        button('開く')
        assert state()['t']==1
        moves,taps,scrolls=p.evaluate('[moves,taps,scrolls]')
        print(w,'close/open',taps,'presses,',scrolls,'scrolls',
              '' if mobile else str(round(sum(math.dist(a,b) for a,b in zip([[w/2,h/2]]+moves,moves)),1))+' CSS px',flush=True)
        assert not scrolls and taps==2
        click('#s-travel')
        assert .45<state()['t']<.55
        click('#s-undo')
        assert state()['t']==1
        click('#s-redo')
        assert .45<state()['t']<.55
        button('骨組み')
        assert p.evaluate('AltSolid.ui.view.group.children.filter(m=>m.visible).length')==38
        button('傘布')
        button('半透明')
        button('LED')
        assert p.locator('#s-lamp').is_hidden()
        button('LED')
        click('#s-motion button:first-child')
        p.wait_for_function("Number(document.querySelector('#s-travel').value)<0.33")
        click('#s-motion button:first-child')
        assert state()['t']!=.5
        check()
        if mobile:
            p.close()
            continue
        entry('#s-drive',400)
        assert abs(state()['driver']-400)<1e-5
        button('現姿勢を検査')
        assert '703組' in p.inner_text('.s-link-report'),p.inner_text('.s-link-report')
        button('寸法')
        entry('[data-param=案内内径]',11)
        assert p.locator('#s-status.error').count()
        assert float(p.input_value('[data-param=案内内径]'))==12.5
        entry('[data-param=開傘幅]',1040)
        assert state()['D']==1040
        check()
        p.select_option('#s-panel select',value='12')
        assert state()['n']==12
        click('#s-undo')
        button('機構')
        button('開く')
        assert abs(state()['span']-1040)<1e-6
        out=Path(td)/'design.json'
        with p.expect_download() as f:click('#s-save')
        f.value.save_as(out)
        click('#s-clear')
        p.set_input_files('#s-file',out)
        p.wait_for_selector('#s-grip')
        assert json.loads(out.read_text())==p.evaluate('AltSolid.ui.d')
        assert state()['D']==1040
        button('外観')
        for ext in ['GLB','STL']:
            with p.expect_download() as f:button(ext+' 保存')
            assert f.value.path().stat().st_size>100000
        button('図面')
        p.wait_for_selector('#s-sheet svg')
        assert p.locator('#s-sheet svg').count()==1
        button('製図で編集')
        assert p.locator('#cad').is_visible()
        click('#cad-umbrella')
        click('#solid-mode')
        sample('製図の長傘を読込')
        assert state()['D']==1060
        check()
        for name in ['四節リンク','スライダクランク']:
            sample(name)
            entry('#s-drive',95)
            assert abs(state()['driver']-95)<1e-6
            p.select_option('#s-panel select',value='-1')
            assert state()['sign']==-1
            check()
        sample('アーム機構')
        assert 'ストッパー' in p.locator('#s-parts').inner_text()
        sample('光る傘')
        assert state()['n']==8
        check()
        p.close()
    browser.close()
