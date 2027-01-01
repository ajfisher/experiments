"""Serve one built experiment with an in-memory note overlay on loopback."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from io import BytesIO
from hashlib import sha256
from live import bundle
import base64
import json
import os
from pathlib import Path
import re
import sys
from urllib.parse import unquote, urlsplit

from notes import ROOT, append, log_path, queue

HERE = Path(__file__).resolve().parent
MAX_BYTES = 32768
MAX_IMAGE = 1500000
MAX_REPLAY = 17000


def screenshot(data):
    if not isinstance(data, str) or not data.startswith('data:image/jpeg;base64,'):
        raise ValueError('Expected a JPEG screenshot')
    body = base64.b64decode(data.split(',', 1)[1], validate=True)
    if not (body.startswith(b'\xff\xd8\xff') and body.endswith(b'\xff\xd9') and len(body) <= MAX_IMAGE):
        raise ValueError('Invalid screenshot')
    return body


def note(data, name):
    if not isinstance(data, dict):
        raise ValueError()
    text = data.get('text')
    key = data.get('id')
    context = data.get('context')
    if not isinstance(key, str) or not re.fullmatch('[a-f0-9]{12}', key):
        raise ValueError()
    if not isinstance(text, str) or not text.strip() or len(text) > 4000:
        raise ValueError()
    if not isinstance(context, dict) or len(context) > 16 or any(
        not re.fullmatch('[a-zA-Z]+', k) or not isinstance(v, str) or len(v) > 320
        for k, v in context.items()
    ):
        raise ValueError()
    row = dict(type='note', id=key, project=name, text=text.strip(), context=context,
               dictated=data.get('dictated') is True)
    if 'shareCode' in data:
        code, view = data['shareCode'], data.get('view')
        if (name != 'hearthvale' or not isinstance(code, str) or len(code) >= 16000
                or not re.fullmatch(r'#v1\.[a-zA-Z0-9_-]+', code)
                or not isinstance(view, list) or len(view) != 11
                or any(type(n) not in (int, float) or not -1e10 <= n <= 1e10 for n in view)):
            raise ValueError('Invalid village snapshot')
        row.update(shareCode=code, view=view)
    if 'reopen' in data:
        parent = data['reopen']
        if not isinstance(parent, str) or not re.fullmatch('[a-f0-9]{12}', parent):
            raise ValueError()
        row.update(type='followup', id=parent, submission=key)
    # Reject unpaired surrogates before touching the log.
    json.dumps(row, ensure_ascii=False).encode()
    return row


class Preview(SimpleHTTPRequestHandler):
    timeout = 10

    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        self.send_header('X-Frame-Options', 'DENY')
        self.send_header('X-Content-Type-Options', 'nosniff')
        self.send_header('Cross-Origin-Resource-Policy', 'same-origin')
        super().end_headers()

    def log_message(self, fmt, *args):
        # Never echo URLs, query strings or note text into HTTP logs.
        pass

    def valid_host(self):
        return self.headers.get('Host') == self.server.authority

    def build(self):
        index = Path(self.directory) / 'index.html'
        if index.is_symlink():
            raise FileNotFoundError()
        info = index.stat()
        # Keep only the latest in-memory build, never a cache of game state.
        overlay = HERE / 'overlay.js'
        key = (info.st_ino, info.st_mtime_ns, info.st_size, overlay.stat().st_mtime_ns)
        cached = getattr(self.server, 'cached', None)
        if not cached or cached[0] != key:
            version = sha256(overlay.read_bytes()).hexdigest()
            cached = key, bundle(self.server.project, index.read_bytes(), version)
            self.server.cached = cached
        return cached[1]

    def respond(self, body, content_type, version=None):
        self.send_response(200)
        self.send_header('Content-Type', content_type)
        if version:
            self.send_header('X-Preview-Version', version)
        self.send_header('Content-Length', str(len(body)))
        self.end_headers()
        return BytesIO(body)

    def send_head(self):
        if not self.valid_host():
            return self.send_error(403)
        name = self.server.project
        path = unquote(urlsplit(self.path).path)
        if path == '/':
            self.send_response(302)
            self.send_header('Location', f'/{name}/')
            self.end_headers()
            return None
        if path == '/_feedback/modules.js':
            build = self.build()
            if not build.modules or self.path != path + '?' + build.version:
                return self.send_error(404)
            return self.respond(build.modules, 'text/javascript; charset=utf-8')
        replay = re.fullmatch(r'/_feedback/replay/([a-f0-9]{12})', path)
        if replay:
            if name != 'hearthvale' or self.headers.get('X-Playtest') != name:
                return self.send_error(403)
            item = queue(self.server.log, replay=replay[1])
            if not item:
                return self.send_error(404)
            return self.respond(json.dumps(item).encode(), 'application/json')
        image = re.fullmatch(r'/_feedback/shots/([a-f0-9]{12}\.jpg)', path)
        if image:
            if self.headers.get('X-Playtest') != name:
                return self.send_error(403)
            folder = self.server.log.with_suffix('')
            asset = folder / image[1]
            if folder.is_symlink() or asset.is_symlink() or not asset.is_file():
                return self.send_error(404)
            return self.respond(asset.read_bytes(), 'image/jpeg')
        if path == '/_feedback/queue':
            # A cross-origin browser cannot send this header without a preflight.
            if self.headers.get('X-Playtest') != name:
                return self.send_error(403)
            rows = [dict({k: item[k] for k in ('id', 'text', 'status', 'updated', 'message')},
                         shots=item.get('shots', []), replays=item.get('replays', []))
                    for item in queue(self.server.log).values()]
            try:
                version = self.build().version
            except FileNotFoundError:
                version = None
            return self.respond(json.dumps(rows).encode(), 'application/json', version)
        if path == '/_feedback/overlay.js':
            return self.respond((HERE / 'overlay.js').read_bytes(), 'text/javascript; charset=utf-8')
        if path in (f'/{name}', f'/{name}/', f'/{name}/index.html'):
            try:
                build = self.build()
                html = build.html
            except FileNotFoundError:
                return self.send_error(404, 'Build the experiment first')
            overlay = f'<script src="/_feedback/overlay.js" data-project="{name}" data-version="{build.version}"></script>'.encode()
            end = html.lower().rfind(b'</body>')
            if end < 0:
                end = len(html)
            return self.respond(html[:end] + overlay + html[end:], 'text/html; charset=utf-8')
        # Limit static assets to this project, including after symlink resolution.
        if not path.startswith(f'/{name}/') or '\0' in path:
            return self.send_error(404)
        asset = (Path(self.directory) / path[len(name)+2:]).resolve()
        if not asset.is_relative_to(self.directory) or not asset.is_file():
            return self.send_error(404)
        file = asset.open('rb')
        self.send_response(200)
        self.send_header('Content-Type', self.guess_type(str(asset)))
        self.send_header('Content-Length', str(os.fstat(file.fileno()).st_size))
        self.end_headers()
        return file

    def do_POST(self):
        if not self.valid_host() or self.headers.get('Origin') != 'http://' + self.server.authority:
            return self.send_error(403)
        if self.path not in ('/_feedback/notes', '/_feedback/move', '/_feedback/archive'):
            return self.send_error(404)
        if self.headers.get_content_type() != 'application/json' or 'Transfer-Encoding' in self.headers:
            return self.send_error(415)
        try:
            length = int(self.headers.get('Content-Length', '0'))
            writing = self.path == '/_feedback/notes'
            budget = MAX_BYTES + (MAX_REPLAY if writing and self.server.project=='hearthvale' else 0)
            if not 0 < length <= budget + (MAX_IMAGE * 4 // 3 + 64 if writing else 0):
                return self.send_error(413)
            data = json.loads(self.rfile.read(length))
            image = None
            if writing and isinstance(data, dict) and 'image' in data:
                image = screenshot(data.pop('image'))
                if len(json.dumps(data, ensure_ascii=False).encode()) > budget:
                    return self.send_error(413)
            elif length > budget:
                return self.send_error(413)
            if self.path == '/_feedback/archive':
                if not isinstance(data, dict) or not isinstance(data.get('archived'), bool):
                    raise ValueError('Invalid archive request')
                row = dict(type='archive' if data['archived'] else 'restore', id=data.get('id'))
            elif self.path == '/_feedback/move':
                if not isinstance(data, dict):
                    raise ValueError('Invalid move')
                row = dict(type='move', id=data.get('id'), target=data.get('target'), after=data.get('after'))
            else:
                row = note(data, self.server.project)
            append(self.server.log, row, image)
        except (ValueError, RecursionError):
            return self.send_error(400, 'Invalid note')
        except OSError:
            return self.send_error(500, 'Cannot write local log')
        self.send_response(204)
        self.end_headers()


def preview(name, port, root=ROOT, *, build=None):
    log = log_path(name, root)
    folder = root / build if build is not None else root / 'dist' / name
    # A standalone preview may use another project's public build directory.
    # Never expose the checkout, its private log, or a directory outside it.
    base = root.resolve()
    public = folder.resolve()
    if (not public.is_relative_to(base) or public == base
            or any(part.startswith('.') for part in public.relative_to(base).parts)):
        raise ValueError('Choose a public build directory inside the project')
    if folder.is_symlink() or not (folder / 'index.html').is_file():
        if build is not None:
            raise ValueError('Choose a public build with an index.html')
        raise ValueError(f'Run make build NAME={name} first')
    server = ThreadingHTTPServer(('127.0.0.1', port), partial(Preview, directory=str(public)))
    server.authority = '127.0.0.1:' + str(server.server_port)
    server.project = name
    server.log = log
    return server


if __name__ == '__main__':
    try:
        slug = os.getenv('NAME', '')
        with preview(slug, int(os.getenv('PORT', '8765'))) as http:
            print(f'http://{http.authority}/{slug}/  →  {http.log}', flush=True)
            http.serve_forever()
    except (OSError, ValueError) as error:
        sys.exit(str(error))
    except KeyboardInterrupt:
        pass
