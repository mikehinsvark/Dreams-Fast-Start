"""Standalone QA: python3 tests/week4-rebuild.spec.py [local static base URL].
Requires playwright, beautifulsoup4, Pillow; start the static server separately.
Only two exact destination URLs are stubbed for popup tests; no broad interception.
"""
from pathlib import Path
from urllib.parse import urljoin, urlparse
import hashlib
import json
import re
import sys
from bs4 import BeautifulSoup
from PIL import Image, ImageChops, ImageStat
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
OUT = Path('/home/ubuntu/week4-rebuild-qa')
BASE = (sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8081/').rstrip('/') + '/'
KEYS = ['overview', 'ai-leverage-lab', 'humanos', 'workflow', 'action-plan', 'resources', 'quiz']
ANSWERS = ['a', 'b', 'c', 'd', 'a', 'b', 'c', 'd', 'a', 'b']
DESTINATIONS = {'ai-lab': 'https://aileveragelab.pro/', 'humanos': 'https://myhumanos.pro/'}
ART = {
    'ai-weekly.webp': ((1998, 1125), 'pasted_file_Ss0MT4_image.png'),
    'humanos-dark.webp': ((1585, 992), 'Luminousbluehouralpineascent.png'),
    'humanos-light.webp': ((1586, 992), 'ChatGPTImageDec14,2026,09_36_24AM.webp'),
    'ai-lab-light.webp': ((1672, 941), 'ChatGPTImageDec12,2026,11_27_31PM-2.png'),
    'ai-lab-dark.webp': ((1672, 941), 'ChatGPTImageDec12,2026,11_27_31PM-1.png'),
}
FUNCTION_SHA = {
    'gradeQuiz': 'fb51fbfc174cdef46621899ae2946591a13d3ccb4c6321179fd31683d5a7c66e',
    'retakeQuiz': '71d27849a01bb44d4aff8aed26dde4f27b59ce47364d1bc5b8c979bddbfa5a1d',
}
report = {'cases': [], 'pageErrors': [], 'localNetworkErrors': [], 'provenance': []}
current_case = ''


def flush():
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / 'report.json').write_text(json.dumps(report, indent=2) + '\n')


def case(name, action):
    global current_case
    current_case = name
    row = {'name': name, 'passed': False}
    try:
        row['details'] = action()
        row['passed'] = True
    except Exception as error:
        row['error'] = f'{type(error).__name__}: {error}'
    report['cases'].append(row)
    flush()
    print(f"{'PASS' if row['passed'] else 'FAIL'} {name}", flush=True)


