"use strict";

const $ = (selector) => document.querySelector(selector);
const ATP = globalThis.ATP;
const DICT = globalThis.ATP_DICTIONARY || { entries: [], count: 0 };
const ENTRIES = Array.isArray(DICT.entries) ? DICT.entries : [];

const el = {
  enabled: $("#enabled"),
  count: $("#count"),
  countLabel: $("#count-label"),
  note: $("#note"),
  siteRow: $("#site-row"),
  siteName: $("#site-name"),
  siteEnabled: $("#site-enabled"),
  reload: $("#reload"),
  words: $("#words"),
  wordsEmpty: $("#words-empty"),
  q: $("#q"),
  dictMeta: $("#dict-meta"),
  shuffle: $("#shuffle"),
  entries: $("#entries"),
  hover: $("#hover"),
  sites: $("#sites"),
  muted: $("#muted"),
  reset: $("#reset"),
  dictCount: $("#dict-count"),
  version: $("#version"),
};

const view = {
  tab: null,
  host: "",
  settings: { enabled: true, hover: true, ignoredWords: [], ignoredSites: [] },
  stats: null,
  pollTimer: 0,
  wordsKey: "",
};

const fmt = (n) => Number(n || 0).toLocaleString("tr-TR");

/* ---------------------------------------------------------------- ayarlar */

async function loadSettings() {
  const data = await chrome.storage.local.get(["enabled", "hover", "ignoredWords", "ignoredSites"]);
  view.settings = {
    enabled: data.enabled !== false,
    hover: data.hover !== false,
    ignoredWords: Array.isArray(data.ignoredWords) ? data.ignoredWords.filter((w) => w && w.key) : [],
    ignoredSites: Array.isArray(data.ignoredSites) ? data.ignoredSites.filter((s) => typeof s === "string") : [],
  };
  el.enabled.checked = view.settings.enabled;
  el.hover.checked = view.settings.hover;
  renderLists();
}

function save(partial) {
  return chrome.storage.local.set(partial);
}

function siteOff(host) {
  return !!host && view.settings.ignoredSites.some((site) => host === site || host.endsWith("." + site));
}

function listItem(label, actionText, onAction) {
  const li = document.createElement("li");
  const span = document.createElement("span");
  span.textContent = label;
  li.append(span);
  if (actionText) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "link-btn";
    button.textContent = actionText;
    button.addEventListener("click", onAction);
    li.append(button);
  }
  return li;
}

function emptyItem(text) {
  const li = document.createElement("li");
  li.className = "none";
  li.textContent = text;
  return li;
}

function renderLists() {
  const { ignoredSites, ignoredWords } = view.settings;
  el.sites.replaceChildren(
    ...(ignoredSites.length
      ? ignoredSites.map((site) =>
          listItem(site, "Yeniden aç", () => save({ ignoredSites: ignoredSites.filter((item) => item !== site) }))
        )
      : [emptyItem("Kapatılan site yok.")])
  );
  el.muted.replaceChildren(
    ...(ignoredWords.length
      ? ignoredWords.map((word) =>
          listItem(word.label || word.key, "Geri getir", () => save({ ignoredWords: ignoredWords.filter((item) => item.key !== word.key) }))
        )
      : [emptyItem("Gizlenen kelime yok. Karttaki “Bu kelimeyi gösterme” ile eklenir.")])
  );
}

/* ---------------------------------------------------------------- sayfa durumu */

function setStatus({ count = "–", label = "", note = "", site = false, reload = false }) {
  el.count.textContent = count;
  el.countLabel.textContent = label;
  el.note.hidden = !note;
  el.note.textContent = note;
  el.siteRow.hidden = !site;
  el.reload.hidden = !reload;
}

function pageKind(tab) {
  const url = tab && tab.url ? tab.url : "";
  if (!url) return "restricted";
  if (url.startsWith(chrome.runtime.getURL(""))) return "own";
  if (!/^https?:/i.test(url)) return "restricted";
  try {
    const { hostname, pathname } = new URL(url);
    if (hostname === "chromewebstore.google.com" || (hostname === "chrome.google.com" && pathname.startsWith("/webstore"))) return "store";
  } catch (error) {
    return "restricted";
  }
  return "web";
}

function hostOf(tab) {
  try {
    return new URL(tab.url).hostname.replace(/^www\./, "");
  } catch (error) {
    return "";
  }
}

