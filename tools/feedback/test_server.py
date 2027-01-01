import base64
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

    def test_replay(self):
        entry=dict(self.note,shareCode='#v1.Ab_-',view=[0]*11)
        self.assertEqual(self.post(entry),400)
        self.http.project='hearthvale'
        header={'X-Playtest':'hearthvale'}
        self.assertEqual(self.post(dict(entry,shareCode='wrong')),400)
        self.assertEqual(self.post(entry),204)
        self.assertEqual(self.post(entry),204)
        path='/_feedback/replay/'+entry['id']
        self.assertEqual(self.request('GET',path)[0],403)
        self.assertEqual(json.loads(self.request('GET',path,**header)[1])['shareCode'],entry['shareCode'])
        append(self.http.log,dict(type='done',id=entry['id']))
        more=dict(entry,reopen=entry['id'],id='222222222222',shareCode='#v1.New')
        self.assertEqual(self.post(more),204)
        status,payload=self.request('GET','/_feedback/queue',**header)
        self.assertEqual(status,200)
        self.assertNotIn(b'shareCode',payload)
        self.assertEqual(json.loads(payload)[0]['replays'],[entry['id'],more['id']])

    def test_screenshot(self):
        data = b'\xff\xd8\xff\xe0test\xff\xd9'
        prefix = 'data:image/jpeg;base64,'
        image = prefix + base64.b64encode(data).decode()
        snap = dict(self.note, image=image)
        for bad in [False, 'data:text/plain,hello', prefix + '!!!!', prefix + 'YWJj']:
            self.assertEqual(self.post(dict(snap, image=bad)), 400)
        self.assertFalse(self.http.log.exists())
        for _ in range(2):
            self.assertEqual(self.post(snap), 204)
        self.assertNotIn(image, self.http.log.read_text())
        item, = pending(self.http.log).values()
        self.assertEqual(item['shots'], ['111111111111.jpg'])
        path = '/_feedback/shots/' + item['shots'][0]
        self.assertEqual(self.request('GET', path)[0], 403)
        headers = {'X-Playtest': 'sample'}
        self.assertEqual(self.request('GET', path, **headers), (200, data))
        self.assertEqual(self.request('GET', path + '/../../sample.jsonl', **headers)[0], 404)
        append(self.http.log, dict(type='done', id=item['id']))
        self.assertEqual(self.post(dict(snap, id='222222222222', reopen=item['id'])), 204)
        self.assertEqual(pending(self.http.log)[item['id']]['shots'],
                         ['111111111111.jpg', '222222222222.jpg'])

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

    def test_reopen(self):
        self.assertEqual(self.post(self.note), 204)
        extra = dict(self.note, id='222222222222', reopen=self.note['id'], text='More detail')
        self.assertEqual(self.post(extra), 400)
        append(self.http.log, dict(type='done', id=self.note['id']))
        self.assertEqual(self.post(extra), 204)
        self.assertEqual(self.post(extra), 204)
        item, = pending(self.http.log).values()
        self.assertEqual(item['id'], self.note['id'])
        self.assertEqual(item['text'].count('More detail'), 1)
        self.assertIn(self.note['text'], item['text'])
        self.assertEqual(item['status'], 'queued')
        self.assertEqual(self.post(dict(extra, text='New')), 400)

    def test_archive(self):
        self.assertEqual(self.post(self.note), 204)
        key = self.note['id']
        def archive(value):
            return self.request('POST', '/_feedback/archive', json.dumps(dict(id=key, archived=value)),
                                Origin='http://' + self.http.authority, **{'Content-Type': 'application/json'})[0]
        self.assertEqual(archive(True), 400)
        append(self.http.log, dict(type='done', id=key, message='Updated the mill'))
        self.assertEqual(archive('yes'), 400)
        for value in (True, False, True):
            self.assertEqual(archive(value), 204)
            self.assertEqual(archive(value), 204)
            self.assertEqual(pending(self.http.log), {})
            _, data = self.request('GET', '/_feedback/queue', **{'X-Playtest': 'sample'})
            item, = json.loads(data)
            self.assertEqual(item['status'], 'archived' if value else 'done')
            self.assertEqual(item['message'], 'Updated the mill')
        self.assertEqual(len(self.http.log.read_text().splitlines()), 5)
        self.assertEqual(self.post(dict(self.note, id='222222222222', reopen=key, text='Again')), 204)
        self.assertEqual(archive(True), 400)
        self.assertIn('Again', pending(self.http.log)[key]['text'])

    def test_priority(self):
        self.assertEqual(self.post(self.note), 204)
        self.assertEqual(self.post(dict(self.note, id='222222222222')), 204)
        payload = json.dumps(dict(id='222222222222', target=self.note['id'], after=False))
        headers = {'Content-Type': 'application/json'}
        self.assertEqual(self.request('POST', '/_feedback/move', payload, **headers)[0], 403)
        headers['Origin'] = 'http://' + self.http.authority
        self.assertEqual(self.request('POST', '/_feedback/move', payload, **headers)[0], 204)
        self.assertEqual(list(pending(self.http.log)), ['222222222222', self.note['id']])
        append(self.http.log, dict(id='222222222222', type='working'))
        self.assertEqual(pending(self.http.log)['222222222222']['priority'], 1)
        self.assertEqual(self.request('POST', '/_feedback/move', '{}', **headers)[0], 400)

    def test_queue(self):
        url = '/_feedback/queue'
        self.assertEqual(self.request('GET', url)[0], 403)
        self.assertEqual(self.post(self.note), 204)
        for state in ['queued', 'working', 'required', 'working', 'done']:
            if state != 'queued':
                append(self.http.log, dict(type=state, id=self.note['id'], message='Which view?'))
            code, data = self.request('GET', url, **{'X-Playtest': 'sample'})
            self.assertEqual(code, 200)
            item, = json.loads(data)
            self.assertEqual(item['status'], state)
            self.assertNotIn('context', item)
            self.assertEqual(bool(pending(self.http.log)), state != 'done')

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
