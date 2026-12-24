"""Pin only the approved world and base files. No recursive upload or deletion."""
import argparse
import base64
import gzip
import struct
from hashlib import sha256
import json
from pathlib import Path
import subprocess
from urllib.request import urlopen

HERE = Path(__file__).resolve().parents[1]
INPUT = HERE.parents[1] / '.local/yssy/input'
MANIFEST = HERE / 'assets.json'
HOST = 'experiments.ajf.io'
FILES = [f'base/{z}.bin' for z in range(11, 15)] + [
    'world/' + name + '.gz' for name in (
        'airfield.json', 'buildings.json', 'height-coarse.bin', 'height-fine.bin',
        'kerbs.bin', 'lamps.bin', 'misc.json', 'piers.bin', 'roads.json',
        'surface.bin', 'surface2.bin', 'trees.bin',
    )
]


def describe(data):
    return {'size': len(data), 'sha256': sha256(data).hexdigest()}


def check_pack(data):
    x, y, width, height = struct.unpack_from('<4I', data)
    count = width * height
    if not x or not y or not 0 < count <= 1024:
        raise ValueError('Invalid satellite grid')
    offsets = struct.unpack_from(f'<{count+1}I', data, 16)
    if offsets[0] != 4 * (5 + count) or offsets[-1] != len(data):
        raise ValueError('Invalid satellite index')
    for start, end in zip(offsets, offsets[1:]):
        if end <= start or data[start:start+2] != b'\xff\xd8' or data[end-2:end] != b'\xff\xd9':
            raise ValueError('Invalid JPEG bounds')


def manifest():
    sizes = {'height-fine.bin': 3001**2 * 2, 'height-coarse.bin': 1601**2 * 2}
    files = {}
    for name in FILES:
        data = (INPUT / name).read_bytes()
        files[name] = describe(data)
        if name.startswith('base/'):
            check_pack(data)
            continue
        raw = gzip.decompress(data)
        field = Path(name).stem
        if not raw or (field in sizes and len(raw) != sizes[field]):
            raise ValueError(f'Incorrect data size in {name}')
        if field.endswith('.json'):
            decoded = json.loads(raw)
            if field == 'airfield.json':
                mask = decoded['sdf']
                sizes['surface.bin'] = sizes['surface2.bin'] = mask['px'] * mask['py'] * 4
            del decoded
        elif len(raw) % 4 and field not in sizes:
            raise ValueError(f'Expected float32 data in {name}')
        del raw
    version = sha256(json.dumps(files, separators=(',', ':'), sort_keys=True).encode()).hexdigest()[:16]
    return {'version': version, 'files': files}


def aws(*args):
    return subprocess.check_output(['aws', 's3api', *args, '--bucket', HOST, '--output', 'json',
                                    '--no-cli-pager'], text=True)


def upload(prefix, files):
    existing = json.loads(aws('list-objects-v2', '--prefix', prefix))
    present = {o['Key'] for o in existing.get('Contents', [])}
    for name, entry in files.items():
        key = prefix + name
        if key in present:
            print('Already present', key, flush=True)
            continue
        checksum = base64.b64encode(bytes.fromhex(entry['sha256'])).decode()
        print('Creating', key, flush=True)
        aws('put-object', '--key', key, '--body', str(INPUT / name),
            '--if-none-match', '*', '--checksum-sha256', checksum,
            '--content-type', 'application/octet-stream', '--metadata', 'sha256=' + entry['sha256'],
            '--cache-control', 'public, max-age=604800, immutable')


def verify(prefix, files, download=False):
    for name, entry in files.items():
        dest = INPUT / name
        if download and dest.exists():
            if describe(dest.read_bytes()) != entry:
                raise ValueError(f'Different local input {dest}. Move it aside first.')
            continue
        with urlopen(f'https://{HOST}/{prefix}{name}', timeout=40) as response:
            data = response.read(entry['size'] + 1)
        if describe(data) != entry:
            raise ValueError(f'Invalid hosted data for {name}')
        if download:
            dest.parent.mkdir(exist_ok=True, parents=True)
            with dest.open('xb') as stream:
                stream.write(data)
        print('Verified', name, flush=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('action', choices=['pin', 'check', 'publish', 'verify', 'fetch'])
    action = parser.parse_args().action
    if action == 'pin':
        data = manifest()
        MANIFEST.write_text(json.dumps(data, indent=2) + '\n')
    else:
        data = json.loads(MANIFEST.read_text())
    files = data['files']
    if sorted(files) != sorted(FILES):
        raise ValueError('Unexpected list of assets')
    if action in ('check', 'publish') and data != manifest():
        raise ValueError('Inputs differ from the pinned release')
    prefix = f"static/yssy/{data['version']}/"
    print(prefix, len(files), 'files,', sum(f['size'] for f in files.values()), 'bytes', flush=True)
    if action == 'publish':
        upload(prefix, files)
    if action in ('publish', 'verify', 'fetch'):
        verify(prefix, files, action == 'fetch')


if __name__ == '__main__':
    main()