def static_contract():
    source = (ROOT / 'index.html').read_text()
    soup = BeautifulSoup(source, 'html.parser')
    week = soup.select_one('#tab-week5')
    assert week and len(soup.select('#tab-week5')) == 1
    assert [p['id'] for p in week.select('.sub-panel')] == ['w5-' + k for k in KEYS]
    buttons = week.select('.split-nav .sbtn')
    assert len(buttons) == 7
    icons = []
    for button, key in zip(buttons, KEYS):
        assert re.fullmatch(r"showSub\(\s*'w5'\s*,\s*'" + key + r"'\s*,\s*this\s*\);?", button['onclick'])
        assert button.select_one('.sbn').get_text(strip=True)
        icons.extend(img.get('src') for img in button.select('img'))
    assert not icons or icons == ['/assets/dbr-3d/week4-ai-robot-nav.webp'] * 7
    hero = week.select_one('#w5-overview .wh.fs-mini-hero.fs-color-hero')
    assert hero.select_one('h2').get_text(' ', strip=True) == 'AI LEVERAGE LAB + MY HUMANOS'
    assert hero.select_one('.wsub').get_text(' ', strip=True) == 'Clearer Thinking · Practical AI Workflows · Human Judgment'
    assert hero.select_one('.subj').get_text(' ', strip=True) == '📧 Subject: Week 4: Upgrade the Operator. Multiply the Work.'
    assert hero.select_one('img')['src'] == '/assets/dbr-3d/week4-ai-robot.png'
    assert re.sub(r'\s+', '', hero.select_one('.fs-icon-label').get_text()) == 'WK4'
    cards = week.select('#w5-overview .w4-destination.card')
    assert len(cards) == 2 and {c.get('data-destination') for c in cards} == set(DESTINATIONS)
    for card in cards:
        anchor = card if card.name == 'a' else card.select_one('a[href]')
        assert anchor['href'] == DESTINATIONS[card['data-destination']]
    overview_children = list(week.select_one('#w5-overview').find_all(recursive=False))
    banner = week.select_one('#w5-overview .w4-banner')
    assert overview_children.index(cards[0]) < overview_children.index(banner) < overview_children.index(cards[1])
    assert len(week.select('#w5-overview .w4-themed-art')) == 2
    assert week.select('#w5-ai-leverage-lab .w4-themed-art') and week.select('#w5-humanos .w4-themed-art')
    for anchor in week.select('a[href]'):
        assert not re.match(r'\s*(javascript|data):', anchor['href'], re.I)
        if anchor['href'].startswith(('https://', 'http://')):
            assert anchor.get('target') == '_blank' and 'noopener' in anchor.get('rel', [])
    old = r'CEO\s+Orchestrator|[34][ -]agent\s+(AI\s+)?architecture|50\s*[–—-]\s*100|Deploy Your AI Agent Team'
    assert not re.search(old, week.get_text(' ', strip=True), re.I)
    assert not soup.select('#w5-agents, #w5-tools, #w5-email')
    main = soup.select_one('#mainNav [onclick="showTab(\'week5\',this)"]')
    side = soup.select_one('.fs-side-nav [data-fs-page="week5"]')
    assert main.get_text(strip=True) == 'Week 4' and side.select('span')[1].get_text(strip=True) == 'Week 4'
    assert len(soup.select('#mainNav .nb')) == len(soup.select('.fs-side-nav [data-fs-page]')) == 11
    home = soup.select_one('#tab-home .card[onclick*="showTab(\'week5\'"]')
    assert home.select_one('.fs-home-card-title').get_text(strip=True) == 'Week 4 · AI Leverage + HumanOS'
    assert not re.search(old, home.get_text(' ', strip=True), re.I)
    tile = soup.select_one('#globe-bottom-nav [onclick*="showTab(\'week5\'"] small')
    assert tile.get_text(strip=True) == 'AI + HumanOS'
    quiz = week.select_one('#quiz5')
    questions = quiz.select('.q-item')
    assert len(questions) == 10 and [q.get('data-answer') for q in questions] == ANSWERS
    names = []
    for question in questions:
        radios = question.select('input[type="radio"]')
        assert len(question.select('.opt')) == 4 and len(radios) == 4
        assert [r.get('value') for r in radios] == list('abcd')
        assert len({r.get('name') for r in radios}) == 1 and radios[0].get('name')
        names.append(radios[0]['name'])
        assert question.select_one('.q-explain').get_text(strip=True)
    assert len(set(names)) == 10
    assert re.fullmatch(r"gradeQuiz\(\s*'quiz5'\s*,\s*10\s*\);?", quiz.select_one('.quiz-btn')['onclick'])
    for name, digest in FUNCTION_SHA.items():
        function = re.search(r'function ' + name + r'\([^\n]*\) \{.*?^\}', source, re.M | re.S)
        assert function and hashlib.sha256(function.group().encode()).hexdigest() == digest, name
    assert soup.select_one('link[href="/faststart-assets/week4-rebuild.css?v=20261229-w4layout1"]')
    css = re.sub(r'/\*.*?\*/', '', (ROOT / 'faststart-assets/week4-rebuild.css').read_text(), flags=re.S)
    for selector in re.findall(r'([^{}]+)\{', css):
        selector = selector.strip()
        if selector.startswith('@') or re.fullmatch(r'(from|to|[\d.,%\s]+)', selector):
            continue
        assert all('#tab-week5' in s for s in re.split(r',(?![^()]*\))', selector)), selector
    used = str(week)
    for filename, (size, original_name) in ART.items():
        assert filename in used, filename
        path = ROOT / 'faststart-assets/week4-rebuild' / filename
        with Image.open(path) as image:
            assert image.format == 'WEBP' and image.size == size, (filename, image.size)
            original = Path('/home/ubuntu/upload') / original_name
            proof = {'file': filename, 'size': size, 'originalAvailable': original.exists()}
            if original.exists():
                with Image.open(original) as supplied:
                    assert supplied.size == size
                    rms = ImageStat.Stat(ImageChops.difference(image.convert('RGB'), supplied.convert('RGB'))).rms
                    assert max(rms) < 18, (filename, rms)
                    proof['conversionRms'] = rms
            report['provenance'].append(proof)
    return {'subpanels': 7, 'questions': 10, 'nativeWebP': 5, 'genericQuizFunctionsUnchanged': True}


