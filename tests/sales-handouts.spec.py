#!/usr/bin/env python3
"""Run: python3 tests/sales-handouts.spec.py [--base-url http://127.0.0.1:8081/].
Requires playwright and beautifulsoup4; Chromium is /usr/bin/chromium. No browser runs on import.
All screenshots, downloads, browser temporary files and report.json stay under the separate QA output directory.
"""
import argparse, hashlib, json, os, re, threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlsplit

HERE = Path('/home/ubuntu/scripts-handouts-qa')
ROOT = Path(__file__).resolve().parents[1]
WATCH = 'https://www.youtube.com/watch?v=WiuIHvF1EB0&list=FLMsC82yXVMSbGarWaLwL4bA&index=5'
EMBED = 'https://www.youtube-nocookie.com/embed/WiuIHvF1EB0?rel=0'
ASSET = '/faststart-assets/sales-handouts/'
KEYS = ('business-owners', 'partners-brokers', 'get-to-no', 'sales-wealth-mastery')
PAGES = (14, 17, 13, 56)
BYTES = (15606901, 20924638, 1034507, 26583408)
SOURCES = ('DBRB2BProspectingBrochure—BusinessOwners(LightEdition).pdf',
           'DBRB2BProspectingBrochure—Partners&Brokers(LightEdition).pdf',
           'GettoNo-ChrisVossSalesPlaybook.pdf', 'DBR_Sales_Wealth_Mastery_Playbook_2026-1.pdf')


def sha(path):
    with Path(path).open('rb') as stream:
        return hashlib.file_digest(stream, 'sha256').hexdigest()


def static_checks(root, baseline):
    from bs4 import BeautifulSoup, Comment, NavigableString
    raw = json.loads((root / 'tests/fixtures/sales-handouts.json').read_text())
    entries = raw.get('handouts', raw) if isinstance(raw, dict) else raw
    entries = ({item['key']: item for item in entries} if isinstance(entries, list) else entries)
    for key, pages, size, source in zip(KEYS, PAGES, BYTES, SOURCES):
        item = entries[key]
        assert item.get('key', key) == key and item['pages'] == pages and item['bytes'] == size, key
        original = Path('/home/ubuntu/upload') / source
        assert item['sourceSHA256'] == item['pdfSHA256'], key + ': original PDF hash'
        if original.exists():
            assert sha(original) == item['sourceSHA256'], key + ': supplied original PDF'
        pdf, cover = root / ASSET.lstrip('/') / (key + '.pdf'), root / ASSET.lstrip('/') / (key + '.webp')
        assert pdf.stat().st_size == size and sha(pdf) == item['pdfSHA256'], key + ': public PDF'
        assert sha(cover) == item['coverSHA256'], key + ': cover hash'
        assert abs(item['width'] / item['height'] / (612 / 792) - 1) <= .03, key + ': native cover ratio'
    after = BeautifulSoup((root / 'index.html').read_text(), 'html.parser')
    before = BeautifulSoup(baseline.read_text(), 'html.parser') if baseline else None
    assert len(after.select('.fs-training-library')) == 2
    for name, panel in (('scripts', '#w1-scripts'), ('resources', '#tab-calc')):
        lib = after.select_one(f"{panel} .fs-training-library[data-library-page='{name}']")
        assert lib is not None, name + ': wrong panel'
    hero = after.select_one('#tab-calc .fs-mini-hero')
    featured = after.select_one('#tab-calc [data-featured="resources"]')
    library = after.select_one('#tab-calc .fs-training-library')
    assert hero.find_next_sibling() is featured and featured.find_next_sibling() is library, 'Resource Hub adjacency'
    assert library.find_next(class_='fs-resource-grid') is not None, 'original galleries missing'
    for tag, attr, value in (('link', 'href', '/faststart-assets/sales-handouts.css?v=20261229-sh1'),
                             ('script', 'src', '/faststart-assets/sales-handouts.js?v=20261229-sh1')):
        nodes = after.find_all(tag, attrs={attr: value})
        assert len(nodes) == 1, value
        nodes[0].decompose()
    for lib in after.select('.fs-training-library'):
        lib.decompose()

    def fingerprint(node):
        if isinstance(node, Comment): return None
        if isinstance(node, NavigableString): return re.sub(r'\s+', ' ', str(node)).strip() or None
        attrs = tuple(sorted((k, tuple(v) if isinstance(v, list) else v) for k, v in node.attrs.items()))
        return (node.name, attrs, tuple(x for child in node.children if (x := fingerprint(child)) is not None))
    digest = lambda value: hashlib.sha256(json.dumps(value, sort_keys=True).encode()).hexdigest()
    expected = json.loads((root / 'tests/fixtures/sales-handouts-baseline.json').read_text())
    assert digest([str(s) for s in after.find_all('script')]) == expected['originalScriptsSHA256'], 'old scripts changed'
    assert digest(fingerprint(after)) == expected['meaningfulDOMSHA256'], 'meaningful baseline DOM changed'
    if before:
        assert fingerprint(before) == fingerprint(after), 'explicit original baseline DOM changed'
    return entries


