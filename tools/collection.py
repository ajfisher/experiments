"""Orchestrate the experiment Makefiles, including the website gallery."""
import json
import os
import re
import subprocess
import sys
import tempfile
from datetime import date
from pathlib import Path

import gallery
from site_analytics import instrument

ROOT = Path(__file__).resolve().parents[1]
SLUG = re.compile(r'[a-z0-9]+(?:-[a-z0-9]+)*')


def validate(data, slug):
    if slug == 'gallery' or not SLUG.fullmatch(slug) or data.get('slug') != slug:
        raise ValueError(f'Invalid or mismatched slug: {slug}')
    if data.get('status') not in ('draft', 'published', 'unlisted'):
        raise ValueError(f'{slug}: unknown status')
    for key in ('timeline', 'featured'):
        if key in data and not isinstance(data[key], bool):
            raise ValueError(f'{slug}: {key} must be true or false')
    for key in ('title', 'description', 'type', 'date'):
        if not isinstance(data.get(key), str) or not data[key].strip():
            raise ValueError(f'{slug}: missing {key}')
    if date.fromisoformat(data['date']).isoformat() != data['date']:
        raise ValueError(f'{slug}: use YYYY-MM-DD')
    for key in ('tags', 'localInputs'):
        items = data.get(key, [])
        if not isinstance(items, list) or any(not isinstance(x, str) or not x.strip() for x in items):
            raise ValueError(f'{slug}: expected a list of strings in {key}')
    files = data.get('localInputs', [])
    if 'thumbnail' in data or data['status'] == 'published':
        files = [*files, data.get('thumbnail')]
    for file in files:
        if not isinstance(file, str) or not re.fullmatch(r'[\w-][\w.-]*(?:/[\w-][\w.-]*)*', file):
            raise ValueError(f'{slug}: invalid asset path {file!r}')


def catalogue(root):
    items = {}
    for folder in sorted((root / 'experiments').iterdir()):
        if folder.name.startswith('.') or not folder.is_dir():
            continue
        if folder.is_symlink() or (folder / '.git').exists():
            raise ValueError(f'{folder}: expected an ordinary project directory')
        data = json.loads((folder / 'experiment.json').read_text())
        validate(data, folder.name)
        for file in ('README.md', 'Makefile'):
            if not (folder / file).is_file():
                raise ValueError(f'{folder}: missing {file}')
        items[folder.name] = data
    if not items:
        raise ValueError('No experiments found')
    return items


def new(root, slug):
    if slug == 'gallery' or not SLUG.fullmatch(slug):
        raise ValueError('Supply NAME=lowercase-slug')
    folder = root / 'experiments' / slug
    folder.mkdir()
    title = slug.replace('-', ' ').title()
    data = dict(slug=slug, title=title, description='Work in progress', date=date.today().isoformat(),
                type='interactive', tags=[], status='draft', featured=False, timeline=False)
    (folder / 'experiment.json').write_text(json.dumps(data, indent=2) + '\n')
    (folder / 'README.md').write_text(f'# {title}\n\nRun `make build NAME={slug}` from the repository root.\n')
    (folder / 'src').mkdir()
    (folder / 'src/index.html').write_text(
        f'<!doctype html>\n<html lang="en"><meta charset="utf-8">\n'
        f'<meta name="viewport" content="width=device-width, initial-scale=1">\n'
        f'<title>{title}</title>\n<h1>{title}</h1>\n</html>\n')
    (folder / 'Makefile').write_text(""".NOTPARALLEL:
.PHONY: dist test
EXPERIMENT_OUTPUT ?= dist
dist:
	mkdir -p "$(EXPERIMENT_OUTPUT)"
	cp src/index.html "$(EXPERIMENT_OUTPUT)/index.html"
test:
	test -s src/index.html
""")
    print(f'Created draft in {folder}')


