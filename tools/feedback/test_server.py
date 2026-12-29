import http.client
import json
from pathlib import Path
import tempfile
import threading
import unittest

from notes import append, log_path, pending
from server import preview


class FeedbackTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)
        self.build = self.root / 'dist/sample'
        self.build.mkdir(parents=True)
        (self.build / 'index.html').write_text('<body>demo</body>')
        self.http = preview('sample', 0, self.root)
        worker = threading.Thread(target=self.http.serve_forever, args=(0.02,))
        worker.start()
        self.addCleanup(self.http.server_close)
        self.addCleanup(worker.join)
        self.addCleanup(self.http.shutdown)
        self.note = dict(id='111111111111', text='A note\nwith two lines 🌲', context={'date': 'Spring'})

    def request(self, method, path, payload=None, **headers):
        client = http.client.HTTPConnection(self.http.authority, timeout=2)
        try:
            client.request(method, path, payload, headers)
            response = client.getresponse()
            return response.status, response.read()
        finally:
            client.close()

    def post(self, entry, origin=None):
        return self.request('POST', '/_feedback/notes', json.dumps(entry),
                            Origin=origin or 'http://' + self.http.authority,
                            **{'Content-Type': 'application/json'})[0]

    def test_log(self):
        self.assertEqual(self.post(self.note), 204)
        self.assertEqual(self.post(self.note), 204)
        self.assertEqual(self.post(dict(self.note, text='Changed')), 400)
        path = self.http.log
        self.assertEqual(len(path.read_text().splitlines()), 1)
        saved, = pending(path).values()
        self.assertEqual(saved['text'], self.note['text'])
        self.assertEqual(saved['project'], 'sample')
        self.assertEqual(saved['context'], self.note['context'])
        append(path, dict(type='done', id=saved['id']))
        self.assertEqual(pending(path), {})
        self.assertEqual(self.post(self.note), 204)
        self.assertEqual(len(path.read_text().splitlines()), 2)
        with self.assertRaises(ValueError):
            append(path, dict(type='done', id='abc'))

    def test_injection_only_in_preview(self):
        for path in ['/sample', '/sample/', '/sample/index.html?demo=1']:
            status, page = self.request('GET', path)
            self.assertEqual(status, 200)
            self.assertIn(b'/_feedback/overlay.js', page)
        self.assertEqual((self.build / 'index.html').read_bytes(), b'<body>demo</body>')
        (self.build / 'asset.js').write_text('asset')
        self.assertEqual(self.request('GET', '/sample/asset.js'), (200, b'asset'))
        self.assertFalse(self.http.log.exists())

    def test_private(self):
        self.assertEqual(self.post(self.note, 'https://example.org'), 403)
        self.assertEqual(self.request('GET', '/sample/', Host='example.org')[0], 403)
        for data in [None, [], {}, *[dict(self.note, text=t) for t in [' ', None, 'x'*4001]]]:
            self.assertEqual(self.post(data), 400)
        self.assertFalse(self.http.log.exists())
        self.assertEqual(self.post(self.note), 204)
        (self.build / 'link').symlink_to(self.http.log)
        for path in ['/_feedback/notes', '/.local/feedback/sample.jsonl', '/sample/link',
                     '/sample/../../.local/feedback/sample.jsonl']:
            self.assertEqual(self.request('GET', path)[0], 404)
        with self.assertRaises(ValueError):
            log_path('../sample', self.root)


if __name__ == '__main__':
    unittest.main(verbosity=2)
