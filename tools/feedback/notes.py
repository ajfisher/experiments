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
STATES = ('queued', 'working', 'required', 'done')
FILING = {'archive': 'archived', 'restore': 'done'}


def log_path(name, root=ROOT):
    if not re.fullmatch(r'[a-z0-9]+(?:-[a-z0-9]+)*', name):
        raise ValueError('Supply NAME=experiment-slug')
    return root / '.local' / 'feedback' / (name + '.jsonl')


def records(file):
    return [json.loads(line) for line in file if line.strip()]


def append(path, event, image=None):
    """Serialize submissions and CLI resolutions. A retried POST keeps its ID."""
    path.parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    with path.open('a+', encoding='utf-8') as file:
        fcntl.flock(file, fcntl.LOCK_EX)
        file.seek(0)
        events = records(file)
        history = [row for row in events if row['id'] == event['id']]
        if image is not None:
            key = event.get('submission', event['id'])
            if event['type'] not in ('note', 'followup') or not re.fullmatch('[a-f0-9]{12}', key):
                raise ValueError('Invalid attachment')
            event = dict(event, shot=key + '.jpg')
        if event['type'] == 'move':
            target = event.get('target')
            if (event['id'] == target or not isinstance(event.get('after'), bool)
                    or not any(r['id'] == target and r['type'] == 'note' for r in events)):
                raise ValueError('Invalid priority target')
        if event['type'] != 'note' and not history:
            raise ValueError('Unknown note ID')
        if event['type'] in FILING or event['type'] == 'followup':
            latest = next(row for row in reversed(history) if row['type'] != 'move')
            completed = latest['type'] == 'done' or latest['type'] in FILING
        if event['type'] in FILING:
            if not completed:
                raise ValueError('Only completed notes can be archived or restored')
            if FILING.get(latest['type'], 'done') == FILING[event['type']]:
                return latest
        if event['type'] == 'followup':
            for row in history:
                if row.get('submission') == event['submission']:
                    if row['text'] != event['text'] or row.get('shot') != event.get('shot'):
                        raise ValueError('Follow-up already saved with different text')
                    return row
            if not completed:
                raise ValueError('Only completed notes can be reopened')
        if event['type'] not in ('note', 'move', 'followup', *FILING, *STATES):
            raise ValueError('Use queued, working, required or done')
        if event['type'] == 'required' and not event.get('message', '').strip():
            raise ValueError('Include a question in MESSAGE')
        for row in history if event['type'] == 'note' else history[-1:]:
            if event['type'] != 'move' and row['type'] == event['type'] and row.get('message', '') == event.get('message', ''):
                if event['type'] == 'note' and (row['text'] != event['text']
                                                or row.get('shot') != event.get('shot')):
                    raise ValueError('Note already saved with different text')
                return row
        row = dict(event, at=datetime.now(timezone.utc).isoformat(timespec='seconds'))
        if image is not None:
            directory = path.with_suffix('')
            directory.mkdir(mode=0o700, exist_ok=True)
            if directory.is_symlink():
                raise ValueError('Invalid attachment directory')
            target = directory / event['shot']
            if target.is_symlink():
                raise ValueError('Invalid attachment')
            if target.exists():
                if target.read_bytes() != image:
                    raise ValueError('Attachment ID already used')
            else:
                with target.open('xb') as capture:
                    capture.write(image)
                    capture.flush()
                    os.fsync(capture.fileno())
        file.seek(0, os.SEEK_END)
        file.write(json.dumps(row, ensure_ascii=False) + '\n')
        file.flush()
        os.fsync(file.fileno())
        return row


def queue(path, replay=None):
    if not path.exists():
        return {}
    with path.open(encoding='utf-8') as file:
        fcntl.flock(file, fcntl.LOCK_SH)
        notes = {}
        order = []
        for row in records(file):
            submission = row.get('submission', row['id'])
            if replay:
                if submission == replay and row.get('shareCode'):
                    return {k: row[k] for k in ('shareCode', 'view')}
                continue
            has_replay = row.pop('shareCode', None)
            row.pop('view', None)
            if row['type'] == 'note':
                order.append(row['id'])
                notes[row['id']] = dict(row, status='queued', message='', updated=row['at'])
            elif row['type'] == 'followup':
                item = notes[row['id']]
                item['text'] += '\n\nFollow-up · ' + row['text']
                item.update(status='queued', updated=row['at'], message='Reopened',
                            context=row['context'], dictated=row['dictated'])
            elif row['type'] == 'move':
                order.remove(row['id'])
                order.insert(order.index(row['target']) + row['after'], row['id'])
            elif row['type'] in FILING:
                notes[row['id']].update(status=FILING[row['type']], updated=row['at'])
            else:
                notes[row['id']].update(status=row['type'], message=row.get('message', ''), updated=row['at'])
            if has_replay:
                notes[row['id']].setdefault('replays', []).append(submission)
            if row.get('shot'):
                notes[row['id']].setdefault('shots', []).append(row['shot'])
        return {key: notes[key] for key in order}


def pending(path):
    items = [row for row in queue(path).values() if row['status'] not in ('done', 'archived')]
    return {row['id']: dict(row, priority=i) for i, row in enumerate(items, 1)}


def main():
    path = log_path(os.getenv('NAME', ''))
    key = os.getenv('DONE') or os.getenv('NOTE')
    if key:
        status = 'done' if os.getenv('DONE') else os.getenv('STATUS', '')
        if status not in STATES:
            raise ValueError('Use queued, working, required or done')
        append(path, dict(type=status, id=key, message=os.getenv('MESSAGE', '').strip()))
        print(key, status)
        return
    watching = '--watch' in sys.argv
    seen = {}
    while True:
        current = pending(path)
        for key, row in current.items():
            if seen.get(key) != row:
                print(json.dumps(row, ensure_ascii=False), flush=True)
        if not watching:
            if not current:
                print('No open notes.')
            return
        seen = current
        time.sleep(1)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError) as error:
        sys.exit(str(error))
    except KeyboardInterrupt:
        pass
