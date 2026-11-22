"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const path = require("node:path");

require(path.join(__dirname, "..", "extension", "data", "dictionary.js"));
require(path.join(__dirname, "..", "extension", "content", "matcher.js"));

const ATP = globalThis.ATP;
const DICT = globalThis.ATP_DICTIONARY;
const index = ATP.buildIndex(DICT.entries);

function found(text) {
  return ATP.findInText(text, index).map((hit) => text.slice(hit.start, hit.end));
}

function first(text) {
  return ATP.findInText(text, index)[0];
}

function suggest(text) {
  const hit = first(text);
  assert.ok(hit, `eşleşme yok: ${text}`);
  return hit.entry.s.flatMap((group) => group.t.flatMap((gloss) => ATP.suggestions(gloss, hit.tagSets)));
}

test("sözlük yüklendi", () => {
  assert.ok(DICT.count > 2000);
  assert.equal(DICT.entries.length, DICT.count);
  assert.match(DICT.version, /^[0-9a-f]{10}$/);
});

test("yalın kelimeler bulunur", () => {
  assert.deepEqual(found("Bu abartı asıl sorun değil."), ["abartı", "sorun"]);
  assert.deepEqual(found("Yaşam boyunca bellek bize yanıt vermeyebilir."), ["Yaşam", "bellek", "yanıt"]);
});

test("çekimli hâller bulunur ve karşılık aynı eklerle çekimlenir", () => {
  assert.deepEqual(found("Bireyin payı"), ["Bireyin"]);
  assert.ok(suggest("yanıtı").includes("cevabı"));
  assert.ok(suggest("olanakları").length > 0);
  assert.ok(suggest("sorunlarımızı").some((s) => s.endsWith("larımızı") || s.endsWith("lerimizi")));
});

test("kısa ve belirsiz kelimeler işaretlenmez", () => {
  assert.deepEqual(found("Bu us, bu oy ve bu il kısa söz. Tüm yön aynı kalsın."), []);
});

test("büyük harf zorunlu maddeler", () => {
  assert.deepEqual(found("Aralık soğuktu, Ekim'i ayrıca andılar."), ["Aralık", "Ekim"]);
  assert.deepEqual(found("tarlada ekim zamanı, kapı aralık kaldı"), []);
});

test("şapkalı ve şapkasız yazım aynı maddeyi bulur", () => {
  assert.deepEqual(found("ahlaksal bir sorun"), ["ahlaksal", "sorun"]);
  assert.deepEqual(found("ahlâksal"), ["ahlâksal"]);
});

test("çok kelimeli maddeler noktalama işaretini aşmaz", () => {
  assert.deepEqual(found("Genel müdür geldi."), ["Genel müdür"]);
  const across = found("Genel. Müdür geldi.");
  assert.ok(!across.includes("Genel. Müdür"));
});

test("büyük harf biçimi korunur", () => {
  assert.equal(ATP.applyCase("Yanıt", "cevap"), "Cevap");
  assert.equal(ATP.applyCase("YANIT", "cevap"), "CEVAP");
  assert.equal(ATP.applyCase("yanıt", "cevap"), "cevap");
  assert.equal(ATP.applyCase("İLGİ", "alâka"), "ALÂKA");
});

