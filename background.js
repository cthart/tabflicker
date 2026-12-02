"use strict";

// Closing tabs and downloading the list happen here rather than in the popup,
// because the popup can close mid-way (e.g. when the active tab is closed).

browser.runtime.onMessage.addListener((msg) => {
  if (msg.type === "saveAndClose") return saveAndClose(msg.tabIds);
  if (msg.type === "closeTabs") return closeTabs(msg.tabIds);
  return undefined;
});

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

// Writes one file per site (Downloads/tabflicker/YYYY-MM-DD-HHMM-site.md) and
// closes each site's tabs once its file is saved.
async function saveAndClose(tabIds) {
  const tabs = await currentTabs(tabIds);
  const now = new Date();
  const files = [];
  let closed = 0;
  for (const { key, tabs: group } of groupBySite(tabs)) {
    files.push(await saveFile(`${timestamp(now, true)}-${fileSafe(key)}.md`, toMarkdown(key, group, now)));
    await browser.tabs.remove(group.map((t) => t.id));
    closed += group.length;
  }
  return { closed, files };
}

async function saveFile(name, text) {
  const blobUrl = URL.createObjectURL(new Blob([text], { type: "text/markdown" }));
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

// Tabs oldest-viewed first, under a heading per day.
function toMarkdown(site, tabs, now) {
  const sorted = [...tabs].sort((a, b) => (a.lastAccessed || Infinity) - (b.lastAccessed || Infinity));
  const lines = [
    `# ${site}`,
    "",
    `${tabs.length} tab${tabs.length === 1 ? "" : "s"} closed ${timestamp(now, false)}, ` +
      "grouped by when each was last viewed.",
  ];
  let day = null;
  for (const tab of sorted) {
    const seen = tab.lastAccessed ? new Date(tab.lastAccessed) : null;
    const [tabDay, time] = seen ? timestamp(seen, false).split(" ") : ["Unknown date", ""];
    if (tabDay !== day) {
      lines.push("", `## ${tabDay}`, "");
      day = tabDay;
    }
    const title = (tab.title || tab.url).replace(/([\\[\]])/g, "\\$1");
    const url = tab.url.replace(/ /g, "%20").replace(/\(/g, "%28").replace(/\)/g, "%29");
    lines.push(`- ${time ? time + " " : ""}[${title}](${url})`);
  }
  return lines.join("\n") + "\n";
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
