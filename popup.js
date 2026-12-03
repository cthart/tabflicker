"use strict";

const $ = (sel) => document.querySelector(sel);

let tabs = [];             // all unpinned tabs
const selected = new Set(); // site keys ticked by the user
const expanded = new Set(); // site keys whose tab list is open

function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (k === "class") node.className = v;
    else if (k.startsWith("on")) node.addEventListener(k.slice(2), v);
    else if (k in node) node[k] = v;
    else node.setAttribute(k, v);
  }
  node.append(...children);
  return node;
}

const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

async function load() {
  const all = await browser.tabs.query({});
  tabs = all.filter((t) => !t.pinned);
  const windows = new Set(all.map((t) => t.windowId)).size;
  const pinned = all.length - tabs.length;
  $("#summary").textContent =
    `${plural(all.length, "tab")} in ${plural(windows, "window")}` +
    (pinned ? ` · ${pinned} pinned (never closed)` : "");

  // Forget selections for sites that no longer have tabs.
  const keys = new Set(tabs.map((t) => siteKey(t.url)));
  for (const k of [...selected]) if (!keys.has(k)) selected.delete(k);

  renderSites();
  renderDupes();
}

// ---- Switching to a tab ----

async function focusTab(tab) {
  await browser.tabs.update(tab.id, { active: true });
  await browser.windows.update(tab.windowId, { focused: true });
}

// ---- "By site" view ----

function renderSites() {
  const q = $("#filter").value.trim().toLowerCase();
  const groups = groupBySite(tabs).filter((g) => !q || g.key.toLowerCase().includes(q));
  const list = $("#site-list");
  list.replaceChildren();

  if (groups.length === 0) {
    list.append(el("li", { class: "empty" }, q ? "No sites match." : "No tabs to close."));
  }

  for (const { key, tabs: group } of groups) {
    const id = `site-${key}`;
    const isOpen = expanded.has(key);
    const row = el("li", { class: "row" },
      el("button", {
        class: "expand",
        title: isOpen ? "Hide tabs" : "Show tabs",
        onclick: () => {
          isOpen ? expanded.delete(key) : expanded.add(key);
          renderSites();
        },
      }, isOpen ? "▾" : "▸"),
      el("input", {
        type: "checkbox",
        id,
        checked: selected.has(key),
        onchange: (e) => {
          e.target.checked ? selected.add(key) : selected.delete(key);
          updateSitesFooter();
        },
      }),
      el("label", { class: "name", htmlFor: id, title: key }, key),
      el("span", { class: "count" }, String(group.length)),
    );
    list.append(row);

    if (isOpen) {
      list.append(el("li", {},
        el("ul", { class: "subtabs" },
          ...group.map((t) => el("li", {},
            // A button, not a link: middle-click would open the popup page in a tab.
            el("button", {
              type: "button",
              title: t.url,
              onclick: () => focusTab(t),
              oncontextmenu: (e) => e.preventDefault(),
            }, t.title || t.url))))));
    }
  }
  updateSitesFooter();
}

function selectedTabs() {
  return tabs.filter((t) => selected.has(siteKey(t.url)));
}

function updateSitesFooter() {
  disarm($("#save-close"));
  const n = selectedTabs().length;
  const btn = $("#save-close");
  btn.disabled = n === 0;
  btn.textContent = n ? `Save & close ${plural(n, "tab")}` : "Save & close";
}

$("#filter").addEventListener("input", renderSites);

$("#select-shown").addEventListener("click", () => {
  const q = $("#filter").value.trim().toLowerCase();
  for (const { key } of groupBySite(tabs)) {
    if (!q || key.toLowerCase().includes(q)) selected.add(key);
  }
  renderSites();
});

$("#clear-selection").addEventListener("click", () => {
  selected.clear();
  renderSites();
});

$("#save-close").addEventListener("click", (e) =>
  confirmThen(e.currentTarget, async () => {
    const ids = selectedTabs().map((t) => t.id);
    setStatus("#status-sites", "Saving…");
    const res = await browser.runtime.sendMessage({ type: "saveAndClose", tabIds: ids });
    selected.clear();
    await load();
    const dir = res.files.length ? res.files[0].replace(/[^/\\]*$/, "") : "";
    setStatus("#status-sites",
      `Closed ${plural(res.closed, "tab")}. Saved ${plural(res.files.length, "file")} to ${dir}`);
  }, "#status-sites"));

// ---- Duplicates view ----

function dupeSets() {
  return findDuplicates(tabs, $("#ignore-hash").checked);
}

