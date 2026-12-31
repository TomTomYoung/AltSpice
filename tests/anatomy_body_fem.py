"""Exercise actual analysis, selections, downloading and mobile views."""
import csv
import io
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

url=os.getenv('ANATOMY_URL',(Path(__file__).resolve().parents[1]/'anatomy.html').as_uri())
with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
    for w,h in [(1365,850),(390,844),(320,720)]:
        p=browser.new_page(viewport=dict(width=w,height=h),has_touch=w<500,locale='ja-JP')
        p.set_default_timeout(45000)
        errors=[]
        p.on('pageerror', lambda e: errors.append(str(e)))
        p.goto(url+('#body-fem' if w>500 else ''))
        click=p.tap if w<500 else p.click
        if w<500:
            click('[data-tab=ends]')
            click('[data-end-tab=body]')
        def fits():
            assert p.evaluate('document.body.scrollWidth<=innerWidth && editor.scrollWidth<=editor.clientWidth')
        def export(sel):
            with p.expect_download() as pending:
                click(sel)
            data=pending.value.path().read_text(encoding='utf-8-sig')
            lines=list(csv.reader(io.StringIO(data)))
            assert all(len(row)==len(lines[0]) for row in lines)
            return lines
        fits()
        assert p.locator('#bfPart option').count()==310
        assert 'MPa' in p.inner_text('#bfMax')
        click('#bfPeak')
        assert '内部標本' in p.inner_text('#bfProbe')
        assert p.locator('#labels path').count()>=3
        click('#bfSurface')
        if w>500:
            click('#bfReport')
            p.wait_for_function('!bodyCSV.disabled',timeout=180000)
            assert '失敗 0 点' in p.inner_text('#bodyProgress'),p.inner_text('#bodyProgress')
            assert len(export('#bodyCSV'))==311
            p.keyboard.press('Escape')
            click('#bfBase')
            p.fill('[data-number=bf-active]','0')
            p.press('[data-number=bf-active]','Tab')
            assert p.inner_text('#bfMove').endswith(' 0 mm')
            assert '基準差' in p.inner_text('#bfDiff')
            click('#undo')
            click('#bfCompare')
            assert '細分割' in p.inner_text('#bfConvergence')
            lines=export('#bfElements')
            assert len(lines)-1==int(p.inner_text('#bfReaction').split()[-2])
        p.select_option('#bfPart','Lfemur')
        before=p.inner_text('#bfReaction')
        click('#bfLinked')
        assert before and p.inner_text('#bfReaction') and before!=p.inner_text('#bfReaction')
        click('#bfFine')
        assert '格子' in p.inner_text('#bfStats')
        p.select_option('#bfMetric','move')
        assert '変位量' in p.inner_text('#bfMax')
        fits()
        click('#bfPeak')
        assert '内部標本' in p.inner_text('#bfProbe')
        click('[data-end-tab=ends]')
        assert p.input_value('#endPart')=='Lfemur'
        assert not errors, errors
        print(w,'surface, slice, peak, muscle to bone coupling, refinement OK',flush=True)
        p.close()
    browser.close()
