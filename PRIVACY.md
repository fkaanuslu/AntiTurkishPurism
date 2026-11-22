# Türkçeye Suikast — Gizlilik Politikası

Son güncelleme: 22 Kasım 2026

Türkçeye Suikast, web sayfalarındaki uydurukça kelimelerin altını çizen ve bu kelimelerin yerleşik Türkçe karşılıklarını gösteren bir tarayıcı eklentisidir. Bu belge, eklentinin hangi verilere eriştiğini ve bunlarla ne yaptığını açıklar.

## Kısaca

- Eklenti **hiçbir veriyi toplamaz, saklamaz ya da dışarı göndermez.**
- Her işlem **yalnızca sizin bilgisayarınızda** yapılır.
- Eklentinin sunucusu yoktur, kullanıcı hesabı yoktur. İçinde analiz, reklam ya da izleme kodu bulunmaz.

## Eklentinin eriştiği bilgiler

**Sayfa metni.** Uydurukça kelimeleri bulabilmek için eklenti, ziyaret ettiğiniz sayfalardaki görünür metni okur. Yazı kutularına yazdığınız metni de yalnız o kutu odaktayken okur. Bu metin, eklentiyle birlikte gelen sözlükle bilgisayarınızda karşılaştırılır. Metin hiçbir yere gönderilmez, kaydedilmez ve kayıt tutulmaz. Karttan bir karşılık seçtiğinizde eklenti yalnız o kelimeyi değiştirir.

**Tercihleriniz.** Şunlar tarayıcınızın yerel eklenti deposunda (`chrome.storage.local`) saklanır ve bilgisayarınızdan çıkmaz:

- eklentinin açık ya da kapalı olduğu,
- "üzerine gelince kartı aç" ayarı,
- gizlediğiniz kelimelerin listesi,
- kapattığınız sitelerin adları (ör. `ornek.com`).

Bu verileri eklenti penceresindeki **Ayarlar → Tüm tercihleri sıfırla** ile ya da eklentiyi kaldırarak silebilirsiniz.

## İzinler ve nedenleri

| İzin | Neden |
|---|---|
| Tüm `http`/`https` sitelerinde çalışma | Eklentinin tek işlevi, okuduğunuz herhangi bir sayfadaki uydurukça kelimeleri işaretlemektir. |
| `storage` | Yukarıda sayılan tercihleri yalnız bu cihazda saklamak için. |
| `scripting` | Eklenti kurulduğunda ya da güncellendiğinde o an açık olan sekmelerde de çalışabilmek için. Böylece sayfaları yenilemeniz gerekmez. |

## Üçüncü taraflar

Eklenti hiçbir üçüncü tarafla veri paylaşmaz, veri satmaz ve kredi değerlendirmesi gibi ilgisiz amaçlarla veri kullanmaz. Uzaktan kod yüklemez; çalışan kodun tamamı eklenti paketinin içindedir.

Eklenti penceresindeki "Kaynak" bağlantısı (turkalemiyiz.com) yalnız siz tıklarsanız ve tarayıcınızın normal bir sekmesinde açılır.

## Değişiklikler

Bu politika değişirse güncel hâli bu sayfada yayımlanır ve en üstteki tarih güncellenir. Veri işleme biçimini değiştiren bir güncelleme yapılırsa bu, eklentinin mağaza sayfasında da açıkça belirtilir.

## İletişim

Sorularınız için proje sayfasında bir konu (issue) açabilirsiniz: <https://github.com/fkaanuslu/AntiTurkishPurism/issues>

---

### English summary

Türkçeye Suikast does **not collect, store or transmit any personal or browsing data**. The extension reads page text (and the text of the focused text field) only to compare it locally with the bundled dictionary. That text never leaves your device. Your preferences are kept only in `chrome.storage.local` on your device: on/off state, hover setting, muted words and disabled site names. The extension has no server, analytics, ads or remote code, and shares no data with third parties.
