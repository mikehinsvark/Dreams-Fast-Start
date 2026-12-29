"""Run: python3 tests/featured-destinations.spec.py [http://127.0.0.1:8081/].
Requires beautifulsoup4 and playwright; uses installed /usr/bin/chromium.
Popup destinations are request-verified against local stubs, NOT externally verified.
"""
from pathlib import Path
from urllib.parse import urlsplit
import hashlib
import json
import sys
from bs4 import BeautifulSoup, Comment
from playwright.sync_api import sync_playwright, expect

ROOT = Path(__file__).resolve().parents[1]
BASELINE = Path(__file__).parent / 'fixtures/featured-destinations-baseline.json'
OUT = Path('/home/ubuntu/featured-cards-qa')
BASE = sys.argv[1] if len(sys.argv) > 1 else 'http://127.0.0.1:8081/'
SHEET = '/faststart-assets/featured-destinations.css'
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
    after = BeautifulSoup((ROOT / 'index.html').read_text(), 'html.parser')
    cards = after.select('article.fs-featured-destination.card')
    assert len(cards) == 8, f'Expected exactly eight semantic cards, found {len(cards)}'
    assert len(after.select('.fs-featured-destination')) == 8
    links = [tag for tag in after.select('link[href]')
             if '/' + urlsplit(tag['href']).path.lstrip('/') == SHEET]
    assert len(links) == 1 and 'stylesheet' in links[0].get('rel', []), 'Stylesheet link'
    for key, section_id, _, destination in DESTINATIONS:
        section = after.find(id=section_id)
        assert section is not None, section_id
        hero = section.select_one('.fs-mini-hero')
        assert hero is not None, section_id
        card = hero.find_next_sibling()
        assert card in cards, f'{key}: card must immediately follow primary mini-hero'
        anchor = card.select('a')
        assert len(anchor) == 1 and 'fs-featured-link' in anchor[0].get('class', []), key
        assert anchor[0].get('href') == destination, key
        assert anchor[0].get('target') == '_blank', key
        assert {'noopener', 'noreferrer'} <= set(anchor[0].get('rel', [])), key
        assert len(after.select(f'a[href="{destination}"]')) == 1, f'{key}: duplicate href'
        image = anchor[0].select('img.fs-featured-image')
        assert len(image) == 1, key
        assert image[0].get('src') == f'/faststart-assets/featured-previews/{key}.webp', key
        assert image[0].get('alt', '').strip(), f'{key}: meaningful image alt required'
        assert len(anchor[0].select('h3.fs-featured-title')) == 1, key
        description = anchor[0].select_one('.fs-featured-description')
        assert description and len(description.get_text(' ', strip=True)) >= 30, key
        assert anchor[0].select_one('.fs-featured-cta'), key
        assert anchor[0].select_one('.fs-featured-highlights'), key
    for card in cards:
        card.decompose()
    links[0].decompose()
    # Remove ONLY new articles and stylesheet; all existing content remains compared.
    expected, actual = baseline['hashes'], fingerprint(after)
    for field in expected:
        digest = hashlib.sha256(json.dumps(actual[field], sort_keys=True, separators=(',', ':')).encode()).hexdigest()
        assert digest == expected[field], f'Baseline regression: {field}'
    return {'status': 'passed', 'fields': list(expected), 'sourceCommit': baseline['sourceCommit'], 'removedArticles': 8}


GEOMETRY = """article => {
    const image=article.querySelector('.fs-featured-image');
    const title=article.querySelector('.fs-featured-title');
    const rect=e=>{const r=e.getBoundingClientRect();return {
        x:r.x,y:r.y,right:r.right,bottom:r.bottom,width:r.width,height:r.height};};
    const a=rect(article),i=rect(image),t=rect(title);
    const overflow=[article,...article.querySelectorAll('*')].filter(e=>{
        const r=e.getBoundingClientRect();return r.width &&
        (r.left<a.x-1 || r.right>a.right+1 || r.left < -1 || r.right>innerWidth+1);
    }).map(e=>e.className);
    return {article:a,image:i,title:t,overflow,viewport:innerWidth,
        documentWidth:document.documentElement.scrollWidth,
        loaded:image.complete,naturalWidth:image.naturalWidth,naturalHeight:image.naturalHeight,
        fit:getComputedStyle(image).objectFit,reduced:matchMedia('(prefers-reduced-motion:reduce)').matches};
}"""
FOCUS_STYLE = """el => [el,el.closest('article')].map(e=>{
    const c=getComputedStyle(e);return {outline:c.outlineStyle,width:parseFloat(c.outlineWidth),
        color:c.outlineColor,shadow:c.boxShadow};})"""


def exercise(page, context, width, theme, item, popup_requests):
    key, section, internal, destination = item
    if width <= 1000:
        if page.locator('[data-open-menu]').get_attribute('aria-expanded') != 'true':
            page.locator('[data-open-menu]').click()
        expect(page.locator('[data-open-menu]')).to_have_attribute('aria-expanded', 'true')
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
    expect(card.locator('.fs-featured-highlights')).to_be_visible()
    assert len(card.locator('.fs-featured-description').inner_text().strip()) >= 30, key
    card.scroll_into_view_if_needed()
    image.evaluate('image => image.decode()')
    # Inner/outer rectangles are sampled atomically: smooth scrolling cannot split reads.
    info = card.evaluate(GEOMETRY)
    assert info['reduced'] and info['loaded'] and info['fit'] == 'contain', info
    assert (info['naturalWidth'], info['naturalHeight']) == (960, 600), info
    assert not info['overflow'] and info['documentWidth'] <= info['viewport'] + 1, info
    a, i, t = info['article'], info['image'], info['title']
    assert i['width'] > 0 and i['height'] > 0 and t['width'] > 0, info
    assert i['y'] >= a['y'] - 1 and i['bottom'] <= a['bottom'] + 1, info
    if width == 1440:
        assert t['x'] >= i['right'] - 1 and t['y'] < i['bottom'], info
    else:
        assert t['y'] >= i['bottom'] - 1 and t['x'] < i['right'], info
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
        expect(card).to_have_class(__import__('re').compile(r'.*\bfs-glowing\b.*'))
        page.mouse.move(0, 0)
        expect(card).not_to_have_class(__import__('re').compile(r'.*\bfs-glowing\b.*'))
        page.emulate_media(reduced_motion='reduce')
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
    # Eight evidence frames: all three selected cards at desktop/390 dark, plus welcome light.
    if width in (1440, 390) and (theme == 'dark' and key in ('welcome', 'rdtraining', 'resources')
                               or theme == 'light' and key == 'welcome'):
        card.scroll_into_view_if_needed()
        screenshot = str(OUT / f'{key}-{width}-{theme}.png')
        page.screenshot(path=screenshot, animations='disabled')
    return {'key': key, 'status': 'passed', 'geometry': info, 'keyboardFocus': True,
            'popup': popup_result, 'screenshot': screenshot}


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    report = {'baseURL': BASE, 'expectedCases': 48, 'results': [], 'pageErrors': [],
              'popupVerification': 'Local request stubs only; external destinations NOT verified.'}
    try:
        report['baseline'] = check_baseline()  # Must pass before any browser launches.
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
                    # Do not route unrelated third-party media or iframe traffic.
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
        (OUT / 'report.json').write_text(json.dumps(report, indent=2) + '\n')
    print(json.dumps({'cases': report['cases'], 'passed': report['passed'], 'report': str(OUT / 'report.json')}))
    assert report['cases'] == report['passed'] == 48 and not report['pageErrors'] and not report.get('fatalError'), report


if __name__ == '__main__':
    main()
