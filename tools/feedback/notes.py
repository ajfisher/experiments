"""Append-only local notes. Nothing in this directory is a build input."""
import fcntl
import json
import os
from pathlib import Path
import re
import sys
import time
from datetime import datetime, timezone

ROOT = Path(__file__).resolve().parents[2]


def log_path(name, root=ROOT):
    if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', name):
        raise ValueError('Supply NAME=experiment-slug')
    return root / '.local' / 'feedback' / (name + '.jsonl')


def records(file):
    return [json.loads(line) for line in file if line.strip()]


def append(path, event):
    """Serialize submissions and CLI resolutions. A retried POST keeps its ID."""
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with path.open('a+', encoding='utf-8') as file:
        fcntl.flock(file, fcntl.LOCK_EX)
        file.seek(0)
        history = [row for row in records(file) if row['id'] == event['id']]
        if event['type'] == 'done' and not history:
            raise ValueError('Unknown note ID')
        for row in history:
            if row['type'] == event['type']:
                if event['type'] == 'note' and row['text'] != event['text']:
                    raise ValueError('Note already saved with different text')
                return row
        row = dict(event, at=datetime.now(timezone.utc).isoformat(timespec='seconds'))
        file.seek(0, os.SEEK_END)
        file.write(json.dumps(row, ensure_ascii=False) + '\n')
        file.flush()
        os.fsync(file.fileno())
        return row


def pending(path):
    if not path.exists():
        return {}
    with path.open(encoding='utf-8') as file:
        fcntl.flock(file, fcntl.LOCK_SH)
        notes = {}
        for row in records(file):
            if row['type'] == 'note':
                notes[row['id']] = row
            else:
                notes.pop(row['id'], None)
        return notes


def main():
    path = log_path(os.getenv('NAME', ''))
    if os.getenv('DONE'):
        append(path, {'type': 'done', 'id': os.environ['DONE']})
        print('Resolved', os.environ['DONE'])
        return
    watching = '--watch' in sys.argv
    seen = set()
    while True:
        current = pending(path)
        for key, row in current.items():
            if key not in seen:
                print(json.dumps(row, ensure_ascii=False), flush=True)
        if not watching:
            if not current:
                print('No open notes.')
            return
        seen = set(current)
        time.sleep(1)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError) as error:
        sys.exit(str(error))
    except KeyboardInterrupt:
        pass
