"""CHROMIUM=/path/to/chromium python tests/anatomy_catalog.py /path/to/generated/index.html"""
import os
import sys
from pathlib import Path
from playwright.sync_api import sync_playwright

index = Path(sys.argv[1]).resolve()
muscles = '--muscles' in sys.argv
first, last = ('上腕二頭筋・長頭','短母趾伸筋') if muscles else ('アブミ骨','踵骨')
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
    for w, h in [(1365,850), (390,844), (320,720)]:
        p = browser.new_page(viewport=dict(width=w,height=h), has_touch=w<500, locale='ja-JP')
        p.set_default_timeout(6000)
        p.goto(index.as_uri())
        assert p.locator('nav button:visible').count() == (104 if muscles else 206)
        p.fill('#find', first)
        assert p.input_value('#find') == first
        pair = p.locator('nav button:visible')
        assert pair.count() == 2
        if w < 500:
            pair.first.tap()
        else:
            pair.first.click()
        p.evaluate("document.querySelector('img').decode()")
        assert '左 '+first in p.inner_text('strong')
        p.select_option('#area',label='足')
        p.fill('#find',last)
        assert pair.count() == 2
        pair.last.click()
        p.evaluate("document.querySelector('img').decode()")
        assert ('右 '+last if muscles else '右 足・踵骨') in p.inner_text('strong')
        assert p.locator('#cad').get_attribute('href').endswith('RtoeExt.cad.json' if muscles else 'Rtars1.cad.json')
        assert p.evaluate("document.body.scrollWidth<=innerWidth")
        p.select_option('#area',value='')
        p.fill('#find','030')
        assert pair.count() == 1
        pair.first.click()
        p.evaluate("document.querySelector('img').decode()")
        assert ('尺側手根伸筋' if muscles else '蝶形骨') in p.inner_text('strong')
        print(w,'Japanese search, side, region, drawing code, links and SVG OK')
        p.close()
    browser.close()
