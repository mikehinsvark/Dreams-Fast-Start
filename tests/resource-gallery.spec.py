"""Run against a local static server: python3 tests/resource-gallery.spec.py [base URL]."""
from pathlib import Path
import json
import re
import sys
from playwright.sync_api import sync_playwright

BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8081/'
OUT = Path('/home/ubuntu/faststart-gallery-qa')
OUT.mkdir(exist_ok=True)
results, errors = [], []


def contrast(fg, bg):
    def luminance(css):
        rgb = [float(x) / 255 for x in re.findall(r'[\d.]+', css)[:3]]
        rgb = [x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in rgb]
        return sum(x * w for x, w in zip(rgb, [.2126, .7152, .0722]))
    a, b = sorted([luminance(fg), luminance(bg)])
    return (b + .05) / (a + .05)


with sync_playwright() as p:
    browser = p.chromium.launch(executable_path='/usr/bin/chromium', headless=True,
                               args=['--no-sandbox', '--disable-dev-shm-usage'])
    page = browser.new_page(viewport={'width': 1440, 'height': 1000}, device_scale_factor=1)
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.goto(BASE + '#resources', wait_until='networkidle')
    page.wait_for_function("typeof fsResourceOpen === 'function'")
    for width, height in [(1440, 1000), (1024, 768), (390, 844), (320, 640), (844, 390)]:
        page.set_viewport_size({'width': width, 'height': height})
        for theme in ['dark', 'light']:
            page.evaluate('(theme) => document.documentElement.dataset.theme = theme', theme)
            page.locator('#mainNav .nb').filter(has_text=re.compile('^RESOURCES$', re.I)).evaluate('(el) => el.click()')
            page.wait_for_timeout(120)
            previews = page.locator('.fs-resource-preview')
            assert previews.count() == 5
            for preview in previews.all():
                preview.scroll_into_view_if_needed()
                preview.locator('img').evaluate("img => img.decode()")
                info = preview.locator('img').evaluate('''img => ({height:img.clientHeight, width:img.clientWidth,
                    fit:getComputedStyle(img).objectFit, loaded:img.complete && img.naturalWidth>0})''')
                assert info['height'] <= 281 and info['fit'] == 'contain' and info['loaded'], info
            assert page.evaluate('document.documentElement.scrollWidth') <= width + 1
            previews.first.scroll_into_view_if_needed()
            page.screenshot(path=str(OUT / f'resources-{width}-{theme}.png'))
            previews.nth(2).click()
            page.wait_for_selector('#gp-lightbox.active')
            assert page.locator('#gp-lb-counter').inner_text() == '3 of 5'
            assert page.locator('#gp-lb-back-label').inner_text() == 'Back to Resources'
            assert page.locator('#gp-lb-image').get_attribute('src') == 'resources-claude-ai-guide.png'
            assert all(img.get_attribute('src').endswith('.webp') for img in page.locator('#gp-lb-thumbnails img').all())
            page.locator('.gp-lb-next').click()
            assert page.locator('#gp-lb-title').inner_text() == 'AI Agent Command Center'
            page.locator('.fs-viewer-back').click()
            assert previews.nth(2).evaluate('(el) => el === document.activeElement')

            page.locator('#mainNav .nb').filter(has_text=re.compile('^GROWTH$', re.I)).evaluate('(el) => el.click()')
            page.wait_for_timeout(600)
            trigger = page.locator('.gp-thumb').nth(2)
            trigger.scroll_into_view_if_needed()
            page.wait_for_timeout(150)
            saved_scroll = page.evaluate('scrollY')
            trigger.click()
            page.locator('#gp-lb-image').evaluate('img => img.decode()')
            assert page.locator('#gp-lb-counter').inner_text() == '4 of 9'
            assert page.locator('#gp-lb-thumbnails button').count() == 9
            for selector in ['.fs-viewer-back', '.gp-lb-close', '.gp-lb-prev', '.gp-lb-next', '.fs-viewer-zoom']:
                control = page.locator('#gp-lightbox ' + selector)
                box = control.bounding_box()
                assert box and box['x'] >= 0 and box['y'] >= 0 and box['x'] + box['width'] <= width + 1 and box['y'] + box['height'] <= height + 1, (selector, box, width, height)
                assert box['height'] >= 43, (selector, box)
                palette = control.evaluate('el => ({fg:getComputedStyle(el).color,bg:getComputedStyle(el).backgroundColor})')
                assert contrast(palette['fg'], palette['bg']) >= 4.5, (selector, palette)
                assert control.evaluate('el => {const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))}'), selector
            assert page.locator('.dreams-explainer-fab').evaluate("el => getComputedStyle(el).visibility") == 'hidden'
            page.locator('.gp-lb-next').click()
            assert page.locator('#gp-lb-counter').inner_text() == '5 of 9'
            page.keyboard.press('ArrowLeft')
            assert page.locator('#gp-lb-counter').inner_text() == '4 of 9'
            for i in range(9):
                page.locator('#gp-lb-thumbnails button').nth(i).click()
                page.locator('#gp-lb-image').evaluate('img => img.decode()')
                assert page.locator('#gp-lb-counter').inner_text() == f'{i + 1} of 9'
                assert page.locator('#gp-lb-thumbnails button[aria-current="true"]').count() == 1
                image_box = page.locator('#gp-lb-image').bounding_box()
                stage_box = page.locator('#gp-lb-stage').bounding_box()
                assert image_box['y'] >= stage_box['y'] - 1 and image_box['y'] + image_box['height'] <= stage_box['y'] + stage_box['height'] + 1, (image_box, stage_box)
                assert image_box['x'] >= 0 and image_box['x'] + image_box['width'] <= width + 1
            page.locator('.gp-lb-next').click()
            assert page.locator('#gp-lb-counter').inner_text() == '1 of 9'
            page.locator('.gp-lb-prev').click()
            assert page.locator('#gp-lb-counter').inner_text() == '9 of 9'
            page.locator('.fs-viewer-zoom').click()
            assert page.locator('#gp-lightbox').evaluate("el => el.classList.contains('is-zoomed')")
            assert page.locator('#gp-lb-stage').evaluate('el => el.scrollHeight > el.clientHeight')
            page.locator('#gp-lb-stage').evaluate('el => {el.scrollTop=300;el.scrollLeft=100}')
            assert page.locator('.fs-viewer-back').is_visible()
            page.locator('.fs-viewer-zoom').click()
            assert page.locator('#gp-lb-stage').evaluate('el => el.scrollTop') == 0
            page.locator('.fs-viewer-back').focus()
            page.keyboard.press('Shift+Tab')
            assert page.locator('#gp-lightbox').evaluate('el => el.contains(document.activeElement)')
            page.keyboard.press('Tab')
            assert page.locator('.fs-viewer-back').evaluate('el => el === document.activeElement')
            page.screenshot(path=str(OUT / f'growth-viewer-{width}-{theme}.png'))
            page.keyboard.press('Escape')
            assert not page.locator('#gp-lightbox').is_visible()
            assert abs(page.evaluate('scrollY') - saved_scroll) < 2, {'viewport':[width,height], 'theme':theme, 'before':saved_scroll, 'after':page.evaluate('scrollY')}
            assert trigger.evaluate('el => el === document.activeElement')
            assert page.evaluate("document.body.style.overflow") == ''
            assert page.evaluate("document.querySelector('.tab-panel.active').id") == 'tab-100000'
            trigger.click()
            page.locator('.gp-lb-close').click()
            assert not page.locator('#gp-lightbox').is_visible()
            trigger.click()
            page.locator('#gp-lb-stage').click(position={'x': 2, 'y': 2})
            assert not page.locator('#gp-lightbox').is_visible()
            results.append({'viewport':[width,height], 'theme':theme, 'resourcePreviews':5, 'growthImages':9, 'controlsVisible':True, 'contrast':'WCAG AA', 'scrollAndFocusRestored':True})
    # Persisted light-mode must remain legible after a real page reload.
    page.evaluate("localStorage.setItem('dbr-faststart-theme','light')")
    page.goto(BASE + '#growth-plan', wait_until='networkidle')
    assert page.evaluate('document.documentElement.dataset.theme') == 'light'
    page.locator('.gp-cover-expand').click()
    assert page.locator('#gp-lb-counter').inner_text() == '1 of 9'
    page.locator('.gp-lb-close').click()
    assert page.locator('.gp-cover-expand').evaluate('el => el === document.activeElement')
    browser.close()
report = {'cases':len(results), 'results':results, 'pageErrors':errors}
(OUT / 'report.json').write_text(json.dumps(report, indent=2))
assert not errors, errors
print(json.dumps({'cases':len(results), 'pageErrors':errors, 'report':str(OUT/'report.json')}))