function renderDupes() {
  const sets = dupeSets();
  const extras = sets.reduce((n, s) => n + s.extras.length, 0);
  $("#dupe-badge").textContent = extras ? String(extras) : "";

  const list = $("#dupe-list");
  list.replaceChildren();
  if (sets.length === 0) {
    list.append(el("li", { class: "empty" }, "No duplicate tabs."));
  }
  for (const set of sets) {
    list.append(el("li", { class: "row dupe" },
      el("div", { class: "text" },
        el("div", { class: "title", title: set.keep.title || "" }, set.keep.title || set.keep.url),
        el("div", { class: "url", title: set.keep.url }, set.keep.url)),
      el("span", { class: "count", title: "Open copies" }, `×${set.extras.length + 1}`),
      el("button", {
        class: "small",
        title: "Keep one copy (the active or most recently used) and close the rest",
        onclick: () => closeDupes(set.extras),
      }, `Close ${set.extras.length}`),
    ));
  }

  const btn = $("#close-dupes");
  disarm(btn);
  btn.disabled = extras === 0;
  btn.textContent = extras ? `Close ${plural(extras, "duplicate")}` : "Close duplicates";
}

async function closeDupes(extraTabs) {
  try {
    const res = await browser.runtime.sendMessage({
      type: "closeTabs",
      tabIds: extraTabs.map((t) => t.id),
    });
    await load();
    setStatus("#status-dupes", `Closed ${plural(res.closed, "duplicate tab")}.`);
  } catch (err) {
    setStatus("#status-dupes", err.message, true);
  }
}

$("#ignore-hash").addEventListener("change", renderDupes);

$("#close-dupes").addEventListener("click", (e) =>
  confirmThen(e.currentTarget, () => closeDupes(dupeSets().flatMap((s) => s.extras)), "#status-dupes"));

// ---- Shared bits ----

function setStatus(sel, text, isError = false) {
  const node = $(sel);
  node.textContent = text;
  node.classList.toggle("error", isError);
}

// Big actions need a second click within 4 seconds.
function confirmThen(btn, action, statusSel) {
  if (!btn.classList.contains("armed")) {
    btn.dataset.label = btn.textContent;
    btn.textContent = "Click again to confirm";
    btn.classList.add("armed");
    btn._timer = setTimeout(() => disarm(btn), 4000);
    return;
  }
  disarm(btn);
  btn.disabled = true;
  Promise.resolve(action())
    .catch((err) => setStatus(statusSel, err.message, true))
    .finally(() => load());
}

function disarm(btn) {
  if (!btn.classList.contains("armed")) return;
  clearTimeout(btn._timer);
  btn.classList.remove("armed");
  btn.textContent = btn.dataset.label;
}

// ---- Resizable list height ----

// Firefox grows the popup to fit its content, up to 600px tall.
const POPUP_MAX = 600;
const LIST_MIN = 120;
const LIST_DEFAULT = 380;

// The list's maximum height, as the user last set it. A list with fewer
// rows is shorter than this.
let listHeight = Number(localStorage.getItem("listHeight")) || LIST_DEFAULT;

function setListHeight(px) {
  listHeight = Math.round(px);
  document.documentElement.style.setProperty("--list-height", `${listHeight}px`);
}

function initGrips() {
  setListHeight(listHeight);

  for (const grip of document.querySelectorAll(".grip")) {
    const list = grip.previousElementSibling;
    // The tallest the list can be without pushing the popup past its limit.
    const maxHeight = () =>
      Math.max(LIST_MIN, POPUP_MAX - (document.documentElement.scrollHeight - list.offsetHeight));
    const resize = (px) => {
      setListHeight(Math.min(Math.max(px, LIST_MIN), maxHeight()));
    };
    const save = () => localStorage.setItem("listHeight", String(listHeight));

    let startY = 0, startH = 0;
    const onMove = (e) => resize(startH + e.clientY - startY);
    grip.addEventListener("pointerdown", (e) => {
      if (e.button !== 0) return;
      startY = e.clientY;
      startH = listHeight;
      grip.setPointerCapture(e.pointerId);
      grip.addEventListener("pointermove", onMove);
    });
    grip.addEventListener("lostpointercapture", () => {
      grip.removeEventListener("pointermove", onMove);
      save();
    });
    grip.addEventListener("dblclick", () => {
      localStorage.removeItem("listHeight");
      setListHeight(LIST_DEFAULT);
    });
    grip.addEventListener("keydown", (e) => {
      const step = { ArrowUp: -40, ArrowDown: 40 }[e.key];
      if (!step) return;
      e.preventDefault();
      resize(listHeight + step);
      save();
    });
  }
}

initGrips();

for (const btn of document.querySelectorAll(".tab-btn")) {
  btn.addEventListener("click", () => {
    for (const b of document.querySelectorAll(".tab-btn")) b.classList.toggle("active", b === btn);
    $("#view-sites").hidden = btn.dataset.view !== "sites";
    $("#view-dupes").hidden = btn.dataset.view !== "dupes";
  });
}

load();