async function refresh() {
  const tab = view.tab;
  if (!view.settings.enabled) {
    setStatus({ label: "Eklenti kapalı", note: "Sağ üstteki düğmeyle yeniden açabilirsiniz." });
    renderWords([], "Eklenti kapalı.");
    return;
  }
  const kind = pageKind(tab);
  if (kind === "own") {
    setStatus({ label: "Tanıtım sayfası", note: "Sayfadaki deneme metninde kelimelerin üzerine gelin." });
    renderWords([], "Bu, eklentinin kendi sayfası.");
    return;
  }
  if (kind === "restricted" || kind === "store") {
    setStatus({
      label: "Bu sayfada çalışamaz",
      note: kind === "store"
        ? "Chrome Web Mağazası'nda eklentilerin çalışmasına izin verilmez."
        : "Tarayıcının kendi sayfalarında, yeni sekmede ve PDF görüntüleyicide eklentiler çalışamaz.",
    });
    renderWords([], "Normal bir web sayfası açın.");
    return;
  }

  view.host = hostOf(tab);
  el.siteName.textContent = view.host;
  el.siteEnabled.checked = !siteOff(view.host);

  let stats = null;
  try {
    stats = await chrome.tabs.sendMessage(tab.id, { type: "stats" }, { frameId: 0 });
  } catch (error) {
    stats = null;
  }
  view.stats = stats;

  if (!stats) {
    setStatus({
      label: "Sayfaya bağlanılamadı",
      note: "Sayfa hâlâ yükleniyor olabilir ya da eklenti kurulmadan önce açılmış. Yenilemek çoğu zaman yeter.",
      site: true,
      reload: true,
    });
    renderWords([], "Sayfa yenilenince kelimeler burada listelenir.");
    return;
  }
  if (stats.siteOff) {
    setStatus({ label: "Bu sitede kapalı", note: "Kelimeler bu sitede işaretlenmez.", site: true });
    renderWords([], "Bu sitede kapalı.");
    return;
  }
  if (stats.unsupported) {
    setStatus({
      label: stats.unsupported + " desteklenmiyor",
      note: "Bu düzenleyici metni tuvale çizdiği için kelimeler işaretlenemez. Metni normal bir yazı kutusuna aldığınızda araç çalışır.",
      site: true,
    });
    renderWords([], "Bu sayfada işaretleme yapılamıyor.");
    return;
  }
  const count = stats.count || 0;
  setStatus({
    count: fmt(count),
    label: stats.scanning ? "kelime işaretli, taranıyor…" : count ? "uydurukça kelime işaretli" : "işaretli kelime yok",
    site: true,
  });
  renderWords(stats.words || [], "Bu sayfada uydurukça kelime bulunamadı.");
}

function renderWords(words, emptyText) {
  const key = JSON.stringify(words.map((w) => [w.key, w.count])) + emptyText;
  if (key === view.wordsKey) return;
  view.wordsKey = key;
  el.words.replaceChildren();
  el.wordsEmpty.hidden = !!words.length;
  el.wordsEmpty.textContent = emptyText;
  for (const word of words) {
    const li = document.createElement("li");
    const button = document.createElement("button");
    button.type = "button";
    button.className = "row";
    button.title = "Sayfada göster";
    const w = document.createElement("span");
    w.className = "row-word marked";
    w.textContent = word.u;
    const n = document.createElement("span");
    n.className = "row-count";
    n.textContent = "×" + fmt(word.count);
    n.setAttribute("aria-label", fmt(word.count) + " kez");
    const g = document.createElement("span");
    g.className = "row-gloss";
    g.textContent = word.glosses.join(", ");
    button.append(w, n, g);
    button.addEventListener("click", () => {
      if (!view.tab) return;
      chrome.tabs.sendMessage(view.tab.id, { type: "reveal", key: word.key }, { frameId: 0 }).catch(() => {});
    });
    li.append(button);
    el.words.append(li);
  }
}

/* ---------------------------------------------------------------- sözlük */

function highlight(text, query) {
  const frag = document.createDocumentFragment();
  if (!query) {
    frag.append(text);
    return frag;
  }
  const key = ATP.fold(text);
  const needle = ATP.fold(query);
  const at = key.indexOf(needle);
  if (at < 0 || key.length !== text.length) {
    frag.append(text);
    return frag;
  }
  const mark = document.createElement("mark");
  mark.textContent = text.slice(at, at + needle.length);
  frag.append(text.slice(0, at), mark, text.slice(at + needle.length));
  return frag;
}

function entryRow(entry, query) {
  const li = document.createElement("li");
  const row = document.createElement("div");
  row.className = "row";
  const w = document.createElement("span");
  w.className = "row-word";
  w.append(highlight(entry.u, query));
  const g = document.createElement("span");
  g.className = "row-gloss";
  entry.s.forEach((group, gi) => {
    if (gi) g.append(" · ");
    g.append(group.t.join(", "));
    if (group.n) {
      const chip = document.createElement("span");
      chip.className = "note-chip";
      chip.textContent = group.n;
      g.append(chip);
    }
  });
  row.append(w, g);
  li.append(row);
  return li;
}

function randomEntries(n) {
  const picked = new Set();
  const out = [];
  while (out.length < Math.min(n, ENTRIES.length)) {
    const i = Math.floor(Math.random() * ENTRIES.length);
    if (picked.has(i)) continue;
    picked.add(i);
    out.push(ENTRIES[i]);
  }
  return out;
}

