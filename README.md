# Tab Flicker

Tab Flicker is a Firefox extension for closing all tabs from a site, saving them to a file first, and for closing duplicate tabs.

- **By site**: lists open tabs grouped by site (most tabs first). Tick sites,
  then **Save & close**. The tabs' titles and URLs are written to
  one file per site, `Downloads/tabflicker/YYYY-MM-DD-HHMM-site.md`, oldest
  first and grouped by the day each tab was last viewed. Each site's
  tabs are closed only after its file is saved. Click ▸ to see a site's tabs;
  click a title to jump to that tab.
- **Duplicates**: lists URLs open in more than one tab. Close the extra copies
  per URL or all at once. The copy kept is the active one, or else the most
  recently used. By default `page#a` and `page#b` count as the same page.

Pinned tabs are never closed. Bulk actions need a second click to confirm.
Closed tabs can also be brought back with Firefox's History → Recently Closed Tabs.

## Try it (temporary install)

1. Open `about:debugging#/runtime/this-firefox`.
2. **Load Temporary Add-on…** → pick `manifest.json` in this folder.

It stays loaded until Firefox restarts.

## Install permanently

Release Firefox only installs signed extensions. Signing is free and the
extension stays private ("unlisted"):

1. Make an account at <https://addons.mozilla.org/developers/>.
2. Run `make`. It builds `dist/tabflicker-<version>.zip` (and rebuilds it whenever a file changes).
   If AMO asks for source code, `make source` builds `dist/tabflicker-<version>-source.zip`:
   the same files plus this README, the Makefile and the LICENSE. The extension has no build
   step: the zip holds the source files unchanged.
3. **Submit a New Add-on** → "On your own" (unlisted) → upload the zip.
4. Download the signed `.xpi` it gives back and open it in Firefox.

### New versions

1. Bump `version` in `manifest.json` (AMO rejects a version number it has already seen).
2. Run `make`.
3. On AMO open **My Add-ons** → Tab Flicker → **Upload New Version**, upload the new zip, and
   download the signed `.xpi`.
4. Open the `.xpi` in Firefox. It upgrades the installed copy in place (same extension ID), keeping its settings.

(Or, with Node: `npx web-ext sign --channel=unlisted --api-key=… --api-secret=…`.)

## Files

- `manifest.json` – extension definition (Manifest V3, needs `tabs` + `downloads`).
- `popup.html`, `popup.css`, `popup.js` – the toolbar panel.
- `background.js` – writes the file and closes tabs (so it finishes even if the panel closes).
- `common.js` – grouping and duplicate detection, shared by both.
