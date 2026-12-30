"""Run: python3 tests/featured-destinations.spec.py [http://127.0.0.1:8081/].
Requires beautifulsoup4 and playwright; uses installed /usr/bin/chromium.
Popup destinations are request-verified against local stubs, NOT externally verified.
"""
from pathlib import Path
from urllib.parse import parse_qsl, urlsplit
import hashlib
import json
import re
import sys
from bs4 import BeautifulSoup, Comment
from playwright.sync_api import sync_playwright, expect
from week4_legacy_normalization import normalize_week4_for_legacy
from sales_handouts_normalization import normalize_training_library_for_legacy

ROOT = Path(__file__).resolve().parents[1]
BASELINE = Path(__file__).parent / 'fixtures/featured-destinations-baseline.json'
ARTWORK_FIXTURE = Path(__file__).parent / 'fixtures/featured-artwork.json'
OUT = Path('/home/ubuntu/featured-artwork-qa')
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8081/'
SHEET = '/faststart-assets/featured-destinations.css'
ARTWORK_QUERY = 'v=20261229-art2'
# Full source dimensions, not a shared screenshot crop or forced 8:5 ratio.
IMAGES = [
    ('welcome', 1279, 720),
    ('rdtraining', 1279, 720),
    ('funding', 1280, 720),
    ('quantum', 1280, 720),
    ('prospecting', 1280, 720),
    ('bundle', 1672, 941),
    ('compensation', 1837, 856),
    ('resources', 1279, 720),
]
IMAGE_DIMENSIONS = {key: (width, height) for key, width, height in IMAGES}
DESTINATIONS = [
    ('welcome', 'w1-overview', 'week1', 'https://renewalsforlifestyle.com/AA0000/'),
    ('rdtraining', 'w2-overview', 'week2', 'https://dreams.tax/tax-prep.html'),
    ('funding', 'w3-overview', 'week3', 'https://dreams.tax/bank-breezy.html'),
    ('quantum', 'w4-overview', 'week4', 'https://trumark.health/quantum.html'),
    ('prospecting', 'pr-b2bbasics', 'prospecting', 'https://aigeniedatabase.com/gold/'),
    ('bundle', 'tab-marketing', 'marketing', 'https://aileveragelab.pro/bundle/'),
    ('compensation', 'tab-comp', 'comp', 'https://dbrincomecalc.com/compplan/'),
    ('resources', 'tab-calc', 'calc', 'https://dreamsfaststart.com/Top10/'),
]
VIEWPORTS = [(1440, 900), (390, 844), (320, 780)]
FONT_MINIMUMS = {'description': 16, 'bullets': 14, 'desktopTitle': 32,
                 'phoneTitle': 30, 'eyebrow': 12, 'cta': 14, 'disclosure': 12}


def image_url(key):
    return f'/faststart-assets/featured-previews/{key}.webp?{ARTWORK_QUERY}'


def check_image_metadata(key, src, width, height):
    assert src == image_url(key), {'key': key, 'src': src, 'expected': image_url(key)}
    parsed = urlsplit(src)
    assert parsed.path == f'/faststart-assets/featured-previews/{key}.webp', key
    assert parsed.query == ARTWORK_QUERY and parse_qsl(parsed.query) == [('v', '20261229-art2')], key
    assert (width, height) == tuple(str(value) for value in IMAGE_DIMENSIONS[key]), {
        'key': key, 'width': width, 'height': height, 'expected': IMAGE_DIMENSIONS[key]}


def check_highlights(highlights, key):
    assert highlights is not None and highlights.name == 'ul', f'{key}: semantic ul required'
    bullets = highlights.find_all('li', recursive=False)
    assert len(bullets) == 3 and len(highlights.select('li')) == 3, f'{key}: exactly three actual bullets'
    lengths = []
    for bullet in bullets:
        lead = bullet.find('strong', recursive=False)
        assert lead is not None and lead.get_text(' ', strip=True), f'{key}: strong lead-in required'
        text = bullet.get_text(' ', strip=True)
        lead_text = lead.get_text(' ', strip=True)
        assert text.startswith(lead_text), f'{key}: strong text must lead the bullet'
        sentence = text[len(lead_text):].lstrip(' :\u2013\u2014-')
        assert len(sentence) >= 40, f'{key}: explanatory sentence must have 40+ characters: {text!r}'
        assert re.search(r'[.!?][\"\u2019\u201d)\]]*$', sentence), f'{key}: complete sentence required: {text!r}'
        lengths.append(len(text))
    return {'lengths': lengths, 'longest': max(lengths), 'recommendedLongest': 90,
            'meetsLongestRecommendation': max(lengths) >= 90}


