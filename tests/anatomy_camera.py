"""Exercise panning in CSS pixels using rendered silhouettes, without access to camera internals."""
import math
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

source = os.getenv('ANATOMY_URL', (Path(__file__).resolve().parents[1] / 'anatomy.html').as_uri())
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
    for width, height in [(1365,850),(390,844),(320,720)]:
        page = browser.new_page(viewport=dict(width=width,height=height),has_touch=width<500,locale='ja-JP')
        errors = []
        page.on('pageerror', lambda err: errors.append(str(err)))
        page.goto(source)
        page.set_default_timeout(4500)
        page.wait_for_selector('#pan')
        box = page.locator('#viewport').bounding_box()
        cx,cy = int(box['x']+box['width']/2),int(box['y']+box['height']/2)
        assert page.evaluate("Array.from(document.querySelectorAll('#stage button')).every(e=>e.getBoundingClientRect().left>=0&&e.getBoundingClientRect().right<=innerWidth)")
        def bounds():
            return page.eval_on_selector('#model', """c=>{
              const w=c.width,h=c.height, a=c.getContext('2d').getImageData(0,0,w,h).data;
              let x0=w,y0=h,x1=0,y1=0;
              for(let i=0;i<w*h;i++)if(a[i*4+3]){
                const x=i%w,y=Math.floor(i/w);
                x0=Math.min(x,x0);x1=Math.max(x,x1);y0=Math.min(y,y0);y1=Math.max(y,y1)
              }
              return [x0*c.clientWidth/w,y0*c.clientHeight/h,x1*c.clientWidth/w,y1*c.clientHeight/h]
            }""")
        def check(before,dx=0,dy=0):
            after=bounds()
            for i,(a,b) in enumerate(zip(after,before)):
                assert abs(a-b-[dx,dy][i%2])<1.1,(after,before,dx,dy)
        base=bounds()
        if width>500:
            page.mouse.move(width/2,height/2)
            page.evaluate("""window.track=[[innerWidth/2,innerHeight/2]];
              addEventListener('pointermove',e=>track.push([e.clientX,e.clientY]));
              window.nScroll=0;addEventListener('scroll',()=>nScroll++,true)""")
            def drag(button,dx,dy):
                page.mouse.down(button=button)
                page.mouse.move(width/2+dx,height/2+dy,steps=3)
                page.mouse.up(button=button)
            drag('right',80,5)
            check(base,80,5)
            path=page.evaluate('track')
            print('Right drag CSS px',sum(math.dist(a,b) for a,b in zip(path,path[1:])),page.evaluate('nScroll'))
            page.click('#fit')
            check(base)
            for button in ['middle','left']:
                page.mouse.move(width/2,height/2)
                if button=='left':
                    page.keyboard.down('Shift')
                drag(button,-47,-4)
                if button=='left':
                    page.keyboard.up('Shift')
                check(base,-47,-4)
                page.click('#fit')
            page.click('#pan')
            page.mouse.move(width/2,height/2)
            drag('left',70,4)
            check(base,70,4)
            page.click('#pan')
            dot=page.locator('#labels [data-part="frontal"]').evaluate(
                'e=>{const b=e.previousElementSibling.getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]}')
            page.mouse.click(*dot)
            check(base,70,4)
            assert '前頭骨' in page.inner_text('#title'),page.inner_text('#title')
            page.click('#fit')
            page.click('[data-view="90"]')
            page.click('#in')
            zoomed=bounds()
            page.mouse.move(width/2,height/2)
            drag('right',50,0)
            check(zoomed,50,0)
            page.click('#fit')
            check(base)
            page.mouse.move(width/2,height/2)
            drag('left',120,20)
            assert abs(bounds()[2]-base[2])>5
        else:
            session=page.context.new_cdp_session(page)
            def touch(kind,points):
                session.send('Input.dispatchTouchEvent',dict(type='touch'+kind,touchPoints=[
                    dict(x=cx+x,y=cy+y,id=i) for i,(x,y) in enumerate(points)]))
            page.tap('#pan')
            touch('Start',[(0,0)])
            touch('Move',[(32,4)])
            touch('End',[])
            check(base,32,4)
            page.tap('#fit')
            page.wait_for_selector('#pan[aria-pressed=false]')
            check(base)
            touch('Start',[(-32,0),(32,0)])
            touch('Move',[(-11,3),(53,3)])
            touch('End',[])
            check(base,21,3)
            page.tap('#fit')
            touch('Start',[(-32,0),(32,0)])
            touch('Move',[(-58,0),(58,0)])
            touch('End',[])
            enlarged=bounds()
            assert enlarged[2]-enlarged[0]>(base[2]-base[0])*1.7
        assert not errors,errors
        print('Camera controls OK',width)
        page.close()
    browser.close()