def new_page(browser, width, theme, motion='reduce'):
    # Deliberately oppose OS preference: localStorage/root theme must control artwork.
    context = browser.new_context(viewport={'width': width, 'height': 1000 if width > 768 else 844},
                                  color_scheme='light' if theme == 'dark' else 'dark', reduced_motion=motion)
    context.add_init_script("try { localStorage.setItem('dbr-faststart-theme', " + json.dumps(theme) + "); } catch (_) {}")
    page = context.new_page()
    page.set_default_timeout(10000)
    page.on('pageerror', lambda error: report['pageErrors'].append({'case': current_case, 'error': str(error)}))
    page.on('response', lambda response: report['localNetworkErrors'].append({'case': current_case, 'url': response.url, 'status': response.status})
            if response.status >= 400 and urlparse(response.url).netloc == urlparse(BASE).netloc else None)
    page.on('requestfailed', lambda request: report['localNetworkErrors'].append({'case': current_case, 'url': request.url, 'error': request.failure})
            if urlparse(request.url).netloc == urlparse(BASE).netloc else None)
    return context, page


def goto(page, hash_value):
    page.goto(urljoin(BASE, hash_value), wait_until='domcontentloaded')
    page.wait_for_function("typeof showSub === 'function' && document.querySelector('.sbtn[data-fs-keyboard]')")


def active(page, key, fresh=False):
    expect(page.locator('.tab-panel.active')).to_have_attribute('id', 'tab-week5')
    expect(page.locator('#tab-week5 .sub-panel.active')).to_have_count(1)
    expect(page.locator('#w5-' + key)).to_be_visible()
    expect(page.locator('#tab-week5 .split-nav .sbtn.active')).to_have_count(1)
    expect(page.locator('#tab-week5 .split-nav .sbtn').nth(KEYS.index(key))).to_have_class(re.compile(r'\bactive\b'))
    actual = page.evaluate('location.hash')
    assert actual in (['#week-5', '#week-5-' + key] if fresh else ['#week-5-' + key]), actual


def submenu(page, key, width, keyboard=False):
    nav = page.locator('#tab-week5 .split-nav')
    if width <= 768 and 'mob-open' not in (nav.get_attribute('class') or ''):
        page.locator('#tab-week5 .mob-subnav-btn').click()
    button = nav.locator('.sbtn').nth(KEYS.index(key))
    button.scroll_into_view_if_needed()
    if keyboard:
        button.focus()
        page.keyboard.press('Tab')
        page.keyboard.press('Shift+Tab')
        expect(button).to_be_focused()
        focus = button.evaluate("e => {const s=getComputedStyle(e);return {visible:e.matches(':focus-visible'),outline:s.outlineStyle,shadow:s.boxShadow}}")
        assert focus['visible'] and (focus['outline'] != 'none' or focus['shadow'] != 'none'), focus
        page.keyboard.press('Enter')
    else:
        button.click()
    active(page, key)
    expect(nav.locator('.sbtn.active')).to_have_count(1)
    expect(button).to_have_attribute('aria-pressed', 'true')


