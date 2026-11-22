// Uçtan uca testler: gerçek (başsız) Chrome'da hem deneme sayfasını hem paketlenmemiş eklentiyi sürer.
// Çalıştırma:  node tests/e2e.mjs [--shots <klasör>]
import { launch, openPage, serve, sleep } from "./cdp.mjs";
import { writeFileSync, mkdirSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, "..");
const EXT = join(ROOT, "extension").replace(/\\/g, "/");
const shotsAt = process.argv.indexOf("--shots");
const SHOTS = shotsAt > 0 ? resolve(process.argv[shotsAt + 1]) : null;
if (SHOTS) mkdirSync(SHOTS, { recursive: true });

const PLAIN = `<!DOCTYPE html><html lang="tr"><head><meta charset="utf-8"><title>Düz sayfa</title>
<style>body{font:18px/1.6 Georgia,serif;margin:40px auto;width:640px;color:#222;background:#fff}</style></head><body>
<h1>Haber</h1>
<p id="a">Bakan, sorunların çözümü için kapsamlı bir eylem planı hazırladıklarını söyledi.</p>
<p id="b">Öğrenciler sınav sonuçlarını bekliyor; yetkililer yanıt vermedi.</p>
<textarea id="t" rows="3" cols="50">Bu konuda bir öneri var.</textarea>
<iframe id="f" srcdoc="<p style='font:16px Georgia'>Çerçevede bir sorun ve bir yanıt.</p>" width="400" height="80"></iframe>
</body></html>`;

let passed = 0;
let failed = 0;
async function check(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log("  ✔", name);
  } catch (error) {
    failed += 1;
    console.log("  ✖", name, "\n     ", error.message);
  }
}
function assert(cond, message) {
  if (!cond) throw new Error(message || "beklenti karşılanmadı");
}
async function until(fn, ms = 5000, step = 100) {
  const end = Date.now() + ms;
  let last;
  while (Date.now() < end) {
    last = await fn();
    if (last) return last;
    await sleep(step);
  }
  return last;
}
async function shot(page, name, clip) {
  if (!SHOTS) return;
  writeFileSync(join(SHOTS, name + ".png"), await page.screenshot(clip));
}

/** Kapalı gölge köklerindeki öğeleri CDP DOM ile bulur, merkez koordinatını döndürür. */
async function shadowBox(page, selector, nth = 0) {
  const { root } = await page.send("DOM.getDocument", { depth: -1, pierce: true });
  const hosts = [];
  (function walk(node) {
    if (node.localName === "atp-ui" && node.shadowRoots) hosts.push(...node.shadowRoots);
    for (const child of node.children || []) walk(child);
    for (const sr of node.shadowRoots || []) if (node.localName !== "atp-ui") walk(sr);
  })(root);
  const found = [];
  for (const sr of hosts) {
    const { nodeIds } = await page.send("DOM.querySelectorAll", { nodeId: sr.nodeId, selector });
    found.push(...nodeIds);
  }
  const nodeId = found[nth];
  if (!nodeId) return null;
  try {
    const { model } = await page.send("DOM.getBoxModel", { nodeId });
    const q = model.content;
    const { outerHTML } = await page.send("DOM.getOuterHTML", { nodeId });
    return { x: (q[0] + q[4]) / 2, y: (q[1] + q[5]) / 2, html: outerHTML, count: found.length };
  } catch (error) {
    return null;
  }
}

/** Ana dünyada bir kelimenin ekrandaki merkezini bulur. */
function wordPoint(page, selector, word, occurrence = 0) {
  return page.evaluate(`(() => {
    const root = document.querySelector(${JSON.stringify(selector)});
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let n = 0, node;
    while ((node = walker.nextNode())) {
      let i = -1;
      while ((i = node.data.indexOf(${JSON.stringify(word)}, i + 1)) >= 0) {
        if (n++ === ${occurrence}) {
          const r = document.createRange(); r.setStart(node, i); r.setEnd(node, i + ${word.length});
          const b = r.getBoundingClientRect();
          return { x: b.left + Math.min(6, b.width / 2), y: b.top + b.height / 2 };
        }
      }
    }
    return null;
  })()`);
}

const cardOpen = (page) => page.evaluate(`[...document.querySelectorAll("atp-ui")].some(h => !h.hidden && h.matches(":popover-open") && h.getBoundingClientRect && true) && !!document.querySelector("atp-ui[data-pinned], atp-ui:not([hidden])")`);

async function cardVisible(page) {
  const box = await shadowBox(page, ".card");
  return !!box && box.x > 0;
}

