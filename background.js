"use strict";

// Closing tabs and downloading the list happen here rather than in the popup,
// because the popup can close mid-way (e.g. when the active tab is closed).

browser.runtime.onMessage.addListener((msg) => {
  if (msg.type === "saveAndClose") return saveAndClose(msg.tabIds);
  if (msg.type === "closeTabs") return closeTabs(msg.tabIds);
  return undefined;
});

// ---- Toolbar badge: number of open tabs ----

// Every tab, pinned included, like the popup's summary.
async function updateBadge() {
  const tabs = await browser.tabs.query({});
  await browser.action.setBadgeText({ text: tabs.length ? badgeCount(tabs.length) : "" });
}

// The badge only fits about 4 characters: 999, 1k, 1.1k, 12k.
// Rounded down, so it never claims more tabs than there are.
function badgeCount(n) {
  if (n < 1000) return String(n);
  const k = n / 1000;
  return (k < 10 ? String(Math.floor(k * 10) / 10) : String(Math.floor(k))) + "k";
}

// Tab events come in bursts (closing a window, restoring a session), and a
// tab being removed can still show up in a query made from its own event, so
// recount once things have settled.
let badgeTimer = null;
function scheduleBadge() {
  clearTimeout(badgeTimer);
  badgeTimer = setTimeout(updateBadge, 150);
}

browser.action.setBadgeBackgroundColor({ color: "#5b5b66" });
browser.action.setBadgeTextColor({ color: "#ffffff" });
browser.tabs.onCreated.addListener(scheduleBadge);
browser.tabs.onRemoved.addListener(scheduleBadge);
updateBadge();

// Only ever touches tabs that still exist and are not pinned.
async function currentTabs(tabIds) {
  const wanted = new Set(tabIds);
  const tabs = await browser.tabs.query({});
  return tabs.filter((t) => wanted.has(t.id) && !t.pinned);
}

async function closeTabs(tabIds) {
  const tabs = await currentTabs(tabIds);
  await browser.tabs.remove(tabs.map((t) => t.id));
  return { closed: tabs.length };
}

// Writes one file per site (Downloads/tabflicker/YYYY-MM-DD-HHMM-site.html) and
// closes each site's tabs once its file is saved.
async function saveAndClose(tabIds) {
  const tabs = await currentTabs(tabIds);
  const now = new Date();
  const files = [];
  let closed = 0;
  for (const { key, tabs: group } of groupBySite(tabs)) {
    files.push(await saveFile(`${timestamp(now, true)}-${fileSafe(key)}.html`, toHtml(key, group, now)));
    await browser.tabs.remove(group.map((t) => t.id));
    closed += group.length;
  }
  return { closed, files };
}

async function saveFile(name, text) {
  const blobUrl = URL.createObjectURL(new Blob([text], { type: "text/html" }));
  try {
    const downloadId = await browser.downloads.download({
      url: blobUrl,
      filename: `tabflicker/${name}`,
      conflictAction: "uniquify",
      saveAs: false,
    });
    return await waitForDownload(downloadId);
  } finally {
    URL.revokeObjectURL(blobUrl);
  }
}

// "(about pages)" -> "about-pages"; "en.wikipedia.org" stays as is.
function fileSafe(key) {
  return key.toLowerCase().replace(/[^a-z0-9.-]+/g, "-").replace(/^[-.]+|[-.]+$/g, "") || "other";
}

// Tabs most recently viewed first, under a heading per day; tabs never viewed last.
function toHtml(site, tabs, now) {
  const sorted = [...tabs].sort((a, b) => (b.lastAccessed || 0) - (a.lastAccessed || 0));
  const lines = [
    "<!DOCTYPE html>",
    '<html lang="en">',
    "<head>",
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${esc(site)} – ${esc(timestamp(now, false))}</title>`,
    "<style>",
    "body { font: 16px/1.5 system-ui, sans-serif; max-width: 50em; margin: 2em auto; padding: 0 1em; }",
    "ul { padding-left: 1.2em; } li { margin: .2em 0; overflow-wrap: anywhere; }",
    "time { color: #777; font-variant-numeric: tabular-nums; margin-right: .5em; }",
    "</style>",
    "</head>",
    "<body>",
    `<h1>${esc(site)}</h1>`,
    `<p>${tabs.length} tab${tabs.length === 1 ? "" : "s"} closed ${esc(timestamp(now, false))}, ` +
      "grouped by when each was last viewed.</p>",
  ];
  let day = null;
  for (const tab of sorted) {
    const seen = tab.lastAccessed ? new Date(tab.lastAccessed) : null;
    const [tabDay, time] = seen ? timestamp(seen, false).split(" ") : ["Unknown date", ""];
    if (tabDay !== day) {
      if (day !== null) lines.push("</ul>");
      lines.push(`<h2>${esc(tabDay)}</h2>`, "<ul>");
      day = tabDay;
    }
    const when = time ? `<time>${esc(time)}</time>` : "";
    lines.push(`<li>${when}<a href="${esc(tab.url)}">${esc(tab.title || tab.url)}</a></li>`);
  }
  if (day !== null) lines.push("</ul>");
  lines.push("</body>", "</html>");
  return lines.join("\n") + "\n";
}

function esc(text) {
  return String(text).replace(/[&<>"']/g, (c) =>
    ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

// Resolves with the saved file's path once the download completes.
function waitForDownload(id) {
  return new Promise((resolve, reject) => {
    let settled = false;
    const finish = (item) => {
      if (settled || !item) return;
      if (item.state === "complete") {
        settled = true;
        browser.downloads.onChanged.removeListener(onChanged);
        resolve(item.filename);
      } else if (item.state === "interrupted") {
        settled = true;
        browser.downloads.onChanged.removeListener(onChanged);
        reject(new Error(`Saving the file failed (${item.error || "interrupted"}); no tabs were closed.`));
      }
    };
    const onChanged = (delta) => {
      if (delta.id === id && delta.state) {
        browser.downloads.search({ id }).then(([item]) => finish(item));
      }
    };
    browser.downloads.onChanged.addListener(onChanged);
    // In case it finished before the listener was attached.
    browser.downloads.search({ id }).then(([item]) => finish(item));
  });
}
