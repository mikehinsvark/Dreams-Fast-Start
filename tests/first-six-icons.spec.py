"""Run after implementation: python3 tests/first-six-icons.spec.py [base URL].

Uses the same standalone Python/Chromium setup as resource-gallery.spec.py.
36 page cases = 3 viewport widths x 2 themes x all 6 actual sidebar targets.
All cases exercise prefers-reduced-motion; no server is started by this script.
"""
from pathlib import Path
import json
import re
import sys

from playwright.sync_api import expect, sync_playwright


BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8081/'
OUT = Path('/home/ubuntu/faststart-first-six-qa')
VIEWPORTS = [(1440, 1000), (390, 844), (320, 740)]
PAGES = [
    ('home', 'Home / Overview', 'home-house'),
    ('week1', 'Welcome', 'welcome-handshake'),
    ('week2', 'Week 1', 'week1-tax-calendar'),
    ('week3', 'Week 2', 'week2-funding-bank'),
    ('week4', 'Week 3', 'week3-health-heart'),
    ('week5', 'Week 4', 'week4-ai-robot'),
]
NAVIGATION = [(tab, label) for tab, label, _ in PAGES] + [
    ('calc', 'Resources'), ('prospecting', 'Prospecting'),
    ('marketing', 'Marketing'), ('comp', 'Comp Plan'), ('100000', 'Growth'),
]
# Exact text from the pre-update headers; independent of the optional /tmp baseline.
HEADERS = {
    'week1': (
        'WELCOME TO YOUR FUTURE',
        'Foundation · Systems · Mindset · Fast Start Activation',
        '📧 Subject: Welcome to Dreams — Your Legacy Starts Today',
        'WELCOME',
    ),
    'week2': (
        'BECOME A TAX CREDIT ADVOCATE',
        'R&D Tax Credits · FICA Tip Credits · CPA Partnerships',
        '📧 Subject: Week 1: Become a Tax Credit Advocate',
        'WK1',
    ),
    'week3': (
        'BANK BREEZY — CAPITAL IS THE CONVERSATION OPENER',
        'Business Funding $5K–$500K+ · No Collateral · 24–72 Hour Decisions',
        '📧 Subject: Week 2: Bank Breezy — Capital Is the Conversation Opener',
        'WK2',
    ),
    'week4': (
        'QUANTUM HEALTH EFFICIENCY PLANS',
        'Section 125 · Trumark Health · CRC Benefits — 150+ Carriers · 250K Employee Goal 2026',
        '📧 Subject: Week 3: The Health Benefits Strategy That Saves Employers $600–$900 Per Employee Per Year',
        'WK3',
    ),
    'week5': (
        'SETTING UP YOUR AI AGENT TEAM',
        '4-Agent Architecture · DBR AI Council · Your Digital Mind · 24/7',
        '📧 Subject: Week 4: Deploy Your AI Agent Team — Work Smarter, Scale Faster',
        'WK4',
    ),
}


def normalized(text):
    return ' '.join(text.split())


def assert_navigation_unchanged(page):
    sidebar = page.locator('.fs-side-nav [data-fs-page]').evaluate_all('''buttons =>
        buttons.map(button => {
            const copy = button.cloneNode(true);
            copy.querySelectorAll('.fs-nav-icon,.fs-nav-arrow,.fs-icon-label').forEach(el => el.remove());
            return [button.dataset.fsPage, copy.textContent.replace(/\\s+/g, ' ').trim()];
        })''')
    assert sidebar == [list(item) for item in NAVIGATION], sidebar
    original = page.locator('#mainNav .nb').evaluate_all('''buttons => buttons.map(button => {
        const match = (button.getAttribute('onclick') || '').match(/showTab\\(['"]([^'"]+)['"]/);
        return [match ? match[1] : null, button.textContent.replace(/\\s+/g, ' ').trim()];
    })''')
    expected = [[tab, 'Home' if tab == 'home' else label] for tab, label in NAVIGATION]
    assert original == expected, original