test("çekim kuralları: yumuşama, ikizleşme, ünlü düşmesi, ince ek", () => {
  const acc = { plural: false, poss: null, case: "acc", copula: null };
  const dat = { plural: false, poss: null, case: "dat", copula: null };
  const p3 = { plural: false, poss: 3, case: null, copula: null };
  const loc = { plural: false, poss: null, case: "loc", copula: null };
  assert.equal(ATP.inflect("cevap", acc), "cevabı");
  assert.equal(ATP.inflect("kitap", p3), "kitabı");
  assert.equal(ATP.inflect("renk", p3), "rengi");
  assert.equal(ATP.inflect("hak", p3), "hakkı");
  assert.equal(ATP.inflect("zıt", acc), "zıddı");
  assert.equal(ATP.inflect("akıl", p3), "aklı");
  assert.equal(ATP.inflect("hâl", p3), "hâli");
  assert.equal(ATP.inflect("kabul", acc), "kabulü");
  assert.equal(ATP.inflect("istiklâl", dat), "istiklâle");
  assert.equal(ATP.inflect("ahlâk", acc), "ahlâkı");
  assert.equal(ATP.inflect("ihtiyaç", acc), "ihtiyacı");
  assert.equal(ATP.inflect("maksat", p3), "maksadı");
  assert.equal(ATP.inflect("hayat", acc), "hayatı");
  assert.equal(ATP.inflect("kitap", loc), "kitapta");
  assert.equal(ATP.inflect("millî savunma", p3), "millî savunması");
  assert.equal(ATP.inflect("istek", p3), "isteği");
  assert.equal(ATP.inflect("hukuk", p3), "hukuku");
  assert.equal(ATP.inflect("bahis", p3), "bahsi");
  assert.equal(ATP.inflect("fert", { plural: false, poss: null, case: "gen", copula: null }), "ferdin");
  assert.equal(ATP.inflect("dert", p3), "derdi");
  assert.equal(ATP.inflect("hüküm", acc), "hükmü");
  assert.equal(ATP.inflect("şehir", dat), "şehre");
  assert.equal(ATP.inflect("bahis", { plural: false, poss: 3, case: "loc", copula: null }), "bahsinde");
});

test("fiil çekimleri isim sanılmaz", () => {
  assert.deepEqual(found("Önemli bir olay yaşandı."), ["Önemli", "olay"]);
});

test("yerine yazılan karşılıklarda alan etiketi metne karışmaz", () => {
  for (const entry of DICT.entries) {
    for (const group of entry.s) {
      for (const gloss of group.t) {
        assert.ok(!/[()]/.test(gloss), `parantez kalmış: ${entry.u} -> ${gloss}`);
        assert.ok(!/[;]/.test(gloss), `noktalı virgül kalmış: ${entry.u} -> ${gloss}`);
        assert.equal(gloss, gloss.trim());
      }
      if (group.l) assert.equal(group.l.length, group.t.length);
    }
  }
});

test("sözlük araması", () => {
  const hits = ATP.search(DICT.entries, "yanıt", 10);
  assert.equal(hits[0].u, "yanıt");
  const reverse = ATP.search(DICT.entries, "cevap", 50);
  assert.ok(reverse.some((e) => e.u === "yanıt"));
  assert.deepEqual(ATP.search(DICT.entries, "  ", 10), []);
});

test("her maddenin kendisi bulunur (dizin bütünlüğü)", () => {
  let missed = [];
  for (const entry of DICT.entries) {
    const word = entry.u;
    const parts = word.trim().split(/\s+/);
    if (parts.length === 1 && ATP.fold(word).length < 4) continue;
    const text = "x " + word + " x";
    const hits = ATP.findInText(text, index);
    if (!hits.some((h) => h.entry === entry || ATP.fold(text.slice(h.start, h.end)) === ATP.fold(word))) missed.push(word);
  }
  assert.ok(missed.length < 10, `bulunamayan maddeler: ${missed.slice(0, 20).join(", ")}`);
});

test("büyük metinde makul hız", () => {
  const words = DICT.entries.slice(0, 400).map((e) => e.u).join(" bir ");
  const text = (words + " ve sıradan kelimeler, uzun cümleler, olağan yazılar. ").repeat(20);
  const t0 = process.hrtime.bigint();
  const hits = ATP.findInText(text, index);
  const ms = Number(process.hrtime.bigint() - t0) / 1e6;
  assert.ok(hits.length > 1000);
  assert.ok(ms < 1500, `çok yavaş: ${ms.toFixed(0)} ms`);
});
