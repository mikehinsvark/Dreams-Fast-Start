"""Run after integration: python3 tests/prospecting-icons.spec.py [base URL].

72 cases = 1440/390/320 widths x dark/light x all 12 Prospecting keys.
Each case uses a real submenu click AND a fresh-document direct hash visit.
No server is started. Requires playwright, bs4 and /usr/bin/chromium, matching
first-six-icons.spec.py. Baseline preservation uses BeautifulSoup and the saved
/tmp/faststart-prospecting-before.html (required; never silently skipped).

Targeted icon/header/submenu overflow fails a case. Unscoped whole-page overflow
is reported separately with offending elements, because pre-existing lesson
content can overflow independently of these icons. Screenshots and report.json
are written to /home/ubuntu/prospecting-icons-qa only when this script is run.
"""
from pathlib import Path
import json
import re
import sys
from urllib.parse import urldefrag

from bs4 import BeautifulSoup
from playwright.sync_api import expect, sync_playwright


BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8081/'
BASE = urldefrag(BASE)[0]
BASELINE = Path('/tmp/faststart-prospecting-before.html')
OUT = Path('/home/ubuntu/prospecting-icons-qa')
VIEWPORTS = [(1440, 1000), (390, 844), (320, 740)]
PAGES = [
    ('b2bbasics', 'B2B Basics', 'DREAMS B2B PROSPECTING BASICS'),
    ('walktalk', 'Walk & Talk', 'WALK & TALK — $3M GAME PLAN'),
    ('fivetypes', '5 Types', "THE 5 TYPES — WHO YOU'RE LOOKING FOR"),
    ('productmap', 'Product Map', 'FULL DBR PRODUCT MAP'),
    ('followup', 'Follow-Up System', '5-Touch Follow-Up Sequence'),
    ('linkedin', 'LinkedIn Strategy', 'HOW TO CONNECT ON LINKEDIN'),
    ('chamber', 'Chamber & Events', 'Chamber of Commerce & Networking'),
    ('targets', 'Target Industries', 'TARGET INDUSTRIES — WHO TO CALL'),
    ('database', 'Build Your Database', 'BUILD YOUR DATABASE — AI GENIE COLD START'),
    ('partnerprogram', 'Dreams Partner Program', 'THE DREAMS PARTNER PROGRAM 2026'),
    ('referrals', 'Referrals by Design', 'REFERRALS BY DESIGN'),
    ('rdleads', 'R&D Leads Program', 'R&D APPOINTMENT SETTERS — LEADS PROGRAM'),
]
KEYS = [key for key, _, _ in PAGES]
SUPPLEMENTS = {
    'walktalk': 'pr-walktalk-supplement-1',
    'fivetypes': 'pr-5types',
    'productmap': 'pr-productmap-supplement-1',
}
CLASS_ACTIVE = re.compile(r'\bactive\b')


def normalized(text):
    return ' '.join((text or '').split())


def content_text(markup):
    """Compare all lesson text, including hidden text, without replaced badges.

    Workspace moves the Chamber lightbox out of the panel and adds a close
    button. That independent dialog is excluded on both sides, not lesson copy.
    Wrappers, table scroll containers and attribute changes cannot affect this
    comparison. Text nodes are normalized identically for saved and live HTML.
    """
    soup = BeautifulSoup(str(markup), 'html.parser')
    for node in soup.select(
            'script,style,.wbadge,.fs-color-badge,.fs-icon-label,'
            '#ch-lightbox,#gp-lightbox,.fs-featured-destination'):
        node.decompose()
    return normalized(soup.get_text(' ', strip=True))


def header_snapshot(hero):
    fields = []
    for selector in ('h2', '.wsub', '.sec-title', '.sec-tag'):
        nodes = hero.select(selector)
        assert len(nodes) <= 1, (selector, len(nodes))
        if nodes:
            fields.append({'selector': selector, 'tag': nodes[0].name,
                           'text': normalized(nodes[0].get_text(' ', strip=True))})
    assert fields, 'Baseline mini-hero is missing its original title'
    badge = hero.select_one('.wbadge')
    return {'fields': fields,
            'badgeText': normalized(badge.get_text(' ', strip=True)) if badge else ''}


