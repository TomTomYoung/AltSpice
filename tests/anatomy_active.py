"""Exercise both models in the worker, the mesh, time jumps and the FEM export."""
import csv
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

url = os.getenv('ANATOMY_URL', (Path(__file__).resolve().parents[1] / 'anatomy.html').as_uri())
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
    for width in (1365, 390, 320):
        page = browser.new_page(viewport={'width': width, 'height': 910}, has_touch=width < 500)
        page.set_default_timeout(90000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url+'#alchan-bag-fem'+('-straight' if width==390 else ''))
        def press(name):
            page.get_by_role('button', name=name, exact=True).first.click()
        def result():
            page.wait_for_selector('#bagPlay')
            return page.inner_text('#length')
        power = result()
        assert power == ('919 W' if width==390 else '1266 W')
        assert page.evaluate('document.body.scrollWidth<=innerWidth && editor.scrollWidth<=editor.clientWidth')
        page.get_by_label('104筋の検索').fill('右上腕筋')
        page.locator('.bagRow button').first.click()
        assert '右 上腕筋' in page.inner_text('.solidPanel')
        press('最大筋膜力')
        canvas = page.locator('#solidSection')
        first = canvas.screenshot()
        assert '筋膜力 0.00' not in page.inner_text('.solidPanel')
        press('起始ピーク')
        press('復帰')
        assert canvas.screenshot()!=first
        press('構え')
        page.click('#bagPlay')
        page.wait_for_timeout(420)
        page.click('#bagPlay')
        assert float(page.input_value('#bagSeek')) > -160
        if width==1365:
            with page.expect_download() as dl:
                press('104筋 FEM 時系列 CSV')
            with open(dl.value.path(), encoding='utf-8-sig') as f:
                rows=csv.reader(f)
                assert len(next(rows))==1249
                assert sum(len(row)==1249 for row in rows)>2000
            press('筋腱モデル')
            assert result()=='1319 W' and not page.locator('.solidPanel').count()
            press('非線形 3D 筋 FEM')
            assert result()==power and page.locator('.solidPanel').count()==1
        assert not errors,errors
        print('PASS',width,power,flush=True)
        page.close()
    browser.close()
