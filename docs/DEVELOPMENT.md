# Developing Tab Flicker

## Try it (temporary install)

1. Open `about:debugging#/runtime/this-firefox`.
2. **Load Temporary Add-on…** → pick `manifest.json` in the top folder of this repository.

It stays loaded until Firefox restarts.

## Publishing on addons.mozilla.org (AMO)

Tab Flicker is a public ("listed") add-on on AMO. Release Firefox only installs
signed extensions; AMO signs each version it accepts, and users get updates
automatically.

### First submission (already done)

1. Make an account at <https://addons.mozilla.org/developers/>.
2. Run `make` in the top folder. It builds `dist/tabflicker-<version>.zip` (and rebuilds it whenever a file changes).
   If AMO asks for source code, `make source` builds `dist/tabflicker-<version>-source.zip`:
   the same files plus the README, these docs, the Makefile and the LICENSE. The extension has no build
   step: the zip holds the source files unchanged.
3. **Submit a New Add-on** → "On this site" (listed) → upload the zip, then fill in the
   listing: description, category, license, and optionally screenshots.
4. Wait for review. AMO's automated checks run first; a listed add-on can also be held for a
   manual review before it is published.

### New versions

1. Bump `version` in `manifest.json` (AMO rejects a version number it has already seen).
2. Run `make` (and `make source` if AMO asks for source code).
3. On AMO open **My Add-ons** → Tab Flicker → **Upload New Version**, upload the new zip, and
   add release notes.
4. Once the version passes review it is published on the listing, and installed copies update
   themselves. To get it sooner, use **Add-ons and themes** → ⚙ → **Check for Updates** in Firefox.

(Or, with Node: `npx web-ext sign --channel=listed --api-key=… --api-secret=…`.)

### Listing page

Edit it under **My Add-ons** → Tab Flicker → **Edit Product Page**. The listing icon is
uploaded there as a 128×128 PNG, rendered from `icons/icon.svg`; it is not built by `make`.

## Files

- `manifest.json` – extension definition (Manifest V3, needs `tabs` + `downloads`).
- `popup.html`, `popup.css`, `popup.js` – the toolbar panel.
- `background.js` – writes the file and closes tabs (so it finishes even if the panel closes).
- `common.js` – grouping and duplicate detection, shared by both.
