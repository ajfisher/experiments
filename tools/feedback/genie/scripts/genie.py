"""Genie preview and queue CLI. The target project owns all state."""
import argparse
import json
from pathlib import Path
import sys

# The extracted skill bundles this runtime. The source tree shares it with Make.
HERE = Path(__file__).resolve().parent
RUNTIME = HERE / 'runtime'
sys.path.insert(0, str(RUNTIME if RUNTIME.is_dir() else HERE.parents[1]))
from notes import STATES, append, log_path, pending
from server import preview


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=Path.cwd(), help='target checkout')
    parser.add_argument('--project', required=True, help='lowercase local project slug')
    commands = parser.add_subparsers(dest='command', required=True)
    serve = commands.add_parser('preview', help='serve one public build on loopback')
    serve.add_argument('--build', help='public directory inside root, default dist/<project>')
    serve.add_argument('--port', type=int, default=8765, help='use 0 for an available port')
    commands.add_parser('queue', help='print pending entries in priority order as JSON')
    status = commands.add_parser('status', help='update one pending note')
    status.add_argument('id')
    status.add_argument('state', choices=STATES)
    status.add_argument('message', help='short progress update, question or test result')
    args = parser.parse_args()
    root = args.root.resolve(strict=True)
    if not root.is_dir():
        parser.error('The target must be a directory')
    path = log_path(args.project, root)
    if any(p.is_symlink() for p in (root / '.local', path.parent, path, path.with_suffix(''))):
        parser.error('Use a local feedback directory without symlinks')
    if args.command == 'preview':
        if not 0 <= args.port <= 65535:
            parser.error('Port must be between 0 and 65535')
        with preview(args.project, args.port, root, build=args.build) as server:
            print(f'http://{server.authority}/{args.project}/', flush=True)
            server.serve_forever()
    elif args.command == 'queue':
        print(json.dumps(list(pending(path).values())))
    else:
        if args.id not in pending(path):
            parser.error('Select an open note from this project’s queue')
        if not args.message.strip() or len(args.message) > 500:
            parser.error('Supply 1–500 characters of status text')
        append(path, dict(type=args.state, id=args.id, message=args.message.strip()))
        print(args.id, args.state)


if __name__ == '__main__':
    try:
        main()
    except (ValueError, OSError) as error:
        sys.exit(str(error))
    except KeyboardInterrupt:
        pass
