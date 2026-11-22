/*
 * Türkçeye Suikast — içerik betiği.
 * Sayfadaki uydurukça kelimelerin altını çizer (CSS Custom Highlight API ile, DOM'a dokunmadan),
 * kelimeye gelince/tıklayınca karşılık kartını açar, seçilen karşılığı yerine yazar.
 */
(() => {
  "use strict";

  const ATP = globalThis.ATP;
  if (!ATP || typeof ATP.buildIndex !== "function") return;
  if (!(document instanceof HTMLDocument) || !document.documentElement) return;

  const TAKEOVER_EVENT = "atp:takeover";
  const MARK = "atp-mark";
  const FLASH = "atp-flash";
  const HOVER_DELAY = 320;
  const HIDE_DELAY = 240;
  const SLICE_MS = 12;
  const SKIP = [
    "script", "style", "noscript", "template", "textarea", "input", "select", "option", "canvas", "svg",
    "math", "code", "kbd", "samp", "var", "head", "title", "iframe", "object", "embed", "video", "audio",
    "[hidden]", "[aria-hidden='true']", "[contenteditable='false']", "[data-atp-skip]", "atp-ui",
  ].join(",");
  const INTERACTIVE = "a[href], button, [role='button'], [role='link'], [role='tab'], [role='menuitem'], label, summary, select";
  const LETTER = /\p{L}/u;

  /* ------------------------------------------------------------------ stiller */

  // Not: gölge içindeki :host !important kuralları sayfanın (ve host'un satır içi) stillerinden üstündür.
  // Bu yüzden konum, satır içi left/top yerine --atp-x / --atp-y değişkenleriyle verilir.
  const BASE_CSS = `
    :host { all: initial !important; display: block !important; }
    :host([hidden]) { display: none !important; }
    * { box-sizing: border-box; }
  `;

  const CARD_CSS = `
    ${BASE_CSS}
    :host {
      --paper: #fffdf8; --ink: #1c1714; --soft: #6d6259; --line: #eadfd3; --wash: #f6efe5;
      --red: #c1100f; --teal: #0f8d8f; --yellow: #fccf0b; --yellow-line: #d9b000;
      position: fixed !important; left: var(--atp-x, 0px) !important; top: var(--atp-y, 0px) !important;
      z-index: 2147483646 !important; overflow: visible !important;
    }
    @media (prefers-color-scheme: dark) {
      :host { --paper: #201b18; --ink: #f6f0e8; --soft: #b9ada2; --line: #3b332d; --wash: #2a241f; --teal: #5fd6d6; }
    }
    .card {
      width: min(300px, calc(100vw - 16px));
      background: var(--paper); color: var(--ink);
      border: 1px solid var(--line); border-radius: 14px; overflow: hidden;
      box-shadow: 0 1px 2px rgba(20, 12, 8, .08), 0 18px 40px -8px rgba(20, 12, 8, .32);
      animation: in 150ms cubic-bezier(.2, .7, .2, 1);
      font-family: "Segoe UI", system-ui, -apple-system, "Helvetica Neue", Arial, sans-serif;
      font-size: 13px; line-height: 1.4; text-align: left; direction: ltr;
    }
    .band { height: 4px; background: linear-gradient(90deg, var(--red) 0 62%, #20cbce 62% 84%, var(--yellow) 84%); }
    .head { display: flex; align-items: flex-start; gap: 8px; padding: 10px 10px 2px 14px; }
    .titles { flex: 1; min-width: 0; }
    .eyebrow { margin: 0; color: var(--soft); font-size: 11px; letter-spacing: .06em; text-transform: uppercase; font-weight: 600; }
    .word {
      margin: 2px 0 0; font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif;
      font-size: 19px; line-height: 1.25; overflow-wrap: anywhere;
      text-decoration: underline wavy var(--red); text-decoration-thickness: 1.5px; text-underline-offset: .18em;
    }
    .lemma { margin: 3px 0 0; color: var(--soft); font-size: 12px; }
    .lemma:empty { display: none; }
    .close {
      flex: none; width: 28px; height: 28px; margin: -2px -2px 0 0; padding: 0; border: 0; border-radius: 8px;
      background: transparent; color: var(--soft); font: 18px/1 system-ui, sans-serif; cursor: pointer;
    }
    .close:hover, .close:focus-visible { background: var(--wash); color: var(--ink); outline: none; }
    .hint { margin: 8px 14px 4px; color: var(--teal); font-size: 12px; font-weight: 600; }
    .groups { display: flex; flex-direction: column; gap: 2px; padding: 0 8px 8px; max-height: 300px; overflow: auto; }
    .note { margin: 8px 6px 2px; color: var(--soft); font-size: 11px; letter-spacing: .05em; text-transform: uppercase; font-weight: 600; }
    .suggest {
      display: flex; align-items: baseline; gap: 8px; width: 100%; min-height: 42px; margin: 0; padding: 8px 10px;
      border: 1px solid transparent; border-radius: 10px; background: transparent; color: var(--ink);
      text-align: left; cursor: pointer; font: inherit;
    }
    .suggest .text {
      flex: 1; min-width: 0; overflow-wrap: anywhere;
      font-family: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif; font-size: 20px; line-height: 1.2; letter-spacing: -.01em;
    }
    .suggest .tag { flex: none; padding: 1px 7px; border-radius: 999px; background: var(--wash); color: var(--soft); font-size: 11px; }
    .suggest .key { flex: none; color: var(--soft); font-size: 11px; opacity: 0; }
    :host([data-pinned]) .suggest .key { opacity: .7; }
    .suggest:hover, .suggest:focus-visible { background: var(--yellow); border-color: var(--yellow-line); color: #1c1714; outline: none; }
    .suggest:hover .tag, .suggest:focus-visible .tag { background: rgba(28, 23, 20, .1); color: #1c1714; }
    .suggest:hover .key, .suggest:focus-visible .key { color: #1c1714; }
    .empty { margin: 4px 6px 6px; color: var(--soft); }
    .actions { display: flex; gap: 6px; padding: 8px; border-top: 1px solid var(--line); background: var(--wash); }
    .quiet {
      flex: 1; min-height: 32px; padding: 6px 8px; border: 1px solid var(--line); border-radius: 8px;
      background: var(--paper); color: var(--soft); font-family: inherit; font-size: 12px; line-height: 1.2; cursor: pointer;
    }
    .quiet:hover, .quiet:focus-visible { color: var(--ink); border-color: var(--soft); outline: none; }
    @keyframes in { from { opacity: 0; transform: translateY(4px) scale(.98); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) { .card { animation: none; } }
  `;

  const TOAST_CSS = `
    ${BASE_CSS}
    :host { position: fixed !important; z-index: 2147483646 !important; left: 50% !important; bottom: 18px !important; top: auto !important; transform: translateX(-50%) !important; overflow: visible !important; }
    .toast {
      display: flex; align-items: center; gap: 12px; max-width: min(440px, calc(100vw - 24px));
      padding: 6px 6px 6px 16px; background: #1c1714; color: #fffdf8; border-radius: 999px;
      box-shadow: 0 12px 28px rgba(20, 12, 8, .3); font: 13px/1.3 "Segoe UI", system-ui, -apple-system, sans-serif;
      animation: up 160ms cubic-bezier(.2, .7, .2, 1);
    }
    p { margin: 0; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    b { color: #fccf0b; font-weight: 600; }
    button { flex: none; min-height: 34px; padding: 0 14px; border: 0; border-radius: 999px; background: #fccf0b; color: #1c1714; font-family: inherit; font-size: 13px; font-weight: 600; line-height: 1; cursor: pointer; }
    button:focus-visible { outline: 2px solid #fffdf8; outline-offset: 2px; }
    @keyframes up { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: none; } }
    @media (prefers-reduced-motion: reduce) { .toast { animation: none; } }
  `;

  const LAYER_CSS = `
    ${BASE_CSS}
    :host { position: fixed !important; left: 0 !important; top: 0 !important; width: 0 !important; height: 0 !important; pointer-events: none !important; z-index: 2147483645 !important; }
    .mirror {
      position: fixed; margin: 0; border: 0; overflow: hidden; pointer-events: none;
      color: transparent; -webkit-text-fill-color: transparent; background: transparent;
      text-shadow: none; caret-color: transparent; user-select: none;
    }
    .hit { text-decoration: underline wavy #d7261e; text-decoration-thickness: 1.5px; text-underline-offset: .16em; text-decoration-skip-ink: none; }
  `;

  /* ------------------------------------------------------------------ durum */

  const state = {
    dead: false,
    index: null,
    entries: [],
    settings: { enabled: true, hover: true, ignoredWords: [], ignoredSites: [] },
    ignoredKeys: new Set(),
    unsupported: canvasEditorName(),
    timers: new Set(),
    listeners: [],
    current: null,
    pinned: false,
    overCard: false,
    hoverTimer: 0,
    hideTimer: 0,
    hoverId: "",
    pointer: null,
    moveFrame: 0,
    scrollFrame: 0,
    undo: [],
    undoTimer: 0,
    countTimer: 0,
    lastSent: null,
  };

  const scan = {
    byNode: new Map(),
    total: 0,
    highlight: null,
    flash: null,
    toAdd: new Set(),
    lastPaint: 0,
    queue: [],
    pending: new Set(),
    sweep: false,
    pumping: false,
    flushTimer: 0,
    observer: null,
    shadowRoots: new Set(),
  };

  const ui = { card: null, cardShadow: null, toast: null, toastShadow: null, layer: null, layerShadow: null, mirror: null };

  const field = { el: null, hits: [], style: null, clips: [], ro: null, frame: 0, poll: 0, blurTimer: 0, text: "" };

  /* ------------------------------------------------------------------ yardımcılar */

  function inExtension() {
    try {
      return typeof chrome !== "undefined" && !!chrome.runtime && !!chrome.runtime.id;
    } catch (error) {
      return false;
    }
  }

  function canvasEditorName() {
    const host = location.hostname;
    const path = location.pathname || "";
    if (host === "docs.google.com") {
      if (/^\/document\//.test(path)) return "Google Dokümanlar";
      if (/^\/presentation\//.test(path)) return "Google Slaytlar";
      if (/^\/spreadsheets\//.test(path)) return "Google E-Tablolar";
    }
    return "";
  }

  function hostKey() {
    return (location.hostname || "").replace(/^www\./, "");
  }

  function siteMuted() {
    const host = hostKey();
    if (!host) return false;
    return state.settings.ignoredSites.some((site) => host === site || host.endsWith("." + site));
  }

  function active() {
    return !state.dead && !!state.index && state.settings.enabled && !siteMuted() && !state.unsupported;
  }

  function on(target, type, handler, options) {
    target.addEventListener(type, handler, options);
    state.listeners.push(() => target.removeEventListener(type, handler, options));
  }

  function later(fn, ms) {
    const id = setTimeout(() => {
      state.timers.delete(id);
      if (!state.dead) fn();
    }, ms);
    state.timers.add(id);
    return id;
  }

  function cancel(id) {
    if (!id) return;
    clearTimeout(id);
    state.timers.delete(id);
  }

  function idle(fn) {
    if (typeof requestIdleCallback === "function") requestIdleCallback(() => !state.dead && fn(), { timeout: 400 });
    else later(fn, 16);
  }

  function keyOf(entry) {
    return ATP.fold(entry.u);
  }

  function keepHit(hit) {
    return !!hit && !!hit.entry && !state.ignoredKeys.has(keyOf(hit.entry));
  }

  function findHits(text) {
    if (!text || text.length < 4 || !LETTER.test(text)) return [];
    return ATP.findInText(text, state.index).filter(keepHit);
  }

  function makeHost(css) {
    const host = document.createElement("atp-ui");
    const shadow = host.attachShadow({ mode: "closed" });
    const style = document.createElement("style");
    style.textContent = css;
    shadow.append(style);
    if (typeof host.showPopover === "function") host.setAttribute("popover", "manual");
    host.hidden = true;
    document.documentElement.append(host);
    return { host, shadow };
  }

  function showHost(host) {
    if (!host.isConnected) document.documentElement.append(host);
    host.hidden = false;
    if (host.hasAttribute("popover")) {
      try {
        if (!host.matches(":popover-open")) host.showPopover();
        else {
          // Üst katmanın en üstüne taşı (sonradan açılan sayfa diyaloglarının üstünde kalsın).
          host.hidePopover();
          host.showPopover();
        }
      } catch (error) {
        /* popover desteklenmiyor ya da belge değişti */
      }
    }
  }

  function hideHost(host) {
    if (!host) return;
    if (host.hasAttribute("popover")) {
      try {
        if (host.matches(":popover-open")) host.hidePopover();
      } catch (error) {
        /* yok say */
      }
    }
    host.hidden = true;
  }

  function isOurs(event) {
    const path = event.composedPath ? event.composedPath() : [];
    return path.some((node) => node === ui.card || node === ui.toast || node === ui.layer);
  }

  function liveRange(node, start, end) {
    const range = document.createRange();
    range.setStart(node, Math.min(start, node.length));
    range.setEnd(node, Math.min(end, node.length));
    return range;
  }

  function rectHas(rect, x, y, slack) {
    return x >= rect.left - slack && x <= rect.right + slack && y >= rect.top - slack && y <= rect.bottom + slack;
  }

  /* ------------------------------------------------------------------ tarama */

  function ensureHighlights() {
    if (!(window.CSS && CSS.highlights && typeof Highlight === "function")) return false;
    if (!scan.highlight) scan.highlight = new Highlight();
    if (!scan.flash) scan.flash = new Highlight();
    CSS.highlights.set(MARK, scan.highlight);
    CSS.highlights.set(FLASH, scan.flash);
    return true;
  }

  function dropNode(node, list) {
    for (const match of list) {
      if (scan.toAdd.has(match.range)) scan.toAdd.delete(match.range);
      else if (scan.highlight) scan.highlight.delete(match.range);
    }
    scan.total -= list.length;
    scan.byNode.delete(node);
  }

  function scanTextNode(node) {
    const old = scan.byNode.get(node);
    if (old) dropNode(node, old);
    if (!node.isConnected) return;
    const hits = findHits(node.data);
    if (!hits.length) return;
    const list = hits.map((hit) => {
      const range = new StaticRange({ startContainer: node, startOffset: hit.start, endContainer: node, endOffset: hit.end });
      scan.toAdd.add(range);
      return { node, data: node.data, start: hit.start, end: hit.end, entry: hit.entry, tagSets: hit.tagSets || null, range };
    });
    scan.byNode.set(node, list);
    scan.total += list.length;
  }

  function watchShadow(root) {
    if (scan.shadowRoots.has(root)) return;
    scan.shadowRoots.add(root);
    if (scan.observer) scan.observer.observe(root, { childList: true, subtree: true, characterData: true });
    scan.queue.push(makeWalker(root));
  }

  function makeWalker(root) {
    return document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (node.nodeType === 1) {
          if (node.matches(SKIP)) return NodeFilter.FILTER_REJECT;
          if (node.shadowRoot) watchShadow(node.shadowRoot);
          return NodeFilter.FILTER_SKIP;
        }
        return node.data.length > 3 ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP;
      },
    });
  }

  function skippedRoot(node) {
    const el = node.nodeType === 1 ? node : node.parentElement;
    if (!el) return node.nodeType !== 11 && !(node.parentNode && node.parentNode.nodeType === 11);
    return !!el.closest(SKIP);
  }

  /** Tarandıktan sonra metni değişmiş düğüm: yeniden tara, eski eşleşmeyle işlem yapma. */
  function stale(match) {
    if (match.node.isConnected && match.node.data === match.data) return false;
    scanTextNode(match.node);
    paint(true);
    return true;
  }

  function enqueue(node) {
    if (!node || !node.isConnected) return;
    if (node.nodeType === 3) {
      if (!skippedRoot(node)) scan.queue.push(node);
      return;
    }
    if (node.nodeType === 1 || node.nodeType === 11) {
      if (node.nodeType === 1 && (node.matches(SKIP) || skippedRoot(node))) return;
      if (node.nodeType === 1 && node.shadowRoot) watchShadow(node.shadowRoot);
      scan.queue.push(makeWalker(node));
    }
  }

  /**
   * Yeni işaretleri vurguya toplu ekler. Her eklemede tarayıcı tüm vurguyu yeniden işlediği için
   * dilim başına değil, en fazla ~4 kez/sn eklemek büyük sayfalarda kareli takılmayı önler.
   */
  function paint(force) {
    if (!scan.toAdd.size) return;
    const now = performance.now();
    if (!force && now - scan.lastPaint < 250) return;
    scan.lastPaint = now;
    if (scan.highlight) for (const range of scan.toAdd) scan.highlight.add(range);
    scan.toAdd.clear();
  }

  function pump() {
    if (state.dead) return;
    if (!active()) {
      scan.queue.length = 0;
      scan.pumping = false;
      return;
    }
    scan.pumping = true;
    const deadline = performance.now() + SLICE_MS;
    while (scan.queue.length) {
      const job = scan.queue[0];
      if (job.nodeType === 3) {
        scan.queue.shift();
        scanTextNode(job);
      } else {
        let node;
        let steps = 0;
        while ((node = job.nextNode())) {
          scanTextNode(node);
          if (++steps % 24 === 0 && performance.now() > deadline) break;
        }
        if (!node) scan.queue.shift();
      }
      if (performance.now() > deadline) {
        paint(false);
        scheduleCount();
        idle(pump);
        return;
      }
    }
    scan.pumping = false;
    paint(true);
    scheduleCount();
  }

  function kick() {
    if (!scan.pumping && scan.queue.length) {
      scan.pumping = true;
      idle(pump);
    }
  }

  function sweep() {
    for (const [node, list] of scan.byNode) if (!node.isConnected) dropNode(node, list);
    for (const root of scan.shadowRoots) if (!root.host || !root.host.isConnected) scan.shadowRoots.delete(root);
  }

  function flushMutations() {
    scan.flushTimer = 0;
    if (state.dead) return;
    if (!inExtensionAlive()) return;
    if (!active()) {
      scan.pending.clear();
      return;
    }
    if (scan.sweep) {
      scan.sweep = false;
      sweep();
    }
    for (const node of scan.pending) enqueue(node);
    scan.pending.clear();
    scheduleCount();
    kick();
  }

  function onMutations(records) {
    if (state.dead || !active()) return;
    for (const record of records) {
      const target = record.target;
      if (target.nodeName === "ATP-UI") continue;
      if (record.type === "characterData") {
        scan.pending.add(target);
        continue;
      }
      for (const node of record.addedNodes) {
        if (node.nodeName === "ATP-UI") continue;
        if (node.nodeType === 1 || node.nodeType === 3) scan.pending.add(node);
      }
      if (record.removedNodes.length) scan.sweep = true;
    }
    if (!scan.flushTimer && (scan.pending.size || scan.sweep)) scan.flushTimer = later(flushMutations, 150);
  }

  function clearScan() {
    scan.queue.length = 0;
    scan.pending.clear();
    scan.byNode.clear();
    scan.toAdd.clear();
    scan.total = 0;
    if (scan.highlight) scan.highlight.clear();
    if (scan.flash) scan.flash.clear();
  }

  function fullScan() {
    clearScan();
    if (!active() || !document.body) {
      scheduleCount();
      return;
    }
    ensureHighlights();
    enqueue(document.body);
    kick();
  }

  /* ------------------------------------------------------------------ isabet arama */

  function caretAt(x, y) {
    if (document.caretPositionFromPoint) {
      let pos = null;
      try {
        pos = scan.shadowRoots.size
          ? document.caretPositionFromPoint(x, y, { shadowRoots: [...scan.shadowRoots] })
          : document.caretPositionFromPoint(x, y);
      } catch (error) {
        pos = document.caretPositionFromPoint(x, y);
      }
      return pos ? { node: pos.offsetNode, offset: pos.offset } : null;
    }
    if (document.caretRangeFromPoint) {
      const range = document.caretRangeFromPoint(x, y);
      return range ? { node: range.startContainer, offset: range.startOffset } : null;
    }
    return null;
  }

  function textHitAt(x, y) {
    const caret = caretAt(x, y);
    if (!caret || !caret.node || caret.node.nodeType !== 3) return null;
    const node = caret.node;
    let list = scan.byNode.get(node);
    // Metin az önce değiştiyse (yerine yazma, geri alma, yazı) taramayı beklemeden şimdi tazele.
    if ((list && list[0].data !== node.data) || (!list && scan.pending.has(node))) {
      scanTextNode(node);
      paint(true);
      list = scan.byNode.get(node);
    }
    if (!list) return null;
    for (const match of list) {
      if (caret.offset < match.start || caret.offset > match.end) continue;
      const rects = liveRange(match.node, match.start, match.end).getClientRects();
      for (const rect of rects) if (rectHas(rect, x, y, 2)) return match;
    }
    return null;
  }

  function fieldHitAt(x, y) {
    if (!field.el || !ui.mirror) return null;
    const box = field.el.getBoundingClientRect();
    if (!rectHas(box, x, y, 0)) return null;
    for (const span of ui.mirror.querySelectorAll(".hit")) {
      for (const rect of span.getClientRects()) {
        if (rectHas(rect, x, y, 1)) return field.hits.find((hit) => String(hit.start) === span.dataset.s) || null;
      }
    }
    return null;
  }

  function matchId(kind, match) {
    return kind + ":" + match.start + ":" + match.end + ":" + keyOf(match.entry);
  }

  /* ------------------------------------------------------------------ kart */

  function ensureCard() {
    if (ui.card) return;
    const { host, shadow } = makeHost(CARD_CSS);
    const card = document.createElement("div");
    card.className = "card";
    card.setAttribute("role", "dialog");
    card.setAttribute("aria-label", "Türkçe karşılık");
    card.innerHTML = [
      '<div class="band"></div>',
      '<div class="head"><div class="titles"><p class="eyebrow">Uydurukça</p><p class="word"></p><p class="lemma"></p></div>',
      '<button type="button" class="close" aria-label="Kartı kapat" title="Kapat (Esc)">×</button></div>',
      '<p class="hint">Yerine yazmak için birini seçin</p>',
      '<div class="groups"></div>',
      '<div class="actions"><button type="button" class="quiet" data-act="word">Bu kelimeyi gösterme</button>',
      '<button type="button" class="quiet" data-act="site">Bu sitede kapat</button></div>',
    ].join("");
    shadow.append(card);
    // Odağı sayfada/kutuda tut: karta basınca metin kutusu odağını kaybetmesin.
    card.addEventListener("mousedown", (event) => event.preventDefault());
    card.querySelector(".close").addEventListener("click", () => hideCard());
    card.querySelector('[data-act="word"]').addEventListener("click", muteCurrentWord);
    card.querySelector('[data-act="site"]').addEventListener("click", muteCurrentSite);
    host.addEventListener("pointerenter", () => {
      state.overCard = true;
      cancel(state.hideTimer);
    });
    host.addEventListener("pointerleave", () => {
      state.overCard = false;
      if (!state.pinned) scheduleHide();
    });
    ui.card = host;
    ui.cardShadow = shadow;
  }

  function noteLabel(note) {
    if (!note) return "";
    if (note === "ay") return "Ay adı";
    return note + " için";
  }

  function fillCard(entry, shown, tagSets) {
    ensureCard();
    const root = ui.cardShadow;
    root.querySelector(".word").textContent = shown;
    const lemma = ATP.fold(shown) !== keyOf(entry) ? "Sözlükte: " + entry.u : "";
    root.querySelector(".lemma").textContent = lemma;
    const groups = root.querySelector(".groups");
    groups.replaceChildren();
    let index = 0;
    let fallback = false;
    for (const group of entry.s) {
      const buttons = [];
      group.t.forEach((gloss, i) => {
        let forms = ATP.suggestions(gloss, tagSets);
        if (!forms.length) return;
        for (const form of forms) {
          index += 1;
          const button = document.createElement("button");
          button.type = "button";
          button.className = "suggest";
          const text = document.createElement("span");
          text.className = "text";
          text.textContent = ATP.applyCase(shown, form);
          button.append(text);
          const label = group.l && group.l[i];
          if (label) {
            const tag = document.createElement("span");
            tag.className = "tag";
            tag.textContent = label;
            button.append(tag);
          }
          if (index <= 9) {
            const key = document.createElement("span");
            key.className = "key";
            key.textContent = String(index);
            button.append(key);
          }
          button.dataset.n = String(index);
          button.addEventListener("click", () => choose(form));
          buttons.push(button);
        }
      });
      if (!buttons.length) continue;
      if (group.n) {
        const note = document.createElement("p");
        note.className = "note";
        note.textContent = noteLabel(group.n);
        groups.append(note);
      }
      groups.append(...buttons);
    }
    if (!index) {
      fallback = true;
      const empty = document.createElement("p");
      empty.className = "empty";
      const base = entry.s.flatMap((group) => group.t).join(", ");
      empty.textContent = "Bu çekim için hazır biçim yok. Karşılıklar: " + base;
      groups.append(empty);
    }
    root.querySelector(".hint").textContent = fallback ? "Karşılıklar" : "Yerine yazmak için birini seçin";
  }

  function placeCard() {
    const current = state.current;
    if (!current || !ui.card) return;
    const rect = current.rect();
    if (!rect || (!rect.width && !rect.height) || rect.bottom < 0 || rect.top > window.innerHeight) {
      hideCard();
      return;
    }
    const card = ui.cardShadow.querySelector(".card");
    const width = card.offsetWidth || 300;
    const height = card.offsetHeight || 200;
    let left = rect.left;
    let top = rect.bottom + 8;
    if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 8);
    if (left + width > window.innerWidth - 8) left = Math.max(8, window.innerWidth - width - 8);
    left = Math.max(8, left);
    ui.card.style.setProperty("--atp-x", Math.round(left) + "px");
    ui.card.style.setProperty("--atp-y", Math.round(top) + "px");
  }

  function openCard(current, pinned) {
    if (!active()) return;
    cancel(state.hideTimer);
    cancel(state.hoverTimer);
    state.current = current;
    state.pinned = !!pinned;
    fillCard(current.match.entry, current.shown(), current.match.tagSets);
    ui.card.toggleAttribute("data-pinned", state.pinned);
    showHost(ui.card);
    placeCard();
  }

  function openForText(match, pinned) {
    if (stale(match)) return;
    openCard({
      kind: "text",
      id: matchId("t", match),
      match,
      shown: () => match.node.data.slice(match.start, match.end),
      rect: () => (match.node.isConnected ? liveRange(match.node, match.start, match.end).getBoundingClientRect() : null),
    }, pinned);
  }

  function openForField(el, match, pinned) {
    openCard({
      kind: "field",
      id: matchId("f", match),
      field: el,
      match,
      shown: () => el.value.slice(match.start, match.end),
      rect: () => {
        const span = ui.mirror && ui.mirror.querySelector('.hit[data-s="' + match.start + '"]');
        const rect = span ? span.getBoundingClientRect() : null;
        return rect && (rect.width || rect.height) ? rect : el.getBoundingClientRect();
      },
    }, pinned);
  }

  function hideCard() {
    state.current = null;
    state.pinned = false;
    state.overCard = false;
    state.hoverId = "";
    cancel(state.hoverTimer);
    cancel(state.hideTimer);
    hideHost(ui.card);
  }

  function scheduleHide() {
    cancel(state.hideTimer);
    state.hideTimer = later(() => {
      if (!state.overCard && !state.pinned) hideCard();
    }, HIDE_DELAY);
  }

  /* ------------------------------------------------------------------ ayarlar */

  function normalizeSettings(raw) {
    const data = raw || {};
    const words = Array.isArray(data.ignoredWords) ? data.ignoredWords.filter((item) => item && item.key) : [];
    const sites = Array.isArray(data.ignoredSites) ? data.ignoredSites.filter((item) => typeof item === "string" && item) : [];
    return {
      enabled: data.enabled !== false,
      hover: data.hover !== false,
      ignoredWords: words,
      ignoredSites: sites,
    };
  }

  function applySettings(next) {
    const before = state.settings;
    const wasActive = active();
    const wordsBefore = [...state.ignoredKeys].sort().join("|");
    state.settings = normalizeSettings(next);
    state.ignoredKeys = new Set(state.settings.ignoredWords.map((item) => item.key));
    const wordsChanged = wordsBefore !== [...state.ignoredKeys].sort().join("|");
    const isActive = active();
    if (!isActive) {
      if (wasActive || before !== state.settings) {
        hideCard();
        detachField();
        clearScan();
        scheduleCount();
      }
      return;
    }
    if (!wasActive || wordsChanged) {
      fullScan();
      if (field.el) refreshField();
      else if (document.activeElement && isTextField(document.activeElement)) attachField(document.activeElement);
    }
    scheduleCount();
  }

  function readLocalPrefs() {
    try {
      return JSON.parse(localStorage.getItem("atp-prefs") || "{}") || {};
    } catch (error) {
      return {};
    }
  }

  function savePrefs(partial) {
    if (inExtension()) {
      try {
        chrome.storage.local.set(partial);
      } catch (error) {
        teardown();
      }
      return;
    }
    const merged = Object.assign({}, state.settings, partial);
    try {
      localStorage.setItem("atp-prefs", JSON.stringify(merged));
    } catch (error) {
      /* gizli pencere vb. */
    }
    applySettings(merged);
  }

  function muteCurrentWord() {
    const current = state.current;
    if (!current) return;
    const entry = current.match.entry;
    const key = keyOf(entry);
    const list = state.settings.ignoredWords.filter((item) => item.key !== key);
    list.push({ key, label: entry.u });
    hideCard();
    savePrefs({ ignoredWords: list });
  }

  function muteCurrentSite() {
    const host = hostKey();
    if (!host) return;
    const list = state.settings.ignoredSites.filter((item) => item !== host);
    list.push(host);
    hideCard();
    savePrefs({ ignoredSites: list });
  }

  /* ------------------------------------------------------------------ geri al bildirimi */

  function ensureToast() {
    if (ui.toast) return;
    const { host, shadow } = makeHost(TOAST_CSS);
    const toast = document.createElement("div");
    toast.className = "toast";
    toast.setAttribute("role", "status");
    toast.innerHTML = '<p></p><button type="button">Geri al</button>';
    shadow.append(toast);
    toast.addEventListener("mousedown", (event) => event.preventDefault());
    toast.querySelector("button").addEventListener("click", undoLast);
    ui.toast = host;
    ui.toastShadow = shadow;
  }

  function showToast(record) {
    ensureToast();
    const p = ui.toastShadow.querySelector("p");
    p.replaceChildren(document.createTextNode(record.from + " → "), Object.assign(document.createElement("b"), { textContent: record.to }));
    showHost(ui.toast);
    cancel(state.undoTimer);
    state.undoTimer = later(() => hideHost(ui.toast), 6000);
  }

  function toastVisible() {
    return !!ui.toast && !ui.toast.hidden;
  }

  function remember(record) {
    state.undo.push(record);
    if (state.undo.length > 30) state.undo.shift();
    showToast(record);
  }

  function undoLast() {
    const record = state.undo.pop();
    if (!record) return;
    try {
      record.restore();
    } catch (error) {
      /* hedef artık yok */
    }
    if (state.undo.length) showToast(state.undo[state.undo.length - 1]);
    else {
      cancel(state.undoTimer);
      hideHost(ui.toast);
    }
  }

  /* ------------------------------------------------------------------ yerine yazma */

  function focusQuietly(el) {
    try {
      el.focus({ preventScroll: true });
    } catch (error) {
      el.focus();
    }
  }

  function writeField(el, start, end, text) {
    const before = el.value;
    focusQuietly(el);
    let wrote = false;
    try {
      el.setSelectionRange(start, end);
      wrote = document.execCommand("insertText", false, text);
    } catch (error) {
      wrote = false;
    }
    if (wrote && el.value !== before) return;
    // Yedek yol: yerel setter + input olayı (React/Vue denetimli kutularla uyumlu).
    const value = before.slice(0, start) + text + before.slice(end);
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    const desc = Object.getOwnPropertyDescriptor(proto, "value");
    if (desc && desc.set) desc.set.call(el, value);
    else el.value = value;
    try {
      el.setSelectionRange(start + text.length, start + text.length);
    } catch (error) {
      /* bazı türler seçim desteklemez */
    }
    el.dispatchEvent(new InputEvent("input", { bubbles: true, cancelable: false, inputType: "insertReplacementText", data: text }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function replaceInField(el, match, gloss) {
    const source = el.value.slice(match.start, match.end);
    const next = ATP.applyCase(source, gloss);
    const start = match.start;
    hideCard();
    writeField(el, start, match.end, next);
    remember({
      from: source,
      to: next,
      restore() {
        if (!el.isConnected || el.value.slice(start, start + next.length) !== next) return;
        writeField(el, start, start + next.length, source);
      },
    });
    if (field.el === el) refreshField();
  }

  function editingHost(node) {
    const el = node.parentElement;
    if (!el || !el.isContentEditable) return null;
    let host = el;
    while (host.parentElement && host.parentElement.isContentEditable) host = host.parentElement;
    return host;
  }

  function writeEditable(node, start, end, text) {
    const host = editingHost(node);
    if (!host) {
      node.replaceData(start, end - start, text);
      return { node, start };
    }
    focusQuietly(host);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(liveRange(node, start, end));
    let wrote = false;
    try {
      wrote = document.execCommand("insertText", false, text);
    } catch (error) {
      wrote = false;
    }
    if (!wrote) {
      node.replaceData(start, end - start, text);
      host.dispatchEvent(new InputEvent("input", { bubbles: true, inputType: "insertReplacementText", data: text }));
      return { node, start };
    }
    // Yazılan metnin yerini bul (insertText düğümleri bölebilir).
    if (selection.rangeCount) {
      const range = selection.getRangeAt(0);
      const end2 = range.endContainer;
      const offset = range.endOffset;
      if (end2.nodeType === 3 && offset >= text.length && end2.data.slice(offset - text.length, offset) === text) {
        return { node: end2, start: offset - text.length };
      }
    }
    if (node.isConnected && node.data.slice(start, start + text.length) === text) return { node, start };
    return null;
  }

  function replaceInText(match, gloss) {
    const node = match.node;
    if (stale(match)) {
      hideCard();
      return;
    }
    const source = node.data.slice(match.start, match.end);
    const next = ATP.applyCase(source, gloss);
    hideCard();
    const spot = writeEditable(node, match.start, match.end, next);
    remember({
      from: source,
      to: next,
      restore() {
        if (!spot || !spot.node.isConnected || spot.node.data.slice(spot.start, spot.start + next.length) !== next) return;
        writeEditable(spot.node, spot.start, spot.start + next.length, source);
      },
    });
    scan.pending.add(node);
    if (spot && spot.node !== node) scan.pending.add(spot.node);
    if (!scan.flushTimer) scan.flushTimer = later(flushMutations, 60);
  }

  function choose(gloss) {
    const current = state.current;
    if (!current) return;
    if (current.kind === "field") replaceInField(current.field, current.match, gloss);
    else replaceInText(current.match, gloss);
  }

  /* ------------------------------------------------------------------ metin kutusu katmanı */

  function isTextField(el) {
    if (!el || el.disabled || el.readOnly) return false;
    if (el instanceof HTMLTextAreaElement) return true;
    if (el instanceof HTMLInputElement) {
      const type = (el.getAttribute("type") || "text").toLowerCase();
      return type === "text" || type === "search";
    }
    return false;
  }

  const MIRROR_PROPS = [
    "fontFamily", "fontSize", "fontWeight", "fontStyle", "fontVariant", "fontStretch", "fontFeatureSettings",
    "fontKerning", "letterSpacing", "wordSpacing", "textTransform", "textIndent", "textAlign", "tabSize",
    "direction", "paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "overflowWrap", "wordBreak",
  ];

  function ensureLayer() {
    if (ui.layer) return;
    const { host, shadow } = makeHost(LAYER_CSS);
    const mirror = document.createElement("div");
    mirror.className = "mirror";
    mirror.setAttribute("aria-hidden", "true");
    shadow.append(mirror);
    ui.layer = host;
    ui.layerShadow = shadow;
    ui.mirror = mirror;
  }

  function copyFieldStyle() {
    const el = field.el;
    const cs = getComputedStyle(el);
    const single = el instanceof HTMLInputElement;
    const style = ui.mirror.style;
    for (const prop of MIRROR_PROPS) style[prop] = cs[prop];
    style.whiteSpace = single ? "pre" : cs.whiteSpace === "normal" ? "pre-wrap" : cs.whiteSpace;
    if (!single) {
      style.lineHeight = cs.lineHeight;
      style.overflowWrap = cs.overflowWrap || "break-word";
    }
    field.style = {
      single,
      borderTop: parseFloat(cs.borderTopWidth) || 0,
      borderLeft: parseFloat(cs.borderLeftWidth) || 0,
      padTop: parseFloat(cs.paddingTop) || 0,
      padBottom: parseFloat(cs.paddingBottom) || 0,
    };
    field.clips = [];
    let node = el.parentElement;
    for (let depth = 0; node && depth < 14; depth += 1, node = node.parentElement) {
      if (node === document.body || node === document.documentElement) break;
      const ns = getComputedStyle(node);
      if (ns.overflowX !== "visible" || ns.overflowY !== "visible") field.clips.push(node);
    }
  }

  function positionLayer() {
    const el = field.el;
    if (!el || !ui.mirror) return;
    const mirror = ui.mirror;
    const rect = el.getBoundingClientRect();
    if (!el.isConnected || !rect.width || !rect.height || !field.hits.length) {
      mirror.style.display = "none";
      return;
    }
    const s = field.style;
    const left = rect.left + s.borderLeft;
    const top = rect.top + s.borderTop;
    const width = el.clientWidth;
    const height = el.clientHeight;
    let clipTop = Math.max(top, 0);
    let clipLeft = Math.max(left, 0);
    let clipRight = Math.min(left + width, window.innerWidth);
    let clipBottom = Math.min(top + height, window.innerHeight);
    for (const node of field.clips) {
      const box = node.getBoundingClientRect();
      clipTop = Math.max(clipTop, box.top);
      clipLeft = Math.max(clipLeft, box.left);
      clipRight = Math.min(clipRight, box.right);
      clipBottom = Math.min(clipBottom, box.bottom);
    }
    if (clipRight <= clipLeft || clipBottom <= clipTop) {
      mirror.style.display = "none";
      return;
    }
    mirror.style.display = "block";
    mirror.style.left = left + "px";
    mirror.style.top = top + "px";
    mirror.style.width = width + "px";
    mirror.style.height = height + "px";
    if (s.single) mirror.style.lineHeight = Math.max(0, height - s.padTop - s.padBottom) + "px";
    mirror.style.clipPath = `inset(${clipTop - top}px ${left + width - clipRight}px ${top + height - clipBottom}px ${clipLeft - left}px)`;
    mirror.scrollTop = el.scrollTop;
    mirror.scrollLeft = el.scrollLeft;
  }

  function renderMirror() {
    const el = field.el;
    const text = el.value;
    const frag = document.createDocumentFragment();
    let cursor = 0;
    for (const hit of field.hits) {
      if (hit.start > cursor) frag.append(text.slice(cursor, hit.start));
      const span = document.createElement("span");
      span.className = "hit";
      span.dataset.s = String(hit.start);
      span.textContent = text.slice(hit.start, hit.end);
      frag.append(span);
      cursor = hit.end;
    }
    frag.append(text.slice(cursor) + (text.endsWith("\n") ? "​" : ""));
    ui.mirror.replaceChildren(frag);
  }

  function refreshField() {
    field.frame = 0;
    const el = field.el;
    if (!el || !active()) return;
    if (el.value !== field.text) {
      field.text = el.value;
      field.hits = el.value.length > 200000 ? [] : findHits(el.value);
      renderMirror();
      if (state.current && state.current.kind === "field" && state.current.field === el) {
        const still = field.hits.some((hit) => matchId("f", hit) === state.current.id);
        if (!still) hideCard();
      }
      scheduleCount();
    }
    positionLayer();
  }

  function queueFieldRefresh() {
    if (field.frame || !field.el) return;
    field.frame = requestAnimationFrame(refreshField);
  }

  function attachField(el) {
    if (!active() || !isTextField(el)) return;
    if (field.el === el) return;
    detachField();
    ensureLayer();
    field.el = el;
    field.text = null;
    field.hits = [];
    copyFieldStyle();
    showHost(ui.layer);
    el.addEventListener("scroll", positionLayer, { passive: true });
    if (typeof ResizeObserver === "function") {
      field.ro = new ResizeObserver(() => {
        if (!field.el) return;
        copyFieldStyle();
        queueFieldRefresh();
      });
      field.ro.observe(el);
    }
    // Sayfa düzeni olaysız kayarsa (reklam, görsel yüklenmesi) katmanı yine hizala.
    field.poll = setInterval(() => {
      if (!field.el) return;
      if (!field.el.isConnected) detachField();
      else positionLayer();
    }, 400);
    refreshField();
  }

  function detachField() {
    const el = field.el;
    if (!el) return;
    el.removeEventListener("scroll", positionLayer);
    if (field.ro) field.ro.disconnect();
    clearInterval(field.poll);
    if (field.frame) cancelAnimationFrame(field.frame);
    cancel(field.blurTimer);
    Object.assign(field, { el: null, hits: [], ro: null, frame: 0, poll: 0, blurTimer: 0, text: "" });
    if (ui.mirror) ui.mirror.replaceChildren();
    hideHost(ui.layer);
    if (state.current && state.current.kind === "field") hideCard();
    scheduleCount();
  }

  function fieldMatchAtCaret(el) {
    if (el !== field.el || el.selectionStart == null) return null;
    const pos = el.selectionStart;
    if (el.selectionEnd !== pos) return null;
    return field.hits.find((hit) => pos >= hit.start && pos <= hit.end) || null;
  }

  /* ------------------------------------------------------------------ sayım ve iletişim */

  function inExtensionAlive() {
    if (!state.extension) return true;
    if (inExtension()) return true;
    teardown();
    return false;
  }

  function currentCount() {
    return active() ? scan.total + field.hits.length : 0;
  }

  function scheduleCount() {
    if (state.countTimer) return;
    state.countTimer = later(() => {
      state.countTimer = 0;
      publishCount();
    }, 250);
  }

  function publishCount() {
    if (!state.extension) return;
    const count = currentCount();
    const isActive = active();
    const key = count + ":" + isActive;
    if (state.lastSent === key) return;
    state.lastSent = key;
    try {
      const sent = chrome.runtime.sendMessage({ type: "count", count, active: isActive, top: window === window.top });
      if (sent && typeof sent.catch === "function") sent.catch(() => {});
    } catch (error) {
      teardown();
    }
  }

  function summary(limit) {
    const words = new Map();
    const add = (match) => {
      const key = keyOf(match.entry);
      let item = words.get(key);
      if (!item) {
        item = { key, u: match.entry.u, count: 0, glosses: match.entry.s.flatMap((group) => group.t).slice(0, 3) };
        words.set(key, item);
      }
      item.count += 1;
    };
    if (active()) {
      for (const list of scan.byNode.values()) for (const match of list) add(match);
      for (const hit of field.hits) add(hit);
    }
    return [...words.values()].sort((a, b) => b.count - a.count || a.u.localeCompare(b.u, "tr")).slice(0, limit || 200);
  }

  function stats() {
    return {
      ready: !!state.index,
      active: active(),
      enabled: state.settings.enabled,
      siteOff: siteMuted(),
      unsupported: state.unsupported,
      host: hostKey(),
      count: currentCount(),
      scanning: scan.pumping || scan.queue.length > 0,
      words: summary(200),
    };
  }

  function reveal(key) {
    if (!active()) return false;
    for (const list of scan.byNode.values()) {
      for (const match of list) {
        if (keyOf(match.entry) !== key || !match.node.isConnected) continue;
        const range = liveRange(match.node, match.start, match.end);
        const rect = range.getBoundingClientRect();
        if (!rect.width && !rect.height) continue;
        const target = match.node.parentElement;
        if (target) target.scrollIntoView({ block: "center", inline: "nearest", behavior: "smooth" });
        if (scan.flash) {
          scan.flash.clear();
          scan.flash.add(new StaticRange({ startContainer: match.node, startOffset: match.start, endContainer: match.node, endOffset: match.end }));
          later(() => scan.flash && scan.flash.clear(), 1800);
        }
        later(() => openForText(match, true), 450);
        return true;
      }
    }
    return false;
  }

  /* ------------------------------------------------------------------ olaylar */

  function onPointerMove(event) {
    if (event.pointerType === "touch") return;
    state.pointer = { x: event.clientX, y: event.clientY };
    if (!state.moveFrame) state.moveFrame = requestAnimationFrame(handleMove);
  }

  function handleMove() {
    state.moveFrame = 0;
    if (!inExtensionAlive() || !active() || !state.settings.hover || state.pinned || state.overCard || !state.pointer) return;
    const { x, y } = state.pointer;
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed && String(selection).trim()) return;
    const fieldHit = fieldHitAt(x, y);
    const hit = fieldHit || textHitAt(x, y);
    if (!hit) {
      cancel(state.hoverTimer);
      state.hoverId = "";
      if (state.current) scheduleHide();
      return;
    }
    const id = matchId(fieldHit ? "f" : "t", hit);
    if (state.current && state.current.id === id) {
      cancel(state.hideTimer);
      return;
    }
    if (state.hoverId === id) return;
    state.hoverId = id;
    cancel(state.hoverTimer);
    state.hoverTimer = later(() => {
      state.hoverId = "";
      if (state.pinned || !active()) return;
      if (fieldHit) {
        if (field.el && field.hits.includes(fieldHit)) openForField(field.el, fieldHit, false);
      } else if (hit.node.isConnected) openForText(hit, false);
    }, HOVER_DELAY);
  }

  function onClick(event) {
    if (event.button !== 0 || !active() || isOurs(event)) return;
    const target = event.target instanceof Element ? event.target : null;
    if (target && field.el && (target === field.el || field.el.contains(target))) {
      const match = fieldMatchAtCaret(field.el);
      if (match) openForField(field.el, match, true);
      else if (state.current) hideCard();
      return;
    }
    const selection = window.getSelection();
    if (selection && !selection.isCollapsed && String(selection).trim()) return;
    if (target && target.closest(INTERACTIVE) && !target.isContentEditable) {
      if (state.current && !state.overCard) hideCard();
      return;
    }
    const hit = textHitAt(event.clientX, event.clientY);
    if (hit) openForText(hit, true);
    else if (state.current && !state.overCard) hideCard();
  }

  function editableTarget(target) {
    return !!target && (isTextField(target) || target.isContentEditable);
  }

  function onKeyDown(event) {
    if (state.dead) return;
    if (event.key === "Escape" && state.current) {
      hideCard();
      return;
    }
    if (state.current && state.pinned && /^[1-9]$/.test(event.key) && !event.ctrlKey && !event.metaKey && !event.altKey && !editableTarget(event.target)) {
      const button = ui.cardShadow.querySelector('.suggest[data-n="' + event.key + '"]');
      if (button) {
        event.preventDefault();
        button.click();
      }
      return;
    }
    const undoKey = (event.ctrlKey || event.metaKey) && !event.shiftKey && !event.altKey && event.key.toLowerCase() === "z";
    if (undoKey && toastVisible() && state.undo.length && !editableTarget(event.target)) {
      event.preventDefault();
      event.stopPropagation();
      undoLast();
    }
  }

  function onFocusIn(event) {
    const target = event.composedPath ? event.composedPath()[0] : event.target;
    if (field.el && target === field.el) {
      cancel(field.blurTimer);
      return;
    }
    if (active() && isTextField(target)) attachField(target);
  }

  function onFocusOut(event) {
    if (!field.el || event.target !== field.el) return;
    cancel(field.blurTimer);
    field.blurTimer = later(() => {
      if (!field.el) return;
      if (document.activeElement === field.el) return;
      if (state.current && state.current.kind === "field" && (state.overCard || state.pinned)) return;
      detachField();
    }, 200);
  }

  function onInput(event) {
    if (field.el && event.target === field.el) queueFieldRefresh();
  }

  function onViewportChange() {
    if (state.scrollFrame) return;
    state.scrollFrame = requestAnimationFrame(() => {
      state.scrollFrame = 0;
      if (field.el) positionLayer();
      if (state.current) placeCard();
    });
  }

  /* ------------------------------------------------------------------ yaşam döngüsü */

  function listen() {
    on(document, "click", onClick, true);
    on(document, "pointermove", onPointerMove, { capture: true, passive: true });
    on(document, "keydown", onKeyDown, true);
    on(document, "focusin", onFocusIn, true);
    on(document, "focusout", onFocusOut, true);
    on(document, "input", onInput, true);
    on(window, "scroll", onViewportChange, { capture: true, passive: true });
    on(window, "resize", onViewportChange, { passive: true });
    on(document, TAKEOVER_EVENT, teardown);
    scan.observer = new MutationObserver(onMutations);
    scan.observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
  }

  function teardown() {
    if (state.dead) return;
    state.dead = true;
    for (const off of state.listeners) off();
    state.listeners.length = 0;
    for (const id of state.timers) clearTimeout(id);
    state.timers.clear();
    if (state.moveFrame) cancelAnimationFrame(state.moveFrame);
    if (state.scrollFrame) cancelAnimationFrame(state.scrollFrame);
    if (scan.observer) scan.observer.disconnect();
    clearInterval(field.poll);
    if (field.ro) field.ro.disconnect();
    if (window.CSS && CSS.highlights) {
      if (CSS.highlights.get(MARK) === scan.highlight) CSS.highlights.delete(MARK);
      if (CSS.highlights.get(FLASH) === scan.flash) CSS.highlights.delete(FLASH);
    }
    for (const host of [ui.card, ui.toast, ui.layer]) if (host) host.remove();
    scan.byNode.clear();
    scan.queue.length = 0;
    if (globalThis.ATP && globalThis.ATP.__instance === instance) delete globalThis.ATP.__instance;
  }

  const instance = {};

  function start(options) {
    if (state.dead) return;
    const opts = options || {};
    state.entries = opts.entries || [];
    state.index = ATP.buildIndex(state.entries);
    applySettings(Object.assign({}, state.settings, opts.settings || opts));
    fullScan();
    if (document.activeElement && isTextField(document.activeElement)) attachField(document.activeElement);
    scheduleCount();
  }

  // Eski bir kopya (eklenti güncellendiyse) kendini temizlesin, sonra biz dinlemeye başlayalım.
  document.dispatchEvent(new CustomEvent(TAKEOVER_EVENT));
  listen();
  ATP.__instance = instance;

  // Bağımsız kullanım (deneme sayfası, testler) için dış arayüz.
  ATP.start = start;
  ATP.stats = stats;
  ATP.reveal = reveal;
  ATP.setSettings = (partial) => applySettings(Object.assign({}, state.settings, partial));
  ATP.stop = teardown;

  function bootExtension() {
    state.extension = true;
    const dict = globalThis.ATP_DICTIONARY;
    chrome.storage.local.get(["enabled", "hover", "ignoredWords", "ignoredSites"], (data) => {
      if (state.dead) return;
      if (chrome.runtime.lastError) data = {};
      start({ entries: dict && Array.isArray(dict.entries) ? dict.entries : [], settings: data });
    });
    chrome.storage.onChanged.addListener((changes, area) => {
      if (state.dead || area !== "local") return;
      const keys = ["enabled", "hover", "ignoredWords", "ignoredSites"];
      if (!keys.some((key) => changes[key])) return;
      const next = Object.assign({}, state.settings);
      for (const key of keys) if (changes[key]) next[key] = changes[key].newValue;
      applySettings(next);
    });
    chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
      if (state.dead || !message || window !== window.top) return;
      if (message.type === "stats") sendResponse(stats());
      else if (message.type === "reveal") sendResponse({ ok: reveal(String(message.key || "")) });
    });
  }

  if (inExtension() && globalThis.ATP_DICTIONARY) bootExtension();
  else if (!inExtension()) {
    const saved = readLocalPrefs();
    if (Object.keys(saved).length) applySettings(saved);
  }
})();
