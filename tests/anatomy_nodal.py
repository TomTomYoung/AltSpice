"""Full-order worker, both motions, membrane and nodal export, previous modes."""
import csv
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

url = os.getenv('ANATOMY_URL', (Path(__file__).resolve().parents[1] / 'anatomy.html').as_uri())
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
    for width in (1365, 390, 320):
        page = browser.new_page(viewport={'width': width, 'height': 910}, has_touch=width < 500)
        page.set_default_timeout(180000)
        errors = []
        page.on('pageerror', lambda e: errors.append(str(e)))
        page.goto(url+'#alchan-bag-nodal'+('-straight' if width == 390 else ''))

        def press(name):
            page.get_by_role('button', name=name, exact=True).first.click()

        def result():
            page.wait_for_selector('#bagPlay')
            return page.inner_text('#length')

        power = result()
        assert power == ('947 W' if width == 390 else '1290 W')
        page.get_by_text('関節の粘性損失', exact=False).first.click()
        assert page.evaluate('document.body.scrollWidth<=innerWidth && editor.scrollWidth<=editor.clientWidth')
        page.get_by_label('104筋の検索').fill('右上腕筋')
        page.locator('.bagRow button').first.click()
        assert '右 上腕筋' in page.inner_text('.solidPanel')
        press('最大圧迫')
        canvas = page.locator('#solidSection')
        start = canvas.screenshot()
        press('筋膜')
        assert canvas.screenshot() != start
        press('復帰')
        press('基質・腱')
        assert canvas.screenshot() != start
        if width == 1365:
            with page.expect_download() as dl:
                press('選択筋の節点 CSV')
            with open(dl.value.path(), encoding='utf-8-sig') as f:
                rows = list(csv.reader(f))[1:]
                assert len(rows)%63 == 0 and len(rows)>63*400
                assert sum(int(row[3]) for row in rows) == 14*(len(rows)//63)
                assert any(float(row[7]) for row in rows if row[3]=='0')
            press('非線形 3D 筋 FEM')
            assert result() == '1266 W'
            assert not page.get_by_text('選択筋の節点 CSV').count()
            press('筋腱モデル')
            assert result() == '1319 W' and not page.locator('.solidPanel').count()
        assert not errors, errors
        print('PASS',width,power,flush=True)
        page.close()
    browser.close()