def assert_inside(inner, outer, description):
    assert inner and outer, (description, inner, outer)
    tolerance = 2
    assert inner['x'] >= outer['x'] - tolerance, (description, inner, outer)
    assert inner['y'] >= outer['y'] - tolerance, (description, inner, outer)
    assert inner['x'] + inner['width'] <= outer['x'] + outer['width'] + tolerance, (description, inner, outer)
    assert inner['y'] + inner['height'] <= outer['y'] + outer['height'] + tolerance, (description, inner, outer)


def assert_icon(image, stem, sidebar=False):
    expect(image).to_have_count(1)
    expect(image).to_be_visible()
    image.evaluate('img => img.decode()')
    info = image.evaluate('''img => ({
        path: new URL(img.currentSrc || img.src, document.baseURI).pathname,
        complete: img.complete, natural: [img.naturalWidth, img.naturalHeight],
        fit: getComputedStyle(img).objectFit,
        width: img.getBoundingClientRect().width, height: img.getBoundingClientRect().height,
        opacity: getComputedStyle(img).opacity
    })''')
    suffix = '-nav.webp' if sidebar else '.png'
    size = 96 if sidebar else 512
    assert info['path'].endswith('/assets/dbr-3d/' + stem + suffix), info
    assert info['complete'] and info['natural'] == [size, size], info
    assert info['fit'] == 'contain' and float(info['opacity']) > 0, info
    assert info['width'] > 0 and info['height'] > 0, info
    return info


def assert_reduced_icon(image):
    motion = image.evaluate('''img => {
        const s = getComputedStyle(img);
        return {transform:s.transform, transition:s.transitionDuration,
                animation:s.animationName, duration:s.animationDuration,
                running:img.getAnimations().filter(a => a.playState === 'running').length};
    }''')
    def seconds(value):
        return float(value[:-2]) / 1000 if value.endswith('ms') else float(value[:-1])
    assert all(seconds(v.strip()) <= .001 for v in motion['transition'].split(',')), motion
    assert motion['animation'] == 'none' or all(
        seconds(v.strip()) <= .001 for v in motion['duration'].split(',')), motion
    assert motion['running'] == 0, motion
    assert motion['transform'] in ('none', 'matrix(1, 0, 0, 1, 0, 0)'), motion


def assert_text_fits(text, hero):
    expect(text).to_be_visible()
    assert_inside(text.bounding_box(), hero.bounding_box(), 'header text within hero')
    metrics = text.evaluate('''el => {
        const r = el.getBoundingClientRect();
        const range = document.createRange(); range.selectNodeContents(el);
        const rects = Array.from(range.getClientRects()).filter(b => b.width && b.height);
        return {client:el.clientWidth, scroll:el.scrollWidth, left:r.left, right:r.right,
            viewport:innerWidth, clipped:rects.some(b => b.left < r.left - 2 || b.right > r.right + 2)};
    }''')
    assert metrics['scroll'] <= metrics['client'] + 1, metrics
    assert metrics['left'] >= -1 and metrics['right'] <= metrics['viewport'] + 1, metrics
    assert not metrics['clipped'], metrics


def assert_hidden_badge_text(hero, expected):
    labels = hero.locator('.fs-color-badge .fs-icon-label')
    assert labels.count() > 0, 'Original badge text must remain in .fs-icon-label'
    assert re.sub(r'\s+', '', ''.join(labels.all_text_contents())) == expected
    for label in labels.all():
        info = label.evaluate('''el => {
            const s = getComputedStyle(el), r = el.getBoundingClientRect();
            return {display:s.display, visibility:s.visibility, position:s.position,
                clip:s.clip, clipPath:s.clipPath, width:r.width, height:r.height,
                hidden:el.hidden, ariaHidden:!!el.closest('[aria-hidden="true"]')};
        }''')
        assert info['display'] != 'none' and info['visibility'] == 'visible', info
        assert not info['hidden'] and not info['ariaHidden'], info
        assert info['position'] in ('absolute', 'fixed'), info
        assert info['width'] <= 1 and info['height'] <= 1, info
        assert info['clip'] != 'auto' or info['clipPath'] != 'none', info


