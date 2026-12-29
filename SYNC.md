# Archive checks

[Player guide](README.md) · [Version list](README.md#release-archive) · [Recruit data](docs/roster.csv)

Each release has one manifest in `archive/stash/`. The manifest records the original filename, size, checksum, ZIP wrapper and ranges of shared data. The standalone Eclipse Strait map uses the same format. The six-map Shattered Crowns pack is a complete file in `maps/`.

## Restore a release

Use Python 3 from the repository root. The export tool reads only local data, checks the original SHA-256 and refuses to overwrite a different file.

```sh
python3 scripts/export.py 4.3
python3 scripts/export.py 3.9.1 --zip
python3 scripts/export.py original
python3 scripts/export.py eclipse-strait
```

The default destination is `exports/`. Use `--out` to select another directory.

## Check for missing files

Run `python3 verify.py` to restore the releases in memory and check their digests, ZIP contents and the v3.6 animation data. Run `npm test` with Node.js 24 for the archive tests.

For a new release, use `python3 scripts/add-release.py path/to/Sunforge-Nightfall-vX.Y.rwmod` with the finished file. The importer shares matching blocks and rejects a different file with the same version number. Check the release title and export it again to compare with the original.

## Read the roster

The v4.3 guide counts each recruit at the lowest tier that trains it. It records summons, alternate stances, bosses and structures separately. The source paths and identifiers are in `docs/Unit-index.csv` inside the mod. Changes to a production queue, credit price or base HP should also be reflected in the [roster](docs/roster.csv) and the illustrated tables.

Keep the repository private. Anyone with read access can restore the packages. Keep credentials and local build output out of the archive.
