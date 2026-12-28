# Sunforge vs Nightfall

Private Rusted Warfare archive for Sunforge Legion and Sunforge vs Nightfall. Releases include Titans of the Tide, High Tide and the v3.9.1 Fury of the Hunt hotfix. The broken v3.9 build is superseded by v3.9.1. The v3.6 encyclopedia includes 46 Sunforge units, 46 Nightfall units and three bosses.

## Eclipse Strait

Open **Map** next to **All versions**. The map download includes a choice of .rwmod or a ZIP containing the add-on. The original code is in `maps/Eclipse-Strait.cjs`. Run `node maps/Eclipse-Strait.cjs output` to generate the terrain, TMX and preview.

## Netlify

Connect the private repository on the main branch with its root as the base. Netlify reads the command, publish directory and function settings from `netlify.toml`. Clear any conflicting dashboard overrides. Keep automatic production builds enabled. The output under `dist/client` contains only encrypted blocks. The function handles the home page, encyclopedia, login, and download tickets.

Without a Netlify password the landing page opens the owner-only hosted archive. To sign in on Netlify itself, set a unique, private `ADMIN_PASSWORD` in Netlify for the production Functions runtime and redeploy. Do not copy the original site's password. Preview builds without this variable keep the private link. The Netlify function uses the same four-hour session and per-instance attempt limit as the Vercel adapter. Run `npm run test:netlify` for both modes.

## New releases

Run `python3 scripts/add-release.py /path/to/Sunforge-Nightfall-vX.Y.rwmod` on a finished game archive. Its name must match the version in mod-info.txt. The importer reuses identical blocks, generates the ZIP option, and updates the catalog and download buttons. A repeated upload is a no-op. A different file claiming an existing version stops the import.

Use `python3 verify.py` and `npm test` before publishing. See [Release sync](SYNC.md) for the private hosts.

## Manual Vercel deployment

1. In [Vercel New Project](https://vercel.com/new), import the private GitHub repository. Keep the repository root and choose **Other**. The project reads the build command and output directory from `vercel.json`.
2. Under **Environment Variables**, add `ADMIN_PASSWORD` for Production. Enter a new, unique password as the value and mark it sensitive. Without this variable, the archive stays locked. Set a separate password for Preview only if needed.
3. Click **Deploy**. Test the lock screen in a private window, sign in, download v3.9.1 and try the encyclopedia. Use **Lock** to sign out. Vercel deployments from Git pushes are disabled.

### From a local folder

Extract the manual ZIP once and open the folder containing `vercel.json` in a terminal. Use Node.js 24. For a new project, run the following commands in order. Enter the password only at the private prompt. Skip the environment variable command if the value is already set for the linked project.

```sh
npx vercel login
npx vercel link
npx vercel env add ADMIN_PASSWORD production
npx vercel deploy --prod
```

### Privacy and maintenance

Keep the repository and source ZIP private. Both include the original game data. Never publish the source folder through a static host. Only `dist/client` is intended for public file serving. It contains encrypted blocks. The Vercel Function serves the sign-in form and checks access to pages, metadata and block keys. The server key changes on each build. A Vercel deployment uses its own password, so it does not require a ChatGPT account or an external database.

Signed sessions last four hours. Lock clears the current browser cookie. A copied cookie can remain valid until expiration on that deployment. Change the password in Vercel and redeploy to rotate access. Retire any old deployments that should no longer be available. Five failed attempts per IP in five minutes trigger a cooldown on that running function instance. Use Vercel Firewall if you need a shared limit across all instances.

The manual package compresses the archive blocks for upload. The build restores them before encryption. Keep the entire folder together. If you use a local copy of the Git repository, the command `npm run build:vercel` generates the same Vercel output. Keep the private files under `dist/server` out of version control and public hosting.

## Access on the original private host

Open the private site with the owner's ChatGPT account and enter the admin password. Use the lock in the navigation to sign out. On a phone, open the menu and tap **Lock**. A session expires after four hours. Five failed sign-ins within five minutes trigger a cooldown lasting until the end of that five-minute window.

The server checks each session before it serves archive pages, game metadata, portraits or access to mod blocks. The host's static folder contains only encrypted blocks. Each download uses a separate key for each block, then checks the completed file against the release checksum.

## Local checks

Use Node.js 24 and Python 3. Run `npm test` to check all three hosting options with fresh test credentials. The Vercel test rebuilds the local `dist` directory. Run `python3 verify.py` to verify the original mod files and roster.

For a local preview, set a temporary `PREVIEW_PASSWORD` in the local process environment and run `npm run dev`. Open the loopback address on the displayed port. The preview uses an in-memory SQLite database. Without a preview password, it starts with a random, undisclosed password so that only the lock screen is available.

## Original worker deployment

Keep this repository private. The raw source in `archive/` includes unencrypted game data. Never point a static host or GitHub Pages at the source. Anyone with repository read access can read the original files.

Deploy the Worker entry point in `dist/server/index.js` with `dist/client` as static assets. Connect the `DB` binding and apply the migrations in `drizzle/`. The hosted project keeps the following values in its runtime secret store.

- `ADMIN_VERIFIER` holds the salted password verifier.
- `ADMIN_PEPPER` is a random key used to verify the password.
- `ARCHIVE_KEY` is a separate 32-byte random key encoded in base64. Supply the same value securely to the build and runtime. Hosted syncs alternate between ARCHIVE_KEY_A and ARCHIVE_KEY_B so staging a new release leaves the active build intact.

The original worker uses a separate set of secrets. The local helper in `scripts/local.mjs` derives the verifier and generates keys. Keep password input and generated values out of source, terminal output and logs. On password rotation, replace the verifier and pepper together. Rebuild the encrypted blocks whenever the archive key changes. Run `npm run build` and `npm run validate` before packaging the deployment.

The mod packages include third-party audio with separate terms. See the in-game and website credits. Do not redistribute sound assets separately.
