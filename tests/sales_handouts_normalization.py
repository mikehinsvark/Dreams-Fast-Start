"""Remove only the explicitly authorized two-page additive training library."""
from bs4 import BeautifulSoup


def normalize_training_library_for_legacy(markup):
    soup = BeautifulSoup(markup, 'html.parser')
    sections = soup.select('.fs-training-library')
    if sections:
        assert len(sections) == 2, 'Exactly two authorized collections required'
        for page, parent in [('scripts', 'w1-scripts'), ('resources', 'tab-calc')]:
            section = soup.find(id=page + '-training-kit')
            assert section is not None and section in sections
            assert section.get('data-library-page') == page
            assert section.find_parent(id=parent) is not None
        for section in sections:
            section.decompose()
        for kind, attr, value in [
            ('link', 'href', '/faststart-assets/sales-handouts.css?v=20261229-sh1'),
            ('script', 'src', '/faststart-assets/sales-handouts.js?v=20261229-sh1'),
        ]:
            tags = soup.find_all(kind, attrs={attr: value})
            assert len(tags) == 1, 'One exact training-library asset tag required'
            tags[0].decompose()
    return soup.decode(eventual_encoding=None)
