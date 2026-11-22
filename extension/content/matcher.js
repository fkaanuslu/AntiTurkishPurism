/*
 * Türkçeye Suikast — eşleştirme motoru.
 * Sayfa metnindeki uydurukça kelimeleri (çekimli hâlleri dahil) bulur ve
 * karşılıkları aynı eklerle çekimler. Tarayıcıda ve Node'da (testler) çalışır.
 */
(function (root) {
  "use strict";

  const TR = "tr-TR";
  const CIRCUMFLEX = /[âîûôÂÎÛÔ̂]/;
  const PLAIN = { â: "a", î: "i", û: "u", ô: "o", Â: "A", Î: "İ", Û: "U", Ô: "O" };

  /** Küçük harfe çevirir (Türkçe kurallarıyla), şapkayı korur. Karşılıklar için. */
  function lower(value) {
    return String(value).toLocaleLowerCase(TR);
  }

  /** Eşleştirme anahtarı: küçük harf + şapkasız. "Ahlâksal" ve "ahlaksal" aynı anahtarı verir. */
  function fold(value) {
    let text = String(value);
    if (CIRCUMFLEX.test(text)) {
      text = text.normalize("NFD").replace(/̂/g, "").normalize("NFC");
      text = text.replace(/[âîûôÂÎÛÔ]/g, (ch) => PLAIN[ch] || ch);
    }
    return text.toLocaleLowerCase(TR);
  }

  function isCapital(value) {
    const ch = String(value).charAt(0);
    if (!ch) return false;
    return ch !== ch.toLocaleLowerCase(TR) && ch === ch.toLocaleUpperCase(TR);
  }

  function applyCase(source, replacement) {
    const text = String(replacement);
    const sample = String(source);
    if (!sample || !text) return text;
    const letters = sample.replace(/[^\p{L}]/gu, "");
    if (letters.length > 1 && letters === letters.toLocaleUpperCase(TR) && letters !== letters.toLocaleLowerCase(TR)) {
      return text.toLocaleUpperCase(TR);
    }
    if (isCapital(sample)) return text.charAt(0).toLocaleUpperCase(TR) + text.slice(1);
    return text;
  }

  /* ---------------------------------------------------------------- ses bilgisi */

  const VOWELS = "aeıioöuüâîûô";
  const BACK = "aıouâûô";
  const VOICELESS = new Set(["ç", "f", "h", "k", "p", "s", "ş", "t"]);

  // Son hecesi kalın olduğu hâlde ince ek alan alıntılar (hâli, kabulü, saati...).
  const FRONT = new Set([
    "hal", "hayal", "hilal", "icmal", "ihtilal", "ihtimal", "ikmal", "imal", "irtical", "istihsal",
    "istiklal", "istiskal", "itidal", "kemal", "lal", "meal", "misal", "sual", "timsal", "şimal",
    "arzuhal", "hasbihal", "farzımuhal", "tercümeihal", "kabul", "usul", "mahlul", "mahsul", "menkul",
    "gayrimenkul", "mesul", "meçhul", "şümul", "cihanşümul", "alemşümul", "kontrol", "sembol", "alkol",
    "petrol", "protokol", "rol", "gol", "normal", "anormal", "liberal", "lokal", "radikal", "integral",
    "terminal", "sosyal", "orijinal", "faal", "saat", "kanaat", "cemaat", "beraat", "menfaat",
    "idrak", "istimlak", "istihlak", "harp", "harb", "kalp", "kalb",
  ]);
  // Ünlü ile başlayan ek alınca son ünsüzü ikizleşenler (hakkı, hissi, zannı...).
  const DOUBLE = {
    af: "aff", hak: "hakk", his: "hiss", sır: "sırr", zan: "zann", zıt: "zıdd", tıp: "tıbb",
    ret: "redd", red: "redd", şer: "şerr", hat: "hatt", fen: "fenn", üs: "üss", cet: "cedd",
    zam: "zamm", had: "hadd", hac: "hacc",
  };
  // Ünlü ile başlayan ek alınca son hecedeki ünlüsü düşenler (akıl -> aklı).
  const DROPS = new Set([
    "akıl", "ağız", "akis", "akit", "ahit", "asıl", "asır", "bahis", "bağır", "beyin", "burun", "cisim",
    "cürüm", "devir", "emir", "fikir", "göğüs", "gönül", "hacim", "hapis", "hüküm", "ilim", "isim",
    "kabir", "kahır", "karın", "kasıt", "kavim", "kayıp", "keşif", "kısım", "lütuf", "meyil", "nakil",
    "nefis", "nesil", "nesir", "neşir", "nutuk", "oğul", "ömür", "rehin", "resim", "rızık", "sabır",
    "satıh", "seyir", "şehir", "şekil", "şahıs", "tavır", "ufuk", "vakit", "vasıf", "vehim", "zihin",
  ]);
  // Sonu -t olup yumuşayanlar (umudu, ferdi, maksadı...). Varsayılan: yumuşamaz.
  const SOFTEN_T = new Set([
    "fert", "umut", "öğüt", "kağıt", "dert", "kanat", "cilt", "bent", "yurt", "kurt", "erkyurt",
    "akit", "ahit", "cihat", "fesat", "iktisat", "inat", "istibdat", "istidat", "itikat", "itimat",
    "içtihat", "maksat", "mukallit", "mücahit", "münekkit", "mürit", "müteahhit", "mütereddit",
    "müşahit", "şahit", "ümit", "murat", "reşit", "geçit", "yiğit", "kilit", "armut", "tat",
  ]);
  // Tek heceli olup yumuşayanlar.
  const SOFTEN_MONO = new Set(["renk", "cenk", "gök", "güç", "burç", "uç", "taç", "genç", "borç", "harp", "garp", "kalp"]);
  // Çok heceli olup -k'si yumuşamayan alıntılar.
  const HARD_K = new Set([
    "ahlak", "idrak", "imsak", "istihlak", "istimlak", "ittifak", "merak", "mihrak", "muhakkak",
    "mutlak", "nifak", "yeknesak", "evrak", "iştirak", "istiğrak", "infak", "hukuk", "mahluk", "mevsuk",
    "muvafık", "müsabık", "natık", "tarik", "şafak", "ırmak", "olarak",
  ]);
  const HARD_P = new Set(["kramp", "step", "kamp", "pop", "slip"]);
  const BLOCK_LAST = new Set([
    "olarak", "üzere", "diye", "gibi", "kadar", "karşı", "göre", "doğru", "birlikte", "beraber", "sonra",
    "önce", "için", "ile", "ve", "veya", "ya", "da", "de", "ki", "dair", "dâir", "ait", "itibaren",
    "rağmen", "dolayı", "ötürü", "yana",
  ]);
  const UNSOFT = { ğ: "k", g: "k", b: "p", c: "ç", d: "t" };
  const POSSESSIVES = [null, 1, 2, 3, "1p", "2p", "3p"];
  const CASES = [null, "acc", "dat", "loc", "abl", "gen", "ins"];
  const TAGS = [];
  for (const plural of [false, true]) {
    for (const poss of POSSESSIVES) {
      for (const caseName of CASES) {
        for (const copula of [null, "dir", "di"]) {
          if (!plural && poss == null && !caseName && !copula) continue;
          // Yalın isim + "-dı" fiil çekimleriyle karışır (yaşandı, kurulmuştu...); yalnız başka ekle birlikte ara.
          if (copula === "di" && !plural && poss == null && !caseName) continue;
          TAGS.push({ plural, poss, case: caseName, copula });
        }
      }
    }
  }

  function isVowel(ch) {
    return VOWELS.includes(ch);
  }

  function lastWord(value) {
    const parts = String(value).trim().split(/\s+/);
    return parts[parts.length - 1] || "";
  }

  /** Küçük harfli kelimeden şapkayı atar (yerel ayar çağrısı olmadan, hızlı). */
  function stripHat(word) {
    return CIRCUMFLEX.test(word) ? word.replace(/[âîûô]/g, (ch) => PLAIN[ch]).replace(/̂/g, "") : word;
  }

  /** Girdi küçük harfli olmalı. */
  function isFront(word) {
    const space = word.lastIndexOf(" ");
    const last = space >= 0 ? word.slice(space + 1) : word;
    if (last.length > 14) return false;
    return /[âû]l$/.test(last) || FRONT.has(stripHat(last));
  }

  function lastVowel(word) {
    for (let i = word.length - 1; i >= 0; i -= 1) {
      const ch = word.charAt(i);
      if (isVowel(ch)) {
        if (BACK.includes(ch) && isFront(word)) return ch === "u" || ch === "û" || ch === "o" || ch === "ô" ? "ü" : "e";
        return ch;
      }
    }
    return "e";
  }

  function harmonyA(word) {
    return BACK.includes(lastVowel(word)) ? "a" : "e";
  }

  function harmonyI(word) {
    const vowel = lastVowel(word);
    if ("aıâ".includes(vowel)) return "ı";
    if ("ouûô".includes(vowel)) return "u";
    if ("öü".includes(vowel)) return "ü";
    return "i";
  }

  function syllableCount(word) {
    const found = String(word).match(/[aeıioöuüâîûô]/g);
    return found ? found.length : 0;
  }

  function endsVowel(word) {
    return isVowel(word.charAt(word.length - 1));
  }

  function endsVoiceless(word) {
    return VOICELESS.has(word.charAt(word.length - 1));
  }

  function isVerbal(value) {
    return /(?:mak|mek)$/.test(fold(lastWord(value)));
  }

  function blockedGloss(value) {
    const last = fold(lastWord(value));
    return !last || isVerbal(last) || BLOCK_LAST.has(last);
  }

  function shouldSoften(lemma) {
    if (!lemma) return false;
    const plain = stripHat(lemma);
    const last = plain.charAt(plain.length - 1);
    const syllables = syllableCount(plain);
    if (syllables <= 1) return SOFTEN_MONO.has(plain) || SOFTEN_T.has(plain);
    if (last === "p") return !HARD_P.has(plain);
    if (last === "ç") return true;
    if (last === "t") return SOFTEN_T.has(plain);
    if (last === "k") {
      if (HARD_K.has(plain)) return false;
      if (/(?:l[ıiuü]k|[cç][ıiuü]k)$/.test(plain)) return true;
      return /[aeıiuüoö]k$/.test(plain);
    }
    return false;
  }

  function dropLastVowel(word) {
    for (let i = word.length - 1; i >= 0; i -= 1) {
      if (isVowel(word.charAt(i))) return word.slice(0, i) + word.slice(i + 1);
    }
    return word;
  }

  function softenLast(word) {
    const last = word.charAt(word.length - 1);
    const before = word.charAt(word.length - 2);
    if (last === "k") return word.slice(0, -1) + (before === "n" ? "g" : "ğ");
    const next = { p: "b", ç: "c", t: "d" }[last];
    return next ? word.slice(0, -1) + next : word;
  }

  /** Ünlüyle başlayan ek öncesi gövdeyi hazırlar: ünlü düşmesi, ikizleşme, yumuşama. */
  function prepare(stem, dropKey) {
    if (!dropKey) return stem;
    const plain = stripHat(dropKey);
    if (DOUBLE[plain] && stripHat(stem) === plain) {
      // zıt -> zıdd, hak -> hakk: gövdenin yazımını koruyup son ünsüzü değiştir.
      return stem.slice(0, -1) + DOUBLE[plain].slice(plain.length - 1);
    }
    let next = stem;
    if (DROPS.has(plain)) next = dropLastVowel(next);
    if (shouldSoften(dropKey)) next = softenLast(next);
    return next;
  }

  function addPoss(stem, poss, dropKey) {
    if (poss === "3p") return stem + (harmonyA(stem) === "a" ? "ları" : "leri");
    if (endsVowel(stem)) {
      if (poss === 3) return stem + "s" + harmonyI(stem);
      if (poss === 1) return stem + "m";
      if (poss === 2) return stem + "n";
      if (poss === "1p") return stem + "m" + harmonyI(stem) + "z";
      if (poss === "2p") return stem + "n" + harmonyI(stem) + "z";
      return stem;
    }
    // Uyum, ünlüsü düşmeden önceki gövdeden hesaplanır: bahis -> bahsi, hüküm -> hükmü.
    const next = prepare(stem, dropKey);
    const vowel = harmonyI(stem);
    if (poss === 3) return next + vowel;
    if (poss === 1) return next + vowel + "m";
    if (poss === 2) return next + vowel + "n";
    if (poss === "1p") return next + vowel + "m" + vowel + "z";
    if (poss === "2p") return next + vowel + "n" + vowel + "z";
    return stem;
  }

  function addCase(stem, caseName, poss, dropKey) {
    const nBuffer = poss === 3 || poss === "3p";
    const voiced = endsVoiceless(stem) ? "t" : "d";
    if (caseName === "acc") {
      if (nBuffer) return stem + "n" + harmonyI(stem);
      if (endsVowel(stem)) return stem + "y" + harmonyI(stem);
      return prepare(stem, dropKey) + harmonyI(stem);
    }
    if (caseName === "dat") {
      if (nBuffer) return stem + "n" + harmonyA(stem);
      if (endsVowel(stem)) return stem + "y" + harmonyA(stem);
      return prepare(stem, dropKey) + harmonyA(stem);
    }
    if (caseName === "gen") {
      if (nBuffer || endsVowel(stem)) return stem + "n" + harmonyI(stem) + "n";
      return prepare(stem, dropKey) + harmonyI(stem) + "n";
    }
    if (caseName === "loc") return stem + (nBuffer ? "n" + "d" : voiced) + harmonyA(stem);
    if (caseName === "abl") return stem + (nBuffer ? "n" + "d" : voiced) + harmonyA(stem) + "n";
    if (caseName === "ins") {
      const ending = harmonyA(stem) === "a" ? "la" : "le";
      if (nBuffer || endsVowel(stem)) return stem + "y" + ending;
      return stem + ending;
    }
    return stem;
  }

  function addCopula(stem, copula) {
    const vowel = harmonyI(stem);
    const voiced = endsVoiceless(stem) ? "t" : "d";
    if (copula === "dir") return stem + voiced + vowel + "r";
    if (copula === "di") return stem + (endsVowel(stem) ? "y" : "") + voiced + vowel;
    return stem;
  }

  function hasAffix(tags) {
    return !!(tags && (tags.plural || tags.poss != null || tags.case || tags.copula));
  }

  /** Kelimeyi (ya da kelime grubunun son kelimesini) verilen eklerle çekimler. */
  function inflect(lemma, tags) {
    return inflectLower(lower(lemma).trim(), tags);
  }

  /** inflect ile aynı; girdinin zaten küçük harfli olduğunu varsayar (sıcak yol). */
  function inflectLower(lowered, tags) {
    if (!hasAffix(tags)) return lowered;
    const parts = lowered.split(/\s+/);
    const base = parts[parts.length - 1];
    let stem = base;
    let drop = base;
    if (tags.plural) {
      stem += harmonyA(stem) === "a" ? "lar" : "ler";
      drop = null;
    }
    if (tags.poss != null) {
      stem = addPoss(stem, tags.poss, drop);
      drop = null;
    }
    if (tags.case) stem = addCase(stem, tags.case, tags.poss, drop);
    if (tags.copula) stem = addCopula(stem, tags.copula);
    parts[parts.length - 1] = stem;
    return parts.join(" ");
  }

  /** Bir karşılığın, eşleşen kelimenin ekleriyle çekimlenmiş biçimleri. */
  function suggestions(gloss, tagSets) {
    const sets = (tagSets || []).filter(hasAffix);
    if (!sets.length) return [String(gloss)];
    if (blockedGloss(gloss)) return [];
    const forms = [];
    for (const tags of sets) {
      const form = inflect(gloss, tags);
      if (!forms.includes(form)) forms.push(form);
    }
    return forms;
  }

  function preferTags(tagSets) {
    const genitive = tagSets.filter((tags) => tags.case === "gen" && tags.poss == null);
    const list = genitive.length
      ? tagSets.filter((tags) => !(tags.poss === 2 && !tags.case && genitive.some((item) => item.plural === tags.plural && item.copula === tags.copula)))
      : tagSets.slice();
    const score = (tags) => (tags.case && tags.poss == null ? 0 : tags.poss != null && !tags.case ? 1 : 2);
    list.sort((a, b) => score(a) - score(b));
    return list;
  }

  function matchTags(stem, surface) {
    const found = [];
    for (const tags of TAGS) {
      if (inflectLower(stem, tags) === surface) found.push(tags);
    }
    return preferTags(found);
  }

  function canInflect(entry) {
    return entry.s.some((group) => group.t.some((gloss) => !blockedGloss(gloss)));
  }

  /* ---------------------------------------------------------------- dizin ve arama */

  function buildIndex(entries) {
    const tree = { next: new Map(), entry: null, nominal: new Map(), dropped: new Map(), cache: new Map() };
    for (const entry of entries || []) {
      if (!entry || !entry.u || !Array.isArray(entry.s)) continue;
      const parts = String(entry.u).trim().split(/\s+/).map(fold).filter(Boolean);
      if (!parts.length) continue;
      if (parts.length === 1 && parts[0].length < 4) continue;
      let node = tree;
      for (const part of parts) {
        let child = node.next.get(part);
        if (!child) {
          child = { next: new Map(), entry: null };
          node.next.set(part, child);
        }
        node = child;
      }
      node.entry = entry;
      if (parts.length === 1 && !isVerbal(parts[0]) && canInflect(entry)) {
        tree.nominal.set(parts[0], entry);
        if (DROPS.has(parts[0])) tree.dropped.set(dropLastVowel(parts[0]), parts[0]);
      }
    }
    return tree;
  }

  const TOKEN = /[\p{L}\p{M}]+(?:[-‐][\p{L}\p{M}]+)*/gu;
  const GAP = /^[ \t  ]+$/;

  function tokenize(source) {
    const tokens = [];
    TOKEN.lastIndex = 0;
    let match;
    while ((match = TOKEN.exec(source))) {
      tokens.push({ key: fold(match[0]), raw: match[0], start: match.index, end: match.index + match[0].length });
    }
    return tokens;
  }

  function findInText(text, tree) {
    const source = String(text);
    const tokens = tokenize(source);
    const found = [];
    let i = 0;
    while (i < tokens.length) {
      let node = tree;
      let best = null;
      let j = i;
      while (j < tokens.length && node.next.has(tokens[j].key)) {
        if (j > i && !GAP.test(source.slice(tokens[j - 1].end, tokens[j].start))) break;
        node = node.next.get(tokens[j].key);
        if (node.entry && (!node.entry.cap || isCapital(tokens[i].raw))) {
          best = { entry: node.entry, start: tokens[i].start, end: tokens[j].end, tagSets: null };
        }
        j += 1;
      }
      const joinable = j === i || (j < tokens.length && GAP.test(source.slice(tokens[j - 1].end, tokens[j].start)));
      if (j < tokens.length && joinable) {
        const analysis = node === tree ? analyzeNominal(tokens[j].key, tree) : analyzeChild(node, tokens[j].key);
        if (analysis && (!analysis.entry.cap || isCapital(tokens[i].raw))) {
          best = { entry: analysis.entry, start: tokens[i].start, end: tokens[j].end, tagSets: analysis.tagSets };
        }
      }
      if (best) {
        found.push(best);
        while (i < tokens.length && tokens[i].start < best.end) i += 1;
      } else {
        i += 1;
      }
    }
    return found;
  }

  function couldExtend(stem, key) {
    if (!stem || key.length <= stem.length) return false;
    if (key.startsWith(stem)) return true;
    const dropped = DROPS.has(stem) ? dropLastVowel(stem) : stem;
    if (dropped !== stem && key.startsWith(dropped)) return true;
    const soft = shouldSoften(stem) ? softenLast(dropped) : dropped;
    if (soft !== stem && key.startsWith(soft)) return true;
    return !!DOUBLE[stem] && key.startsWith(DOUBLE[stem]);
  }

  function analyzeChild(node, key) {
    let best = null;
    for (const [stem, child] of node.next) {
      if (!child.entry || !couldExtend(stem, key)) continue;
      const tagSets = matchTags(stem, key);
      if (!tagSets.length) continue;
      if (!best || stem.length > best.stem.length) best = { stem, entry: child.entry, tagSets };
    }
    return best;
  }

  function analyzeNominal(key, tree) {
    if (!tree.nominal || key.length < 5) return null;
    const cache = tree.cache;
    if (cache && cache.has(key)) return cache.get(key);
    let result = null;
    for (let len = key.length - 1; len >= 3 && !result; len -= 1) {
      const prefix = key.slice(0, len);
      const candidates = [prefix];
      const restored = UNSOFT[prefix.charAt(prefix.length - 1)];
      if (restored) candidates.push(prefix.slice(0, -1) + restored);
      const dropped = tree.dropped.get(prefix);
      if (dropped) candidates.push(dropped);
      for (const stem of candidates) {
        if (stem.length < 4) continue;
        const entry = tree.nominal.get(stem);
        if (!entry) continue;
        const tagSets = matchTags(stem, key);
        if (!tagSets.length) continue;
        result = { stem, entry, tagSets };
        break;
      }
    }
    if (cache) {
      if (cache.size > 40000) cache.clear();
      cache.set(key, result);
    }
    return result;
  }

  /** Sözlükte arama (açılır penceredeki arama kutusu için). */
  function search(entries, query, limit) {
    const needle = fold(String(query || "").trim());
    if (!needle) return [];
    const max = limit || 50;
    const starts = [];
    const contains = [];
    const glossHits = [];
    for (const entry of entries) {
      const key = fold(entry.u);
      if (key.startsWith(needle)) starts.push(entry);
      else if (key.includes(needle)) contains.push(entry);
      else if (needle.length >= 3 && entry.s.some((g) => g.t.some((t) => fold(t).includes(needle)))) glossHits.push(entry);
      if (starts.length >= max) break;
    }
    starts.sort((a, b) => a.u.length - b.u.length);
    return starts.concat(contains, glossHits).slice(0, max);
  }

  root.ATP = Object.assign(root.ATP || {}, {
    fold,
    lower,
    isCapital,
    applyCase,
    buildIndex,
    findInText,
    inflect,
    suggestions,
    search,
  });
})(typeof globalThis !== "undefined" ? globalThis : this);
