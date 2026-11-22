// Chrome Web Mağazası görsellerini gerçek eklentiden üretir:
//   store/screenshots/*.png (1280x800), store/promo-small-440x280.png, store/promo-marquee-1400x560.png
// Çalıştırma: node tools/store_assets.mjs
import { launch, openPage, serve, sleep } from "../tests/cdp.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const RAW = join(ROOT, "store", "build", "raw");
const OUT = join(ROOT, "store", "screenshots");
mkdirSync(RAW, { recursive: true });
mkdirSync(OUT, { recursive: true });

const { server, port } = await serve(ROOT);
const base = `http://127.0.0.1:${port}`;
// Örnek makale kurgusal bir alan adında açılsın (popup'ta 127.0.0.1 görünmesin).
const browser = await launch({ extraArgs: ["--host-resolver-rules=MAP dildefteri.example 127.0.0.1"] });
const site = `http://dildefteri.example:${port}`;
const light = { features: [{ name: "prefers-color-scheme", value: "light" }, { name: "prefers-reduced-motion", value: "reduce" }] };

async function prepare(page, width, height, scale = 1) {
  await page.send("DOM.enable");
  await page.send("Emulation.setEmulatedMedia", light);
  await page.send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: scale, mobile: false });
}

function save(file, buffer) {
  writeFileSync(file, buffer);
  console.log("  ->", file.replace(ROOT, "").replace(/\\/g, "/"));
}

async function wordPoint(page, selector, word) {
  return page.evaluate(`(() => {
    const root = document.querySelector(${JSON.stringify(selector)});
    const w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT); let n;
    while ((n = w.nextNode())) { const i = n.data.indexOf(${JSON.stringify(word)}); if (i >= 0) {
      const r = document.createRange(); r.setStart(n, i); r.setEnd(n, i + ${word.length}); const b = r.getBoundingClientRect();
      return { x: b.left + 6, y: b.top + b.height / 2 }; } }
    return null; })()`);
}

