# Tab Flicker

Tab Flicker is a Firefox extension for closing all tabs from a site, saving them to a file first, and for closing duplicate tabs.

- **By site**: lists open tabs grouped by site (most tabs first). Tick sites,
  then **Save & close**. The tabs' titles and URLs are written to
  one file per site, `Downloads/tabflicker/YYYY-MM-DD-HHMM-site.html` (open it in the browser), newest
  first and grouped by the day each tab was last viewed. Each site's
  tabs are closed only after its file is saved. Click ▸ to see a site's tabs;
  click a title to jump to that tab.
- **Duplicates**: lists URLs open in more than one tab. Close the extra copies
  per URL or all at once. The copy kept is the active one, or else the most
  recently used. By default `page#a` and `page#b` count as the same page.
  
The extension displays the number of open tabs, windows, and pinned tabs.
The toolbar button shows a badge with the number of open tabs (`1.2k` above 999).

Drag the bar under a list to make it taller or shorter (up to Firefox's 600px popup
limit); double-click it to reset.

Pinned tabs are never closed. Bulk actions need a second click to confirm.
Closed tabs can also be brought back with Firefox's History → Recently Closed Tabs.

## Development

How to try the extension, build it, publish new versions on addons.mozilla.org, and
what each file does: see [docs/DEVELOPMENT.md](docs/DEVELOPMENT.md).
