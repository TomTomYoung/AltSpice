"""Draw a real divider from the palette, exercise both directions and restore a saved draft."""
from pathlib import Path
from playwright.sync_api import sync_playwright
import os
import json
import math

ROOT = Path(__file__).resolve().parents[1]
SOURCE = Path(os.environ.get('ALTSPICE_HTML', ROOT/'index.html')).resolve().as_uri()


def run():
    with sync_playwright() as runtime:
        b = runtime.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
        page = b.new_page(viewport={'width': 1366, 'height': 820}, locale='ja-JP')
        page.set_default_timeout(3500)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(SOURCE)
        page.mouse.move(683,410)
        page.evaluate("""window.track=[[683,410]]; window.clicks=0;
            document.addEventListener('pointermove',e=>track.push([e.clientX,e.clientY]));
            document.addEventListener('pointerdown',()=>clicks++);""")
        def center(sel):
            rect = page.locator(sel).first.bounding_box()
            return [round(rect['x']+rect['width']/2),round(rect['y']+rect['height']/2)]
        def click(sel):
            page.mouse.click(*center(sel))
        def pin(p,i):
            return f'[data-pin="p{p}.{i}"] .pin-core'
        def drag(sel,dest):
            page.mouse.move(*center(sel))
            page.mouse.down()
            page.mouse.move(*dest,steps=6)
            page.mouse.up()
        def draw(k,x,y,by_drag=False):
            key = f'[data-type="{k}"]'
            r = page.locator('#draft-svg').bounding_box()
            pos=(r['x']+x,r['y']+y)
            if by_drag:
                drag(key,pos)
            else:
                click(key)
                page.mouse.click(*pos)
        def net():
            return page.locator('#draft-output').text_content()
        def download(button):
            with page.expect_download() as event: click(button)
            return event.value.path().read_bytes()
        click('#draw-mode')
        draw('V',130,190,True)
        draw('R',330,90,True)
        draw('R',530,190,True)
        assert page.locator('#draft-scene [data-device]').count()==3, (errors,net())
        page.keyboard.press('r')
        draw('GND',330,320,True)
        assert page.is_disabled('#draft-download')
        def link(i,j,m,n):
            drag(pin(i,j),center(pin(m,n)))
        link(1,0,2,0)
        link(2,1,3,0)
        link(3,1,4,0)
        link(1,1,4,0)
        assert not page.is_disabled('#draft-download'),(net(),page.locator('#draft-hint').text_content(),errors)
        data=download('#draft-download').decode()
        assert data=='* AltSpice\nV1 N1 0 DC 5\nR1 N1 N2 1k\nR2 N2 0 1k\n.END\n',data
        events=page.evaluate('track')
        print('divider paths',page.evaluate('clicks'),round(sum(math.dist(a,b) for a,b in zip(events,events[1:]))),'px',page.evaluate('scrollY'))
        click('[data-wire=w2].net-tag')
        page.fill('#draft-net','OUT')
        assert 'R2 OUT 0' in net()
        click('[data-device=p3] rect')
        page.fill('#draft-value','2k')
        page.fill('#draft-name','r1')
        assert page.is_disabled('#draft-apply')
        page.fill('#draft-name','Rload')
        assert not page.is_disabled('#draft-apply')
        click('#draft-op')
        data=download('#draft-download')
        assert b'Rload OUT 0 2k\n.OP\n.END' in data
        if os.getenv('CIR_FILE'):
            Path(os.environ['CIR_FILE']).write_bytes(data)
        saved=download('#draft-save')
        assert len(json.loads(saved)['parts'])==4
        click('#draft-apply')
        assert page.locator('#spice-code').input_value()==data.decode()
        assert page.locator('#component-count').inner_text()=='3'
        assert page.locator('#circuit-svg .part').count()==3
        click('#draw-mode')
        assert net()==data.decode()
        click('#draft-new')
        assert not page.locator('[data-pin]').count()
        page.set_input_files('#draft-file',{'name':'t.json','mimeType':'application/json','buffer':saved})
        page.wait_for_selector('[data-pin]')
        assert net()==data.decode()
        # Bend a wire at a freely placed waypoint, then branch from another pin.
        click('#draft-scale')
        before=net()
        drag('[data-device=p2] rect',[x+40 for x in center('[data-device=p2] rect')])
        assert before==net()
        click('#draft-undo')
        click('#draft-redo')
        click('#draft-undo')
        click('#draft-sample')
        box=page.locator('#draft-svg').bounding_box()
        draw('C',78,215)
        assert 'C1' in net(), (net(),errors)
        click(pin(5,0))
        page.mouse.click(box['x']+55,box['y']+110)
        click(pin(1,0))
        assert page.locator('[data-device=p6]').count()
        click(pin(5,1))
        a=center(pin(1,1))
        page.mouse.click(a[0]+75,a[1])
        assert not page.is_disabled('#draft-download'),(net(),page.locator('#draft-errors').inner_text())
        assert 'C1 IN 0' in net()
        page.keyboard.press('Delete')
        assert page.is_disabled('#draft-download')
        page.keyboard.press('Control+z')
        assert 'C1 IN 0' in net()
        page.keyboard.press('Control+Shift+z')
        assert page.is_disabled('#draft-download')
        click('#draft-import')
        assert 'Rload OUT 0 2k' in net()
        page.set_input_files('#draft-file',{'name':'bad.json','mimeType':'application/json','buffer':b'{}'})
        page.wait_for_function("document.querySelector('#draft-hint').textContent.includes('開けません')")
        assert 'Rload OUT 0 2k' in net()
        for key in ['E','G','F','H','NPN','NMOS','PNP','PMOS']:
            click('#draft-new')
            click('#more-parts')
            draw(key,280,135)
            assert page.locator('[data-device]').count()==1,(key,errors)
        assert not errors,errors
        page.close()

        touch=b.new_page(viewport={'width':390,'height':844},has_touch=True,is_mobile=True,locale='ja-JP')
        touch.set_default_timeout(4000)
        touch.goto(SOURCE+'#draw')
        touch.on('pageerror',lambda e:errors.append(str(e)))
        for key,x,y in [('V',65,145),('R',215,145),('GND',160,280)]:
            touch.tap('[data-type='+key+']')
            r=touch.locator('#draft-svg').bounding_box()
            touch.touchscreen.tap(r['x']+x,r['y']+y)
        for a,i,c,j in [(1,0,2,0),(2,1,3,0),(1,1,3,0)]:
            touch.tap(pin(a,i))
            touch.tap(pin(c,j))
        assert not touch.is_disabled('#draft-download'),touch.locator('#draft-output').text_content()
        touch.tap('#draft-jump')
        assert touch.evaluate("document.querySelector('#draft-download').getBoundingClientRect().bottom<=innerHeight")
        for w in [320,375,768,913,1024,1440]:
            touch.set_viewport_size({'width':w,'height':800})
            assert touch.evaluate("document.documentElement.scrollWidth<=innerWidth"),w
        assert not errors,errors
        print('Desktop, touch, draft/project and .cir round-trip OK')
        b.close()

if __name__=='__main__':
    run()