try {
  const { id } = await browser.send("Extensions.loadUnpacked", { path: join(ROOT, "extension").replace(/\\/g, "/") });
  const ext = (p) => `chrome-extension://${id}/${p}`;
  await sleep(1000);

  // ---- ham görüntüler
  const article = await openPage(browser);
  await prepare(article, 820, 620);
  await article.navigate(`${site}/store/src/article.html`);
  await sleep(1200);

  // 1) metinde işaretler + üzerine gelince açılan kart
  let p = await wordPoint(article, "#a", "sorunun");
  await article.mouse("mouseMoved", p.x, p.y, { button: "none" });
  await sleep(900);
  save(join(RAW, "article-card.png"), await article.screenshot());
  await article.key("Escape", "Escape");
  await article.mouse("mouseMoved", 5, 5, { button: "none" });
  await sleep(500);
  save(join(RAW, "article.png"), await article.screenshot());

  // 2) yorum kutusunda kart
  await article.evaluate("document.querySelector('#t').scrollIntoView({ block: 'end' }); window.scrollBy(0, 40)");
  await sleep(300);
  await article.evaluate("(() => { const t = document.querySelector('#t'); t.focus(); t.setSelectionRange(3, 3); t.dispatchEvent(new MouseEvent('click', { bubbles: true })); })()");
  await sleep(900);
  save(join(RAW, "field-card.png"), await article.screenshot());
  await article.key("Escape", "Escape");
  await article.evaluate("document.activeElement.blur(); window.scrollTo(0, 0)");
  await sleep(400);

  // 3-5) popup (gerçek eklenti penceresi, makale sekmesine bağlı)
  const popup = await openPage(browser);
  await prepare(popup, 360, 600, 2);
  await popup.navigate(ext("popup/popup.html"));
  const tabId = await popup.evaluate("chrome.tabs.query({}).then(ts => ts.find(t => (t.url || '').includes('article.html')).id)");
  await popup.evaluate("chrome.storage.local.set({ ignoredSites: ['ornek-forum.example'], ignoredWords: [{ key: 'okul', label: 'okul' }] })");
  await popup.navigate(ext(`popup/popup.html?tab=${tabId}`));
  await sleep(1200);
  const h = async () => popup.evaluate("document.body.scrollHeight");
  save(join(RAW, "popup-page.png"), await popup.screenshot({ x: 0, y: 0, width: 360, height: await h() }));
  await popup.evaluate("document.querySelector('#tab-settings').click()");
  await sleep(300);
  save(join(RAW, "popup-settings.png"), await popup.screenshot({ x: 0, y: 0, width: 360, height: await h() }));
  await popup.evaluate("document.querySelector('#tab-dict').click(); const q = document.querySelector('#q'); q.value = 'sorun'; q.dispatchEvent(new Event('input'))");
  await sleep(400);
  save(join(RAW, "popup-dict.png"), await popup.screenshot({ x: 0, y: 0, width: 360, height: await h() }));
  // Birleşik görsellerin kendi yazıları işaretlenmesin: kompozisyon sayfası 127.0.0.1'de, onu sustur.
  await popup.evaluate("document.querySelector('#tab-page').click(); chrome.storage.local.set({ ignoredSites: ['127.0.0.1'], ignoredWords: [] })");
  await sleep(300);

  // ---- birleşik görseller
  const frame = await openPage(browser);
  await prepare(frame, 1280, 800);
  const shots = [
    ["1-isaretler", "Uydurukçanın *altı çizilir*", "Okuduğunuz sayfalarda uydurma kelimeler dalgalı kırmızı çizgiyle işaretlenir. Üzerine gelin, asıl karşılığı görün.", "raw/article-card.png", ""],
    ["2-yerine-yaz", "Tek tıkla *asıl Türkçesi*", "Ekler korunur: yanıtınızı → cevabınızı. Yazı kutularında seçtiğiniz karşılık yerine yazılır, Geri al ile döner.", "raw/field-card.png", ""],
    ["3-sayfa-ozeti", "Sayfadaki her kelime *bir bakışta*", "Simgedeki sayı işaretli kelime sayısıdır. Listeden bir kelimeye tıklayın, sayfada yerine gidin.", "raw/article.png", "raw/popup-page.png"],
    ["4-sozluk", "2.651 maddelik *sözlük*", "Uydurukça ya da Türkçe karşılığıyla arayın; çekimli kelimeler de tanınır.", "raw/article.png", "raw/popup-dict.png"],
    ["5-ayarlar", "Kontrol *sizde*", "Bir kelimeyi ya da bütün siteyi susturun. Her şey bilgisayarınızda çalışır, hiçbir veri gönderilmez.", "raw/article.png", "raw/popup-settings.png"],
  ];
  for (const [name, title, sub, page, pop] of shots) {
    const qs = new URLSearchParams({ mode: "shot", title, sub, page: "../build/" + page, ...(pop ? { popup: "../build/" + pop } : {}) });
    await frame.navigate(`${base}/store/src/frame.html?${qs}`);
    await sleep(500);
    save(join(OUT, name + ".png"), await frame.screenshot({ x: 0, y: 0, width: 1280, height: 800 }));
  }

  await prepare(frame, 440, 280);
  await frame.navigate(`${base}/store/src/frame.html?` + new URLSearchParams({ mode: "small", title: "Uydurukçaya *dur* deyin", sub: "Altını çizer, asıl Türkçesini gösterir." }));
  await sleep(400);
  save(join(ROOT, "store", "promo-small-440x280.png"), await frame.screenshot({ x: 0, y: 0, width: 440, height: 280 }));

  await prepare(frame, 1400, 560);
  await frame.navigate(`${base}/store/src/frame.html?` + new URLSearchParams({ mode: "marquee", title: "Uydurukçayı görün, *asıl Türkçeyi* seçin", sub: "Sayfadaki uydurma kelimelerin altını çizer; tek tıkla Osmanlı Türkçesinden süzülmüş karşılığını yazar." }));
  await sleep(400);
  save(join(ROOT, "store", "promo-marquee-1400x560.png"), await frame.screenshot({ x: 0, y: 0, width: 1400, height: 560 }));
  await popup.evaluate("chrome.storage.local.set({ ignoredSites: [], ignoredWords: [] })");
} finally {
  await browser.close();
  server.close();
}
