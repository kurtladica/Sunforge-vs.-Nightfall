"""Verify the release index, local media and animation data. Optionally verify a download folder."""
from pathlib import Path
import collections
import hashlib
import json
import re
import sys
import zipfile

base = Path(__file__).resolve().parent
root = base / "site"
store = root / "media"
checks = {}
for line in (base / "SHA256SUMS").read_text().splitlines():
    sha, name = line.split("  ")
    assert re.fullmatch("[0-9a-f]{64}", sha) and name not in checks and Path(name).name == name
    checks[name] = sha
assert len(checks) == 53
guide = (base / 'README.md').read_text()
links = re.findall(r'https://github.com/kurtladica/Sunforge-vs\.-Nightfall/releases/download/([^/ )]+)/([^ )]+)', guide)
assert {name for tag,name in links} == set(checks)
assert ('v4.3', 'Shattered-Crowns-Maps.rwmod') in links
assert 'archive/' not in guide
for image in re.findall(r'!\[[^]]*\]\(([^)]+)\)', guide):
    assert (base / image).is_file(), image
scripts = (root / 'release-files.js').read_text()
entries = json.loads(scripts[scripts.index('{'):scripts.index('};')+1])
assert len(entries) == 26 and 'eclipse-strait' in entries
for key, (tag,mod,wrapper) in entries.items():
    assert (tag,mod) in links and wrapper == Path(mod).with_suffix('.zip').name
    assert wrapper in checks and (tag,wrapper) in links
    assert tag == ('v3.9.1' if key=='eclipse-strait' else 'original' if key=='original' else 'v'+key)
maps = base / 'maps' / 'Shattered-Crowns-Maps.rwmod'
assert hashlib.sha256(maps.read_bytes()).hexdigest() == checks[maps.name]
if len(sys.argv) == 2:
    folder = Path(sys.argv[1])
    for name, sha in checks.items():
        path = folder / name
        assert hashlib.sha256(path.read_bytes()).hexdigest() == sha, name
        with zipfile.ZipFile(path) as package:
            assert package.testzip() is None
            if path.suffix == '.zip':
                mod = path.with_suffix('.rwmod').name
                assert package.namelist() == [mod]
                assert hashlib.sha256(package.read(mod)).hexdigest() == checks[mod]
    print('Verified all 53 downloaded files.')
book = json.loads((root / "roster.json").read_bytes())
video = json.loads((store / 'tidewing-preview.json').read_bytes())
expected = {v[0] for v in book['assets'].values()} | {v[0] for v in video['parts']}
assert expected == {p.name for p in store.glob('*.bin')}
for name in expected:
    assert hashlib.sha256((store/name).read_bytes()).hexdigest().startswith(Path(name).stem)
for image, (block, offset, length, _, _) in book['assets'].items():
    assert offset >= 0 and length > 0 and offset + length <= (store/block).stat().st_size, image
units = book["roster"]
assert collections.Counter(u["faction"] for u in units) == {"Sunforge": 46, "Nightfall": 46, "Bosses": 3}
assert len({u["id"] for u in units}) == 95
for u in units:
    assert u["abilities"] and u["main"]["stats"] and u["fall"]["n"]
    assert (root / "portraits" / (u["id"] + ".png")).is_file()
    assert {"idle", "moving"} <= u["main"]["body"].keys()
    if u['faction']=='Bosses':
        fall=u['fall']
        assert len(fall['strips'])==3 and fall['n']==48
        assert fall['duration']==len(fall['strips'])*fall['stepTicks']
        for strip in fall['strips']:
            assert book['assets'][strip][3:]==[fall['cols']*fall['w'],fall['h']]
        b=u['main']['body']
        assert book['assets'][b['file']][3:]==[b['cols']*b['w'],8*b['step']*b['h']]
        assert b['attack'][1]+1==b['cols']*b['step']
    action = "attack" if u["armed"] else "work"
    assert action in u.get("raised", u["main"]["body"])
print('Verified links for 25 releases, both maps, media blocks and 95 animated entries.')