def load_baseline():
    assert BASELINE.is_file(), f'Required preservation baseline missing: {BASELINE}'
    soup = BeautifulSoup(BASELINE.read_text(), 'html.parser')
    tab = soup.select_one('#tab-prospecting')
    assert tab is not None, 'Baseline does not contain #tab-prospecting'
    buttons = tab.select('.split-nav .sbtn')
    assert len(buttons) == 12, len(buttons)
    nav = []
    for key, button in zip(KEYS, buttons):
        onclick = button.get('onclick', '')
        assert re.search(r"showSub\(['\"]pr['\"],\s*['\"]" + re.escape(key) + r"['\"]", onclick), onclick
        nav.append({'key': key, 'onclick': onclick,
                    'name': normalized(button.select_one('.sbn').get_text(' ', strip=True)),
                    'subtitle': normalized(button.select_one('.sbs').get_text(' ', strip=True))})
    # Reproduce only the existing workspace.js duplicate-panel relocation.
    # This makes full-text and header-order checks compare like with like.
    for key in ('walktalk', 'productmap'):
        panels = tab.select(f'[id="pr-{key}"]')
        assert len(panels) == 2, (key, len(panels))
        for index, panel in enumerate(panels[1:], 1):
            panel['id'] = f'pr-{key}-supplement-{index}'
            panel['class'] = [c for c in panel.get('class', []) if c not in ('sub-panel', 'active')] + ['fs-supplement']
            panels[0].append(panel.extract())
    extra = tab.select_one('#pr-5types')
    assert extra is not None, 'Baseline supplemental 5 Types panel missing'
    extra['class'] = [c for c in extra.get('class', []) if c not in ('sub-panel', 'active')] + ['fs-supplement']
    tab.select_one('#pr-fivetypes').append(extra.extract())
    panels = {}
    for key, label, title in PAGES:
        panel = tab.select_one(f'#pr-{key}')
        assert panel is not None, key
        headers = [header_snapshot(hero) for hero in panel.select('.fs-mini-hero')]
        assert len(headers) == (2 if key in SUPPLEMENTS else 1), (key, headers)
        assert headers[0]['fields'][0]['text'] == title, (key, headers[0])
        assert nav[KEYS.index(key)]['name'] == label, (key, label)
        panels[key] = {'headers': headers, 'text': content_text(panel)}
    return {'navigation': nav, 'panels': panels}


def assert_inside(inner, outer, description):
    assert inner and outer, (description, inner, outer)
    tolerance = 2
    assert inner['x'] >= outer['x'] - tolerance, (description, inner, outer)
    assert inner['y'] >= outer['y'] - tolerance, (description, inner, outer)
    assert inner['x'] + inner['width'] <= outer['x'] + outer['width'] + tolerance, (description, inner, outer)
    assert inner['y'] + inner['height'] <= outer['y'] + outer['height'] + tolerance, (description, inner, outer)


def assert_horizontal_fit(element, description):
    info = element.evaluate('''el => {
        const r = el.getBoundingClientRect();
        return {left:r.left, right:r.right, client:el.clientWidth,
                scroll:el.scrollWidth, viewport:innerWidth};
    }''')
    assert info['left'] >= -2 and info['right'] <= info['viewport'] + 2, (description, info)
    assert info['scroll'] <= info['client'] + 2, (description, info)
    return info


def assert_text_fits(text, outer, description):
    expect(text).to_have_count(1)
    expect(text).to_be_visible()
    assert_inside(text.bounding_box(), outer.bounding_box(), description)
    assert_horizontal_fit(text, description)
    info = text.evaluate('''el => {
        const r = el.getBoundingClientRect(), range = document.createRange();
        range.selectNodeContents(el);
        const rects = Array.from(range.getClientRects()).filter(b => b.width && b.height);
        return {left:r.left, right:r.right,
            clipped:rects.some(b => b.left < r.left - 2 || b.right > r.right + 2)};
    }''')
    assert not info['clipped'], (description, info)