def fingerprint(soup):
    def attrs(tag):
        return sorted((key, tuple(value) if isinstance(value, list) else value)
                      for key, value in tag.attrs.items())
    return {
        'text': list(soup.stripped_strings),
        'ids': [tag['id'] for tag in soup.select('[id]')],
        'hrefs': [(tag.name, tag['href']) for tag in soup.select('[href]')],
        'scripts': [(attrs(tag), tag.decode_contents()) for tag in soup.find_all('script')],
        'inputs': [str(tag) for tag in soup.select('input,select,textarea')],
        'footers': [str(tag) for tag in soup.select('footer,[role="contentinfo"],#eco-footer')],
        'handlers': [(tag.name, attrs(tag)) for tag in soup.find_all(True)
                     if any(key.startswith('on') for key in tag.attrs)],
        'dom': [(tag.name, attrs(tag)) for tag in soup.find_all(True)],
    }


def check_baseline():
    baseline = json.loads(BASELINE.read_text())
    after = BeautifulSoup(normalize_training_library_for_legacy(normalize_week4_for_legacy((ROOT / 'index.html').read_text())), 'html.parser')
    cards = after.select('article.fs-featured-destination.card')
    assert len(cards) == 8, f'Expected exactly eight semantic cards, found {len(cards)}'
    assert len(after.select('.fs-featured-destination')) == 8
    assert {item[0] for item in DESTINATIONS} == set(IMAGE_DIMENSIONS)
    links = [tag for tag in after.select('link[href]')
             if '/' + urlsplit(tag['href']).path.lstrip('/') == SHEET]
    assert len(links) == 1 and 'stylesheet' in links[0].get('rel', []), 'Stylesheet link'
    bullet_copy = {}
    for key, section_id, _, destination in DESTINATIONS:
        section = after.find(id=section_id)
        assert section is not None, section_id
        hero = section.select_one('.fs-mini-hero')
        assert hero is not None, section_id
        card = hero.find_next_sibling()
        assert card in cards, f'{key}: card must immediately follow primary mini-hero'
        assert card.get('data-featured') == key, key
        anchor = card.select('a')
        assert len(anchor) == 1 and 'fs-featured-link' in anchor[0].get('class', []), key
        assert anchor[0].get('href') == destination, key
        assert anchor[0].get('target') == '_blank', key
        assert {'noopener', 'noreferrer'} <= set(anchor[0].get('rel', [])), key
        assert len(after.select(f'a[href="{destination}"]')) == 1, f'{key}: duplicate href'
        image = anchor[0].select('img.fs-featured-image')
        assert len(image) == 1, key
        check_image_metadata(key, image[0].get('src'), image[0].get('width'), image[0].get('height'))
        alt = image[0].get('alt', '').strip()
        caption = anchor[0].select_one('.fs-featured-caption')
        assert len(alt) >= 10, f'{key}: meaningful marketing artwork alt required'
        assert caption and caption.get_text(' ', strip=True), f'{key}: artwork caption required'
        assert not re.search(r'screen\s*shot', alt + ' ' + caption.get_text(' ', strip=True), re.I), (
            f'{key}: marketing artwork must not be described as a screenshot')
        assert len(anchor[0].select('h3.fs-featured-title')) == 1, key
        description = anchor[0].select_one('.fs-featured-description')
        assert description and len(description.get_text(' ', strip=True)) >= 30, key
        assert anchor[0].select_one('.fs-featured-cta'), key
        bullet_copy[key] = check_highlights(anchor[0].select_one('.fs-featured-highlights'), key)
    for card in cards:
        card.decompose()
    links[0].decompose()
    # Remove ONLY new articles and stylesheet; the original fixture remains unchanged.
    expected, actual = baseline['hashes'], fingerprint(after)
    for field in expected:
        digest = hashlib.sha256(json.dumps(actual[field], sort_keys=True, separators=(',', ':')).encode()).hexdigest()
        assert digest == expected[field], f'Baseline regression: {field}'
    return {'status': 'passed', 'fields': list(expected), 'sourceCommit': baseline['sourceCommit'],
            'removedArticles': 8, 'bulletCopy': bullet_copy}


