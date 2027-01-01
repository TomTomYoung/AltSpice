from pathlib import Path
import os,sys,math,tempfile,json
from playwright.sync_api import sync_playwright
os.chdir(Path(__file__).resolve().parent)
file=Path('index.html').resolve()
out=Path(tempfile.gettempdir())
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.environ.get('CHROMIUM','/usr/bin/chromium'),args=['--no-sandbox'])
 log=[]
 for w,h in [(1360,930),(390,844)]:
  phone=w<500
  page=b.new_page(viewport={'width':w,'height':h},device_scale_factor=1,has_touch=phone,is_mobile=phone)
  err=[]
  page.on('pageerror',lambda e:err.append(str(e)))
  page.goto(file.as_uri())
  assert not err,err
  assert '0.785' in page.locator('#a2').inner_text()
  page.screenshot(path=out/f'first{w}.png')
  page.mouse.move(w/2,h/2)
  page.evaluate('''()=>{window.trail=[];document.addEventListener('pointermove',e=>trail.push([e.clientX,e.clientY]));}''')
  def hit(selector):
   loc=page.locator(selector)
   if phone:loc.tap()
   else:loc.click()
   assert not err,err
   assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'),selector
  hit('[data-k=m]')
  assert '2.60' in page.inner_text('#a2')
  hit('[data-m="1"]')
  assert '1.75' in page.inner_text('#result') and '1.75' in page.inner_text('#reading')
  assert page.evaluate('scrollY')==0
  pts=[(w/2,h/2)]+page.evaluate('trail')
  log.append(dict(viewport=[w,h],start='DC frame c',goal='MG 90 min area',zoom=1,action='tap' if phone else 'click',actions=2,yscroll=page.evaluate('scrollY'),points=[] if phone else pts,css_px=None if phone else round(sum(math.dist(x,y) for x,y in zip(pts,pts[1:])),1)))
  page.screenshot(path=out/f'mg{w}.png')
  assert '1.75' in page.inner_text('#a2')
  hit('[data-angle="2"]');hit('[data-t="30"]');hit('#play');page.wait_for_function('t>30');hit('#play')
  hit('[data-k=t]');hit('[data-t="0"]');hit('[data-m="1"]')
  page.screenshot(path=out/f'tr{w}.png')
  hit('[data-k=g]')
  page.screenshot(path=out/f'gb{w}.png')
  hit('[data-k=d]');hit('[data-t="0"]');hit('[data-ext="0"]');hit('[data-t="103"]')
  page.screenshot(path=out/f'dc{w}.png')
  hit('[data-ext="1"]')
  with page.expect_download() as dx:hit('#csv')
  assert Path(dx.value.path()).read_bytes()==Path('results/comparison.csv').read_bytes()
  hit('#result a')
  assert page.locator('#refs').evaluate('e=>e.open')
  assert not err,err
  page.close()
 b.close()
 Path('results/ui.json').write_text(json.dumps(log,indent=2))
 print(log)
