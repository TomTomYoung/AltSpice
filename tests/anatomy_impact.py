"""Verify the worker, selected timing, effects, exports, edits and navigation."""
import csv
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

url = os.getenv('ANATOMY_URL', (Path(__file__).resolve().parents[1] / 'anatomy.html').as_uri())
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
    for width in (1365, 390, 320):
        page = browser.new_page(viewport={'width':width,'height':880},has_touch=width < 500)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url+'#alchan-bag')
        page.wait_for_selector('#bagPlay')
        def press(name):
            page.get_by_role('button', name=name, exact=True).first.click()
        def value():
            page.wait_for_selector('#bagPlay')
            return float(page.inner_text('#length').split()[0])
        power = value()
        assert power > 0 and page.locator('.bagRow').count() == 104
        # The initial still interval must not count as eccentric motion.
        press('構え')
        start = page.inner_text('.bagClock').split()[0]
        assert '保持時の活動' in page.inner_text('.bagDetail')
        assert page.evaluate('document.body.scrollWidth<=innerWidth && editor.scrollWidth<=editor.clientWidth')
        press('初接触')
        assert float(page.inner_text('.bagClock').split()[0]) == 0
        first = page.locator('#model').screenshot()
        press('最大力')
        assert float(page.inner_text('.bagClock').split()[0]) > 0
        assert page.inner_text('#width') in page.inner_text('.bagNow')
        press('応力・へこみ')
        press('接触部を拡大')
        assert first != page.locator('#model').screenshot()
        assert all(float(a)>0 for a in page.locator('[data-scale]').all_text_contents())
        page.get_by_label('104筋の検索').fill('右上腕三頭筋')
        assert page.locator('.bagRow').count()==3
        page.locator('.bagRow button').first.click()
        page.get_by_label('104筋の検索').fill('')
        assert '最大張力' in page.inner_text('.bagDetail')
        press('構え')
        before_play=float(page.input_value('#bagSeek'))
        page.click('#bagPlay')
        page.wait_for_timeout(470)
        page.click('#bagPlay')
        assert float(page.input_value('#bagSeek'))>before_play
        if width == 1365:
            with page.expect_download() as dl:
                press('時系列 CSV')
            with open(dl.value.path(), encoding='utf-8-sig') as f:
                rows=list(csv.reader(f))
            assert len(rows)>1000 and all(len(row)==582 for row in rows)
            assert all(all(x!='' for x in row) for row in rows[1:])
            assert round(max(float(row[2]) for row in rows[1:]))==power
            with page.expect_download() as summary:
                press('104筋一覧 CSV')
            with open(summary.value.path(), encoding='utf-8-sig') as f:
                rows=list(csv.reader(f))
            assert len(rows)==105 and len(set(row[0] for row in rows))==105
            assert len(rows[0])==16
            with page.expect_download() as arms:
                press('腕長 CSV')
            with open(arms.value.path(), encoding='utf-8-sig') as f:
                arms=list(csv.reader(f))
            assert len(arms[0])>104 and len(arms)>1000
            assert all(len(r)==len(arms[0]) for r in arms)
            press('復帰')
            assert '構えに復帰' in page.inner_text('.musclePhase')
            assert page.locator('.leverField').count()>=1
            page.click('#bagMore')
            assert value()>=power
            page.locator('.bagSetting input').first.fill('115')
            assert value()!=power
            page.click('#undo')
            assert value()>=power
            press('体型を編集')
            page.click('#startImpact')
            assert value()>=power
        press('ストレート')
        assert value()>0
        assert page.locator('.bagRow').count()==104
        assert float(page.inner_text('.spatialReadout').split()[1])<=10
        assert page.locator('.footSide').count()==2
        press('自由打ち')
        assert value()>=power
        page.click('[data-tab=physique]')
        assert not page.locator('#impactSide').count()
        assert not errors,errors
        print(width,power,'W',flush=True)
        page.close()
    browser.close()
