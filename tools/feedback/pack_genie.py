"""Stage a source-only Genie import. No worktrees, logs, recordings or credentials."""
from pathlib import Path
import tempfile
from zipfile import ZIP_DEFLATED, ZipFile, ZipInfo

HERE = Path(__file__).resolve().parent
OUT = HERE.parents[1] / 'exports' / 'genie-starter.zip'
RUNTIME = ('notes.py', 'server.py', 'live.py', 'overlay.js', 'test_server.py')
FILES = {
    'README.md': 'GENIE_HANDOFF.md',
    'examples/lamp/index.html': 'genie/example/index.html',
    'skills/genie/SKILL.md': 'genie/SKILL.md',
    'skills/genie/scripts/genie.py': 'genie/scripts/genie.py',
    **{'skills/genie/scripts/runtime/' + name: name for name in RUNTIME},
}


def pack(target=OUT):
    target.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.TemporaryDirectory(dir=target.parent) as tmp:
        output = Path(tmp) / 'source.zip'
        with ZipFile(output, 'w') as archive:
            for name, source in FILES.items():
                path = HERE / source
                if path.is_symlink() or path.resolve() != path or not path.is_file():
                    raise ValueError(f'Expected a regular source file at {source}')
                archive.writestr(ZipInfo('genie/' + name), path.read_bytes(), ZIP_DEFLATED)
            archive.writestr(ZipInfo('genie/.gitignore'), '.local/\n__pycache__/\n*.pyc\n.env\n.env.*\n')
        output.replace(target)
    return target


if __name__ == '__main__':
    print(pack())
