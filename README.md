# insta_tools

Tarayıcı konsolunda (F12) çalışan Instagram araçları. Kurulum gerekmez: kodu kopyala, instagram.com'da konsola yapıştır.

**Kolay kopyalama sayfası:** https://brkyyrr.github.io/insta_tools/
Her aracın yanında tek tıkla kopyalayan bir **Kopyala** düğmesi var.

## Nasıl kullanılır

1. Bilgisayarda tarayıcıdan https://www.instagram.com adresini aç ve giriş yap.
2. [Kopyalama sayfasından](https://brkyyrr.github.io/insta_tools/) aracın kodunu kopyala.
   Sayfayı açamıyorsan aracın dosyasını aç ve sağ üstteki **Copy raw file** düğmesine bas.
3. `F12` ile geliştirici araçlarını aç ve **Console** sekmesine geç.
4. Kodu yapıştır ve `Enter`'a bas. Sağ altta aracın paneli açılır.

> Chrome ilk yapıştırmada uyarı verirse konsola `allow pasting` yazıp `Enter`'a bas, sonra kodu tekrar yapıştır.

## Araçlar

| Araç | Sürüm | Dosya |
| --- | --- | --- |
| Takip Etmeyenler + Engelle | 2.5.2 | [tools/unfollower/unfollower.js](tools/unfollower/unfollower.js) |
| Otomatik Beğenme (molalı) | 1.1.0 | [tools/autolike/autolike.js](tools/autolike/autolike.js) |
| Reels İstatistikleri | 2.0.2 | [tools/reels-insights/reels-insights.js](tools/reels-insights/reels-insights.js) |
| Profil Beğenme | 1.1.0 | [tools/profile-like/profile-like.js](tools/profile-like/profile-like.js) |
| Yorumcu İnceleme | 1.0.0 | [tools/commenters/commenters.js](tools/commenters/commenters.js) |

### Takip Etmeyenler + Engelle

Seni geri takip etmeyenleri bulur; seçtiklerinin takibini bırakır veya onları engeller.

- Önce takipçileri, sonra takip ettiklerini tarar; geri takip etmeyenler bulundukça listede belirir.
- Seçilen kişilerin takibini bırakma.
- Seçilen kişileri engelleme. Her engel Instagram'dan ayrıca doğrulanır.
- Yarıda kalan taramaya kaldığı yerden devam etme.
- Arama, filtreler (onaylı, gizli, profil resmi yok) ve kişi gizleme.
- Kullanıcı adlarını panoya kopyalama.
- Hesabı korumak için ayarlanabilir gecikme ve molalar.
- Türkçe / İngilizce arayüz.

Notlar:

- Liste "seni takipten çıkanları" değil, "seni geri takip etmeyenleri" gösterir.
- Engellemek kişiyi hem takip ettiklerinden hem takipçilerinden çıkarır. Engeller araçtan geri alınamaz; Instagram'da Ayarlar > Engellenenler bölümünden kaldırılır.
- Instagram bir işlemi kısıtlarsa araç kendiliğinden durur. Tekrar denemeden önce birkaç saat bekle.

Tarama ve takip bırakma bölümü [instagram.cobanov.dev](https://instagram.cobanov.dev) aracının koduna dayanır; engelleme özelliği sonradan eklendi.

### Otomatik Beğenme (molalı)

Ana sayfada aşağı kaydırarak gönderileri beğenir. 30 beğeniden sonra 3 dakika mola verir, sonra 30 beğeni daha yapar.

- Turlar halinde beğenme: varsayılan 30 beğeni + 3 dk mola + 30 beğeni.
- Ayarlar kodun başındadır: `BATCH_SIZE` (tur başına beğeni), `BATCH_COUNT` (tur sayısı), `BREAK_MINUTES` (mola).
- Beğeniler arasında 2-3 sn rastgele bekleme.
- Yalnızca gönderi kalplerine basar, yorum kalplerini atlar.
- Her beğeniyi doğrular; beğenilemeyen gönderiyi atlar.
- Durdurmak için konsola `autoLikeStop()` yazıp `Enter`'a bas.
- Üst üste kaydırmalarda yeni gönderi çıkmazsa kendiliğinden durur.

Ana sayfada (instagram.com) çalıştır. Konsoldaki mesajlardan ilerlemeyi ve mola geri sayımını takip edebilirsin.

### Reels İstatistikleri

Kendi Reels'lerinin "View insights" sayfalarını sırayla okur; izlenme, etkileşim, kaydetme ve gönderme sayılarını toplar.

- **Kaç Reels okunsun?** alanı: boş bırakırsan listedeki hepsi, bir sayı yazarsan listenin başından o kadarı okunur.
- Profilindeki Reels sekmesinde **Sayfadakileri ekle** düğmesi, ekranda görünen Reels'leri listeye ekler. Bağlantı yazmazsan sayfada bulunanlar kullanılır; daha fazlası için aşağı kaydır.
- Okunan değerler: izlenme, kişi, etkileşim, beğeni, yorum, kaydetme, gönderme, takip, takipçi oranı ve yükleme tarihi.
- Toplam ve ortalama izlenme özeti, ilerleme çubuğu.
- **Tabloyu kopyala** (Excel'e yapıştırılabilir) ve **CSV indir**.
- Sonuçlar bu tarayıcıda saklanır, dışarı veri gönderilmez. Hiçbir şeyi değiştirmez.

Okuma için küçük bir pencere açılır; tarayıcı engellerse adres çubuğundan açılır pencerelere izin ver. Bu pencereyi kapatmak okumayı durdurur.

### Profil Beğenme

Birinin profilinde gönderileri yan yana geçerek beğenir.

1. Profili aç ve ilk gönderiye tıkla; gönderi penceresi açılsın.
2. Kodu konsola yapıştır. Sol altta panel açılır.
3. **Kaç gönderi beğenilsin?** alanına sayıyı yaz (varsayılan 30) ve **Başlat**'a bas.

- Gönderiler arasında pencerenin sağ okuyla geçer; ok bulunamazsa klavyenin sağ ok tuşunu dener.
- Zaten beğenilmiş gönderileri atlar ve sayıya katmaz.
- Yalnızca gönderinin kalbine basar; yorum kalplerini ve çoklu fotoğraf okunu karıştırmaz.
- Her beğeniyi doğrular. Profilin sonuna gelince kendiliğinden durur.
- Beğeniler arasında 2-3 sn rastgele bekleme. **Durdur** ile istediğin an durdurabilirsin.

### Yorumcu İnceleme

Bir gönderiye yorum yapanlardan açık (gizli olmayan) profilleri listeler; seçtiklerini grup grup sekmede açar.

1. Gönderiyi aç; adres çubuğunda `/p/` veya `/reel/` görünsün.
2. Kodu konsola yapıştır. Sol altta panel açılır.
3. **Kaç kişi toplansın?** alanına sayıyı yaz (varsayılan 100, boş bırakırsan hepsi) ve **Başlat**'a bas. Daha fazlası için **Devam et**.
4. İstemediğin kişilerin işaretini kaldır, **Sıradaki 5 profili aç**'a bas.

- Tarayıcı izin vermeden tek tıkla yalnız bir sekme açar. Hepsi birden açılsın istersen adres çubuğunun solundaki simgeden **Site ayarları > Pop-up'lar ve yönlendirmeler > İzin ver** yolunu izle.
- İzin vermek istemezsen `Ctrl` basılıyken listedeki adlara tıkla; her tıklama bir profili arka sekmede açar.
- Ekranda görünmeyen yorumları da sayfa sayfa okur. Instagram devamını vermezse yorum listesini kendisi aşağı kaydırır; bu sırada gönderiyi açık ve sekmeyi önde tut.
- Yanıt yazanları da ekleme seçeneği (daha çok istek gönderir).
- Gizli profilleri eler. Gizlilik bilgisi yorumlarla gelmezse profilleri 4-7 sn arayla tek tek kontrol eder.
- Daha önce açılan profilleri gizler. Yeniden açmak istersen **Açılanları da seç**'e bas. Bu kayıt yalnız tarayıcıda durur, **Açtıklarımı unut** ile silinir.
- Instagram sınır koyar veya uyarı verirse hemen durur.
- Takip, beğeni, yorum veya mesaj göndermez. Kişi listesi sayfa kapanınca silinir, dışarı gönderilmez.

## Uyarı

Bu araçlar Instagram'ın resmi olmayan web isteklerini kullanır. Instagram bunları değiştirebilir ve çok hızlı işlem yapan hesapları geçici olarak kısıtlayabilir. Gecikmeleri düşürme; kullanım sorumluluğu sana aittir.

## Yeni araç eklemek

1. Kodu `tools/<arac-adi>/<arac-adi>.js` olarak ekle.
2. `tools.json` dosyasına aracın adını, sürümünü, dosya yolunu ve özelliklerini yaz. Kopyalama sayfası bu listeyi kendiliğinden okur.
3. Bu README'deki **Araçlar** tablosuna bir satır ve kısa bir bölüm ekle.