def assert_reduced_icon(image):
    info = image.evaluate('''img => {
        const s = getComputedStyle(img);
        return {transition:s.transitionDuration, animation:s.animationName,
            duration:s.animationDuration,
            running:img.getAnimations().filter(a => a.playState === 'running').length};
    }''')
    def seconds(value):
        value = value.strip()
        return float(value[:-2]) / 1000 if value.endswith('ms') else float(value[:-1])
    assert all(seconds(value) <= .001 for value in info['transition'].split(',')), info
    assert info['animation'] == 'none' or all(seconds(value) <= .001 for value in info['duration'].split(',')), info
    assert info['running'] == 0, info


def assert_icon(image, key, nav=False):
    expect(image).to_have_count(1)
    expect(image).to_be_visible()
    image.evaluate('img => img.decode()')
    info = image.evaluate('''img => ({
        path:new URL(img.currentSrc || img.src, document.baseURI).pathname,
        complete:img.complete, natural:[img.naturalWidth,img.naturalHeight],
        fit:getComputedStyle(img).objectFit, opacity:getComputedStyle(img).opacity,
        width:img.getBoundingClientRect().width, height:img.getBoundingClientRect().height
    })''')
    suffix, size = ('-nav.webp', 96) if nav else ('.png', 512)
    assert info['path'].endswith(f'/assets/dbr-prospecting/{key}{suffix}'), info
    assert info['complete'] and info['natural'] == [size, size], info
    assert info['fit'] == 'contain', info
    assert info['width'] > 0 and info['height'] > 0 and float(info['opacity']) > 0, info
    assert_reduced_icon(image)
    return info


def prospecting_nav(page):
    return page.locator('#tab-prospecting > .split > .split-nav')


def submenu_button(page, key):
    return prospecting_nav(page).locator('.sbtn').nth(KEYS.index(key))


def assert_navigation_preserved(page, baseline):
    nav = prospecting_nav(page)
    expect(nav).to_have_count(1)
    buttons = nav.locator('.sbtn')
    expect(buttons).to_have_count(12)
    for index, expected in enumerate(baseline['navigation']):
        button = buttons.nth(index)
        expect(button).to_have_class(re.compile(r'\bfs-prospecting-nav-item\b'))
        assert button.get_attribute('onclick') == expected['onclick'], (expected, button.get_attribute('onclick'))
        copy = button.locator('.fs-prospecting-nav-copy')
        expect(copy).to_have_count(1)
        expect(button.locator('img.fs-prospecting-nav-icon')).to_have_count(1)
        for selector, field in (('.sbn', 'name'), ('.sbs', 'subtitle')):
            expect(button.locator(selector)).to_have_count(1)
            text = copy.locator(selector)
            expect(text).to_have_count(1)
            assert normalized(text.text_content()) == expected[field], (expected, selector, text.text_content())
    return nav


def assert_selected(page, key, title, mobile, fresh_document=False):
    tab = page.locator('#tab-prospecting')
    expect(tab).to_be_visible()
    expect(tab).to_have_class(CLASS_ACTIVE)
    expect(page.locator('.tab-panel.active')).to_have_count(1)
    # Attribute selectors also catch duplicate IDs: never accept the supplement
    # as an accidental replacement for the first, canonical Walk & Talk panel.
    panel = tab.locator(f'[id="pr-{key}"]')
    expect(panel).to_have_count(1)
    expect(panel).to_have_class(re.compile(r'\bsub-panel\b'))
    expect(panel).to_have_class(CLASS_ACTIVE)
    expect(panel).to_be_visible()
    expect(tab.locator('.sub-panel.active')).to_have_count(1)
    assert panel.evaluate("el => !el.closest('.fs-supplement')"), key
    primary = panel.locator('.fs-mini-hero').first
    heading = primary.locator('.sec-title' if key in ('chamber', 'followup') else 'h2')
    expect(heading).to_be_visible()
    assert normalized(heading.text_content()) == title, (key, heading.text_content())
    button = submenu_button(page, key)
    expect(button).to_have_class(CLASS_ACTIVE)
    expect(button).to_have_attribute('aria-pressed', 'true')
    expect(prospecting_nav(page).locator('.sbtn.active')).to_have_count(1)
    expect(page.locator('.fs-side-nav [data-fs-page="prospecting"]')).to_have_attribute('aria-current', 'page')
    # Original deep-link loader calls showTab (normalizes to #prospecting), then
    # showSub with skipHistory=true. All 12 original document loads were checked
    # against the saved baseline: the target panel is correct despite that URL
    # normalization. Actual submenu clicks must still write their full subhash.
    expected_hash = '#prospecting' if fresh_document else f'#prospecting-{key}'
    assert page.evaluate('location.hash') == expected_hash, (key, page.url, expected_hash)
    if mobile:
        expect(prospecting_nav(page)).not_to_have_class(re.compile(r'\bmob-open\b'))
        expect(button).not_to_be_visible()
    if key in SUPPLEMENTS:
        supplement = panel.locator(f'[id="{SUPPLEMENTS[key]}"]')
        expect(supplement).to_have_count(1)
        expect(supplement).to_have_class(re.compile(r'\bfs-supplement\b'))
        expect(supplement).not_to_have_class(re.compile(r'\bsub-panel\b'))
    return panel