const { server, port } = await serve(ROOT, { "/plain": PLAIN });
const base = `http://127.0.0.1:${port}`;
const browser = await launch();
console.log("Chrome:", browser.exe);

try {
  /* ============================================================ 1. deneme sayfası (bağımsız) */
  console.log("\nDeneme sayfası (eklentisiz, betikler sayfada)");
  const demo = await openPage(browser, `${base}/demo/`);
  await page_setup(demo);

  await check("sayfa taranır, işaretler çizilir", async () => {
    const stats = await until(() => demo.evaluate("ATP.stats().count >= 12 && ATP.stats()"), 6000);
    assert(stats && stats.count >= 12, "sayı az: " + JSON.stringify(stats && stats.count));
    const size = await demo.evaluate("CSS.highlights.get('atp-mark').size");
    assert(size >= 10, "highlight boyutu " + size);
  });

  await check("kısa/belirsiz kelimeler ve e-posta/parola kutuları işaretlenmez", async () => {
    const words = await demo.evaluate("ATP.stats().words.map(w => w.u)");
    for (const bad of ["us", "oy", "il", "tüm", "yön"]) assert(!words.includes(bad), bad + " işaretlenmiş");
  });

  await check("sonradan eklenen içerik ve gölge DOM taranır", async () => {
    const ok = await until(() => demo.evaluate("(() => { const w = ATP.stats().words.map(x => x.u); return w.includes('yanıt') && w.includes('öneri'); })()"), 4000);
    assert(ok, "dinamik/gölge içerik bulunamadı");
    const dyn = await until(() => demo.evaluate("[...CSS.highlights.get('atp-mark')].some(r => document.querySelector('#dynamic').contains(r.startContainer))"), 4000);
    assert(dyn, "#dynamic işaretlenmedi");
  });

  await check("üzerine gelince kart açılır, uzaklaşınca kapanır", async () => {
    const p = await wordPoint(demo, "#p1", "abartı");
    await demo.mouse("mouseMoved", p.x, p.y, { button: "none" });
    assert(await until(() => cardVisible(demo), 2000), "kart açılmadı");
    const word = await shadowBox(demo, ".word");
    assert(word.html.includes("abartı"), "kartta kelime yok");
    await shot(demo, "01-hover-card");
    await demo.mouse("mouseMoved", 5, 790, { button: "none" });
    assert(await until(async () => !(await cardVisible(demo)), 2000), "kart kapanmadı");
  });

  await check("tıklayınca kart sabitlenir; 1 tuşu karşılığı yazar; Geri al çalışır", async () => {
    const p = await wordPoint(demo, "#p1", "yanıt");
    await demo.click(p.x, p.y);
    assert(await until(() => cardVisible(demo), 2000), "kart açılmadı");
    const first = await shadowBox(demo, ".suggest .text");
    assert(first && first.html.includes("cevap"), "ilk öneri cevap değil: " + (first && first.html));
    await demo.key("1", "Digit1", "1");
    const changed = await until(() => demo.evaluate("document.querySelector('#p1').textContent.includes('bize cevap vermeyebilir')"), 2000);
    assert(changed, "metin değişmedi");
    await shot(demo, "02-replaced-toast");
    const btn = await shadowBox(demo, ".toast button");
    assert(btn, "geri al bildirimi yok");
    await demo.click(btn.x, btn.y);
    const back = await until(() => demo.evaluate("document.querySelector('#p1').textContent.includes('bize yanıt vermeyebilir')"), 2000);
    assert(back, "geri alınmadı");
  });

  await check("çekimli kelimede karşılık aynı ekle gelir (Bireyin → Ferdin)", async () => {
    const p = await wordPoint(demo, "#p1", "Bireyin");
    await demo.click(p.x, p.y);
    assert(await until(() => cardVisible(demo), 2000), "kart açılmadı");
    const first = await shadowBox(demo, ".suggest .text");
    assert(/Ferdin|Şahsın/.test(first.html), "öneri: " + first.html);
    const lemma = await shadowBox(demo, ".lemma");
    assert(lemma.html.includes("birey"), "sözlük biçimi gösterilmedi");
    await demo.key("Escape", "Escape");
    assert(await until(async () => !(await cardVisible(demo)), 1500), "Esc kartı kapatmadı");
  });

  await check("bağlantıya tıklamak engellenmez, kart sabitlenmez", async () => {
    const p = await wordPoint(demo, "#link", "sorunu");
    await demo.click(p.x, p.y);
    await sleep(150);
    const hash = await demo.evaluate("location.hash");
    assert(hash === "#hedef", "bağlantı çalışmadı: " + hash);
    const pinned = await demo.evaluate("!!document.querySelector('atp-ui[data-pinned]:not([hidden])')");
    assert(!pinned, "kart sabitlendi");
    await demo.key("Escape", "Escape");
  });

  await check("metin kutusu: işaretler katmanda, sayfa DOM'u değişmez, karşılık yazılır", async () => {
    await demo.evaluate("window.scrollTo(0, document.body.scrollHeight)");
    const parentBefore = await demo.evaluate("document.querySelector('#piece').parentElement.tagName");
    await demo.evaluate("(() => { const t = document.querySelector('#piece'); t.focus(); t.setSelectionRange(2, 2); })()");
    const hits = await until(async () => {
      const box = await shadowBox(demo, ".mirror .hit");
      return box && box.count >= 2 ? box : null;
    }, 2000);
    assert(hits, "kutu işaretleri yok");
    const parentAfter = await demo.evaluate("document.querySelector('#piece').parentElement.tagName");
    assert(parentBefore === parentAfter, "kutu başka öğeye taşınmış");
    const color = await demo.evaluate("getComputedStyle(document.querySelector('#piece')).color");
    assert(color !== "rgba(0, 0, 0, 0)", "kutu yazısı şeffaf yapılmış");
    await shot(demo, "03-field-underline");
    const p = await demo.evaluate("(() => { const r = document.querySelector('#piece').getBoundingClientRect(); return { x: r.left + 20, y: r.top + 22 }; })()");
    await demo.click(p.x, p.y);
    assert(await until(() => cardVisible(demo), 2000), "kutu için kart açılmadı");
    const sug = await shadowBox(demo, ".suggest");
    await demo.click(sug.x, sug.y);
    const value = await until(() => demo.evaluate("(() => { const v = document.querySelector('#piece').value; return v.startsWith('Hayat') && v; })()"), 2000);
    assert(value, "kutu değeri değişmedi: " + (await demo.evaluate("document.querySelector('#piece').value")));
    // Tarayıcının kendi geri alma yığını da çalışmalı (execCommand ile yazıldı).
    await demo.key("z", "KeyZ", "", 2);
    const undone = await until(() => demo.evaluate("document.querySelector('#piece').value.startsWith('Yaşam')"), 1500);
    assert(undone, "Ctrl+Z kutuda geri almadı");
  });

  await check("React benzeri denetimli kutuda değişiklik kalıcı", async () => {
    await demo.evaluate("(() => { const t = document.querySelector('#reactish'); t.scrollIntoView({block:'center'}); t.focus(); t.setSelectionRange(13, 13); })()");
    await sleep(300);
    const p = await demo.evaluate("(() => { const r = document.querySelector('#reactish').getBoundingClientRect(); return { x: r.left + 2, y: r.top + r.height / 2 }; })()");
    await demo.evaluate("document.querySelector('#reactish').setSelectionRange(13, 13)");
    await demo.send("Input.dispatchMouseEvent", { type: "mouseMoved", x: p.x, y: p.y, button: "none" });
    // Doğrudan tıklama imleci başa koyar; imleci kelimeye koyup tıklama olayını tetikle.
    await demo.evaluate("document.querySelector('#reactish').dispatchEvent(new MouseEvent('click', { bubbles: true, button: 0 }))");
    assert(await until(() => cardVisible(demo), 2000), "kart açılmadı");
    const sug = await shadowBox(demo, ".suggest");
    await demo.click(sug.x, sug.y);
    await sleep(300);
    const value = await demo.evaluate("document.querySelector('#reactish').value");
    assert(/mesele|problem|müşkil/i.test(value), "değer: " + value);
  });

  await check("düzenlenebilir alanda (contenteditable) yazılır", async () => {
    const p = await wordPoint(demo, "#editable", "yanıt");
    await demo.click(p.x, p.y);
    assert(await until(() => cardVisible(demo), 2000), "kart açılmadı");
    const sug = await shadowBox(demo, ".suggest");
    await demo.click(sug.x, sug.y);
    const text = await until(() => demo.evaluate("(() => { const t = document.querySelector('#editable').textContent; return t.includes('cevap') && t; })()"), 2000);
    assert(text, "değişmedi: " + (await demo.evaluate("document.querySelector('#editable').textContent")));
  });

  await check("kelimeyi gizle: o kelimenin işaretleri kalkar", async () => {
    const p = await wordPoint(demo, "#p1", "öneri");
    await demo.evaluate("window.scrollTo(0,0)");
    const q = await wordPoint(demo, "#p1", "öneri");
    await demo.click(q.x, q.y);
    assert(await until(() => cardVisible(demo), 2000), "kart açılmadı");
    const mute = await shadowBox(demo, '[data-act="word"]');
    await demo.click(mute.x, mute.y);
    const gone = await until(() => demo.evaluate("!ATP.stats().words.some(w => w.u === 'öneri')"), 2000);
    assert(gone, "öneri hâlâ işaretli");
    await demo.evaluate("ATP.setSettings({ ignoredWords: [] }); localStorage.removeItem('atp-prefs')");
  });

  await check("büyük sayfada (16 bin işaret) tarama donma yaratmaz", async () => {
    const result = await demo.evaluate(`(async () => {
      const text = document.querySelector('#p1').textContent + ' ' + document.querySelector('#p2').textContent;
      const box = document.createElement('div');
      box.id = 'bulk';
      for (let i = 0; i < 1000; i++) { const p = document.createElement('p'); p.textContent = text; box.append(p); }
      let longest = 0, last = performance.now(), stop = false;
      (function tick() { const now = performance.now(); longest = Math.max(longest, now - last); last = now; if (!stop) requestAnimationFrame(tick); })();
      const before = ATP.stats().count;
      const t0 = performance.now();
      document.body.append(box);
      await new Promise(r => { const iv = setInterval(() => { const s = ATP.stats(); if (!s.scanning && s.count > before + 14000) { clearInterval(iv); r(); } }, 300); setTimeout(() => { clearInterval(iv); r(); }, 15000); });
      stop = true;
      return { total: Math.round(performance.now() - t0), longest: Math.round(longest), count: ATP.stats().count };
    })()`);
    console.log("     ", JSON.stringify(result));
    assert(result.count > 15000, "tamamlanmadı");
    assert(result.longest < 150, "en uzun kare " + result.longest + " ms");
    await demo.evaluate("document.querySelector('#bulk').remove()");
  });

  await check("kaldırılan düğümlerin işaretleri temizlenir", async () => {
    const count = await until(() => demo.evaluate("(() => { const s = ATP.stats(); return !s.scanning && s.count < 100 && s.count; })()"), 4000);
    assert(count && count < 100, "sayı düşmedi: " + count);
  });

  /* ============================================================ 2. gerçek eklenti */
  console.log("\nPaketlenmemiş eklenti");
  const { id } = await browser.send("Extensions.loadUnpacked", { path: EXT });
  const extUrl = (p) => `chrome-extension://${id}/${p}`;
  console.log("  eklenti kimliği:", id);
  await sleep(800);

  const plain = await openPage(browser, `${base}/plain`);
  await page_setup(plain);
  const popup = await openPage(browser, extUrl("popup/popup.html"));
  const plainTab = await popup.evaluate(`chrome.tabs.query({}).then(ts => ts.find(t => (t.url || '').includes('/plain')).id)`);

  await check("içerik betiği düz sayfayı işaretler", async () => {
    const size = await until(() => plain.evaluate("(CSS.highlights.get('atp-mark') || { size: 0 }).size"), 5000);
    assert(size >= 6, "highlight boyutu " + size);
  });

  await check("rozet tüm çerçevelerin toplamını gösterir", async () => {
    const text = await until(async () => {
      const t = await popup.evaluate(`chrome.action.getBadgeText({ tabId: ${plainTab} })`);
      return Number(t) >= 8 ? t : null;
    }, 5000);
    assert(text, "rozet: " + (await popup.evaluate(`chrome.action.getBadgeText({ tabId: ${plainTab} })`)));
  });

  await check("popup sayfanın durumunu ve kelimelerini gösterir", async () => {
    await popup.send("Emulation.setDeviceMetricsOverride", { width: 360, height: 600, deviceScaleFactor: 2, mobile: false });
    await popup.navigate(extUrl(`popup/popup.html?tab=${plainTab}`));
    const count = await until(() => popup.evaluate("(() => { const c = document.querySelector('#count').textContent; return c !== '–' && c; })()"), 4000);
    assert(Number(count) >= 6, "sayı: " + count);
    const rows = await popup.evaluate("document.querySelectorAll('#words .row').length");
    assert(rows >= 5, "kelime satırı: " + rows);
    await shot(popup, "10-popup-page", { x: 0, y: 0, width: 360, height: await popup.evaluate("document.body.scrollHeight") });
  });

  await check("popup sözlük araması", async () => {
    await popup.evaluate("document.querySelector('#tab-dict').click()");
    await popup.evaluate("(() => { const q = document.querySelector('#q'); q.value = 'yanıt'; q.dispatchEvent(new Event('input')); })()");
    await sleep(250);
    const first = await popup.evaluate("document.querySelector('#entries .row-word') && document.querySelector('#entries .row-word').textContent");
    assert(first === "yanıt", "ilk sonuç: " + first);
    await shot(popup, "11-popup-dict", { x: 0, y: 0, width: 360, height: await popup.evaluate("document.body.scrollHeight") });
    await popup.evaluate("document.querySelector('#tab-settings').click()");
    await shot(popup, "12-popup-settings", { x: 0, y: 0, width: 360, height: await popup.evaluate("document.body.scrollHeight") });
    await popup.evaluate("document.querySelector('#tab-page').click()");
  });

  await check("popup'tan kelimeye git: sayfada kart açılır", async () => {
    await popup.evaluate("document.querySelector('#words .row').click()");
    assert(await until(() => cardVisible(plain), 3000), "kart açılmadı");
    await shot(plain, "13-reveal");
    await plain.key("Escape", "Escape");
  });

  await check("bu sitede kapat: işaretler kalkar, simge soluk, rozet boş", async () => {
    await popup.evaluate("document.querySelector('#site-enabled').click()");
    const cleared = await until(() => plain.evaluate("(CSS.highlights.get('atp-mark') || { size: 0 }).size === 0"), 3000);
    assert(cleared, "işaretler kalmadı değil");
    const badge = await until(async () => (await popup.evaluate(`chrome.action.getBadgeText({ tabId: ${plainTab} })`)) === "" || null, 3000);
    assert(badge, "rozet boşalmadı");
    const label = await until(() => popup.evaluate("document.querySelector('#count-label').textContent.includes('kapalı') && document.querySelector('#count-label').textContent"), 3000);
    assert(label, "popup durumu güncellenmedi");
    await popup.evaluate("document.querySelector('#site-enabled').click()");
    const back = await until(() => plain.evaluate("(CSS.highlights.get('atp-mark') || { size: 0 }).size >= 6"), 4000);
    assert(back, "site yeniden açılınca işaretler gelmedi");
  });

  await check("genel kapat/aç", async () => {
    await popup.evaluate("document.querySelector('#enabled').click()");
    const cleared = await until(() => plain.evaluate("(CSS.highlights.get('atp-mark') || { size: 0 }).size === 0"), 3000);
    assert(cleared, "kapatınca işaretler kalktı değil");
    await popup.evaluate("document.querySelector('#enabled').click()");
    const back = await until(() => plain.evaluate("(CSS.highlights.get('atp-mark') || { size: 0 }).size >= 6"), 4000);
    assert(back, "açınca işaretler gelmedi");
  });

  await check("eklenti yeniden yüklenince eski kopya temizlenir (çift kart yok)", async () => {
    await popup.evaluate("chrome.scripting.executeScript({ target: { tabId: " + plainTab + ", allFrames: true }, files: ['data/dictionary.js', 'content/matcher.js', 'content/content.js'] })");
    await sleep(800);
    const p = await wordPoint(plain, "#a", "sorunların");
    await plain.click(p.x, p.y);
    await until(() => cardVisible(plain), 2000);
    const hosts = await plain.evaluate("document.querySelectorAll('atp-ui').length");
    const box = await shadowBox(plain, ".card");
    assert(box && box.count === 1, "kart sayısı " + (box && box.count) + ", host " + hosts);
    await plain.key("Escape", "Escape");
  });

  await check("tanıtım sayfası açılır ve deneme metni işaretlenir", async () => {
    const welcome = await openPage(browser, extUrl("welcome/welcome.html"));
    const size = await until(() => welcome.evaluate("(CSS.highlights.get('atp-mark') || { size: 0 }).size"), 4000);
    assert(size >= 8, "işaret: " + size);
    await shot(welcome, "20-welcome");
  });

  await check("popup kısıtlı sayfada anlaşılır mesaj verir", async () => {
    const blank = await openPage(browser, "about:blank");
    const blankTab = await popup.evaluate(`chrome.tabs.query({}).then(ts => ts.filter(t => !t.url || t.url === 'about:blank').pop().id)`);
    await popup.navigate(extUrl(`popup/popup.html?tab=${blankTab}`));
    const label = await until(() => popup.evaluate("document.querySelector('#count-label').textContent.includes('çalışamaz') && document.querySelector('#count-label').textContent"), 3000);
    assert(label, "mesaj: " + (await popup.evaluate("document.querySelector('#count-label').textContent")));
  });
} finally {
  await browser.close();
  server.close();
}

console.log(`\n${passed} geçti, ${failed} başarısız`);
process.exit(failed ? 1 : 0);

async function page_setup(page) {
  await page.send("DOM.enable");
  await page.send("Emulation.setDeviceMetricsOverride", { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
  await sleep(300);
}
