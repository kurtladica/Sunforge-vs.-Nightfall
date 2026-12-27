# Sunforge vs Nightfall

Private archive of 17 Rusted Warfare releases, from Sunforge Legion to v3.5 Wild Hunt. The encyclopedia includes 46 Sunforge units, 46 Nightfall units and three bosses.

## Access

Open the private site with the owner's ChatGPT account and enter the admin password. Use the lock in the navigation to sign out. On a phone, open the menu and tap **Lock**. A session expires after four hours. Five failed sign-ins within five minutes trigger a cooldown lasting until the end of that five-minute window.

The server checks each session before it serves archive pages, game metadata, portraits or access to mod blocks. The host's static folder contains only encrypted blocks. Each download uses a separate key for each block, then checks the completed file against the release checksum.

## Local checks

Use Node.js 24 and Python 3. Run `npm test` to build a temporary copy with fresh test secrets and test sign-in, access controls, downloads and logout. Run `python3 verify.py` to verify the original mod files and roster.

For a local preview, set a temporary `PREVIEW_PASSWORD` in the local process environment and run `npm run dev`. Open the loopback address on the displayed port. The preview uses an in-memory SQLite database. Without a preview password, it starts with a random, undisclosed password so that only the lock screen is available.

## Deployment

Keep this repository private. The raw source in `archive/` includes unencrypted game data. Never point a static host or GitHub Pages at the source. Anyone with repository read access can read the original files.

Deploy the Worker entry point in `dist/server/index.js` with `dist/client` as static assets. Connect the `DB` binding and apply the migrations in `drizzle/`. The hosted project keeps the following values in its runtime secret store.

- `ADMIN_VERIFIER` holds the salted password verifier.
- `ADMIN_PEPPER` is a random key used to verify the password.
- `ARCHIVE_KEY` is a separate 32-byte random key encoded in base64. Supply the same value securely to the build and runtime.

The local helper in `scripts/local.mjs` derives the verifier and generates keys. Keep password input and generated values out of source, terminal output and logs. On password rotation, replace the verifier and pepper together. Rebuild the encrypted blocks whenever the archive key changes. Run `npm run build` and `npm run validate` before packaging the deployment.

The mod packages include third-party audio with separate terms. See the in-game and website credits. Do not redistribute sound assets separately.
