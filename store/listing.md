# Chrome Web Mağazası — kopyala/yapıştır metinleri

Geliştirici panelinde (https://chrome.google.com/webstore/devconsole) ilgili alanlara aşağıdaki metinleri yapıştırın.

---

## 1. Paket (Package)

Yüklenecek dosya: `dist/turkceye-suikast-1.0.0.zip` (`python tools/package.py` ile üretilir).

## 2. Mağaza girişi (Store listing)

**Başlık / Title:** manifestten otomatik gelir → `Türkçeye Suikast`

**Özet / Summary:** manifestten otomatik gelir (132 karakter sınırı):
> Sayfadaki uydurukça kelimelerin altını çizer; tıklayınca asıl Türkçe karşılığını gösterir, isterseniz yerine yazar.

**Ayrıntılı açıklama / Description:**

```
Türkçeye Suikast, okuduğunuz web sayfalarında uydurukça kelimeleri bulur ve altlarını dalgalı kırmızı bir çizgiyle işaretler. Kelimenin üzerine geldiğinizde ya da tıkladığınızda, Osmanlı Türkçesinden süzülmüş yerleşik Türkçe karşılıkları küçük bir kartta görürsünüz.

NASIL ÇALIŞIR
• Altı çizilir: Sözlükteki kelimeler çekimli hâlleriyle birlikte işaretlenir (yanıt, yanıtı, yanıtlarınızı…). Sayfanın düzeni bozulmaz.
• Karşılığı görülür: Kart, kelimenin eklerini koruyarak karşılıkları listeler: “yanıtınızı” → “cevabınızı”, “sorunun” → “meselenin”.
• Yerine yazılır: Bir karşılığa tıklayın, metin değişsin. Yazı kutularında, e-posta ve mesaj alanlarında da çalışır. Geri al düğmesi ya da Ctrl+Z ile eski hâline döner.

ÖZELLİKLER
• 2.600'ü aşkın maddelik sözlük, eklentinin içinde gelir; internet bağlantısı gerektirmez.
• Eklenti simgesindeki sayı, sayfadaki işaretli kelime sayısını gösterir.
• Eklenti penceresinde sayfadaki kelimelerin listesi bulunur; bir kelimeye tıklayınca sayfada yerine gidilir.
• Sözlükte arama: Uydurukça kelimeyle ya da Türkçe karşılığıyla arayabilirsiniz.
• Bir kelimeyi ya da bütün bir siteyi tek tıkla susturabilir, istediğinizde geri açabilirsiniz.
• Kısayollar: Kart açıkken 1–9 ile karşılık seçilir, Esc kartı kapatır.
• Açık ve koyu tema desteği.

GİZLİLİK
Her şey bilgisayarınızda çalışır. Okuduğunuz sayfalar, yazdıklarınız ya da tercihleriniz hiçbir sunucuya gönderilmez. Eklentide reklam, analiz ya da izleme kodu yoktur.

NOT
Google Dokümanlar gibi metni tuvale çizen düzenleyicilerde kelimeler işaretlenemez. Tarayıcının kendi sayfalarında ve Chrome Web Mağazası'nda eklentiler çalıştırılamaz.

Sözlük kaynağı: turkalemiyiz.com/sozluk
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
https://github.com/fkaanuslu/AntiTurkishPurism/blob/main/PRIVACY.md
```
(Bu bağlantının çalışması için `PRIVACY.md`'nin GitHub'a gönderilmiş ve deponun herkese açık olması gerekir.)

## 4. Dağıtım (Distribution)

- Görünürlük: **Herkese açık (Public)**. Önce denemek isterseniz **Liste dışı (Unlisted)** seçin; aynı incelemeden geçer.
- Bölgeler: Tüm bölgeler.

## 5. Test talimatları (isteğe bağlı)

```
Kurulduktan sonra açılan tanıtım sayfasındaki deneme metninde altı çizili kelimelerin üzerine gelin ya da tıklayın. Herhangi bir Türkçe haber sitesinde de (ör. bir gazete makalesi) kelimeler otomatik işaretlenir. Hesap ya da giriş gerekmez.
```
