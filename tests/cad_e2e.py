"""Chromium acceptance for the drawing tab, including native save/restore and mode switching."""
import json, os, tempfile, math
from pathlib import Path
from playwright.sync_api import sync_playwright

def run():
    root = Path(__file__).resolve().parents[1]
    source = Path(os.getenv('ALTSPICE_HTML', root / 'index.html')).resolve().as_uri()
    with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
        out = Path(os.getenv('CAD_TEST_OUT', tmp))
        browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
        p = browser.new_page(viewport=dict(width=1440, height=900), locale='ja-JP')
        p.set_default_timeout(4500)
        errors = []
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.goto(source)
        def click(s):
            r = p.locator(s).first.bounding_box()
            assert r, s
            p.mouse.move(r['x'] + r['width']/2, r['y'] + r['height']/2, steps=10)
            p.mouse.down()
            p.mouse.up()
        def press(t):
            p.get_by_role('button', name=t, exact=True).first.click()
        def save(button, path):
            with p.expect_download() as job:
                click(button)
            job.value.save_as(out / path)
            return (out / path).read_text(encoding='utf8')
        def load(path):
            with p.expect_file_chooser() as job:
                click('#cad-open')
            job.value.set_files(out / path)
            p.wait_for_function("document.getElementById('cad-hint').textContent.includes('読み込みました') || document.getElementById('cad-hint').textContent.includes('DXF を開きました')")
        def measure():
            p.mouse.move(720,450)
            p.evaluate("""window.travel=[[720,450]];window.n=0;
             if(!window.tracing){window.tracing=true;
             document.addEventListener('pointermove',e=>travel.push([e.clientX,e.clientY]),true);
             document.addEventListener('pointerdown',()=>window.n++,true)}""")
        def metric(title):
            n, pts = p.evaluate('[window.n,window.travel]')
            print(title, n, 'clicks', round(sum(math.dist(a,b) for a,b in zip(pts,pts[1:]))), 'px',p.evaluate('scrollY'))
        if p.locator('#cad').is_visible():
            click('#text-mode')
        before = p.locator('#spice-code').input_value()
        click('#draw-mode'); click('#draft-sample')
        board = p.locator('#draft-output').inner_text()
        click('#text-mode')
        measure(); click('#cad-mode');click('#cad-umbrella')
        p.wait_for_selector('#cad-entities text')
        metric('Open umbrella')
        assert '599.7' in p.locator('#cad-entities').text_content()
        measure()
        raw = save('#cad-save','Umbrella.cad.json')
        metric('Save template')
        assert json.loads(raw)['template']['D']==1060
        dx = save('#cad-dxf-out','Umbrella.dxf')
        assert 'AcDbPolyline' in dx and '長傘' in dx
        assert '420mm' in save('#cad-svg-out','Umbrella.svg')
        p.pdf(path=str(out/'Umbrella.pdf'),print_background=True,prefer_css_page_size=True)
        p.get_by_label('開いた幅',exact=True).fill('1100')
        p.get_by_label('開いた幅',exact=True).blur()
        p.get_by_label('親骨',exact=True).select_option('12')
        assert '30°' in p.locator('#cad-entities').text_content()
        click('#cad-new');load('Umbrella.cad.json')
        assert p.get_by_label('開いた幅',exact=True).input_value()=='1060'
        press('個別図形に分解')
        assert p.locator('[data-entity]').count()>200,p.locator('#cad-hint').inner_text()
        expanded = save('#cad-save','Expanded.cad.json')
        click('#cad-new');load('Expanded.cad.json')
        assert save('#cad-save','Roundtrip.cad.json')==expanded
        click('#cad-new');load('Umbrella.dxf')
        assert '長傘' in p.locator('#cad-entities').text_content()
        click('#cad-solid')
        p.get_by_label('穴径',exact=True).fill('35')
        p.get_by_label('穴径',exact=True).blur()
        assert '35' in p.locator('#cad-entities').text_content()
        press('個別図形に分解')
        assert p.locator('[data-entity]').count()>50
        click('#cad-new')
        def pt(x,y):
            return p.locator('#cad-world').evaluate('(g,[x,y])=>{let m=g.getScreenCTM();return [x*m.a+m.e,y*m.d+m.f]}',[x,y])
        def draw(k,*pairs):
            click('[data-tool='+k+']')
            for xy in pairs:
                p.mouse.click(*pt(*xy))
        draw('line',(30,30),(120,30))
        draw('dim',(30,30),(120,30),(85,15))
        assert p.locator('[data-entity] text').first.text_content()=='90'
        p.mouse.click(*pt(70,30))
        p.get_by_label('長さ (mm)',exact=True).fill('100')
        p.get_by_label('長さ (mm)',exact=True).blur()
        assert p.locator('[data-entity] text').first.text_content()=='100'
        draw('line',(30,65),(85,85))
        p.keyboard.down('Shift');p.mouse.click(*pt(85,30));p.keyboard.up('Shift')
        press('平行')
        assert json.loads(save('#cad-save','Links.cad.json'))['links'][0]['k']=='parallel'
        click('#cad-undo');click('#cad-redo')
        draw('circle',(180,85),(210,85))
        press('直径寸法')
        assert p.locator('[data-entity] text').last.text_content() == '⌀60'
        click('#cad-undo')
        p.mouse.click(*pt(210,85))
        press('円形配列');p.mouse.click(*pt(164,72))
        assert p.locator('[data-entity]').count()==11
        click('#cad-undo')
        draw('box',(35,110),(95,150));draw('arc',(140,145),(160,120),(185,150))
        draw('bezier',(190,30),(220,15),(245,60),(270,45))
        draw('text',(120,170));draw('leader',(130,175),(150,185))
        custom=save('#cad-save','Sketch.cad.json')
        click('#cad-new');load('Sketch.cad.json')
        assert json.loads(save('#cad-save','Back.cad.json'))==json.loads(custom)
        click('#draw-mode')
        assert p.locator('#draft-output').inner_text()==board
        click('#text-mode')
        assert before==p.locator('#spice-code').input_value()
        click('#cad-mode')
        assert p.locator('[data-entity]').count()==9
        click('#cad-new')
        draw('line',(30,40),(130,40))
        draw('line',(130,40),(130,140))
        draw('fillet',(95,40),(130,70))
        assert p.locator('[data-entity]').count()==3
        click('#cad-undo')
        draw('line',(90,15),(90,100))
        draw('trim',(90,55),(110,40))
        assert 'L90 40' in p.locator('[data-entity="1"] path').last.get_attribute('d')
        draw('extend',(130,80),(55,40))
        assert 'L130 40' in p.locator('[data-entity="1"] path').last.get_attribute('d')
        click('#cad-new')
        draw('circle',(100,80),(125,80))
        press('オフセット複製')
        assert p.locator('[data-entity]').count()==2
        press('鏡像複製')
        p.mouse.click(*pt(150,30)); p.mouse.click(*pt(150,110))
        assert p.locator('[data-entity]').count()==3
        press('回転複製');p.mouse.click(*pt(150,80))
        assert p.locator('[data-entity]').count()==4
        p.keyboard.press('Control+a')
        press('グループ化')
        grouped=json.loads(save('#cad-save','Group.cad.json'))
        assert len(set(i['group'] for i in grouped['items']))==1
        press('グループ解除')
        click('#cad-new')
        click('[data-tool=line]')
        for x,y in [(12.5,24),(123,45)]:
            p.fill('#cad-x',str(x));p.fill('#cad-y',str(y));press('点を指定')
        assert p.locator('[data-entity] path').last.get_attribute('d')=='M12.5 24L123 45'
        p.locator('.cad-layer').first.get_by_text('表示',exact=True).click()
        assert not p.locator('[data-entity]').count()
        click('#cad-undo');assert p.locator('[data-entity]').count()==1
        for w in [1366,1024,980,820,768,390,320]:
            p.set_viewport_size(dict(width=w,height=844))
            p.wait_for_timeout(70)
            for mode in ['#draw-mode','#text-mode','#cad-mode']:
                p.locator(mode).click()
                assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"),(mode,w)
        assert not errors, errors
        print('CAD JSON, DXF, SVG, PDF, linked size, primitives, array, mode switching & viewport checks: OK')
        browser.close()
if __name__ == '__main__':
    run()