function renderSearch() {
  const query = el.q.value.trim();
  if (!query) {
    el.dictMeta.textContent = "Rastgele birkaç madde";
    el.shuffle.hidden = false;
    el.entries.replaceChildren(...randomEntries(7).map((entry) => entryRow(entry, "")));
    return;
  }
  el.shuffle.hidden = true;
  const results = ATP.search(ENTRIES, query, 60);
  el.dictMeta.textContent = results.length ? (results.length >= 60 ? "İlk 60 sonuç" : fmt(results.length) + " sonuç") : "Sonuç yok";
  el.entries.replaceChildren(...results.map((entry) => entryRow(entry, query)));
  if (!results.length) {
    const li = document.createElement("li");
    li.className = "empty";
    li.textContent = "“" + query + "” sözlükte yok. Uydurukça ya da Türkçe karşılığıyla arayabilirsiniz.";
    el.entries.append(li);
  }
}

/* ---------------------------------------------------------------- sekmeler */

const tabs = [...document.querySelectorAll('[role="tab"]')];

function selectTab(tab, focus) {
  for (const item of tabs) {
    const on = item === tab;
    item.setAttribute("aria-selected", String(on));
    item.tabIndex = on ? 0 : -1;
    document.getElementById(item.getAttribute("aria-controls")).hidden = !on;
  }
  if (focus) tab.focus();
  try {
    localStorage.setItem("atp-popup-tab", tab.id);
  } catch (error) {
    /* yok say */
  }
  if (tab.id === "tab-dict") {
    if (!el.entries.childElementCount) renderSearch();
    el.q.focus();
  }
}

tabs.forEach((tab, i) => {
  tab.addEventListener("click", () => selectTab(tab, false));
  tab.addEventListener("keydown", (event) => {
    let next = null;
    if (event.key === "ArrowRight") next = tabs[(i + 1) % tabs.length];
    if (event.key === "ArrowLeft") next = tabs[(i - 1 + tabs.length) % tabs.length];
    if (event.key === "Home") next = tabs[0];
    if (event.key === "End") next = tabs[tabs.length - 1];
    if (next) {
      event.preventDefault();
      selectTab(next, true);
    }
  });
});

/* ---------------------------------------------------------------- olaylar */

el.enabled.addEventListener("change", () => save({ enabled: el.enabled.checked }));
el.hover.addEventListener("change", () => save({ hover: el.hover.checked }));

el.siteEnabled.addEventListener("change", () => {
  const host = view.host;
  if (!host) return;
  const rest = view.settings.ignoredSites.filter((site) => site !== host && !(host.endsWith("." + site)));
  save({ ignoredSites: el.siteEnabled.checked ? rest : rest.concat(host) });
});

el.reload.addEventListener("click", () => {
  if (!view.tab) return;
  chrome.tabs.reload(view.tab.id);
  window.close();
});

let searchTimer = 0;
el.q.addEventListener("input", () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(renderSearch, 90);
});
el.shuffle.addEventListener("click", renderSearch);

let resetArmed = false;
el.reset.addEventListener("click", async () => {
  if (!resetArmed) {
    resetArmed = true;
    el.reset.textContent = "Emin misiniz? Tekrar tıklayın";
    setTimeout(() => {
      resetArmed = false;
      el.reset.textContent = "Tüm tercihleri sıfırla";
    }, 3500);
    return;
  }
  resetArmed = false;
  el.reset.textContent = "Tüm tercihleri sıfırla";
  await save({ enabled: true, hover: true, ignoredWords: [], ignoredSites: [] });
});

chrome.storage.onChanged.addListener(async (changes, area) => {
  if (area !== "local") return;
  await loadSettings();
  view.wordsKey = "";
  setTimeout(refresh, 120);
});

/* ---------------------------------------------------------------- başlat */

async function init() {
  el.version.textContent = "v" + chrome.runtime.getManifest().version;
  el.dictCount.textContent = fmt(DICT.count || ENTRIES.length) + " madde";
  let saved = null;
  try {
    saved = localStorage.getItem("atp-popup-tab");
  } catch (error) {
    saved = null;
  }
  const initial = tabs.find((tab) => tab.id === saved);
  if (initial && initial.id !== "tab-dict") selectTab(initial, false);

  await loadSettings();
  try {
    // ?tab=<id>: popup'ı sekme olarak açıp belirli bir sayfaya bağlamak için (testler, ekran görüntüleri).
    const forced = Number(new URLSearchParams(location.search).get("tab"));
    const [tab] = forced ? [await chrome.tabs.get(forced)] : await chrome.tabs.query({ active: true, currentWindow: true });
    view.tab = tab || null;
  } catch (error) {
    view.tab = null;
  }
  await refresh();
  // Dinamik sayfalarda ve tarama sürerken sayıyı güncel tut.
  view.pollTimer = setInterval(refresh, 1500);
}

init();
