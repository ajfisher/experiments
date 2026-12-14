"""Small isolated fixtures exercise the build contract without launching a browser."""
import tempfile
import unittest
from pathlib import Path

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
        for slug in ('', '..', 'a/b', 'Upper', '-n'):
            with self.assertRaises(ValueError):
                new(self.root, slug)
        with self.assertRaises(FileExistsError):
            new(self.root, 'sample')
        for bad in (dict(status='live'), dict(status='published'), dict(slug='other'),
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

    def test_staging(self):
        dest = self.root / 'dist'
        dest.mkdir()
        (dest / 'other').touch()
        build(self.root, self.items, ['sample'], 'sample')
        page = dest / 'sample/index.html'
        self.assertIn('Sample', page.read_text())
        self.assertTrue((dest / 'other').exists())
        self.data['thumbnail'] = 'missing.jpg'
        with self.assertRaisesRegex(ValueError, 'missing.jpg'):
            build(self.root, self.items, ['sample'], '')
        self.assertIn('Sample', page.read_text())
        del self.data['thumbnail']
        build(self.root, self.items, ['sample'], '')
        self.assertFalse((dest / 'other').exists())


if __name__ == '__main__':
    unittest.main(verbosity=2)