def check_artwork_fixture():
    # Optional provenance fixture, but every deployed image must match if it is supplied.
    if not ARTWORK_FIXTURE.exists():
        return {'status': 'skipped', 'reason': 'Optional featured-artwork.json not present.'}
    fixture = json.loads(ARTWORK_FIXTURE.read_text())
    assert isinstance(fixture, dict) and set(fixture) == set(IMAGE_DIMENSIONS), 'Artwork fixture: eight exact keys'
    results = []
    for key, width, height in IMAGES:
        record = fixture[key]
        assert {'sourceFile', 'sourceSHA256', 'width', 'height', 'webpSHA256'} <= set(record), key
        assert isinstance(record['sourceFile'], str) and record['sourceFile'].strip(), key
        assert (record['width'], record['height']) == (width, height), key
        for field in ('sourceSHA256', 'webpSHA256'):
            assert isinstance(record[field], str) and re.fullmatch(r'[0-9a-fA-F]{64}', record[field]), (key, field)
        deployed = ROOT / 'faststart-assets/featured-previews' / f'{key}.webp'
        digest = hashlib.sha256(deployed.read_bytes()).hexdigest()
        assert digest == record['webpSHA256'].lower(), f'{key}: deployed WebP differs from provenance fixture'
        results.append({'key': key, 'sourceFile': record['sourceFile'],
                        'sourceSHA256': record['sourceSHA256'], 'width': width, 'height': height,
                        'webpSHA256': digest, 'deployedFile': str(deployed)})
    return {'status': 'passed', 'fixture': str(ARTWORK_FIXTURE), 'images': results}


GEOMETRY = """article => {
    const image=article.querySelector('.fs-featured-image');
    const title=article.querySelector('.fs-featured-title');
    const list=article.querySelector('.fs-featured-highlights');
    const rect=e=>{const r=e.getBoundingClientRect();return {
        x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
    const font=e=>{const c=getComputedStyle(e);return {
        size:parseFloat(c.fontSize),lineHeight:c.lineHeight,family:c.fontFamily,weight:c.fontWeight};};
    const a=rect(article),i=rect(image),t=rect(title),ic=getComputedStyle(image);
    const number=value=>parseFloat(value)||0;
    const contentWidth=i.width-number(ic.borderLeftWidth)-number(ic.borderRightWidth)
        -number(ic.paddingLeft)-number(ic.paddingRight);
    const contentHeight=i.height-number(ic.borderTopWidth)-number(ic.borderBottomWidth)
        -number(ic.paddingTop)-number(ic.paddingBottom);
    const overflow=[article,...article.querySelectorAll('*')].filter(e=>{
        const r=e.getBoundingClientRect();return r.width &&
        (r.left<a.x-1 || r.right>a.right+1 || r.left < -1 || r.right>innerWidth+1);
    }).map(e=>e.className);
    const lc=getComputedStyle(list);
    const bullets=[...list.children].map(e=>{
        const c=getComputedStyle(e);return {tag:e.tagName,rect:rect(e),font:font(e),
            background:c.backgroundColor,backgroundImage:c.backgroundImage,borderRadius:c.borderRadius,
            borders:[c.borderTopWidth,c.borderRightWidth,c.borderBottomWidth,c.borderLeftWidth].map(number),
            characters:e.textContent.trim().length};
    });
    return {article:a,image:i,title:t,overflow,viewport:innerWidth,
        documentWidth:document.documentElement.scrollWidth,
        loaded:image.complete,naturalWidth:image.naturalWidth,naturalHeight:image.naturalHeight,
        metadata:{src:image.getAttribute('src'),width:image.getAttribute('width'),height:image.getAttribute('height')},
        contentWidth,contentHeight,renderRatio:contentWidth/contentHeight,
        naturalRatio:image.naturalWidth/image.naturalHeight,aspectRatio:ic.aspectRatio,
        fit:ic.objectFit,reduced:matchMedia('(prefers-reduced-motion:reduce)').matches,
        fonts:{title:font(title),description:font(article.querySelector('.fs-featured-description')),
            eyebrow:font(article.querySelector('.fs-featured-eyebrow')),
            cta:font(article.querySelector('.fs-featured-cta')),
            caption:font(article.querySelector('.fs-featured-caption')),
            disclosures:[...article.querySelectorAll('.fs-featured-note,.fs-featured-external')].map(font),
            bullets:bullets.map(b=>b.font)},
        highlights:{tag:list.tagName,display:lc.display,direction:lc.flexDirection,wrap:lc.flexWrap,bullets}};
}"""
FOCUS_STYLE = """el => [el,el.closest('article')].map(e=>{
    const c=getComputedStyle(e);return {outline:c.outlineStyle,width:parseFloat(c.outlineWidth),
        color:c.outlineColor,shadow:c.boxShadow};})"""