def assert_legacy_badge(hero, expected):
    labels = hero.locator('.fs-color-badge span.fs-icon-label')
    if not expected:
        assert not normalized(' '.join(labels.all_text_contents())), labels.all_text_contents()
        return
    expect(labels).to_have_count(1)
    assert normalized(labels.text_content()) == expected, (expected, labels.text_content())
    info = labels.evaluate('''el => {
        const s=getComputedStyle(el), r=el.getBoundingClientRect();
        return {display:s.display, position:s.position, visibility:s.visibility,
            width:r.width, height:r.height, clip:s.clip, clipPath:s.clipPath};
    }''')
    assert info['display'] != 'none' and info['visibility'] == 'visible', info
    assert info['position'] in ('absolute', 'fixed'), info
    assert info['width'] <= 1 and info['height'] <= 1, info
    assert info['clip'] != 'auto' or info['clipPath'] != 'none', info


def assert_headers(page, key, baseline):
    panel = page.locator(f'#tab-prospecting [id="pr-{key}"]')
    heroes = panel.locator('.fs-mini-hero')
    expected = baseline['panels'][key]['headers']
    expect(heroes).to_have_count(len(expected))
    icons = []
    for index, before in enumerate(expected):
        hero = heroes.nth(index)
        expect(hero).to_have_class(re.compile(r'\bfs-color-hero\b'))
        if index == 0:
            expect(hero).to_have_class(re.compile(r'\bfs-prospecting-hero\b'))
            assert hero.evaluate("el => !el.closest('.fs-supplement')"), key
        else:
            assert hero.evaluate("el => !!el.closest('.fs-supplement')"), key
        hero.scroll_into_view_if_needed()
        expect(hero).to_be_visible()
        assert_horizontal_fit(hero, f'{key} header {index}')
        image = hero.locator('.fs-color-badge img.fs-color-icon')
        info = assert_icon(image, key)
        assert_inside(image.bounding_box(), hero.bounding_box(), f'{key} icon within header {index}')
        copy = hero.locator('.wt')
        expect(copy).to_have_count(1)
        assert_inside(copy.bounding_box(), hero.bounding_box(), f'{key} text wrapper within header {index}')
        for field in before['fields']:
            text = copy.locator(field['selector'])
            expect(text).to_have_count(1)
            assert text.evaluate('el => el.tagName.toLowerCase()') == field['tag'], field
            assert normalized(text.text_content()) == field['text'], (key, index, field, text.text_content())
            assert_text_fits(text, hero, f'{key} {field["selector"]} within header {index}')
        if key in ('followup', 'chamber'):
            expect(hero.locator('h2')).to_have_count(0)
            expect(copy.locator('.sec-title')).to_have_count(1)
            expect(copy.locator('.sec-tag')).to_have_count(1)
        assert_legacy_badge(hero, before['badgeText'])
        icons.append({'kind': 'primary' if index == 0 else 'supplement', **info})
    return icons


