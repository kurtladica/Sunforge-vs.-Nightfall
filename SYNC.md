# Private releases

[Player guide](README.md) · [All releases](https://github.com/kurtladica/Sunforge-vs.-Nightfall/releases) · [Recruit data](docs/roster.csv)

## Download and check a file

Sign in to GitHub with an account that has access to this repository. Each release includes the playable `.rwmod` and a ZIP containing that same file. Compare the file’s SHA-256 with [the checksum list](SHA256SUMS). To check a folder containing all the downloads, run `sha256sum -c /path/to/SHA256SUMS` inside it.

## Maintain the catalog

1. Check for an existing version tag and compare its files before uploading. If the same filename has different bytes, publish a new patch version. Keep the repository private.
2. Attach the tested mod and its matching ZIP to a draft release. Add the installation notes and SHA-256 checksums, then download both attachments to verify them. Publish the release when the files match.
3. Update the notes, sizes and filenames in `site/updates.js`, `site/release-files.js`, the checksum list, the guide and the latest version links. Keep existing URLs working. Downloads go directly to GitHub in the visitor's browser. The website needs no GitHub token.
4. Run `npm test` with Node.js 24 and `python3 verify.py` to check the private pages, download links, map previews and animation data. Check the newest release and the map links in a browser signed in to GitHub.

## Recovery

The [pre-migration branch](https://github.com/kurtladica/Sunforge-vs.-Nightfall/tree/backup/before-releases-b669b9b) at `b669b9b` preserves the full original repository, including its offline export tools. Use a separate checkout for recovery. The 25 historical tags identify that import snapshot. Their release attachments carry the individual game versions.

The files in `site/media/` power the animated encyclopedia and Tidewing video. Keep them with the site. The standalone Shattered Crowns map pack and map generator also remain in `maps/`.

## Read the roster

The v4.3 guide counts each recruit at the lowest tier that trains it. It records summons, alternate stances, bosses and structures separately. The source paths and identifiers are in `docs/Unit-index.csv` inside the mod. Changes to a production queue, credit price or base HP should also be reflected in the [roster](docs/roster.csv) and the illustrated tables.