def case(browser, base, out, entries, width, theme, name, results):
    from playwright.sync_api import expect
    label = f'{name}-{theme}-{width}'
    context = browser.new_context(viewport={'width': width, 'height': 1000}, accept_downloads=True,
                                  reduced_motion='reduce', color_scheme=theme)
    context.add_init_script(f"if (window === window.top) localStorage.setItem('dbr-faststart-theme', {json.dumps(theme)});")
    context.route(EMBED, lambda route: route.fulfill(content_type='text/html', body='<html><body>Local embed test</body></html>'))
    context.route(WATCH, lambda route: route.fulfill(content_type='text/html', body='<html><body>Watch fallback test</body></html>'))
    page = context.new_page()
    errors, bad_http, requests = [], [], []
    page.on('pageerror', lambda error: errors.append(str(error)))
    page.on('response', lambda response: bad_http.append(f'{response.status} {response.url}')
            if response.status >= 400 and urlsplit(response.url).netloc == urlsplit(base).netloc else None)
    page.on('request', lambda request: requests.append(request.url))
    try:
        page.goto(base.rstrip('/') + ('/#week-1-scripts' if name == 'scripts' else '/#resources'), wait_until='domcontentloaded')
        if name == 'resources':
            expect(page.locator('#tab-calc')).to_have_class(re.compile(r'\bactive\b'))
        else:
            expect(page.locator('#tab-week1')).to_have_class(re.compile(r'\bactive\b'))
            expect(page.locator('#w1-scripts')).to_have_class(re.compile(r'\bactive\b'))
            assert page.evaluate('location.hash') in ('#week-1-scripts', '#week-1'), 'scripts hash normalization'
        expect(page.locator('html')).to_have_attribute('data-theme', theme)
        lib = page.locator(f".fs-training-library[data-library-page='{name}']")
        expect(lib).to_be_visible()
        assert page.evaluate("typeof fsLoadTrainingVideo === 'function'")
        expect(lib.locator('iframe')).to_have_count(0)
        assert not any(url.startswith(EMBED.split('?')[0]) or ASSET in url and urlsplit(url).path.endswith('.pdf') for url in requests), 'preloaded iframe/PDF'
        expect(lib.locator('.fs-training-video')).to_have_count(1)
        play, thumb = lib.locator('button.fs-training-play'), lib.locator('button.fs-training-play img')
        expect(play).to_have_attribute('onclick', re.compile(r'^\s*fsLoadTrainingVideo\(this\);?\s*$'))
        def image_checks(image, ratio, dimensions=None, contain=False):
            image.scroll_into_view_if_needed()
            expect(image).to_be_visible()
            page.wait_for_function('(i) => i.complete && i.naturalWidth > 0', arg=image.element_handle())
            data = image.evaluate('(i) => {let r=i.getBoundingClientRect();return [i.naturalWidth,i.naturalHeight,r.width,r.height,getComputedStyle(i).objectFit]}')
            assert abs(data[2] / data[3] / ratio - 1) <= .03, (label, 'display aspect', data)
            assert abs(data[0] / data[1] / ratio - 1) <= .03, (label, 'native aspect', data)
            if dimensions: assert data[:2] == list(dimensions), (label, 'manifest dimensions', data)
            if contain: assert data[4] == 'contain', (label, 'object-fit', data)
        image_checks(thumb, 16 / 9)
        assert thumb.evaluate('(i) => {let a=i.getBoundingClientRect(),b=i.closest("button").getBoundingClientRect();return a.left>=b.left-1&&a.right<=b.right+1&&a.top>=b.top-1&&a.bottom<=b.bottom+1}'), 'thumbnail clipped'
        expect(lib.locator('article.fs-handout-card')).to_have_count(4)
        downloaded = []
        for key in KEYS:
            card = lib.locator(f"article.fs-handout-card[data-handout='{key}']")
            image = card.locator('img.fs-handout-cover')
            expect(image).to_have_attribute('src', ASSET + key + '.webp?v=20261229-sh1')
            item = entries[key]
            image_checks(image, item['width'] / item['height'], (item['width'], item['height']), True)
            text = card.inner_text()
            assert re.search(rf"\b{item['pages']}\s+pages\b", text, re.I), key + ': pages label'
            assert f"{item['bytes'] / 1000000:.1f} MB" in text, key + ': rounded SI file-size label'
            assert card.evaluate('c => {let title=c.querySelector(".fs-handout-title,h3,h4"),desc=c.querySelector(".fs-handout-description,.fs-handout-desc");return title&&title.textContent.trim().length>0&&title.textContent.length<180&&parseFloat(getComputedStyle(title).fontSize)>=20&&(!desc||parseFloat(getComputedStyle(desc).fontSize)>=14)}'), key + ': typography'
            for cls in ('fs-handout-open', 'fs-handout-download'):
                link = card.locator('a.' + cls)
                expect(link).to_have_attribute('href', ASSET + key + '.pdf')
                assert link.evaluate('a => {let r=a.getBoundingClientRect();return r.height>=44&&r.width>=44&&a.textContent.trim().length>0}'), key + ': tappable action'
            opener, download = card.locator('a.fs-handout-open'), card.locator('a.fs-handout-download')
            expect(opener).to_have_attribute('target', '_blank')
            assert 'noopener' in (opener.get_attribute('rel') or '').split()
            expect(download).to_have_attribute('download', key + '.pdf')
            page.mouse.move(0, 0)
            page.wait_for_timeout(250)
            before_hover = card.evaluate('c => getComputedStyle(c).boxShadow')
            card.hover()
            page.wait_for_timeout(250)
            assert card.evaluate('(c,b) => c.matches(":hover")&&getComputedStyle(c).boxShadow!=="none"&&getComputedStyle(c).boxShadow!==b', before_hover), key + ': hover glow'
            opener.focus(); page.keyboard.press('Tab'); page.keyboard.press('Shift+Tab')
            assert opener.evaluate('a => a===document.activeElement&&getComputedStyle(a).outlineStyle!=="none"&&parseFloat(getComputedStyle(a).outlineWidth)>=1'), key + ': keyboard focus outline'
            assert card.evaluate('c => [c,...c.querySelectorAll("h3,h4,p,a")].every(e=>e.scrollWidth<=e.clientWidth+2)'), key + ': clipped text/overflow'
            if width == 1440 and theme == 'dark':
                with page.expect_download(timeout=120000) as pending: download.click()
                transfer = pending.value
                assert transfer.suggested_filename == key + '.pdf' and transfer.failure() is None
                destination = out / 'downloads' / (key + '.pdf')
                transfer.save_as(destination)
                assert destination.stat().st_size == item['bytes'] and sha(destination) == item['sourceSHA256'], key + ': actual download differs'
                downloaded.append(key)
        watch = lib.locator('a.fs-training-watch')
        expect(watch).to_have_attribute('href', WATCH); expect(watch).to_have_attribute('target', '_blank')
        assert 'noopener' in (watch.get_attribute('rel') or '').split()
        if width == 1440 and theme == 'dark':
            with page.expect_popup() as pending: watch.click()
            popup = pending.value; popup.wait_for_load_state('domcontentloaded')
            assert popup.url == WATCH and popup.evaluate('window.opener === null'); popup.close()
        play.click()
        frame = lib.locator('div.fs-training-frame iframe')
        expect(frame).to_have_count(1); expect(frame).to_be_visible(); expect(frame).to_have_attribute('src', EMBED)
        expect(frame).to_have_attribute('referrerpolicy', 'strict-origin-when-cross-origin')
        assert frame.get_attribute('allowfullscreen') is not None and 'autoplay' not in frame.get_attribute('src')
        assert lib.locator('button.fs-training-play').count() == 0 or not play.is_visible(), 'play button not replaced'
        rect = frame.bounding_box(); assert abs(rect['width'] / rect['height'] / (16 / 9) - 1) <= .03
        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth+2'), label + ': page overflow'
        lib.scroll_into_view_if_needed(); lib.locator('article.fs-handout-card').first.scroll_into_view_if_needed()
        page.screenshot(path=str(out / (label + '.png')))
        assert not errors and not bad_http, {'pageerrors': errors, 'local_http_errors': bad_http}
        results.append({'case': label, 'passed': True, 'downloads': downloaded})
    finally:
        context.close()


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=ROOT)
    parser.add_argument('--base-url'); parser.add_argument('--out', type=Path, default=HERE / 'results')
    parser.add_argument('--baseline', type=Path, default=None)
    args = parser.parse_args(); out = args.out.resolve()
    if not out.is_relative_to(HERE) or out == HERE: parser.error('--out must be a subdirectory of ' + str(HERE))
    out.mkdir(parents=True, exist_ok=True); (out / 'downloads').mkdir(exist_ok=True); (out / 'tmp').mkdir(exist_ok=True)
    os.environ['TMPDIR'] = str(out / 'tmp')
    from playwright.sync_api import sync_playwright
    entries = static_checks(args.root.resolve(), args.baseline)
    server = None; results = []
    if not args.base_url:
        server = ThreadingHTTPServer(('127.0.0.1', 0), partial(SimpleHTTPRequestHandler, directory=str(args.root.resolve())))
        threading.Thread(target=server.serve_forever, daemon=True).start()
    base = args.base_url or f'http://127.0.0.1:{server.server_port}'
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(executable_path='/usr/bin/chromium', headless=True, args=['--no-sandbox', '--disable-dev-shm-usage'])
            try:
                for width in (1440, 390, 320):
                    for theme in ('dark', 'light'):
                        for name in ('scripts', 'resources'):
                            print(f'Checking {name} {theme} {width}', flush=True)
                            case(browser, base, out, entries, width, theme, name, results)
            finally: browser.close()
        assert len(results) == 12 and sum(len(r['downloads']) for r in results) == 8
        print('PASS: 12 cases, 12 screenshots, 8 exact-original PDF downloads; baseline preserved.')
    except Exception as error:
        results.append({'passed': False, 'error': str(error)}); raise
    finally:
        (out / 'report.json').write_text(json.dumps(results, indent=2) + '\n')
        if server: server.shutdown(); server.server_close()


if __name__ == '__main__':
    main()
