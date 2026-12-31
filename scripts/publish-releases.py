"""One-time, resumable import. Never replace a tag, release, or attached file."""
import hashlib
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import time
import zipfile

from export import STORE, restore

REPO = 'kurtladica/Sunforge-vs.-Nightfall'
SNAPSHOT = 'b669b9b8dc62042bc15d615937fc755bcd4f891a'
GUIDE = '968e623591ef59e1b4ef246c878fddefe03be304'
ROOT = 'repos/' + REPO
MAPS = Path('maps/Shattered-Crowns-Maps.rwmod')
VERSIONS = ['original', *[f'2.{i}' for i in range(10)],
            *[f'3.{i}' for i in range(9)], '3.9.1', '4.0', '4.1', '4.2', '4.3']


def require(condition, message):
    if not condition:
        raise RuntimeError(message)


def api(path='', method='GET', **data):
    cmd = ['gh', 'api', ROOT + path, '--method', method]
    if data:
        cmd += ['--input', '-']
    return json.loads(subprocess.check_output(cmd, input=json.dumps(data).encode() if data else None))


def digest(data):
    return hashlib.sha256(data).hexdigest()


def prepare(out):
    notes = json.loads(subprocess.check_output([
        'node', '--input-type=module', '-e',
        "import {releases} from './archive/releases.js';console.log(JSON.stringify(releases))"
    ]))
    require([r['id'] for r in reversed(notes)] == VERSIONS, 'Unexpected version list')
    require({m.stem for m in STORE.glob('*.json')} == set(VERSIONS + ['eclipse-strait']), 'Unexpected manifests')
    require(digest(MAPS.read_bytes()) == '5e6bff28be7715119c7a81e92d3869dd7ae72751667d9fcde4a4b17f1b3a4cce', 'Map pack changed')
    with zipfile.ZipFile(MAPS) as z:
        require(z.testzip() is None, 'Bad map pack')
    catalog = {}
    for r in reversed(notes):
        ver = r['id']
        tag = ver if ver == 'original' else 'v' + ver
        folder = out / tag
        folder.mkdir()
        assets = {}
        def add(name, data):
            require(Path(name).name == name and ' ' not in name and name not in assets, 'Unexpected asset')
            (folder / name).write_bytes(data)
            assets[name] = dict(bytes=len(data), sha256=digest(data))
        for key in ([ver, 'eclipse-strait'] if ver == '3.9.1' else [ver]):
            manifest = STORE / (key + '.json')
            name, data = restore(manifest)
            if key == ver:
                require(len(data) == r['bytes'], 'Size mismatch for ' + key)
            add(name, data)
            add(*restore(manifest, True))
        body = r['detail'] + '\n\nOpen the mod’s `.rwmod` in Rusted Warfare. The matching `.zip` contains the same file. Enable only one version at a time.'
        if ver == '3.9.1':
            body += '\n\nThis hotfix replaces v3.9. Eclipse Strait is an optional standalone map for this version.'
        if ver == '4.3':
            add(MAPS.name, MAPS.read_bytes())
            body += '\n\nTidewing includes all six maps. Shattered Crowns is a separate pack of the original v4.0 layouts. Disable duplicate maps.'
        body += '\n\n### SHA-256\n\n```text\n' + ''.join(f"{v['sha256']}  {n}\n" for n,v in assets.items()) + '```'
        title = r['label'] + ' · ' + r['title']
        catalog[tag] = dict(name=title, body=body, assets=assets)
    return catalog


def verify_asset(asset, expected):
    name = asset['name']
    require(asset['state'] == 'uploaded' and asset['size'] == expected['bytes'], 'Wrong size or state ' + name)
    if asset.get('digest'):
        require(asset['digest'] == 'sha256:' + expected['sha256'], 'Wrong GitHub digest ' + name)
    for attempt in range(3):
        try:
            data = subprocess.check_output(['gh', 'api', ROOT + '/releases/assets/' + str(asset['id']),
                                            '-H', 'Accept: application/octet-stream'])
            require(digest(data) == expected['sha256'], 'Download mismatch ' + name)
            print('Checked', name, len(data), flush=True)
            return
        except subprocess.CalledProcessError:
            if attempt == 2:
                raise
            time.sleep(3 * (attempt + 1))


def publish(catalog, out):
    if os.getenv('GITHUB_ACTIONS') == 'true':
        require(os.getenv('GITHUB_REPOSITORY') == REPO and os.getenv('GITHUB_REF') == 'refs/heads/migration/private-releases', 'Wrong destination')
    else:
        require(sys.argv[1:] == ['--publish'], 'Pass --offline to verify or --publish to upload with your signed-in GitHub CLI.')
        subprocess.run(['gh','auth','status','--hostname','github.com'], check=True, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    require(api()['private'] is True, 'Keep the repository private')
    require(api('/git/ref/heads/backup/before-releases-b669b9b')['object']['sha'] == SNAPSHOT, 'Check backup')
    require(api('/git/ref/heads/main')['object']['sha'] in (SNAPSHOT, GUIDE), 'Check main before proceeding')
    records = api('/releases?per_page=100')
    existing = {r['tag_name']:r for r in records}
    require(len(existing) == len(records) and existing.keys() <= catalog.keys(), 'Unexpected releases')
    for ref in api('/git/matching-refs/tags/'):
        if ref['ref'][10:] in catalog:
            require(ref['object']['sha'] == SNAPSHOT, 'Tag collision')
    for tag, spec in catalog.items():
        print('Processing', tag, flush=True)
        rec = existing.get(tag)
        if rec is None:
            rec = api('/releases', 'POST', tag_name=tag, target_commitish=SNAPSHOT,
                      name=spec['name'], body=spec['body'], draft=True, prerelease=False)
        require(rec['name'] == spec['name'] and rec['body'].replace('\r\n','\n').strip() == spec['body']
                and not rec['prerelease'] and rec['target_commitish'] == SNAPSHOT, 'Unrelated release ' + tag)
        path = '/releases/' + str(rec['id'])
        expected = spec['assets']
        present = {a['name'] for a in rec['assets']}
        require(present <= expected.keys(), 'Unexpected asset ' + tag)
        missing = [str(out / tag / n) for n in expected if n not in present]
        if missing:
            require(rec['draft'], 'Published release is incomplete')
            subprocess.run(['gh','release','upload',tag,'--repo',REPO,*missing], check=True)
        rec = api(path)
        require({a['name'] for a in rec['assets']} == expected.keys(), 'Missing asset ' + tag)
        for asset in rec['assets']:
            verify_asset(asset, expected[asset['name']])
        if rec['draft']:
            rec = api(path,'PATCH',draft=False,make_latest='true' if tag=='v4.3' else 'false')
        require(not rec['draft'] and rec['tag_name']==tag, 'Publication failed ' + tag)
        require(api('/git/ref/tags/' + tag)['object']['sha'] == SNAPSHOT, 'Unexpected target ' + tag)
        time.sleep(1)
    require(api('/releases/latest')['tag_name'] == 'v4.3' and api()['private'] is True, 'Check latest release and access')
    print('Verified 25 releases and 53 downloaded files in the private repository.')


if __name__ == '__main__':
    os.chdir(Path(__file__).resolve().parents[1])
    with tempfile.TemporaryDirectory() as tmp:
        out = Path(tmp)
        catalog = prepare(out)
        if sys.argv[1:] == ['--offline']:
            print(json.dumps(catalog, indent=2))
        else:
            require(sys.argv[1:] in ([], ['--publish']), 'Unexpected arguments')
            publish(catalog, out)
