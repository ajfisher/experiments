"""Small isolated fixtures exercise the build contract without launching a browser."""
import json
import tempfile
import unittest
from pathlib import Path

import gallery
from site_analytics import instrument
from collection import build, catalogue, new, select, validate


class CollectionTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.root = Path(tmp.name)
        (self.root / 'experiments').mkdir()
        new(self.root, 'sample')
        self.items = catalogue(self.root)
        self.data = self.items['sample']

    def test_names_and_metadata(self):
        for slug in ('', '..', 'a/b', 'Upper', '-n', 'gallery'):
            with self.assertRaises(ValueError):
                new(self.root, slug)
        with self.assertRaises(FileExistsError):
            new(self.root, 'sample')
        for bad in (dict(status='live'), dict(timeline='false'), dict(featured=1), dict(status='published'), dict(slug='other'),
                    dict(thumbnail='../a'), dict(date='2026-02-31'), dict(localInputs=['/tmp/file'])):
            with self.assertRaises(ValueError):
                validate({**self.data, **bad}, 'sample')

    def test_selection(self):
        self.assertEqual(select(self.root, self.items, ''), [])
        self.assertEqual(select(self.root, self.items, 'sample'), ['sample'])
        self.data.update(status='unlisted', localInputs=['private.mp4'])
        self.assertEqual(select(self.root, self.items, ''), [])
        for name, strict in [('sample', False), ('', True), ('typo', False)]:
            with self.assertRaises(ValueError):
                select(self.root, self.items, name, strict)
        (self.root / '.local').mkdir()
        (self.root / '.local/private.mp4').touch()
        self.assertEqual(select(self.root, self.items, ''), ['sample'])

    def test_featured_filter(self):
        self.assertIs(self.data['featured'], False)
        base = dict(self.data, status='published', date='2026-03-01', thumbnail='card.png',
                    timeline=True, tags=['featured', 'sound'])
        items = {'sample': base, 'draft': dict(base, status='draft', slug='draft', featured=True),
                 'hidden': dict(base, status='unlisted', slug='hidden', featured=True)}
        dest = self.root / 'gallery'
        gallery.render(dest, items)
        html = (dest / 'index.html').read_text()
        self.assertNotIn('data-topic="featured"', html)
        self.assertIn('data-topics="sound"', html)

        for slug, stamp in [('older', '2026-01-01'), ('z', '2026-02-01'), ('a', '2026-02-01')]:
            items[slug] = dict(base, slug=slug, date=stamp, tags=['games'], featured=True)
        dest = self.root / 'with-featured'
        gallery.render(dest, items)
        html = (dest / 'index.html').read_text()
        self.assertIn('data-topic="" aria-pressed="true">All<sup>4</sup>', html)
        self.assertIn('data-topic="featured" aria-pressed="false">Featured<sup>3</sup>', html)
        self.assertLess(html.index('data-topic=""'), html.index('data-topic="featured"'))
        self.assertLess(html.index('data-topic="featured"'), html.index('data-topic="sound"'))
        self.assertEqual(html.count('data-topics="featured games"'), 3)
        order = ['a', 'z', 'older', 'sample']
        positions = [html.index(f'href="{gallery.ORIGIN}/{slug}/"') for slug in order]
        self.assertEqual(positions, sorted(positions))
        feed = json.loads((dest / 'experiments.json').read_text())['experiments']
        self.assertEqual([entry['slug'] for entry in feed], ['sample', 'a', 'z', 'older'])
        self.assertEqual(feed[1]['tags'], ['games'])

    def test_gallery(self):
        item = dict(self.data, status='published', title='A & B', thumbnail='image.png',
                    description='<script>oops</script>', tags=['sound'], date='2026-01-01',
                    timeline=True, localInputs=['private.mov'])
        items = {'sample': item, 'second': dict(item, slug='second', date='2026-02-01'),
                 'third': dict(item, slug='third', timeline=False, featured=True),
                 'hidden': dict(item, slug='hidden', status='unlisted'),
                 'draft': dict(item, slug='draft', status='draft')}
        dest = self.root / 'gallery'
        gallery.render(dest, items, ['sample', 'third'])
        html = (dest / 'index.html').read_text()
        self.assertEqual(html.count('<article '), 3)
        self.assertIn('A &amp; B', html)
        self.assertIn('&lt;script&gt;', html)
        self.assertIn('href="/sample/"', html)
        self.assertIn('href="https://experiments.ajf.io/second/"', html)
        self.assertLess(html.index('href="/third/"'), html.index('href="/sample/"'))
        self.assertNotIn('private.mov', html)
        self.assertNotIn('/draft/', html)
        self.assertNotIn('/hidden/', html)
        feed = (dest / 'experiments.json').read_text()
        self.assertNotIn('private.mov', feed)
        entries = json.loads(feed)['experiments']
        self.assertEqual([x['slug'] for x in entries], ['second', 'sample'])
        self.assertEqual(entries[1]['image'], 'https://experiments.ajf.io/sample/image.png')
        del item['timeline']
        self.assertEqual(json.loads(gallery.feed({'sample': item}))['experiments'], [])

    def test_analytics(self):
        source = '<title>Sample</title><h1>Sample</h1>'
        self.assertEqual(instrument(source, self.data), source)
        public = {**self.data, 'status': 'unlisted'}
        page = instrument(source, public)
        self.assertEqual(page.count('data-experiment="sample"'), 1)
        self.assertEqual(instrument(page, public), page)
        self.assertIn('data-experiment="gallery"', instrument(source))
        self.data.update(public)
        build(self.root, self.items, ['sample'], 'sample')
        hosted = self.root / 'dist/sample/index.html'
        self.assertIn('data-experiment="sample"', hosted.read_text())
        raw = self.root / 'experiments/sample/src/index.html'
        self.assertNotIn('googletagmanager', raw.read_text())

    def test_staging(self):
        dest = self.root / 'dist'
        dest.mkdir()
        (dest / 'other').touch()
        (dest / 'index.html').write_text('existing')
        build(self.root, self.items, ['sample'], 'sample')
        page = dest / 'sample/index.html'
        self.assertIn('Sample', page.read_text())
        self.assertTrue((dest / 'other').exists())
        self.assertEqual((dest / 'index.html').read_text(), 'existing')
        self.data['thumbnail'] = 'missing.jpg'
        with self.assertRaisesRegex(ValueError, 'missing.jpg'):
            build(self.root, self.items, ['sample'], '')
        self.assertIn('Sample', page.read_text())
        del self.data['thumbnail']
        build(self.root, self.items, ['sample'], '')
        self.assertFalse((dest / 'other').exists())
        self.assertIn('No experiments published', (dest / 'index.html').read_text())


if __name__ == '__main__':
    unittest.main(verbosity=2)
