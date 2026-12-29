"""Restore a mod or standalone map from the repository's shared archive blocks."""
import argparse
import base64
import hashlib
import json
from pathlib import Path
import re
import sys
from zipfile import ZipFile
from io import BytesIO

STORE = Path(__file__).resolve().parents[1] / "archive" / "stash"


def restore(manifest, wrapped=False):
    item = json.loads(manifest.read_bytes())
    name = item["filename"]
    if not re.fullmatch(r"[A-Za-z0-9_. -]+\.rwmod", name):
        raise ValueError("Unexpected output filename")
    data = bytearray(item["bytes"])
    for block, length, slices in item["parts"]:
        if not re.fullmatch(r"[a-f0-9]+\.bin", block):
            raise ValueError("Invalid block name")
        part = (STORE / block).read_bytes()
        if len(part) != length or not hashlib.sha256(part).hexdigest().startswith(block[:-4]):
            raise ValueError(f"Damaged block {block}")
        for start, count, dest in slices:
            if min(start, count, dest) < 0 or start + count > length or dest + count > len(data):
                raise ValueError(f"Invalid slice in {block}")
            data[dest:dest + count] = part[start:start + count]
    if hashlib.sha256(data).hexdigest() != item["sha256"]:
        raise ValueError(f"Checksum mismatch for {name}")
    if wrapped:
        header, footer = (base64.b64decode(value, validate=True) for value in item["zip"])
        package = header + data + footer
        with ZipFile(BytesIO(package)) as z:
            if z.namelist() != [name] or z.read(name) != data:
                raise ValueError("Invalid ZIP wrapper")
        return Path(name).with_suffix(".zip").name, package
    return name, data


def main():
    manifests = {p.stem: p for p in sorted(STORE.glob("*.json"))}
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("release", choices=manifests, help="Version, original or eclipse-strait")
    parser.add_argument("--zip", action="store_true", help="Wrap the .rwmod in a ZIP file")
    parser.add_argument("--out", type=Path, default=Path("exports"), help="Output directory")
    args = parser.parse_args()
    name, content = restore(manifests[args.release], args.zip)
    args.out.mkdir(parents=True, exist_ok=True)
    target = args.out / name
    try:
        with target.open("xb") as dest:
            dest.write(content)
    except FileExistsError:
        if target.is_symlink() or target.read_bytes() != content:
            sys.exit(f"Refusing to overwrite {target}. Choose another --out directory.")
    print(f"{target}  ({len(content):,} bytes)")


if __name__ == "__main__":
    main()