def assert_lesson_text(page, key, baseline):
    panel = page.locator(f'#tab-prospecting [id="pr-{key}"]')
    actual = content_text(panel.evaluate('el => el.outerHTML'))
    expected = baseline['panels'][key]['text']
    if actual != expected:
        mismatch = next((i for i, (a, b) in enumerate(zip(actual, expected)) if a != b), min(len(actual), len(expected)))
        raise AssertionError({'key': key, 'firstDifference': mismatch,
            'expected': expected[max(0, mismatch - 100):mismatch + 250],
            'actual': actual[max(0, mismatch - 100):mismatch + 250],
            'expectedLength': len(expected), 'actualLength': len(actual)})
    return {'baseline': str(BASELINE), 'charactersCompared': len(expected), 'preserved': True}


def whole_page_overflow(page):
    return page.evaluate('''() => {
        const width=innerWidth, root=document.documentElement.scrollWidth,
              body=document.body.scrollWidth;
        const visible=el => {
            const s=getComputedStyle(el), r=el.getBoundingClientRect();
            return s.display!=='none' && s.visibility!=='hidden' && r.width && r.height;
        };
        const offenders=(root>width+2 || body>width+2)
            ? Array.from(document.querySelectorAll('#tab-prospecting.active *'))
                .filter(visible).map(el => {
                    const r=el.getBoundingClientRect();
                    return {tag:el.tagName,id:el.id,class:el.className,
                        left:r.left,right:r.right,client:el.clientWidth,scroll:el.scrollWidth,
                        targeted:!!el.closest('.fs-mini-hero,.split-nav'),
                        text:el.textContent.replace(/\\s+/g,' ').trim().slice(0,120)};
                }).filter(el => el.left < -2 || el.right > width+2).slice(0,20)
            : [];
        return {viewport:width,root,body,detected:root>width+2 || body>width+2,
            scope:'whole-page diagnostic; targeted header/nav checks are separate',offenders};
    }''')


def wait_ready(page, theme):
    page.wait_for_function("typeof showTab === 'function' && typeof showSub === 'function' && !!document.querySelector('.fs-side-nav') && !document.querySelectorAll('[id=\"pr-walktalk\"]')[1]")
    page.evaluate('''() => Promise.race([
        document.fonts.ready,new Promise(resolve => setTimeout(resolve,3000))])''')
    assert page.evaluate('document.documentElement.dataset.theme') == theme
    assert page.evaluate("matchMedia('(prefers-reduced-motion: reduce)').matches")


def enter_prospecting(page, mobile):
    if mobile:
        menu = page.locator('[data-open-menu]')
        menu.click()
        expect(menu).to_have_attribute('aria-expanded', 'true')
    button = page.locator('.fs-side-nav [data-fs-page="prospecting"]')
    expect(button).to_be_visible()
    button.click()
    expect(page.locator('#tab-prospecting')).to_be_visible()
    if mobile:
        expect(page.locator('[data-open-menu]')).to_have_attribute('aria-expanded', 'false')
        expect(page.locator('html')).not_to_have_class(re.compile(r'\bfs-menu-visible\b'))


def click_submenu(page, key, mobile, baseline):
    nav = assert_navigation_preserved(page, baseline)
    if mobile:
        # This is the original toggle above the Prospecting .split wrapper,
        # not a nonexistent control nested in .split-nav or the site menu.
        toggle = page.locator('#tab-prospecting > .mob-subnav-btn')
        expect(toggle).to_have_count(1)
        expect(toggle).to_be_visible()
        expect(nav).not_to_have_class(re.compile(r'\bmob-open\b'))
        toggle.click()
        expect(nav).to_have_class(re.compile(r'\bmob-open\b'))
    expect(nav).to_be_visible()
    button = submenu_button(page, key)
    button.scroll_into_view_if_needed()
    expect(button).to_be_visible()
    image = button.locator('img.fs-prospecting-nav-icon')
    icon = assert_icon(image, key, nav=True)
    assert_horizontal_fit(nav, 'Prospecting submenu')
    assert_horizontal_fit(button, f'{key} submenu target')
    assert_inside(button.bounding_box(), nav.bounding_box(), f'{key} target within submenu')
    assert_inside(image.bounding_box(), button.bounding_box(), f'{key} submenu icon within target')
    copy = button.locator('.fs-prospecting-nav-copy')
    assert_inside(copy.bounding_box(), button.bounding_box(), f'{key} submenu copy within target')
    for selector in ('.sbn', '.sbs'):
        assert_text_fits(copy.locator(selector), button, f'{key} submenu {selector}')
    # Real Playwright click: no evaluate(el.click()), force=True or showSub calls.
    button.click()
    if mobile:
        expect(nav).not_to_have_class(re.compile(r'\bmob-open\b'))
        expect(button).not_to_be_visible()
        expect(page.locator('#tab-prospecting > .mob-subnav-btn')).to_contain_text(
            baseline['navigation'][KEYS.index(key)]['name'])
    return icon


