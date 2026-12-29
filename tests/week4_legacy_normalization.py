"""Keep historical fixtures unchanged while permitting only authorized Week 4 replacements.

This is not a new baseline: the original tab, two Home items and literal route block
come from production a41e46e. Dedicated Week 4 tests validate their replacements.
"""
from pathlib import Path
import json
import re
from bs4 import BeautifulSoup

FIXTURE = Path(__file__).parent / 'fixtures/week4-legacy-normalization.json'


def normalize_week4_for_legacy(markup):
    soup = BeautifulSoup(markup, 'html.parser')
    current = soup.select_one('#tab-week5[data-week4-rebuild]')
    if current is None:
        return markup
    original = json.loads(FIXTURE.read_text())
    current.replace_with(BeautifulSoup(original['tab'], 'html.parser').select_one('#tab-week5'))
    tile = next(x for x in soup.select('#globe-bottom-nav .gbn') if "'week5'" in x.get('onclick', ''))
    oldtile = BeautifulSoup(original['homeTile'], 'html.parser').select_one('.gbn')
    # Restore only changed text nodes; all image/handler/attribute changes remain visible.
    tile.select_one('small').string = oldtile.select_one('small').get_text()
    card = next(x for x in soup.select('#tab-home .card') if "'week5'" in x.get('onclick', ''))
    oldcard = BeautifulSoup(original['homeCard'], 'html.parser').select_one('.card')
    card.select_one('.fs-home-card-title').string = oldcard.select_one('.fs-home-card-title').get_text()
    card.select_one('p').string = oldcard.select_one('p').get_text()
    for tag in soup.select('link[href*="/faststart-assets/week4-rebuild.css"]'):
        tag.decompose()
    found = 0
    for script in soup.select('script'):
        code = script.get_text()
        if 'const SUB_HASH_MAP' in code:
            code, count = re.subn(r'  // Week 4\n.*?(?=\n};)', lambda _: original['routeBlock'], code, flags=re.S)
            assert count == 1, 'Only the Week 4 route block is replaceable'
            script.string = code
            found += 1
    assert found == 1
    return soup.decode(eventual_encoding=None)