def select(root, items, name, strict=False):
    if name and name not in items:
        raise ValueError(f'Unknown experiment: {name}')
    selected = []
    for slug, data in items.items():
        if (name and name != slug) or (not name and data['status'] == 'draft'):
            continue
        missing = [f for f in data.get('localInputs', []) if not (root / '.local' / f).is_file()]
        if missing:
            message = f"{slug} needs {', '.join(missing)} in .local/ (see experiment README)"
            if name or strict:
                raise ValueError(message)
            print('Skipping', message, flush=True)
        else:
            selected.append(slug)
    return selected


def make(root, slug, target, **env):
    print(f'\n== {slug} / {target} ==', flush=True)
    subprocess.run(['make', '-C', str(root / 'experiments' / slug), target],
                   env={**os.environ, **env}, check=True)


def replace_output(stage, dest, previous):
    if dest.exists():
        dest.rename(previous)
    try:
        stage.rename(dest)
    except OSError:
        if previous.exists():
            previous.rename(dest)
        raise


def build(root, items, selected, name):
    if not selected:
        raise ValueError('No experiments selected')
    # Isolate all outputs. A failed build never replaces previously usable files.
    with tempfile.TemporaryDirectory(prefix='.experiments-stage-', dir=root) as tmp:
        stage = Path(tmp) / 'next'
        stage.mkdir()
        for slug in selected:
            out = stage / slug
            make(root, slug, 'dist', EXPERIMENT_OUTPUT=str(out))
            required = ['index.html']
            if 'thumbnail' in items[slug]:
                required.append(items[slug]['thumbnail'])
            if out.is_symlink() or any(p.is_symlink() for p in out.rglob('*')):
                raise ValueError(f'{slug}: symlinks are not allowed in hosted output')
            for file in required:
                if not (out / file).is_file() or not (out / file).stat().st_size:
                    raise ValueError(f'{slug}: missing hosted file {file}')
            page = out / 'index.html'
            html = page.read_text(encoding='utf-8')
            tagged = instrument(html, items[slug])
            if tagged != html:
                page.write_text(tagged, encoding='utf-8')
        if not name:
            gallery.render(stage, items, selected)
        dest = root / 'dist'
        if dest.is_symlink():
            raise ValueError('Refusing to write through a dist symlink')
        if name:
            dest.mkdir(exist_ok=True)
            dest, stage = dest / name, stage / name
        replace_output(stage, dest, Path(tmp) / 'previous')
    print('Built:', ', '.join(selected), flush=True)


def main(command, name):
    if command == 'new':
        return new(ROOT, name)
    items = catalogue(ROOT)
    if command == 'gallery':
        if name:
            raise ValueError('The gallery always includes every published experiment')
        with tempfile.TemporaryDirectory(prefix='.experiments-stage-', dir=ROOT) as tmp:
            stage = Path(tmp) / 'gallery'
            gallery.render(stage, items)
            dest = ROOT / 'build' / 'gallery'
            dest.parent.mkdir(exist_ok=True)
            replace_output(stage, dest, Path(tmp) / 'previous')
        print('Built gallery only in build/gallery/')
        return
    if command == 'list':
        for slug, data in items.items():
            print(f"{slug:16} {data['status']:10} {data['title']}")
        return
    if command == 'build-all' and name:
        raise ValueError('Use make build NAME=slug for a single experiment')
    selected = select(ROOT, items, name, command == 'build-all')
    if command == 'check':
        for slug in ([name] if name else items):
            make(ROOT, slug, 'test')
    if command in ('build', 'build-all', 'check'):
        build(ROOT, items, selected, name)
    elif command in ('browser', 'portable'):
        for slug in selected:
            make(ROOT, slug, 'check-dist' if command == 'browser' else 'portable')
    else:
        raise ValueError(f'Unknown command: {command}')


if __name__ == '__main__':
    try:
        main(sys.argv[1], os.environ.get('NAME', ''))
    except (ValueError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(str(error))