def run():
    OUT.mkdir(parents=True, exist_ok=True)
    results, page_errors, console_errors, asset_errors, screenshots = [], [], [], [], []
    warnings, failures = [], []
    current = {'case': 'startup'}
    fatal = None

    def attach_errors(page):
        page.on('pageerror', lambda error: page_errors.append(
            {'case': current['case'], 'message': str(error)}))
        def on_console(message):
            if message.type == 'error' and not message.text.startswith('Failed to load resource:'):
                console_errors.append({'case': current['case'], 'message': message.text})
        page.on('console', on_console)
        page.on('response', lambda response: asset_errors.append(
            {'case': current['case'], 'url': response.url, 'status': response.status})
            if '/assets/dbr-prospecting/' in response.url and response.status >= 400 else None)
        page.on('requestfailed', lambda request: asset_errors.append(
            {'case': current['case'], 'url': request.url, 'failure': request.failure})
            if '/assets/dbr-prospecting/' in request.url else None)

    try:
        baseline = load_baseline()
        with sync_playwright() as playwright:
            browser = playwright.chromium.launch(executable_path='/usr/bin/chromium',
                headless=True, args=['--no-sandbox', '--disable-dev-shm-usage'])
            try:
                for width, height in VIEWPORTS:
                    mobile = width <= 768
                    for theme in ('dark', 'light'):
                        current['case'] = f'{width}/{theme}/initial-load'
                        context = browser.new_context(viewport={'width': width, 'height': height},
                            device_scale_factor=1, color_scheme=theme, reduced_motion='reduce')
                        context.add_init_script(
                            f"localStorage.setItem('dbr-faststart-theme', {json.dumps(theme)});")
                        page = context.new_page()
                        page.set_default_timeout(15000)
                        attach_errors(page)
                        try:
                            page.goto(BASE, wait_until='domcontentloaded', timeout=45000)
                            wait_ready(page, theme)
                            enter_prospecting(page, mobile)
                            for key, label, title in PAGES:
                                current['case'] = f'{width}/{theme}/{key}'
                                result = {'viewport': [width, height], 'theme': theme,
                                    'key': key, 'displayName': label, 'checks': [], 'failures': []}

                                def check(name, operation):
                                    try:
                                        value = operation()
                                        result['checks'].append({'name': name, 'passed': True})
                                        return value
                                    except Exception as error:
                                        problem = {'case': current['case'], 'check': name,
                                            'type': type(error).__name__, 'message': str(error)}
                                        result['checks'].append({'name': name, 'passed': False})
                                        result['failures'].append(problem)
                                        failures.append(problem)
                                        print(f'FAIL {current["case"]} [{name}]: {error}', flush=True)
                                        return None

                                nav_info = check('targeted-submenu-icon-copy-containment-and-real-click',
                                    lambda: click_submenu(page, key, mobile, baseline))
                                result['submenuIcon'] = nav_info
                                selected = check('canonical-panel-title-and-mobile-menu-closed',
                                    lambda: assert_selected(page, key, title, mobile))
                                if selected is not None:
                                    result['headerIcons'] = check('targeted-primary-and-supplemental-headers',
                                        lambda: assert_headers(page, key, baseline))
                                    result['contentComparison'] = check('all-original-lesson-text-preserved',
                                        lambda: assert_lesson_text(page, key, baseline))
                                    result['wholePageOverflow'] = whole_page_overflow(page)
                                    if result['wholePageOverflow']['detected']:
                                        warnings.append({'case': current['case'], 'kind': 'unscoped-whole-page-overflow',
                                            'details': result['wholePageOverflow']})
                                    if width in (1440, 390) and key in ('walktalk', 'followup'):
                                        def screenshot():
                                            path = OUT / f'{key}-{width}-{theme}.png'
                                            page.locator(f'[id="pr-{key}"] .fs-mini-hero').first.scroll_into_view_if_needed()
                                            page.mouse.move(width - 1, height - 1)
                                            page.screenshot(path=str(path), animations='disabled')
                                            screenshots.append(str(path))
                                            return str(path)
                                        result['screenshot'] = check('desktop-mobile-dark-light-screenshot', screenshot)
                                # A new page guarantees a direct document load of this hash,
                                # even though the click above already selected the same key.
                                direct = context.new_page()
                                direct.set_default_timeout(15000)
                                attach_errors(direct)
                                try:
                                    def direct_hash():
                                        direct.goto(f'{BASE}#prospecting-{key}', wait_until='domcontentloaded', timeout=45000)
                                        wait_ready(direct, theme)
                                        assert_navigation_preserved(direct, baseline)
                                        panel = assert_selected(direct, key, title, mobile, fresh_document=True)
                                        headers = assert_headers(direct, key, baseline)
                                        text = assert_lesson_text(direct, key, baseline)
                                        return {'hash': f'#prospecting-{key}', 'canonicalPanel': panel.get_attribute('id'),
                                            'title': title, 'freshDocument': True, 'headerIcons': headers,
                                            'contentComparison': text, 'mobileMenuClosed': mobile,
                                            'wholePageOverflow': whole_page_overflow(direct)}
                                    result['directHash'] = check('fresh-direct-hash-reopens-canonical-panel', direct_hash)
                                finally:
                                    direct.close()
                                result['status'] = 'failed' if result['failures'] else 'passed'
                                results.append(result)
                                print(f'{result["status"].upper()} {current["case"]}', flush=True)
                                # Recover with real navigation after a failed target selection;
                                # avoid one broken mobile toggle preventing all remaining cases.
                                if nav_info is None or selected is None:
                                    page.goto(BASE, wait_until='domcontentloaded', timeout=45000)
                                    wait_ready(page, theme)
                                    enter_prospecting(page, mobile)
                        finally:
                            context.close()
            finally:
                browser.close()
        assert len(results) == 72, f'Expected 72 complete cases, got {len(results)}'
        assert len(screenshots) == 8, f'Expected 8 screenshots, got {len(screenshots)}'
    except Exception as error:
        fatal = {'case': current['case'], 'type': type(error).__name__, 'message': str(error)}
        print(f'FATAL {fatal}', flush=True)
    finally:
        error_count = len(failures) + len(page_errors) + len(console_errors) + len(asset_errors) + bool(fatal)
        status = 'failed' if error_count or len(results) != 72 else ('passed_with_warnings' if warnings else 'passed')
        report = {'status': status, 'baseURL': BASE, 'baseline': str(BASELINE),
            'cases': len(results), 'expectedCases': 72,
            'passedCases': sum(r['status'] == 'passed' for r in results),
            'failedCases': sum(r['status'] == 'failed' for r in results),
            'expectedDirectHashChecks': 72,
            'passedDirectHashChecks': sum(r.get('directHash') is not None for r in results),
            'targetedFailures': failures, 'results': results, 'pageErrors': page_errors,
            'consoleErrors': console_errors, 'assetErrors': asset_errors,
            'wholePageOverflowPolicy': 'Header/submenu containment failures are blocking. Unscoped lesson overflow is separately reported, not asserted to be new or baseline without evidence.',
            'warnings': warnings, 'screenshots': screenshots, 'expectedScreenshots': 8, 'fatal': fatal}
        (OUT / 'report.json').write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n')
        print(json.dumps({'status': status, 'cases': len(results),
            'targetedFailures': len(failures), 'pageErrors': len(page_errors),
            'consoleErrors': len(console_errors), 'assetErrors': len(asset_errors),
            'overflowWarnings': len(warnings), 'report': str(OUT / 'report.json')}, ensure_ascii=False), flush=True)
    if status == 'failed':
        raise SystemExit(1)


if __name__ == '__main__':
    run()