def artwork_and_geometry(page, key, theme):
    panel = page.locator('#w5-' + key)
    for image in panel.locator('img').all():
        if image.is_visible():
            image.scroll_into_view_if_needed()
            image.evaluate("async e => {if(!e.complete) await new Promise((resolve,reject)=>{e.addEventListener('load',resolve,{once:true});e.addEventListener('error',reject,{once:true});});await e.decode();}")
    # Rectangles, visibility, clipping, and scroll extents are sampled in one frame.
    sample = panel.evaluate("""el => new Promise(resolve => requestAnimationFrame(() => {
      const visible = e => !!e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden';
      resolve({width:innerWidth,scrollWidth:document.documentElement.scrollWidth,theme:document.documentElement.dataset.theme,
        images:Array.from(el.querySelectorAll('img')).filter(visible).map(e=>{const r=e.getBoundingClientRect(),s=getComputedStyle(e);
          return {src:e.currentSrc,loaded:e.complete&&e.naturalWidth>0,x:r.x,right:r.right,w:r.width,h:r.height,
            nw:e.naturalWidth,nh:e.naturalHeight,fit:s.objectFit,art:!!e.closest('.w4-artwork'),animation:s.animationName};}),
        themePictures:Array.from(el.querySelectorAll('.w4-theme-dark,.w4-theme-light')).map(e=>({dark:e.classList.contains('w4-theme-dark'),visible:visible(e)}))});
    }))""")
    assert sample['theme'] == theme and sample['scrollWidth'] <= sample['width'] + 1, sample
    for image in sample['images']:
        assert image['loaded'] and image['x'] >= -1 and image['right'] <= sample['width'] + 1, image
        assert image['fit'] == 'contain', image
        assert abs((image['w'] / image['h']) / (image['nw'] / image['nh']) - 1) < .03, image
        if image['art']:
            assert image['animation'] == 'none', image
            if re.search(r'(humanos|ai-lab)-', image['src']):
                assert '-' + theme + '.webp' in image['src'], image
    for picture in sample['themePictures']:
        assert picture['visible'] == (picture['dark'] == (theme == 'dark')), picture
    stems = ['ai-lab', 'humanos'] if key == 'overview' else [key] if key == 'humanos' else ['ai-lab'] if key == 'ai-leverage-lab' else []
    for stem in stems:
        assert any(stem + '-' + theme + '.webp' in i['src'] for i in sample['images'] if i['art']), sample
    if key == 'workflow':
        assert any('ai-weekly.webp' in i['src'] for i in sample['images']), sample
    if key == 'overview':
        badge = page.locator('#w5-overview .fs-icon-label')
        assert badge.evaluate("e => {const s=getComputedStyle(e);return s.display==='none'||s.visibility==='hidden'||(e.getBoundingClientRect().width<=1&&(s.clip!=='auto'||s.clipPath!=='none'));}")
    else:
        title = panel.locator('.w4-section-header h2')
        assert title.evaluate("e => getComputedStyle(e).webkitTextFillColor === 'rgb(241, 248, 255)'")
    return sample


def fresh_route(browser, width, theme, route, key):
    context, page = new_page(browser, width, theme)
    try:
        goto(page, route)
        active(page, key, fresh=True)
        return artwork_and_geometry(page, key, theme)
    finally:
        context.close()


def quiz_score(page, correct_count):
    quiz = page.locator('#quiz5')
    for index, answer in enumerate(ANSWERS):
        if correct_count is None:
            break
        value = answer if index < correct_count else next(v for v in 'abcd' if v != answer)
        label = quiz.locator('.q-item').nth(index).locator('.opt').filter(has=page.locator('input[value="' + value + '"]'))
        label.scroll_into_view_if_needed()
        label.click()
        expect(label.locator('input')).to_be_checked()
    quiz.locator('.quiz-btn').click()
    score = correct_count or 0
    expect(page.locator('#quiz5-score .score-badge')).to_contain_text(f'{score}/10')
    expect(page.locator('#quiz5-score .score-badge')).to_have_class(re.compile(r'\b' + ('pass' if score >= 8 else 'fail') + r'\b'))
    expect(quiz.locator('.quiz-btn')).to_be_disabled()
    assert all(e.is_visible() for e in quiz.locator('.q-explain').all())
    quiz.locator('.retake-btn').click()
    expect(quiz.locator('input:checked')).to_have_count(0)
    expect(quiz.locator('.quiz-btn')).to_be_enabled()
    expect(quiz.locator('.retake-btn')).to_have_count(0)
    expect(page.locator('#quiz5-score')).to_be_hidden()
    assert all(not e.is_visible() for e in quiz.locator('.q-explain').all())
    return {'score': score, 'passed': score >= 8, 'retakeCleared': True}


