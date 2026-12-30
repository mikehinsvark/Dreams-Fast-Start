"""Run: python3 tests/home-growth-icons.spec.py [base URL] (default :8081).

Requires playwright and beautifulsoup4; starts no server. Six reduced-motion
contexts exercise 150 real targets, plus 12 fresh-document Growth deep links.
Source is fetched/snapshotted once, never serialized from the browser per case.
The checked-in fixture replaces any runtime dependency on the /tmp baseline.
Screenshots (8) and report.json are written only when this script is run.
"""
from pathlib import Path
from urllib.parse import urldefrag, urljoin
from urllib.request import urlopen
import hashlib
import json
import re
import sys

from bs4 import BeautifulSoup
from playwright.sync_api import expect, sync_playwright
from week4_legacy_normalization import normalize_week4_for_legacy
from sales_handouts_normalization import normalize_training_library_for_legacy

BASE = urldefrag(sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8081/')[0]
FIXTURE = Path(__file__).parent / 'fixtures/home-growth-icons-baseline.json'
OUT = Path('/home/ubuntu/home-growth-icons-qa')
KEYS = 'aigenies claudecode dreamscloud database partner engager salesconnector aiassistant socialmedia craigslist'.split()
STEMS = 'welcome-handshake week1-tax-calendar week2-funding-bank week3-health-heart week4-ai-robot prospecting-target marketing-rocket compensation-growth resources-books'.split()
TILES = '#globe-bottom-nav .gbn'
CARDS = '#tab-home .card[onclick*="showTab"]'
GROWTH = '#tab-100000'
ACTIVE = re.compile(r'\bactive\b')
MAP = re.compile(r'(const\s+SUB_HASH_MAP\s*=\s*\{)(.*?)(\n\s*\};)', re.S)
ENTRY = re.compile(r"['\"]([^'\"]+)['\"]\s*:\s*\{\s*prefix\s*:\s*['\"]([^'\"]+)['\"]\s*,\s*subId\s*:\s*['\"]([^'\"]+)['\"]\s*\}")


def norm(value):
    return ' '.join((value or '').split())


def digest(value):
    return hashlib.sha256(value.encode() if isinstance(value, str) else value).hexdigest()


def snapshot(markup, allow_growth=False):
    """Preserve source copy/structure while permitting only the ten routing literals."""
    soup = BeautifulSoup(normalize_training_library_for_legacy(normalize_week4_for_legacy(markup)), 'html.parser')
    # Additive destination cards have dedicated layout/link/preservation tests.
    # Continue comparing every original lesson, link and handler to the fixture.
    for card in soup.select('.fs-featured-destination'):
        card.decompose()
    scripts, routes = [], []
    for script in soup.select('script'):
        code = script.get_text()
        match = MAP.search(code)
        if match:
            entries = [list(x) for x in ENTRY.findall(match[2])]
            remainder = ENTRY.sub('', re.sub(r'//[^\n]*', '', match[2]))
            assert not re.sub(r'[\s,]', '', remainder), 'Unexpected SUB_HASH_MAP code'
            growth = [x for x in entries if x[0].startswith('100000-')]
            if allow_growth:
                assert sorted(growth) == sorted([['100000-' + k, 'gp', k] for k in KEYS]), growth
            else:
                assert not growth, 'The fixture must come from the pre-update source'
            routes = [x for x in entries if x not in growth]
            code = code[:match.start(2)] + '<UNCHANGED_ROUTES>' + code[match.end(2):]
        scripts.append([script.attrs, digest(re.sub(r'\s+', '', code))])
    attributes = lambda tag: dict(sorted(tag.attrs.items()))
    result = {
        'headings': [[x.name, norm(x.get_text(' ', strip=True))] for x in soup.select('h1,h2,h3,h4,h5,h6,.ct,.sbn,.sbs,.sec-title,.sec-tag')],
        'links': [[attributes(x), norm(x.get_text(' ', strip=True))] for x in soup.select('a[href]')],
        'handlers': [[x.name, x.get('id'), {k: v for k, v in x.attrs.items() if k.startswith('on')}] for x in soup.find_all() if any(k.startswith('on') for k in x.attrs)],
        'ids': [x['id'] for x in soup.select('[id]')],
        'inputs': [[x.name, attributes(x), norm(x.get_text(' ', strip=True))] for x in soup.select('input,select,textarea,option')],
        'scripts': scripts, 'routes': routes,
        'footers': [digest(str(x)) for x in soup.select('footer')],
        'globe': digest(str(soup.select_one('#globe-hero'))),
    }
    for x in soup.select('script,style'):
        x.decompose()
    result['text'] = digest(norm(soup.get_text(' ', strip=True)))
    return result


def fetch(path=''):
    with urlopen(urljoin(BASE, path), timeout=45) as response:
        return response.read()


def fit(element, outer=None):
    expect(element).to_be_visible()
    info = element.evaluate('''el => {
        const r=el.getBoundingClientRect();
        const range=document.createRange();range.selectNodeContents(el);
        return {left:r.left,right:r.right,width:r.width,height:r.height,client:el.clientWidth,
            scroll:el.scrollWidth,viewport:innerWidth,
            clipped:[...range.getClientRects()].some(b=>b.width && (b.left<r.left-2 || b.right>r.right+2))};
    }''')
    assert info['width'] > 0 and info['height'] > 0, info
    assert info['left'] >= -2 and info['right'] <= info['viewport'] + 2, info
    assert info['scroll'] <= info['client'] + 2 and not info['clipped'], info
    if outer is not None:
        # Read both rectangles in the same frame: showTab's existing smooth
        # scroll may otherwise move the viewport between two protocol calls.
        boxes = element.evaluate('(el, outer) => ({a:el.getBoundingClientRect().toJSON(), b:outer.getBoundingClientRect().toJSON()})', outer.element_handle())
        a, b = boxes['a'], boxes['b']
        assert a and b and a['x'] >= b['x']-2 and a['y'] >= b['y']-2, (a, b)
        assert a['x']+a['width'] <= b['x']+b['width']+2 and a['y']+a['height'] <= b['y']+b['height']+2, (a, b)


def icon(image, stem, group, small=True):
    expect(image).to_have_count(1)
    image.scroll_into_view_if_needed()
    image.evaluate('img => img.decode()')
    suffix, size = ('-nav.webp', 96) if small else ('.png', 512)
    expect(image).to_have_attribute('src', re.compile(r'(?:^|/)assets/' + group + '/' + re.escape(stem + suffix) + r'$'))
    info = image.evaluate('''img => {const s=getComputedStyle(img);return {
        complete:img.complete,natural:[img.naturalWidth,img.naturalHeight],fit:s.objectFit,
        opacity:s.opacity,alt:img.alt,transform:s.transform,animation:s.animationName,duration:s.animationDuration,
        transition:s.transitionDuration,running:img.getAnimations().filter(a=>a.playState==='running').length};}''')
    assert info['complete'] and info['natural'] == [size, size] and info['fit'] == 'contain', info
    assert float(info['opacity']) > 0 and info['alt'] == '' and not info['running'], info
    assert info['transform'] in ('none', 'matrix(1, 0, 0, 1, 0, 0)'), info
    seconds = lambda v: float(v[:-2])/1000 if v.endswith('ms') else float(v[:-1])
    assert all(seconds(v.strip()) <= .001 for v in info['transition'].split(',')), info
    assert info['animation'] == 'none' or all(seconds(v.strip()) <= .001 for v in info['duration'].split(',')), info
    fit(image)


def no_overflow(page):
    metrics = page.evaluate('({width:innerWidth,root:document.documentElement.scrollWidth,body:document.body.scrollWidth})')
    assert max(metrics['root'], metrics['body']) <= metrics['width'] + 2, metrics


def tab_selected(page, tab):
    expect(page.locator('.tab-panel.active')).to_have_count(1)
    expect(page.locator('#tab-' + tab)).to_be_visible()
    expect(page.locator('#tab-' + tab)).to_have_class(ACTIVE)
    expect(page.locator(f'.fs-side-nav [data-fs-page="{tab}"]')).to_have_attribute('aria-current', 'page')


def sidebar(page, tab, width):
    if width < 1000:
        page.locator('[data-open-menu]').click()
        expect(page.locator('[data-open-menu]')).to_have_attribute('aria-expanded', 'true')
    page.locator(f'.fs-side-nav [data-fs-page="{tab}"]').click()
    tab_selected(page, tab)
    if width < 1000:
        expect(page.locator('[data-open-menu]')).to_have_attribute('aria-expanded', 'false')
        expect(page.locator('html')).not_to_have_class(re.compile(r'\bfs-menu-visible\b'))
        expect(page.locator('.fs-sidebar')).to_have_attribute('aria-hidden', 'true')
        assert page.locator('.fs-sidebar').evaluate('el => el.inert')


def growth_selected(page, key, baseline):
    tab_selected(page, '100000')
    expect(page.locator(GROWTH + ' .sub-panel.active')).to_have_count(1)
    panel = page.locator('#gp-' + key)
    expect(panel).to_be_visible()
    expect(panel).to_have_class(ACTIVE)
    hero = panel.locator('.wh').first
    expect(hero).to_have_class(re.compile(r'\bfs-growth-hero\b'))
    expect(hero).to_have_class(re.compile(r'\bfs-color-hero\b'))
    hero.scroll_into_view_if_needed()
    hero.hover()
    icon(hero.locator('.fs-color-badge img.fs-color-icon'), key, 'dbr-growth', small=False)
    fit(hero.locator('img.fs-color-icon'), hero)
    for selector, text in baseline['growth'][key]['heading'].items():
        node = hero.locator(selector)
        assert norm(node.text_content()) == text, (key, selector, node.text_content(), text)
        fit(node, hero)
    fit(hero)
    no_overflow(page)
    return hero


def run():
    baseline = json.loads(FIXTURE.read_text())
    source = snapshot(fetch().decode('utf-8'), allow_growth=True)
    for field, expected in baseline['source'].items():
        assert source[field] == expected, f'Source preservation failed: {field}'
    assert digest(fetch('assets/dbr-growth/aigenies.png')) == baseline['genieSha256'], 'Purple genie must be copied unchanged'
    OUT.mkdir(parents=True, exist_ok=True)
    results, deep_links, screenshots, errors = [], [], [], []
    current = {'case': 'startup'}
    failure = None
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True,
                args=['--no-sandbox', '--disable-dev-shm-usage'])
            try:
                for width, height in [(1440, 1000), (390, 844), (320, 740)]:
                    for theme in ('dark', 'light'):
                        context = browser.new_context(viewport={'width': width, 'height': height},
                            color_scheme=theme, reduced_motion='reduce', device_scale_factor=1)
                        context.add_init_script(f"localStorage.setItem('dbr-faststart-theme',{json.dumps(theme)});")
                        def new_page(url):
                            page = context.new_page()
                            page.set_default_timeout(15000)
                            page.on('pageerror', lambda err: errors.append([current['case'], str(err)]))
                            page.on('console', lambda msg: errors.append([current['case'], msg.text]) if msg.type == 'error' and not msg.text.startswith('Failed to load resource:') else None)
                            page.goto(url, wait_until='domcontentloaded', timeout=45000)
                            page.wait_for_function("typeof showSub==='function' && document.querySelector('.fs-side-nav')")
                            expect(page.locator('html')).to_have_attribute('data-theme', theme)
                            assert page.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")
                            page.evaluate('() => Promise.race([document.fonts.ready,new Promise(r=>setTimeout(r,3000))])')
                            return page
                        def screenshot(page, name, anchor):
                            if width in (1440, 390):
                                anchor.scroll_into_view_if_needed()
                                page.mouse.move(width-1, height-1)
                                path = OUT / f'{name}-{width}-{theme}.png'
                                page.screenshot(path=str(path), animations='disabled')
                                screenshots.append(str(path))
                        try:
                            current['case'] = f'{width}/{theme}/home'
                            page = new_page(BASE)
                            sidebar(page, 'home', width)
                            canvas = page.locator('#globe-canvas')
                            expect(canvas).to_have_attribute('data-fs-globe', 'ready')
                            assert all(canvas.evaluate('el=>[el.width,el.height]'))
                            motion = page.locator('[data-globe-motion]')
                            expect(motion).to_have_attribute('aria-pressed', 'true')
                            for state, label in [('false', 'Pause globe animation'), ('true', 'Play globe animation')]:
                                motion.click()
                                expect(motion).to_have_attribute('aria-pressed', state)
                                expect(motion).to_have_attribute('aria-label', label)
                            for selector, records in [(TILES, baseline['tiles']), (CARDS, baseline['cards'])]:
                                expect(page.locator(selector)).to_have_count(len(records))
                                for index, record in enumerate(records):
                                    current['case'] = f'{width}/{theme}/home/{"tile" if selector == TILES else "card"}-{index+1}'
                                    sidebar(page, 'home', width)
                                    target = page.locator(selector).nth(index)
                                    expect(target).to_have_attribute('onclick', record['onclick'])
                                    if selector == TILES:
                                        image = target.locator('.fs-tile-icon.fs-home-color-tile img.fs-home-tile-img')
                                        labels = target.locator(':scope > span:not(.fs-tile-icon),:scope > small')
                                        expected_text = 'Week 4 AI + HumanOS' if "'week5'" in record['onclick'] else record['text']
                                        assert norm(' '.join(labels.all_text_contents())) == expected_text
                                        for label in target.locator(':scope > span:not(.fs-tile-icon),:scope > small').all():
                                            if norm(label.text_content()): fit(label, target)
                                    else:
                                        expect(target).to_have_class(re.compile(r'\bfs-home-color-card\b'))
                                        heading = target.locator('.ct.fs-home-card-heading')
                                        title = heading.locator('span.fs-home-card-title')
                                        expected_title = 'Week 4 · AI Leverage + HumanOS' if "'week5'" in record['onclick'] else record['title']
                                        assert norm(title.text_content()) == expected_title
                                        fit(title, target)
                                        expect(heading.locator('span.fs-home-card-icon')).to_have_attribute('aria-hidden', 'true')
                                        image = heading.locator('span.fs-home-card-icon > img.fs-home-card-img')
                                    target.hover()
                                    small = selector == TILES or not (image.get_attribute('src') or '').endswith('.png')
                                    icon(image, record['stem'], 'dbr-3d', small=small)
                                    fit(image, target); fit(target); no_overflow(page)
                                    target.click()  # Real Playwright hit testing; never JS el.click().
                                    tab_selected(page, record['tab'])
                                    if width < 1000:
                                        expect(page.locator('[data-open-menu]')).to_have_attribute('aria-expanded', 'false')
                                    assert not errors, errors
                                    results.append(current['case']); print('PASS', current['case'], flush=True)
                            sidebar(page, 'home', width)
                            screenshot(page, 'home-quicktiles', page.locator('#globe-bottom-nav'))
                            sidebar(page, '100000', width)
                            for key in KEYS:
                                current['case'] = f'{width}/{theme}/growth/{key}'
                                nav = page.locator(GROWTH + ' .split-nav')
                                if width <= 768:
                                    page.locator(GROWTH + ' .mob-subnav-btn').click()
                                    expect(nav).to_have_class(re.compile(r'\bmob-open\b'))
                                button = nav.locator('.sbtn').nth(KEYS.index(key))
                                expect(button).to_have_class(re.compile(r'\bfs-growth-nav-item\b'))
                                expect(button).to_have_attribute('onclick', baseline['growth'][key]['onclick'])
                                for cls in ('sbn', 'sbs'):
                                    node = button.locator('.fs-growth-nav-copy .' + cls)
                                    assert norm(node.text_content()) == baseline['growth'][key][cls]
                                    fit(node, button)
                                button.hover(); icon(button.locator('img.fs-growth-nav-icon'), key, 'dbr-growth')
                                fit(button); button.click()
                                expect(button).to_have_class(ACTIVE)
                                expect(nav.locator('.sbtn.active')).to_have_count(1)
                                assert page.evaluate('location.hash') == '#100000-' + key
                                if width <= 768:
                                    expect(nav).not_to_have_class(re.compile(r'\bmob-open\b'))
                                    expect(nav).not_to_be_visible()
                                    assert baseline['growth'][key]['sbn'] in page.locator(GROWTH + ' .mob-subnav-btn').text_content()
                                hero = growth_selected(page, key, baseline)
                                if key == 'claudecode': screenshot(page, 'growth-claudecode', hero)
                                assert not errors, errors
                                results.append(current['case']); print('PASS', current['case'], flush=True)
                            page.close()
                            fresh = KEYS if (width, theme) == (1440, 'dark') else ['claudecode'] if width == 390 else []
                            for key in fresh:
                                current['case'] = f'{width}/{theme}/fresh/{key}'
                                page = new_page(BASE + '#100000-' + key)  # A new page forces a fresh document.
                                growth_selected(page, key, baseline)
                                assert page.evaluate('location.hash') == '#100000', 'Loader normalizes the hash; selected gp-key is decisive'
                                assert not errors, errors
                                deep_links.append(current['case']); page.close()
                        finally:
                            context.close()
                assert len(results) == 150 and len(deep_links) == 12 and len(screenshots) == 8
            finally:
                browser.close()
    except Exception as error:
        failure = {'case': current['case'], 'type': type(error).__name__, 'message': str(error)}
        raise
    finally:
        report = {'targets': len(results), 'expectedTargets': 150, 'results': results,
            'freshDeepLinks': deep_links, 'screenshots': screenshots, 'javascriptErrors': errors,
            'sourcePreserved': True, 'reducedMotion': True, 'failure': failure}
        (OUT / 'report.json').write_text(json.dumps(report, indent=2) + '\n')
        print(json.dumps({'targets': len(results), 'deepLinks': len(deep_links), 'failure': failure,
            'report': str(OUT / 'report.json')}), flush=True)


if __name__ == '__main__':
    run()
