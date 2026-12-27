# Sunforge vs Nightfall

A private archive and interactive unit encyclopedia for the Sunforge vs Nightfall fantasy mod for Rusted Warfare 1.15+.

## Preview locally

Run `python3 -m http.server 8000 --bind 127.0.0.1 --directory dist` from the repository root. Open [the site](http://127.0.0.1:8000/) or [the encyclopedia](http://127.0.0.1:8000/units/). No build step or secret keys are required.

## Contents

- All 17 releases, from Sunforge Legion to v3.5 Wild Hunt, in both .rwmod and ZIP formats.
- The v3.5 roster with 46 Sunforge units, 46 Nightfall units and three bosses. View stats and abilities, rotate sprites, or scrub through animations.
- Android and PC installation steps and asset credits.

## Maintenance

The download code reconstructs the original mod packages from shared binary data in `dist/stash/`. The encyclopedia reads the same sprite data using offsets in `dist/roster.json`. Keep these files together and retain binary files byte for byte.

Run `python3 verify.py` to check the release files and roster without downloading anything.

Keep the repository private. This static copy has no built-in login. Serve it locally or behind a separate access control layer. The included `_headers` file applies only on hosts that support it.

The mod packages include third-party audio with separate terms. See the in-game credits and the website credits for sources. Do not redistribute sound assets separately.
