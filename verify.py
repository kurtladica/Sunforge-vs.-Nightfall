"""Check the static download archive and its matching animated roster."""
import base64
import collections
import hashlib
import io
import json
from pathlib import Path
import zipfile

root = Path(__file__).resolve().parent / "archive"
store = root / "stash"
manifests = sorted(store.glob("*.json"))
assert len(manifests) >= 22
assert {'3.6','3.7','3.8','3.9.1','eclipse-strait'} <= {p.stem for p in manifests}
for entry in manifests:
    release = json.loads(entry.read_bytes())
    output = bytearray(release["bytes"])
    for name, length, ranges in release["parts"]:
        block = (store / name).read_bytes()
        assert len(block) == length
        assert hashlib.sha256(block).hexdigest().startswith(Path(name).stem)
        for start, size, offset in ranges:
            output[offset:offset+size] = block[start:start+size]
    assert hashlib.sha256(output).hexdigest() == release["sha256"], entry
    with zipfile.ZipFile(io.BytesIO(output)) as mod:
        assert mod.testzip() is None and "mod-info.txt" in mod.namelist()
        if entry.stem == "3.6":
            book = json.loads((root / "roster.json").read_bytes())
            for image, (key, offset, length, _, _) in book["assets"].items():
                with (store / key).open("rb") as f:
                    f.seek(offset)
                    assert f.read(length) == mod.read(image), image
    head, tail = map(base64.b64decode, release["zip"])
    with zipfile.ZipFile(io.BytesIO(head + output + tail)) as wrapper:
        assert wrapper.read(release["filename"]) == output
    print("OK", release["filename"])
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
print(f"Verified {len(manifests)-1} releases, Eclipse Strait and 95 encyclopedia entries.")
