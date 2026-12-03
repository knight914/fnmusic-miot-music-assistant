"""Export a separate HACS repository and a manual-install ZIP; no network."""
import argparse
import hashlib
import json
from pathlib import Path
import re
import shutil
from zipfile import ZipFile, ZipInfo

ROOT = Path(__file__).resolve().parents[1]
DOMAIN = 'xiaomi_speaker_ma_companion'
COMPONENT = Path('custom_components') / DOMAIN
TEMPLATE = ROOT / 'packaging' / 'companion'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('output', type=Path, help='New directory outside the source checkout')
    output = parser.parse_args().output.resolve()
    if output.is_relative_to(ROOT) or output.exists():
        parser.error('output must be a new directory outside the source checkout')
    manifest = json.loads((ROOT / COMPONENT / 'manifest.json').read_text())
    version = manifest['version']
    hacs = json.loads((TEMPLATE / 'hacs.json').read_text())
    if manifest['domain'] != DOMAIN or manifest['name'] != hacs['name'] or not re.fullmatch(r'\d+\.\d+\.\d+', version):
        raise SystemExit('Invalid or inconsistent release metadata')
    source = output / 'repository'
    (source / COMPONENT).mkdir(parents=True)
    for file in sorted((ROOT / COMPONENT).rglob('*')):
        if file.is_file() and file.suffix in {'.py', '.json'} and '__pycache__' not in file.parts:
            dest = source / file.relative_to(ROOT)
            dest.parent.mkdir(parents=True, exist_ok=True)
            shutil.copyfile(file, dest)
    for name in ('README.md', 'hacs.json'):
        shutil.copyfile(TEMPLATE / name, source / name)
    shutil.copyfile(ROOT / 'LICENSE', source / 'LICENSE')
    archive = output / f'{DOMAIN}-{version}.zip'
    with ZipFile(archive, 'w') as zipped:
        for file in sorted(source.rglob('*')):
            if file.is_file():
                info = ZipInfo(file.relative_to(source).as_posix())
                info.external_attr = 0o100644 << 16
                zipped.writestr(info, file.read_bytes())
    with ZipFile(archive) as zipped:
        if zipped.testzip() is not None or json.loads(zipped.read(str(COMPONENT / 'manifest.json'))) != manifest:
            raise SystemExit('Archive integrity check failed')
    (output / 'SHA256SUMS').write_text(f'{hashlib.sha256(archive.read_bytes()).hexdigest()}  {archive.name}\n')
    print(source)
    print(archive)


if __name__ == '__main__':
    main()
