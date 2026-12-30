"""Exercise the exported skill in isolation from experiments and real logs."""
import http.client
import json
from pathlib import Path
import selectors
import signal
import subprocess
import sys
import tempfile
import unittest
from urllib.parse import urlsplit
from zipfile import ZipFile

from pack_genie import pack
from server import preview


class StarterTests(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.directory = Path(tmp.name)
        with ZipFile(pack(self.directory / 'starter.zip')) as archive:
            self.files = set(archive.namelist())
            archive.extractall(self.directory)
        self.repo = self.directory / 'genie'
        self.cli = self.repo / 'skills/genie/scripts/genie.py'
        self.target = self.directory / 'other checkout'
        self.target.mkdir()

    def command(self, *args, root=None):
        return [sys.executable, '-I', self.cli, '--root', root or self.target,
                '--project', 'lamp', *args]

    def run_cli(self, *args, root=None, ok=True):
        proc = subprocess.run(self.command(*args, root=root), cwd=self.directory,
                              capture_output=True, text=True, timeout=4)
        self.assertEqual(proc.returncode == 0, ok, proc.stderr)
        return proc.stdout

    def test_package(self):
        self.assertEqual(self.files, {
            'genie/.gitignore', 'genie/README.md', 'genie/examples/lamp/index.html',
            'genie/skills/genie/SKILL.md', 'genie/skills/genie/scripts/genie.py',
            *('genie/skills/genie/scripts/runtime/' + name for name in
              ['notes.py', 'server.py', 'overlay.js', 'live.py', 'test_server.py']),
        })
        self.assertIn('.local/', (self.repo / '.gitignore').read_text())
        self.assertEqual(json.loads(self.run_cli('queue')), [])
        self.assertFalse((self.target / '.local').exists())

    def test_scope(self):
        for folder in [self.target, self.target / '.local', self.directory / 'external']:
            folder.mkdir(exist_ok=True)
            (folder / 'index.html').write_text('private')
            with self.assertRaises(ValueError):
                with preview('lamp', 0, self.target, build=folder):
                    self.fail('Public build boundary was not enforced')
        (self.target / '.local/feedback').symlink_to(self.repo, target_is_directory=True)
        self.run_cli('queue', ok=False)

    def test_preview_and_queue(self):
        build = self.target / 'public'
        build.mkdir()
        index = build / 'index.html'
        original = (self.repo / 'examples/lamp/index.html').read_bytes()
        index.write_bytes(original)
        # The executable, target checkout and caller are all different paths.
        with subprocess.Popen(self.command('preview', '--build', 'public', '--port', '0'),
                              cwd=self.directory, stdout=subprocess.PIPE, text=True) as proc:
            try:
                with selectors.DefaultSelector() as poll:
                    poll.register(proc.stdout, selectors.EVENT_READ)
                    self.assertTrue(poll.select(4), 'Preview did not start')
                url = urlsplit(proc.stdout.readline().strip())
                self.assertEqual(url.hostname, '127.0.0.1')
                self.assertEqual(url.path, '/lamp/')
                client = http.client.HTTPConnection(url.netloc, timeout=3)
                self.addCleanup(client.close)
                client.request('GET', url.path)
                html = client.getresponse().read()
                self.assertIn(b'/_feedback/overlay.js', html)
                self.assertEqual(index.read_bytes(), original)
                self.assertNotIn(b'/_feedback/', original)
                key = 'abcd01234567'
                record = dict(text='Remember the lamp', id=key, context={'viewport': '390x844'})
                client.request('POST', '/_feedback/notes', json.dumps(record),
                               {'Content-Type': 'application/json', 'Origin': 'http://' + url.netloc})
                self.assertEqual(client.getresponse().status, 204)
                note, = json.loads(self.run_cli('queue'))
                self.assertEqual((note['id'], note['status']), (key, 'queued'))
                self.assertEqual(json.loads(self.run_cli('queue', root=self.repo)), [])
                for state, message in [('working', 'Verifying'), ('required', 'Which tab?'),
                                       ('done', 'Checked in two tabs')]:
                    self.run_cli('status', key, state, message)
                    client.request('GET', '/_feedback/queue', headers={'X-Playtest': 'lamp'})
                    row, = json.loads(client.getresponse().read())
                    self.assertEqual((row['status'], row['message']), (state, message))
                    self.assertNotIn('context', row)
                self.assertEqual(json.loads(self.run_cli('queue')), [])
                self.run_cli('status', key, 'working', 'Stale update', ok=False)
            finally:
                if proc.poll() is None:
                    proc.send_signal(signal.SIGINT)
                    try:
                        proc.wait(timeout=2)
                    except subprocess.TimeoutExpired:
                        proc.kill()
                        proc.wait()
        self.assertEqual(proc.returncode, 0)


if __name__ == '__main__':
    unittest.main()