def popups_and_hover(browser):
    context, page = new_page(browser, 1440, 'dark', motion='no-preference')
    try:
        goto(page, '#week-5-overview')
        card = page.locator('#w5-overview .w4-destination.card').first
        card.scroll_into_view_if_needed()
        card.hover()
        expect(card).to_have_class(re.compile(r'\bfs-glowing\b'))
        for destination, url in DESTINATIONS.items():
            context.route(url, lambda route: route.fulfill(status=200, content_type='text/html', body='<title>Exact destination QA stub</title>'))
            card = page.locator('#w5-overview [data-destination="' + destination + '"]')
            anchor = card if card.evaluate("e=>e.tagName==='A'") else card.locator('a[href]').first
            with page.expect_popup() as popup_info:
                anchor.click()
            popup = popup_info.value
            popup.wait_for_load_state('domcontentloaded')
            assert popup.url == url and popup.evaluate('window.opener === null')
            popup.close()
            context.unroute(url)
        return {'exactDestinationPopups': 2, 'hoverGlow': True}
    finally:
        context.close()


def main():
    case('static source, native assets, provenance and preserved navigation', static_contract)
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path='/usr/bin/chromium', headless=True,
                                             args=['--no-sandbox', '--disable-dev-shm-usage'])
        try:
            for width in [1440, 390, 320]:
                for theme in ['dark', 'light']:
                    context, page = new_page(browser, width, theme)
                    try:
                        def main_click():
                            goto(page, '#home')
                            if width <= 1000:
                                page.locator('[data-open-menu]').click()
                            page.locator('.fs-side-nav [data-fs-page="week5"]').click()
                            expect(page.locator('#tab-week5')).to_be_visible()
                            expect(page.locator('.fs-side-nav [data-fs-page="week5"]')).to_have_attribute('aria-current', 'page')
                        case(f'main navigation {width} {theme}', main_click)
                        for key in KEYS:
                            def navigate(key=key):
                                submenu(page, key, width)
                                return artwork_and_geometry(page, key, theme)
                            case(f'click {width} {theme} {key}', navigate)
                        case(f'keyboard Enter {width} {theme}', lambda: submenu(page, 'workflow', width, keyboard=True))
                    finally:
                        context.close()
            for width, theme in [(1440, 'dark'), (390, 'light')]:
                for key in KEYS:
                    case(f'fresh {width} {theme} {key}', lambda k=key: fresh_route(browser, width, theme, '#week-5-' + k, k))
                for legacy, key in [('agents', 'ai-leverage-lab'), ('tools', 'workflow'), ('email', 'action-plan')]:
                    case(f'alias {width} {theme} {legacy}', lambda old=legacy, k=key: fresh_route(browser, width, theme, '#week-5-' + old, k))
                context, page = new_page(browser, width, theme)
                try:
                    case(f'quiz route {width} {theme}', lambda: goto(page, '#week-5-quiz'))
                    for count in [None, 10, 0, 8, 7]:
                        case(f'quiz {width} {theme} {"blank" if count is None else count}', lambda n=count: quiz_score(page, n))
                finally:
                    context.close()
            case('desktop dark exact popups and no-preference hover', lambda: popups_and_hover(browser))
        finally:
            browser.close()
    flush()
    failures = [c['name'] for c in report['cases'] if not c['passed']]
    print(json.dumps({'cases': len(report['cases']), 'failed': failures, 'pageErrors': report['pageErrors'],
                      'localNetworkErrors': report['localNetworkErrors'], 'report': str(OUT / 'report.json')}), flush=True)
    return int(bool(failures or report['pageErrors'] or report['localNetworkErrors']))


if __name__ == '__main__':
    sys.exit(main())