def check_font_metrics(info, width, key):
    fonts = info['fonts']
    title_minimum = FONT_MINIMUMS['desktopTitle' if width == 1440 else 'phoneTitle']
    for name, minimum in [('title', title_minimum), ('description', FONT_MINIMUMS['description']),
                          ('eyebrow', FONT_MINIMUMS['eyebrow']), ('cta', FONT_MINIMUMS['cta'])]:
        assert fonts[name]['size'] >= minimum - 0.01, (key, name, minimum, fonts[name])
    assert len(fonts['bullets']) == 3, key
    assert all(font['size'] >= FONT_MINIMUMS['bullets'] - 0.01 for font in fonts['bullets']), (key, fonts)
    assert fonts['disclosures'], f'{key}: disclosure required'
    assert all(font['size'] >= FONT_MINIMUMS['disclosure'] - 0.01 for font in fonts['disclosures']), (key, fonts)


def check_list_geometry(info, key):
    highlights = info['highlights']
    assert highlights['tag'] == 'UL' and len(highlights['bullets']) == 3, (key, highlights)
    if highlights['display'] in ('flex', 'inline-flex'):
        assert highlights['direction'] == 'column', f'{key}: highlights must be a vertical list, not a chip row'
    bullets = highlights['bullets']
    for bullet in bullets:
        assert bullet['tag'] == 'LI' and bullet['rect']['width'] > 0, (key, bullet)
        assert not any(bullet['borders']), f'{key}: highlight bullets must not be bordered chips'
        assert bullet['background'] in ('transparent', 'rgba(0, 0, 0, 0)') and bullet['backgroundImage'] == 'none', (
            f'{key}: highlight bullets must not have chip backgrounds')
    for previous, current in zip(bullets, bullets[1:]):
        assert current['rect']['y'] >= previous['rect']['bottom'] - 1, (key, highlights)
        assert abs(current['rect']['x'] - previous['rect']['x']) <= 1, (key, highlights)


