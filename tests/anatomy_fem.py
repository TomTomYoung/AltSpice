"""CHROMIUM=/path/to/chromium python tests/anatomy_fem.py"""
import csv
import os
from pathlib import Path
from playwright.sync_api import sync_playwright

url = os.getenv('ANATOMY_URL', (Path(__file__).resolve().parents[1] / 'anatomy.html').as_uri())
with sync_playwright() as pw:
    browser = pw.chromium.launch(executable_path=os.getenv('CHROMIUM') or None)
    errors = []
    for w, h in [(1365, 850), (390, 844), (320, 720)]:
        p = browser.new_page(viewport=dict(width=w, height=h), has_touch=w<500, locale='ja-JP')
        p.on('pageerror', lambda err: errors.append(str(err)))
        p.set_default_timeout(45000)
        p.goto(url + ('#fem' if w>500 else ''))
        click = p.tap if w<500 else p.click
        if w<500:
            click('[data-tab=fem]')
        assert '0.166' in p.inner_text('#fe-tilt') and '口蓋側' in p.inner_text('#femDir')
        assert p.evaluate('document.body.scrollWidth<=innerWidth && editor.scrollWidth<=editor.clientWidth')
        click('#toPeak')
        assert p.is_visible('#femDepth') and '横断面' in p.text_content('#labels')
        if w>500:
            pos = p.locator('#labels circle').first.bounding_box()
            p.mouse.click(pos['x']+pos['width']/2, pos['y']+pos['height']/2)
            assert '要素' in p.inner_text('#femProbe')
            p.locator('#femDepth').press('Home')
            p.locator('#femDepth').press('ArrowRight')
            assert '1.0' in p.inner_text('#cutRead')
            for metric in ['tension', 'compression', 'shear', 'vm']:
                p.select_option('#femMetric', metric)
                assert float(p.inner_text('#fe-peak').split()[0])>0
            click('[data-fem-view=inner]')
            click('#femBase')
            def edit(name, value):
                sel = '[data-number=fem-'+name+']'
                p.fill(sel, str(value))
                p.press(sel, 'Tab')
            edit('seat', .07)
            assert '0.354' in p.inner_text('#fe-tilt') and '+0.187' in p.inner_text('#femChange')
            click('#undo')
            assert '0.166' in p.inner_text('#fe-tilt')
            edit('slide', 1)
            assert '0.000' in p.inner_text('#fe-tilt')
        click('#openFEM')
        assert p.locator('#femTable tbody tr').count()==32
        assert p.evaluate('femReport.scrollWidth<=femReport.clientWidth')
        if w>500:
            for button, count in [('#femCSV', 32), ('#tensorCSV', 18054)]:
                with p.expect_download() as dl:
                    click(button)
                with open(dl.value.path(), encoding='utf-8-sig') as file:
                    rows = list(csv.reader(file))
                assert len(rows)==count+1
                assert all(len(row)==len(rows[0]) for row in rows)
                if count==32:
                    assert float(rows[3][1])==0 and float(rows[14][1])>0
        click('#femReport .close')
        click('[data-fem-view=arch]')
        assert '16 点' in p.inner_text('#measure')
        click('[data-fem-tooth="48"]')
        assert '下顎' in p.text_content('#labels')
        if w>500:
            click('[data-fem-view=outer]')
            click('#panel button:text-is("顎を閉じる")')
            p.select_option('#femFine', '1')
            assert '740,784' in p.inner_text('#femStats')
            click('#panel button:text-is("脱力")')
            assert '傾斜なし' in p.inner_text('#femDir')
            click('[data-tab=force]')
            assert '0.00 N' == p.inner_text('#force-total')
        print('FEM width', w, 'passed', flush=True)
        p.close()
    browser.close()
    assert not errors, errors
