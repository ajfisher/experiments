"""Render the public catalogue and a deliberately smaller, opt-in feed."""
from datetime import date
from html import escape
import json
from pathlib import Path
from shutil import copytree
from string import Template

from site_analytics import instrument

ORIGIN = 'https://experiments.ajf.io'
REPO = 'https://github.com/ajfisher/experiments/tree/main/experiments'
ASSETS = Path(__file__).resolve().parents[1] / 'gallery'
TOPICS = ('sound', 'games', 'visuals', 'satire')


def public_items(items):
    return sorted((item for item in items.values() if item['status'] == 'published'),
                  key=lambda x: (-date.fromisoformat(x['date']).toordinal(), x['slug']))


def feed(items):
    entries = []
    for item in public_items(items):
        if item.get('timeline') is not True:
            continue
        url = f"{ORIGIN}/{item['slug']}/"
        entries.append({
            'slug': item['slug'],
            'title': item['title'],
            'date': item['date'],
            'excerpt': item['description'],
            'url': url,
            'image': url + item['thumbnail'],
            'type': item['type'],
            'tags': item.get('tags', []),
        })
    return json.dumps({'version': 1, 'experiments': entries}, ensure_ascii=False, indent=2) + '\n'


def topics(item):
    # Featuring is an editorial choice, independent of project tags.
    selected = ['featured'] if item.get('featured') else []
    return selected + [topic for topic in TOPICS if topic in item.get('tags', [])]


def card(item, local, position):
    slug = item['slug']
    url = ('' if slug in local else ORIGIN) + f'/{slug}/'
    title = escape(item['title'])
    loading = 'eager' if position < 3 else 'lazy'
    stamp = date.fromisoformat(item['date'])
    return f"""
        <article data-topics="{' '.join(topics(item))}">
          <a href="{url}" data-project="{slug}">
            <picture><img src="{url}{item['thumbnail']}" alt="" width="1200" height="630" loading="{loading}"></picture>
            <h2>{title} <svg aria-hidden="true"><use href="#arrow"/></svg></h2>
          </a>
          <p>{escape(item['description'])}</p>
          <footer>
            <span>{escape(item['type'].capitalize())}</span>
            <time datetime="{stamp}">{stamp.day} {stamp:%b %Y}</time>
            <a href="{REPO}/{slug}" aria-label="Source code for {title}"><svg aria-hidden="true"><use href="#code"/></svg>Source</a>
          </footer>
        </article>"""


def render(dest, items, local=()):
    # The feature order is confined to the gallery. Feeds stay chronological.
    visible = public_items(items)
    visible.sort(key=lambda item: not item.get('featured', False))
    filters = []
    for topic in ('', 'featured', *TOPICS):
        count = sum(not topic or topic in topics(item) for item in visible)
        if count:
            label = topic.capitalize() or 'All'
            filters.append(f'<button data-topic="{topic}" aria-pressed="{str(not topic).lower()}">'
                           f'{label}<sup>{count}</sup></button>')
    cards = ''.join(card(item, local, i) for i, item in enumerate(visible))
    template = Template((ASSETS / 'index.html').read_text(encoding='utf-8'))
    html = template.substitute(filters=''.join(filters),
                               cards=cards or '<p>No experiments published yet.</p>')
    dest.mkdir(parents=True, exist_ok=True)
    (dest / 'gallery').mkdir()
    for name in ('site.css', 'site.js', 'mark.svg', 'share.jpg'):
        (dest / 'gallery' / name).write_bytes((ASSETS / name).read_bytes())
    copytree(ASSETS / 'fonts', dest / 'gallery/fonts')
    (dest / 'index.html').write_text(instrument(html), encoding='utf-8')
    (dest / 'experiments.json').write_text(feed(items), encoding='utf-8')