def exercise(page, context, width, theme, item, popup_requests):
    key, section, internal, destination = item
    if width <= 1000:
        if page.locator('[data-open-menu]').get_attribute('aria-expanded') != 'true':
            page.locator('[data-open-menu]').click()
        expect(page.locator('[data-open-menu]')).to_have_attribute('aria-expanded', 'true')
    # Canonical sidebar selector avoids the duplicate Welcome entry elsewhere.
    nav = page.locator(f'.fs-side-nav [data-fs-page="{internal}"]')
    nav.click()  # Real sidebar interaction, never evaluate(el => el.click()).
    expect(nav).to_have_attribute('aria-current', 'page')
    if width <= 1000:
        expect(page.locator('[data-open-menu]')).to_have_attribute('aria-expanded', 'false')
    card = page.locator(f'#{section} article.fs-featured-destination.card')
    expect(card).to_have_count(1)
    expect(card).to_be_visible()
    link = card.locator('a.fs-featured-link')
    expect(card.locator('a')).to_have_count(1)
    expect(link).to_have_attribute('href', destination)
    expect(page.locator(f'a[href="{destination}"]')).to_have_count(1)
    image = card.locator('img.fs-featured-image')
    title = card.locator('h3.fs-featured-title')
    expect(title).to_be_visible()
    assert title.inner_text().strip(), key
    expect(card.locator('.fs-featured-cta')).to_be_visible()
    assert card.locator('.fs-featured-cta').inner_text().strip(), key
    expect(card.locator('ul.fs-featured-highlights')).to_be_visible()
    assert len(card.locator('.fs-featured-description').inner_text().strip()) >= 30, key
    card.scroll_into_view_if_needed()
    image.evaluate('image => image.decode()')
    page.evaluate('() => document.fonts.ready')
    # Inner/outer rectangles and fonts are sampled atomically, even for tall cards.
    info = card.evaluate(GEOMETRY)
    assert info['reduced'] and info['loaded'] and info['fit'] == 'contain', info
    assert (info['naturalWidth'], info['naturalHeight']) == IMAGE_DIMENSIONS[key], info
    check_image_metadata(key, **info['metadata'])
    assert info['contentWidth'] > 0 and info['contentHeight'] > 0, info
    assert abs(info['renderRatio'] - info['naturalRatio']) <= 0.02, f'{key}: distorted artwork: {info}'
    assert not info['overflow'] and info['documentWidth'] <= info['viewport'] + 1, info
    a, i, t = info['article'], info['image'], info['title']
    assert i['width'] > 0 and i['height'] > 0 and t['width'] > 0, info
    # Cards may exceed viewport height; image y may be negative after scrolling.
    assert i['x'] >= a['x'] - 1 and i['right'] <= a['right'] + 1, info
    assert i['y'] >= a['y'] - 1 and i['bottom'] <= a['bottom'] + 1, info
    if width == 1440:
        assert t['x'] >= i['right'] - 1 and t['y'] < i['bottom'], info
    else:
        assert t['y'] >= i['bottom'] - 1 and t['x'] < i['right'], info
    check_font_metrics(info, width, key)
    check_list_geometry(info, key)
    page.mouse.move(0, 0)
    normal = link.evaluate(FOCUS_STYLE)
    link.focus()
    page.keyboard.press('Shift+Tab')
    page.keyboard.press('Tab')
    expect(link).to_be_focused()
    assert link.evaluate('el => el.matches(":focus-visible")'), key
    focused = link.evaluate(FOCUS_STYLE)
    assert any((s['outline'] != 'none' and s['width'] > 0 and
                s['color'] not in ('transparent', 'rgba(0, 0, 0, 0)')) or
               (s['shadow'] != 'none' and s['shadow'] != old['shadow'])
               for s, old in zip(focused, normal)), f'{key}: no visible keyboard focus'
    popup_result = None
    if width == 1440 and theme == 'dark':
        # Workspace glow is mouse-only AND disabled under reduced motion, not keyboard support.
        page.emulate_media(reduced_motion='no-preference')
        title.hover()
        expect(card).to_have_class(re.compile(r'.*\bfs-glowing\b.*'))
        page.mouse.move(0, 0)
        expect(card).not_to_have_class(re.compile(r'.*\bfs-glowing\b.*'))
        page.emulate_media(reduced_motion='reduce')
        title.hover()
        expect(card).not_to_have_class(re.compile(r'.*\bfs-glowing\b.*'))
        page.mouse.move(0, 0)
        popup_requests.clear()
        with page.expect_popup() as opened:
            card.locator('.fs-featured-cta').click()
        popup = opened.value
        popup.wait_for_load_state('domcontentloaded')
        assert popup_requests == [destination], {'expected': destination, 'requests': popup_requests}
        assert popup.locator('#qa-popup-stub').count() == 1
        popup_result = {'requestURL': popup_requests[0], 'stubbed': True, 'externalVerified': False}
        popup.close()
    screenshot = None
    # All eight at desktop dark/390 light, plus the original selected eight frames.
    all_artwork_frame = (width == 1440 and theme == 'dark') or (width == 390 and theme == 'light')
    selected_frame = width in (1440, 390) and (
        theme == 'dark' and key in ('welcome', 'rdtraining', 'resources')
        or theme == 'light' and key == 'welcome')
    if all_artwork_frame or selected_frame:
        card.scroll_into_view_if_needed()
        screenshot = str(OUT / f'{key}-{width}-{theme}.png')
        # Full-card evidence includes explanatory lists even when taller than the viewport.
        card.screenshot(path=screenshot, animations='disabled')
    return {'key': key, 'status': 'passed', 'geometry': info, 'fontMetrics': info['fonts'],
            'keyboardFocus': True, 'popup': popup_result, 'screenshot': screenshot}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    report = {'baseURL': BASE, 'expectedCases': 48, 'results': [], 'pageErrors': [],
              'expectedImages': [{'key': key, 'width': width, 'height': height, 'url': image_url(key)}
                                 for key, width, height in IMAGES],
              'fontMinimumsPx': FONT_MINIMUMS,
              'popupVerification': 'Local request stubs only; external destinations NOT verified.'}
    try:
        report['artworkFixture'] = check_artwork_fixture()  # Verify all deployed hashes before any browser.
        report['baseline'] = check_baseline()  # Original source preservation must also pass before launch.
        with sync_playwright() as p:
            browser = p.chromium.launch(executable_path='/usr/bin/chromium', headless=True,
                args=['--no-sandbox', '--disable-dev-shm-usage'])
            for width, height in VIEWPORTS:
                for theme in ('dark', 'light'):
                    context = browser.new_context(viewport={'width': width, 'height': height},
                        device_scale_factor=1, reduced_motion='reduce')
                    context.set_default_timeout(10000)
                    context.set_default_navigation_timeout(30000)
                    context.add_init_script(f"localStorage.setItem('dbr-faststart-theme', '{theme}')")
                    page, popup_requests = context.new_page(), []
                    def intercept(route):
                        request = route.request
                        # Initial popup navigation can precede creation of its frame.
                        # Match only the eight exact destinations, never the root page.
                        if request.is_navigation_request() and request.url in {item[3] for item in DESTINATIONS}:
                            popup_requests.append(request.url)
                            route.fulfill(status=200, content_type='text/html',
                                body='<title>QA stub</title><p id="qa-popup-stub">No external fetch.</p>')
                        else:
                            route.continue_()
                    # Never install broad request routing or intercept unrelated media/iframes.
                    for destination in DESTINATIONS:
                        context.route(destination[3], intercept)
                    page.on('pageerror', lambda error: report['pageErrors'].append(str(error)))
                    try:
                        page.goto(BASE, wait_until='domcontentloaded')
                        expect(page.locator('html')).to_have_attribute('data-theme', theme)
                        scoped = page.evaluate("""path => {
                            const sheet=[...document.styleSheets].find(s=>s.href && new URL(s.href).pathname===path);
                            if(!sheet)return false;
                            const rules=rs=>[...rs].every(r=>r.type===1 ?
                                r.selectorText.split(',').every(s=>s.includes('.fs-featured-destination')) :
                                r.cssRules && r.type!==7 ? rules(r.cssRules) : true);
                            return rules(sheet.cssRules);
                        }""", SHEET)
                        assert scoped, 'Featured stylesheet must scope all selectors to its cards'
                        for item in DESTINATIONS:
                            result = {'key': item[0], 'viewport': [width, height], 'theme': theme}
                            try:
                                result.update(exercise(page, context, width, theme, item, popup_requests))
                            except Exception as error:
                                result.update(status='failed', error=str(error))
                            report['results'].append(result)
                            print(f"{result['status'].upper()} {width}/{theme}/{item[0]} {result.get('error', '')[:160]}", flush=True)
                            (OUT / 'progress.json').write_text(json.dumps(report, indent=2) + '\n')
                    except Exception as error:
                        report['results'].extend({'key': item[0], 'viewport': [width, height],
                            'theme': theme, 'status': 'failed', 'error': str(error)} for item in DESTINATIONS)
                    finally:
                        context.unroute_all(behavior='ignoreErrors')
                        context.close()
            browser.close()
    except Exception as error:
        report['fatalError'] = str(error)
    finally:
        report['cases'] = len(report['results'])
        report['passed'] = sum(r['status'] == 'passed' for r in report['results'])
        report['screenshots'] = [r['screenshot'] for r in report['results'] if r.get('screenshot')]
        report['popupCases'] = sum(bool(r.get('popup')) for r in report['results'])
        (OUT / 'report.json').write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps({'cases': report['cases'], 'passed': report['passed'], 'report': str(OUT / 'report.json')}))
    assert report['cases'] == report['passed'] == 48 and report['popupCases'] == 8, report
    assert not report['pageErrors'] and not report.get('fatalError'), report


if __name__ == '__main__':
    main()
