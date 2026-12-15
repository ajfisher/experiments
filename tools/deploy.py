"""Plan by default. Only the main-branch publish job can write to AWS."""
import argparse
import mimetypes
import os
import shutil
import subprocess
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import quote
from urllib.request import Request, urlopen

from collection import ROOT, catalogue
from gallery import ORIGIN

BUCKET = 'experiments.ajf.io'
ROOT_FILES = ('experiments.json', 'index.html')


@dataclass
class Release:
    files: list[str]
    paths: list[str]
    manual: list[str]


def plan(dist, items):
    """Only take site files and buildable project folders from a fresh build."""
    paths = ['/', '/index.html', '/experiments.json', '/gallery/*']
    required = [*ROOT_FILES, 'gallery/site.css', 'gallery/site.js', 'gallery/share.jpg', 'gallery/mark.svg']
    folders = ['gallery']
    manual = []
    for slug, item in items.items():
        if item['status'] == 'draft':
            continue
        if item.get('localInputs'):
            print(f'Leaving /{slug}/ under manual management')
            if item['status'] == 'published':
                manual.extend([f'/{slug}/', f'/{slug}/{item["thumbnail"]}'])
            continue
        folders.append(slug)
        paths.extend([f'/{slug}', f'/{slug}/*'])
        required.append(f'{slug}/index.html')
        if 'thumbnail' in item:
            required.append(f'{slug}/{item["thumbnail"]}')

    if dist.is_symlink():
        raise ValueError('Refusing a symlink as the release root')
    files = []
    for folder in folders:
        base = dist / folder
        if base.is_symlink():
            raise ValueError(f'Unexpected symlink: {base}')
        for path in base.rglob('*'):
            relative = path.relative_to(dist)
            if path.is_symlink() or any(part.startswith('.') for part in relative.parts):
                raise ValueError(f'Unexpected release path: {relative}')
            if path.is_file():
                files.append(relative.as_posix())

    for key in required:
        path = dist / key
        if path.is_symlink() or not path.is_file() or not path.stat().st_size:
            raise ValueError(f'Missing or unsafe release file: {key}')

    # No entry point should refer to assets that have not been uploaded yet.
    files.sort(key=lambda key: (key.endswith('.html'), key))
    return Release(files + list(ROOT_FILES), paths, manual)


def stage(dist, release, destination):
    destination.mkdir(parents=True)
    for key in release.files:
        target = destination / key
        target.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(dist / key, target)


def aws(*args):
    return subprocess.check_output(['aws', *args], text=True).strip()


def check_url(path, expected=None):
    request = Request(ORIGIN + quote(path), method='HEAD' if expected is None else 'GET')
    with urlopen(request, timeout=15) as response:
        if response.status != 200 or (expected is not None and response.read() != expected):
            raise RuntimeError(f'Unexpected deployed content at {path}')
    print('Verified', path, flush=True)


def publish(dist, release):
    if (os.getenv('GITHUB_REPOSITORY') != 'ajfisher/experiments' or
            os.getenv('GITHUB_REF') != 'refs/heads/main' or
            os.getenv('GITHUB_EVENT_NAME') not in ('push', 'workflow_dispatch')):
        raise RuntimeError('Publishing requires the main branch workflow')
    distribution = os.environ.get('EXPERIMENTS_DISTRIBUTION')
    if not distribution:
        raise RuntimeError('Missing EXPERIMENTS_DISTRIBUTION')

    for path in release.manual:
        check_url(path)
    for key in release.files:
        mime = mimetypes.guess_type(key)[0] or 'application/octet-stream'
        if mime.startswith('text/'):
            mime += '; charset=utf-8'
        print('Uploading', key, flush=True)
        aws('s3api', 'put-object', '--bucket', BUCKET, '--key', key,
            '--body', str(dist / key), '--content-type', mime, '--cache-control', 'no-cache')

    print('Refreshing CloudFront', flush=True)
    target = ['--distribution-id', distribution]
    invalidation = aws('cloudfront', 'create-invalidation', *target,
                       '--paths', *release.paths, '--query', 'Invalidation.Id', '--output', 'text')
    aws('cloudfront', 'wait', 'invalidation-completed', *target, '--id', invalidation)
    for key in ROOT_FILES:
        check_url('/' if key == 'index.html' else '/' + key, (dist / key).read_bytes())
    for key in release.files:
        if key.endswith('/index.html'):
            expected = (dist / key).read_bytes()
            check_url('/' + key.removesuffix('/index.html'), expected)
            check_url('/' + key.removesuffix('index.html'), expected)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument('--stage', action='store_true', help='Prepare the CI artifact without AWS access')
    mode.add_argument('--publish', action='store_true', help='Publish the downloaded artifact from main')
    args = parser.parse_args()
    dist = ROOT / 'dist'
    release = plan(dist, catalogue(ROOT))
    print('Upload order:', *release.files, sep='\n  ')
    print('Invalidate:', *release.paths)
    if args.stage:
        stage(dist, release, ROOT / 'build/release')
    elif args.publish:
        publish(dist, release)
