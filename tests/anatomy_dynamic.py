"""Worker replay, old mode switching, CSV contents and mobile layout."""
import csv
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

url = os.getenv('ANATOMY_URL', (Path(__file__).resolve().parents[1] / 'anatomy.html').as_uri())
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
    for width in (1365, 390, 320):
        page = browser.new_page(viewport={'width':width,'height':930},has_touch=width<500)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.set_default_timeout(210000)
        page.goto(url+'#alchan-bag-dynamic'+('-straight' if width==390 else ''))

        def press(name):
            page.get_by_role('button',name=name,exact=True).first.click()

        def result():
            page.wait_for_selector('#bagPlay')
            return page.inner_text('#length')

        watts = result()
        print(width,watts,flush=True)
        assert abs(float(watts.split()[0])-(978 if width==390 else 1321))<3
        assert '117節点' in page.inner_text('.solidPanel')
        assert page.evaluate('document.body.scrollWidth<=innerWidth && editor.scrollWidth<=editor.clientWidth')
        page.get_by_label('104筋の検索').fill('右上腕筋')
        page.locator('.bagRow button').first.click()
        assert '右 上腕筋' in page.inner_text('.solidPanel')
        press('最大圧迫')
        canvas = page.locator('#solidSection')
        before = canvas.screenshot()
        press('筋膜')
        assert canvas.screenshot()!=before
        press('復帰')
        assert canvas.screenshot()!=before
        press('構え')
        page.click('#bagPlay')
        page.wait_for_timeout(500)
        page.click('#bagPlay')
        if width==1365:
            with page.expect_download() as dl:
                press('選択筋の節点 CSV')
            with open(dl.value.path(),encoding='utf-8-sig') as f:
                rows=list(csv.reader(f))[1:]
                assert len(rows)%117==0 and len(rows)>117*650
                assert sum(int(row[3]) for row in rows)==14*(len(rows)//117)
                assert any(float(row[7]) for row in rows if int(row[2])>=63)
            with page.expect_download() as dl:
                press('動的 FEM CSV')
            with open(dl.value.path(),encoding='utf-8-sig') as f:
                inertia=list(csv.reader(f))[1:]
                assert len(inertia)==len(rows)//117*104
                assert max(float(row[2]) for row in inertia)>0
            press('全節点 FEM')
            assert result()=='1290 W'
            press('動的 FEM')
            assert result()==watts
        assert not errors,errors
        print('PASS',width,flush=True)
        page.close()
    browser.close()
