"use strict";

// Helpers shared by the popup and the background script.

// The key a tab is grouped under in the "By site" list.
function siteKey(url) {
  try {
    const u = new URL(url);
    if (u.protocol === "http:" || u.protocol === "https:") {
      return u.hostname.replace(/^www\./, "");
    }
    if (u.protocol === "file:") return "(local files)";
    return `(${u.protocol.replace(/:$/, "")} pages)`;
  } catch {
    return "(other)";
  }
}

// The key two tabs must share to count as duplicates.
function dupeKey(url, ignoreHash) {
  if (!ignoreHash) return url;
  try {
    const u = new URL(url);
    u.hash = "";
    return u.href;
  } catch {
    return url;
  }
}

// Groups tabs by site, largest group first.
function groupBySite(tabs) {
  const groups = new Map();
  for (const tab of tabs) {
    const key = siteKey(tab.url);
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(tab);
  }
  return [...groups]
    .map(([key, tabs]) => ({ key, tabs }))
    .sort((a, b) => b.tabs.length - a.tabs.length || a.key.localeCompare(b.key));
}

// Finds sets of tabs open on the same URL. In each set one tab is kept:
// an active tab if there is one, otherwise the most recently used.
function findDuplicates(tabs, ignoreHash) {
  const byUrl = new Map();
  for (const tab of tabs) {
    const key = dupeKey(tab.url, ignoreHash);
    if (!byUrl.has(key)) byUrl.set(key, []);
    byUrl.get(key).push(tab);
  }
  const sets = [];
  for (const [url, group] of byUrl) {
    if (group.length < 2) continue;
    const sorted = [...group].sort(
      (a, b) => Number(b.active) - Number(a.active) || (b.lastAccessed || 0) - (a.lastAccessed || 0)
    );
    sets.push({ url, keep: sorted[0], extras: sorted.slice(1) });
  }
  return sets.sort((a, b) => b.extras.length - a.extras.length || a.url.localeCompare(b.url));
}

function pad2(n) {
  return String(n).padStart(2, "0");
}

// Local time as "2026-12-02 14:30" (sep = " ") or "2026-12-02-1430" (for file names).
function timestamp(date, forFilename) {
  const d = `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
  return forFilename
    ? `${d}-${pad2(date.getHours())}${pad2(date.getMinutes())}`
    : `${d} ${pad2(date.getHours())}:${pad2(date.getMinutes())}`;
}
