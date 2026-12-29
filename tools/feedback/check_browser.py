"""Give browser checks an ephemeral port and their own disposable log."""
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import threading

from notes import append, log_path, pending
from server import HERE, preview

name = os.environ['NAME']
with tempfile.TemporaryDirectory() as tmp, preview(name, 0) as http:
    http.log = log_path(name, Path(tmp))
    if '--reopen' in sys.argv:
        append(http.log, dict(type='note', id='222222222222', text='Original'))
        append(http.log, dict(type='done', id='222222222222'))
    thread = threading.Thread(target=http.serve_forever, args=(0.05,))
    thread.start()
    try:
        subprocess.run(['node', HERE / 'browser.cjs', f'http://{http.authority}/{name}/', *sys.argv[1:]], check=True)
        rows = list(pending(http.log).values())
        if '--reopen' in sys.argv:
            row, = rows
            assert row['id'] == '222222222222' and row['text'] == 'Original\n\nFollow-up · A follow-up'
            print('Verified reopened note and original history.')
            sys.exit(0)
        spoken = rows.pop()
        assert spoken['text'] == 'Follow the miller today' and spoken['dictated']
        if '--speech' not in sys.argv:
            typed = rows.pop()
            assert typed['text'] == 'A villager walks west' and not typed['dictated']
            if name == 'hearthvale':
                shot, = typed['shots']
                assert (http.log.with_suffix('') / shot).stat().st_size > 30000
                assert typed['context']['following'] and typed['context']['date'] == 'Spring, Year 1'
        assert not rows
        print('Verified saved feedback in the temporary log.')
    finally:
        http.shutdown()
        thread.join()