def assert_no_horizontal_overflow(page, width):
    metrics = page.evaluate('''() => ({viewport:innerWidth,
        root:document.documentElement.scrollWidth, body:document.body.scrollWidth})''')
    assert metrics['viewport'] == width, metrics
    assert metrics['root'] <= width + 1 and metrics['body'] <= width + 1, metrics


def run():
    OUT.mkdir(parents=True, exist_ok=True)
    results, page_errors, console_errors, screenshots = [], [], [], []
    current = {'case': 'startup'}
    failure = None
    try:
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(
                executable_path='/usr/bin/chromium', headless=True,
                args=['--no-sandbox', '--disable-dev-shm-usage'])
            try:
                for width, height in VIEWPORTS:
                    for theme in ('dark', 'light'):
                        current['case'] = f'{width}/{theme}/initial-load'
                        context = browser.new_context(
                            viewport={'width': width, 'height': height}, device_scale_factor=1,
                            color_scheme=theme, reduced_motion='reduce')
                        context.add_init_script(
                            f"localStorage.setItem('dbr-faststart-theme', {json.dumps(theme)});")
                        page = context.new_page()
                        page.set_default_timeout(15000)
                        page.on('pageerror', lambda error: page_errors.append(
                            {'case': current['case'], 'message': str(error)}))
                        def on_console(message):
                            # Browser resource/network diagnostics are not JavaScript exceptions.
                            if message.type == 'error' and not message.text.startswith('Failed to load resource:'):
                                console_errors.append({'case': current['case'], 'message': message.text})
                        page.on('console', on_console)
                        try:
                            page.goto(BASE, wait_until='domcontentloaded', timeout=45000)
                            page.wait_for_function("typeof showTab === 'function' && !!document.querySelector('.fs-side-nav')")
                            page.evaluate('(theme) => document.documentElement.dataset.theme = theme', theme)
                            page.evaluate('''() => Promise.race([
                                document.fonts.ready, new Promise(resolve => setTimeout(resolve, 3000))])''')
                            assert page.evaluate('document.documentElement.dataset.theme') == theme
                            assert page.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")
                            assert_navigation_unchanged(page)
                            for tab, label, stem in PAGES:
                                current['case'] = f'{width}/{theme}/{tab} ({label})'
                                mobile = width < 1000
                                menu = page.locator('[data-open-menu]')
                                if mobile:
                                    menu.click()
                                    expect(menu).to_have_attribute('aria-expanded', 'true')
                                    expect(page.locator('html')).to_have_class(re.compile(r'\bfs-menu-visible\b'))
                                    expect(page.locator('.fs-sidebar')).not_to_have_attribute('aria-hidden', 'true')
                                button = page.locator(f'.fs-side-nav [data-fs-page="{tab}"]')
                                expect(button).to_have_count(1)
                                expect(button).to_be_visible()
                                nav_image = button.locator('.fs-nav-icon img')
                                nav_info = assert_icon(nav_image, stem, sidebar=True)
                                assert_inside(nav_image.bounding_box(), button.bounding_box(), 'sidebar icon within target')
                                button.hover()
                                assert_reduced_icon(nav_image)
                                # Deliberately exercise real hit targets, never evaluate(el.click()).
                                button.click()
                                panel = page.locator(f'#tab-{tab}')
                                expect(panel).to_be_visible()
                                expect(panel).to_have_class(re.compile(r'\bactive\b'))
                                expect(page.locator('.tab-panel.active')).to_have_count(1)
                                expect(button).to_have_class(re.compile(r'\bis-active\b'))
                                expect(button).to_have_attribute('aria-current', 'page')
                                expect(page.locator('.fs-side-nav [aria-current="page"]')).to_have_count(1)
                                expect(page.locator('.fs-side-nav .is-active')).to_have_count(1)
                                original = page.locator('#mainNav .nb.active')
                                expect(original).to_have_count(1)
                                assert re.search(r"showTab\(['\"]" + re.escape(tab) + r"['\"]", original.get_attribute('onclick'))
                                if mobile:
                                    expect(menu).to_have_attribute('aria-expanded', 'false')
                                    expect(page.locator('html')).not_to_have_class(re.compile(r'\bfs-menu-visible\b'))
                                    expect(page.locator('.fs-sidebar')).to_have_attribute('aria-hidden', 'true')
                                    assert page.locator('.fs-sidebar').evaluate('el => el.inert')
                                header_info = None
                                if tab == 'home':
                                    hero = panel.locator('#globe-hero')
                                    expect(hero).to_be_visible()
                                    expect(hero.locator('#globe-canvas')).to_be_visible()
                                    canvas = hero.locator('#globe-canvas').evaluate('el => [el.width, el.height]')
                                    assert all(dimension > 0 for dimension in canvas), canvas
                                    expect(panel.locator('.fs-color-hero,.fs-color-badge,.fs-color-icon')).to_have_count(0)
                                    assert normalized(hero.locator('#globe-h1').text_content()) == 'Your 5-WeekFast Start.'
                                else:
                                    # Inspect the original first overview header, not a newly added replacement elsewhere.
                                    hero = panel.locator('.wh').first
                                    expect(hero).to_have_class(re.compile(r'\bfs-color-hero\b'))
                                    hero.scroll_into_view_if_needed()
                                    expect(hero).to_be_visible()
                                    header_image = hero.locator('.fs-color-badge img.fs-color-icon')
                                    header_info = assert_icon(header_image, stem)
                                    assert_inside(header_image.bounding_box(), hero.bounding_box(), 'header icon within hero')
                                    heading, subtitle, subject, badge = HEADERS[tab]
                                    for selector, expected in [('h2', heading), ('.wsub', subtitle), ('.subj', subject)]:
                                        text = hero.locator(selector)
                                        expect(text).to_have_count(1)
                                        assert normalized(text.text_content()) == expected, (tab, selector, text.text_content())
                                        assert_text_fits(text, hero)
                                    assert_hidden_badge_text(hero, badge)
                                    hero.hover()
                                    assert_reduced_icon(header_image)
                                assert_no_horizontal_overflow(page, width)
                                assert_navigation_unchanged(page)
                                assert not page_errors and not console_errors, (page_errors, console_errors)
                                if width in (1440, 390) and tab in ('week1', 'week5'):
                                    name = 'welcome' if tab == 'week1' else 'week4-ai'
                                    path = OUT / f'{name}-{width}-{theme}.png'
                                    hero.scroll_into_view_if_needed()
                                    page.mouse.move(width - 1, height - 1)
                                    page.screenshot(path=str(path), animations='disabled')
                                    screenshots.append(str(path))
                                results.append({'viewport': [width, height], 'theme': theme,
                                    'tab': tab, 'displayName': label, 'sidebarIcon': nav_info,
                                    'headerIcon': header_info, 'mobileMenuClosed': mobile,
                                    'reducedMotion': True, 'navigationPreserved': True,
                                    'horizontalOverflow': False})
                                print(f"PASS {current['case']}", flush=True)
                        finally:
                            context.close()
                assert len(results) == 36, len(results)
                assert len(screenshots) == 8, screenshots
                assert not page_errors and not console_errors, (page_errors, console_errors)
            finally:
                browser.close()
    except Exception as error:
        failure = {'case': current['case'], 'type': type(error).__name__, 'message': str(error)}
        raise
    finally:
        report = {'cases': len(results), 'expectedCases': 36, 'results': results,
            'pageErrors': page_errors, 'consoleErrors': console_errors,
            'screenshots': screenshots, 'failure': failure}
        (OUT / 'report.json').write_text(json.dumps(report, indent=2) + '\n')
        print(json.dumps({'cases': len(results), 'pageErrors': page_errors,
            'consoleErrors': console_errors, 'failure': failure, 'report': str(OUT / 'report.json')}), flush=True)


if __name__ == '__main__':
    run()
