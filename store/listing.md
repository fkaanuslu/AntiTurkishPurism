# Chrome Web Mağazası — kopyala/yapıştır metinleri

Geliştirici panelinde (https://chrome.google.com/webstore/devconsole) ilgili alanlara aşağıdaki metinleri yapıştırın.

---

## 1. Paket (Package)

Yüklenecek dosya: `dist/turkceye-suikast-1.0.0.zip` (`python tools/package.py` ile üretilir).

## 2. Mağaza girişi (Store listing)

**Başlık / Title:** manifestten otomatik gelir → `Türkçeye Suikast`

**Özet / Summary:** manifestten otomatik gelir (132 karakter sınırı):
> Sayfadaki uydurukça kelimelerin altını çizer; tıklayınca asıl Türkçe karşılığını gösterir, isterseniz yerine yazar.

**Ayrıntılı açıklama / Description:** (aynı metin `store/description.txt` dosyasında da var)

> Not: Kitabın tanıtım yazısı, şiir ve istatistikler açıklamaya konmamalı. Google bunları "Anahtar Kelime Spam'i" (Yellow Argon) sayıp reddetti. Açıklama, eklentinin ne yaptığını anlatmalı.

```
Türkçeye Suikast, okuduğunuz web sayfalarındaki uydurukça kelimelerin altını çizer ve bu kelimelerin yerleşik Türkçe karşılıklarını gösterir.

NASIL ÇALIŞIR?
• Sayfadaki uydurukça kelimeler, çekimli hâlleriyle birlikte kırmızı dalgalı bir çizgiyle işaretlenir.
• Kelimenin üzerine gelince ya da tıklayınca karşılıkları küçük bir kartta görünür (ör. yanıt → cevap, sorun → mesele, birey → fert).
• Yazı kutularında bir karşılığa tıklayarak kelimeyi değiştirebilir, "Geri al" ile eski hâline döndürebilirsiniz.

DİĞER ÖZELLİKLER
• 2.600'ü aşkın maddelik sözlük eklentiyle birlikte gelir; internet bağlantısı gerektirmez.
• Eklenti penceresinde sayfadaki kelimelerin listesi ve sözlükte arama bulunur.
• İstemediğiniz bir kelimeyi ya da siteyi tek tıkla kapatabilirsiniz.

GİZLİLİK
Tüm işlemler cihazınızda yapılır. Hiçbir veri toplanmaz, hiçbir yere gönderilmez.

Eklenti, adını Numan Aydoğan Ünal'ın "Türkçeye Suikast!" kitabından alır.
```

**Kategori / Category:** Eğitim (Education). Bu yoksa: Araçlar (Tools)

**Dil / Language:** Türkçe

**Görseller / Graphic assets:**

| Alan | Dosya | Zorunlu mu |
|---|---|---|
| Mağaza simgesi 128×128 | `store/icon-128.png` | Evet |
| Ekran görüntüleri 1280×800 (en az 1, en çok 5) | `store/screenshots/1-isaretler.png` … `5-ayarlar.png` (sırayla) | Evet (en az 1) |
| Küçük tanıtım döşemesi 440×280 | `store/promo-small-440x280.png` | Hayır, ama yoksa listelerde geride kalır |
| Büyük tanıtım döşemesi (marquee) 1400×560 | `store/promo-marquee-1400x560.png` | Hayır |

**Ek alanlar (isteğe bağlı):**
- Ana sayfa URL'si: `https://github.com/fkaanuslu/AntiTurkishPurism`
- Destek URL'si: `https://github.com/fkaanuslu/AntiTurkishPurism/issues`

## 3. Gizlilik uygulamaları (Privacy practices)

**Tek amaç açıklaması / Single purpose description:**
```
Web sayfalarındaki uydurukça (öztürkçecilik akımıyla türetilmiş) kelimeleri işaretlemek; kullanıcı istediğinde bu kelimelerin yerleşik Türkçe karşılıklarını göstermek ve seçilen karşılığı metnin yerine yazmak.
```

**İzin gerekçeleri / Permission justification:**

`storage`:
```
Kullanıcının tercihlerini (eklentinin açık/kapalı durumu, "üzerine gelince kartı aç" ayarı, gizlenen kelimeler ve kapatılan site adları) yalnızca cihazda, chrome.storage.local içinde saklamak için kullanılır. Bu veriler hiçbir yere gönderilmez.
```

`scripting`:
```
Eklenti ilk kurulduğunda ya da güncellendiğinde, o anda açık olan sekmelere içerik betiğini yüklemek için kullanılır (chrome.scripting.executeScript / insertCSS). Böylece kullanıcının açık sayfaları yenilemesi gerekmez. Başka bir amaçla kullanılmaz; uzaktan kod yüklenmez, yalnızca paketteki dosyalar yüklenir.
```

Host izni (`http://*/*`, `https://*/*`):
```
Eklentinin tek işlevi, kullanıcının okuduğu herhangi bir web sayfasındaki metinde uydurukça kelimeleri işaretlemektir. Bu yüzden içerik betiğinin tüm http/https sayfalarında çalışması gerekir; hangi sitelerde kullanılacağı önceden bilinemez. Sayfa metni yalnızca cihazda, paketle gelen sözlükle karşılaştırılır; hiçbir veri dışarı gönderilmez, kaydedilmez. Kullanıcı istediği siteyi tek tıkla kapatabilir.
```

**Uzaktan kod / Remote code:** `Hayır, uzaktan kod kullanmıyorum` (No, I am not using remote code)

**Veri kullanımı / Data usage:**
- Kategoriler: **"Web sitesi içeriği" (Website content)** kutusunu işaretleyin. Eklenti sayfa metnini okur ama yalnızca cihazda işler; bu işaret dürüst ve güvenli seçimdir. Diğer kutuları boş bırakın.
- Üç onay kutusunun üçünü de işaretleyin:
  - Kullanıcı verilerini üçüncü taraflara satmıyorum.
  - Kullanıcı verilerini öğenin tek amacıyla ilgisiz amaçlar için kullanmıyor ya da aktarmıyorum.
  - Kullanıcı verilerini kredi değerliliğini belirlemek ya da borç verme amacıyla kullanmıyor ya da aktarmıyorum.

**Gizlilik politikası URL'si:**
```
https://fkaanuslu.github.io/AntiTurkishPurism/privacy.html
```
Bu adres GitHub Pages üzerinden yayınlanır (`docs/privacy.html`). Çalışması için depoda Settings → Pages → "Deploy from a branch" → `main` / `/docs` seçili olmalı.
Eski adres (`github.com/.../blob/main/PRIVACY.md`) GitHub'ın kod görüntüleme sayfasıdır. İnceleme ekibi bu adrese "ulaşılamıyor" dediği için Pages adresine geçildi.

## 4. Dağıtım (Distribution)

- Görünürlük: **Herkese açık (Public)**. Önce denemek isterseniz **Liste dışı (Unlisted)** seçin; aynı incelemeden geçer.
- Bölgeler: Tüm bölgeler.

## 5. Test talimatları (isteğe bağlı)

```
Kurulduktan sonra açılan tanıtım sayfasındaki deneme metninde altı çizili kelimelerin üzerine gelin ya da tıklayın. Herhangi bir Türkçe haber sitesinde de (ör. bir gazete makalesi) kelimeler otomatik işaretlenir. Hesap ya da giriş gerekmez.
```
