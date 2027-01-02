"""Embed the same optional tag in hosted pages, including manual builds."""
import json
from html import escape
from pathlib import Path
import sys


def instrument(html, item=None):
    if item and item['status'] == 'draft':
        return html
    slug, date = (item['slug'], item['date']) if item else ('gallery', '')
    source = Path(__file__).with_name('site-analytics.js').read_text(encoding='utf-8')
    tag = (f'<script data-experiment="{escape(slug)}" data-launch="{escape(date)}">\n'
           f'{source}</script>')
    if tag in html:  # A project can apply this before hashing its offline cache.
        return html
    # New projects may use HTML's implicit head.
    pos = html.find('</head>')
    if pos < 0:
        pos = html.index('</title>') + len('</title>')
    return html[:pos] + tag + '\n' + html[pos:]


if __name__ == '__main__':
    metadata = json.loads(Path('experiment.json').read_text(encoding='utf-8'))
    sys.stdout.write(instrument(sys.stdin.read(), metadata))
