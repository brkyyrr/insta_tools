# insta_tools

Tarayıcı konsolunda (F12) çalışan Instagram araçları. Kurulum gerekmez: kodu kopyala, instagram.com'da konsola yapıştır.

**Kolay kopyalama sayfası:** https://brkyyrr.github.io/insta_tools/
Her aracın yanında tek tıkla kopyalayan bir **Kopyala** düğmesi var.

## Nasıl kullanılır

![Başlangıç: kodu kopyala, konsola yapıştır, panel açılır](docs/img/baslangic.webp)

1. Bilgisayarda tarayıcıdan https://www.instagram.com adresini aç ve giriş yap.
2. [Kopyalama sayfasından](https://brkyyrr.github.io/insta_tools/) aracın kodunu kopyala.
   Sayfayı açamıyorsan aracın dosyasını aç ve sağ üstteki **Copy raw file** düğmesine bas.
3. `F12` ile geliştirici araçlarını aç ve **Console** sekmesine geç.
4. Kodu yapıştır ve `Enter`'a bas. Aracın paneli sayfanın köşesinde açılır.

> Chrome ilk yapıştırmada uyarı verirse konsola `allow pasting` yazıp `Enter`'a bas, sonra kodu tekrar yapıştır.

## Araçlar

Görsellerdeki kişiler ve sayılar örnektir. Yakından bakmak için görsele tıkla.

| Araç | Sürüm | Dosya |
| --- | --- | --- |
| Takip Etmeyenler + Engelle | 2.6.0 | [tools/unfollower/unfollower.js](tools/unfollower/unfollower.js) |
| Otomatik Beğenme (molalı) | 1.1.0 | [tools/autolike/autolike.js](tools/autolike/autolike.js) |
| Reels İstatistikleri | 2.0.2 | [tools/reels-insights/reels-insights.js](tools/reels-insights/reels-insights.js) |
| Profil Beğenme | 1.1.0 | [tools/profile-like/profile-like.js](tools/profile-like/profile-like.js) |
| Yorumcu ve Takipçi İnceleme | 1.3.0 | [tools/commenters/commenters.js](tools/commenters/commenters.js) |
| Uyuyan Hesaplar | 1.4.0 | [tools/passive/passive.js](tools/passive/passive.js) |

### Takip Etmeyenler + Engelle

Seni geri takip etmeyenleri bulur; seçtiklerinin takibini bırakır veya onları engeller.

![Takip Etmeyenler: taramayı başlat, kişileri seç, takibi bırak veya engelle](docs/img/takip-etmeyenler.webp)

- Önce takipçileri, sonra takip ettiklerini tarar; geri takip etmeyenler bulundukça listede belirir.
- Seçilen kişilerin takibini bırakma.
- Seçilen kişileri engelleme. Her engel Instagram'dan ayrıca doğrulanır.
- **Takipten çıkanlar** sekmesi: önceki taramada seni takip edip artık etmeyenleri ayrıca listeler ve engelleyebilir.
- Yarıda kalan taramaya kaldığı yerden devam etme.
- Arama, filtreler (onaylı, gizli, profil resmi yok) ve kişi gizleme.
- Kullanıcı adlarını panoya kopyalama.
- Hesabı korumak için ayarlanabilir gecikme ve molalar.
- Türkçe / İngilizce arayüz.

Notlar:

- **Takip etmeyenler** sekmesi seni şu anda geri takip etmeyenleri gösterir; önceden takip etmiş olanların yanında **Eskiden takipçindi** yazar.
- **Takipten çıkanlar** iki taramanın takipçi listesini karşılaştırır. İlk tarama yalnız listeyi kaydeder; çıkanlar ikinci taramadan itibaren görünür. Senin takip etmediğin kişiler de bu listede yer alır.
- Listedeki biri hesabını kapatmış veya sen onu çıkarmış da olabilirsin. Araç bu sekmeden engellemeden önce her kişiyi Instagram'a yeniden sorar; seni hâlâ takip edeni atlar.
- Takipçi listesi yalnız bu tarayıcıda durur, dışarı gönderilmez. Site verilerini silersen kayıt sıfırlanır.
- Engellemek kişiyi hem takip ettiklerinden hem takipçilerinden çıkarır. Engeller araçtan geri alınamaz; Instagram'da Ayarlar > Engellenenler bölümünden kaldırılır.
- Instagram bir işlemi kısıtlarsa araç kendiliğinden durur. Tekrar denemeden önce birkaç saat bekle.

**Takipten çıkanları görme**

![Takipten çıkanlar: ilk taramayı yap, sonra yeniden tara, çıkanları seçip engelle](docs/img/takipten-cikanlar.webp)

1. Bir tarama yap. Takipçi listen bu tarayıcıya kaydedilir.
2. Birkaç gün sonra aynı tarayıcıda yeniden tara ve **Takipten çıkanlar** sekmesine geç.
3. Kişileri seç, **Engelle**'ye bas.

Tarama ve takip bırakma bölümü [instagram.cobanov.dev](https://instagram.cobanov.dev) aracının koduna dayanır; engelleme özelliği sonradan eklendi.

**Yenilikler**

- **2.6.0** (25 Aralık 2026): Takipten çıkanlar sekmesi: önceki taramada seni takip edip artık etmeyenleri ayrıca listeler, seçtiklerini engeller.
- **2.5.2** (24 Aralık 2026): Engelleme listedeki sırayla ilerler; Instagram sınır koyarsa hemen durur ve nedenini yazar.

### Otomatik Beğenme (molalı)

Ana sayfada aşağı kaydırarak gönderileri beğenir. 30 beğeniden sonra 3 dakika mola verir, sonra 30 beğeni daha yapar.

![Otomatik Beğenme: ana sayfada yapıştır, konsoldan izle, autoLikeStop() ile durdur](docs/img/otomatik-begenme.webp)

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

![Reels İstatistikleri: Reels'leri ekle, sayıyı yazıp başlat, tabloyu al](docs/img/reels-istatistikleri.webp)

- **Kaç Reels okunsun?** alanı: boş bırakırsan listedeki hepsi, bir sayı yazarsan listenin başından o kadarı okunur.
- Profilindeki Reels sekmesinde **Sayfadakileri ekle** düğmesi, ekranda görünen Reels'leri listeye ekler. Bağlantı yazmazsan sayfada bulunanlar kullanılır; daha fazlası için aşağı kaydır.
- Okunan değerler: izlenme, kişi, etkileşim, beğeni, yorum, kaydetme, gönderme, takip, takipçi oranı ve yükleme tarihi.
- Toplam ve ortalama izlenme özeti, ilerleme çubuğu.
- **Tabloyu kopyala** (Excel'e yapıştırılabilir) ve **CSV indir**.
- Sonuçlar bu tarayıcıda saklanır, dışarı veri gönderilmez. Hiçbir şeyi değiştirmez.

Okuma için küçük bir pencere açılır; tarayıcı engellerse adres çubuğundan açılır pencerelere izin ver. Bu pencereyi kapatmak okumayı durdurur.

**Yenilikler**

- **2.0.2** (18 Aralık 2026): Panelin üst bölümü daha okunur.

### Profil Beğenme

Birinin profilinde gönderileri yan yana geçerek beğenir.

![Profil Beğenme: ilk gönderiyi aç, sayıyı yazıp başlat, ilerlemeyi izle](docs/img/profil-begenme.webp)

1. Profili aç ve ilk gönderiye tıkla; gönderi penceresi açılsın.
2. Kodu konsola yapıştır. Sol altta panel açılır.
3. **Kaç gönderi beğenilsin?** alanına sayıyı yaz (varsayılan 30) ve **Başlat**'a bas.

- Gönderiler arasında pencerenin sağ okuyla geçer; ok bulunamazsa klavyenin sağ ok tuşunu dener.
- Zaten beğenilmiş gönderileri atlar ve sayıya katmaz.
- Yalnızca gönderinin kalbine basar; yorum kalplerini ve çoklu fotoğraf okunu karıştırmaz.
- Her beğeniyi doğrular. Profilin sonuna gelince kendiliğinden durur.
- Beğeniler arasında 2-3 sn rastgele bekleme. **Durdur** ile istediğin an durdurabilirsin.

### Yorumcu ve Takipçi İnceleme

Bir gönderiye yorum yapanları veya gönderiyi beğenenleri, bir profilin takipçilerini veya takip ettiklerini açık ve gizli diye ayırır, seçtiklerini grup grup sekmede açar. Gizli profillere giden takip isteklerini listede tutar.

![Yorumcu ve Takipçi İnceleme: kaynağı seç, açık ve gizli listelere bak, profilleri aç](docs/img/yorumcu-takipci.webp)

1. Kodu konsola yapıştır. Sol altta panel açılır.
2. Sekmeyi seç:
   - **Yorumcular** veya **Beğenenler:** önce gönderiyi aç (adres çubuğunda `/p/` veya `/reel/` görünsün).
   - **Takipçiler** veya **Takip ettikleri:** kişinin profilini aç; **Kimin?** alanına adı kendiliğinden gelir. Başka birinin adını elle de yazabilirsin.
3. **Kaç kişi toplansın?** alanına sayıyı yaz (varsayılan 100; boş bırakırsan yorumcuların ve beğenenlerin hepsi, takip sekmelerinde bir turda en çok 1000) ve **Başlat**'a bas. Daha fazlası için **Devam et**.
4. İstemediğin kişilerin işaretini kaldır, **Sıradaki 5 profili aç**'a bas.

- Tarayıcı izin vermeden tek tıkla yalnız bir sekme açar. Hepsi birden açılsın istersen adres çubuğunun solundaki simgeden **Site ayarları > Pop-up'lar ve yönlendirmeler > İzin ver** yolunu izle.
- İzin vermek istemezsen `Ctrl` basılıyken listedeki adlara tıkla; her tıklama bir profili arka sekmede açar.
- Ekranda görünmeyen yorumları da sayfa sayfa okur. Instagram devamını vermezse yorum listesini kendisi aşağı kaydırır; bu sırada gönderiyi açık ve sekmeyi önde tut.
- Her sekme kendi listesini tutar; aynı anda yalnız biri çalışır.
- Beğenenleri tek istekle okur. Instagram çok beğenilen gönderilerde yalnız bir bölümünü verir; panel kaç kişinin geldiğini yazar. Listede olmayan biri de gönderiyi beğenmiş olabilir.
- Takipçileri ve takip edilenleri 25'er okur. Gizli bir profilin listeleri, seni kabul etmediyse görünmez; bazı hesaplarda Instagram listenin yalnız bir bölümünü verir.
- Yanıt yazanları da ekleme seçeneği (daha çok istek gönderir).
- Açık ve gizli profiller ayrı bölümlerde durur. Gizliliği okunamayanlar **Açık** bölümünde işaretli görünür.
- Daha önce açılan profilleri gizler. Yeniden açmak istersen **Açılanları da seç**'e bas. Bu kayıt yalnız tarayıcıda durur, **Açtıklarımı unut** ile silinir.
- Instagram sınır koyar veya uyarı verirse hemen durur.
- Beğeni, yorum veya mesaj göndermez. Takip isteği yalnız seçtiğin gizli hesaplara, sen onaylayınca gider. Toplanan liste sayfa kapanınca silinir, dışarı gönderilmez.

**Takip isteklerini izleme**

![Takip istekleri: gizli hesapları seç, onayla, durumu izle ve geri çek](docs/img/takip-istekleri.webp)

1. **Gizli** bölümünden bir profili aç ve açılan sekmede **Takip Et**'e kendin bas. İstek **İsteklerim** listesine kendiliğinden eklenir.
2. Profili `Ctrl` ile açtıysan yanındaki **istek gönderdim**'e bas. Daha önce gönderdiğin istekleri **İsteklerim** bölümünde kullanıcı adı veya adresle ekleyebilirsin.
3. Sonraki günlerde aracı instagram.com'da herhangi bir sayfada çalıştır, **İsteklerim > Durumlara bak**'a bas. Araç profilleri küçük bir pencerede 4-7 sn arayla açıp kabul edilenleri işaretler.
4. Kabul edilmeyen isteğin yanındaki **Geri çek**'e bas (**Gizli** listesinde de vardır). Her tıklama yalnız o kişinin isteğini geri çeker ve sonucu doğrular; istek bu arada kabul edildiyse dokunmaz.

**Seçili gizli hesaplara istek gönderme**

1. **Gizli** bölümünde kişileri işaretle; başta kimse seçili gelmez.
2. **Seçili N gizli hesaba istek gönder**'e bas. Araç adları gösterir; ikinci basışta başlar.
3. Araç profilleri küçük bir pencerede sırayla açıp **Takip Et**'e basar, sonucu doğrular ve kişiyi **İsteklerim**'e ekler.

- Bir seferde en çok 10, günde en çok 20 istek gönderir; istekler arasında 25-50 sn bekler. Sayılar kodun başındadır (`MAX_SEND`, `MAX_SEND_DAY`, `SEND_DELAY_MS`).
- Artık gizli olmayan, takip ettiğin veya zaten istek gönderdiğin kişiyi atlar.
- Uyarı gelirse veya istek doğrulanamazsa durur. Instagram sınır koyduysa 3 saat istek göndermez.
- Otomatik takip isteği Instagram kurallarına aykırıdır ve hesabın kısıtlanmasına en çok yol açan işlemlerden biridir.

İstek listesi yalnız bu tarayıcıda durur; site verileri silinirse kaybolur. **Adresleri kopyala** ile yedek alabilirsin. Araç Türkçe ve İngilizce Instagram arayüzünü tanır.

**Yenilikler**

- **1.3.0** (24 Aralık 2026): Beğenenler sekmesi: açık gönderiyi beğenenleri listeler.
- **1.2.0** (24 Aralık 2026): Takipçiler, Takip ettikleri ve İsteklerim sekmeleri.

### Uyuyan Hesaplar

Takip ettiklerinden, seçtiğin tarihten beri hiç gönderi paylaşmayanları bulur; seçtiklerini takipten çıkar.

![Uyuyan Hesaplar: tarihi seçip taramayı başlat, pasifleri seç, onaylayıp takipten çık](docs/img/uyuyan-hesaplar.webp)

1. Kodu konsola yapıştır. Sağ altta panel açılır.
2. Tarihi seç ve **Taramayı başlat**'a bas. Araç önce takip listeni, sonra profilleri tek tek okur.
3. **Pasif** ve **Gönderisi yok** sekmelerinde kişileri işaretle. Kalmasını istediklerinin yanındaki **Koru**'ya bas.
4. **Takipten çık**'a bas, adları kontrol et ve **Evet** ile onayla.
5. Ertesi gün kodu aynı tarayıcıda yeniden yapıştırıp **Devam et**'e bas; tarama kaldığı yerden sürer.

- Şifre istemez; tarayıcında açık olan Instagram oturumuyla çalışan bir script'tir.
- En yeni gönderinin tarihine bakar; baştaki eski sabit gönderiler sonucu bozmaz. Profilin gönderi ızgarasında görünenler sayılır; hikâye paylaşmak hesabı pasif olmaktan çıkarmaz.
- Hesabın şu an aktif hikâyesi varsa listede **Şu an aktif hikâyesi var** yazar. **Hepsini seç** bu kişileri atlar, istersen tek tek işaretleyebilirsin. Hikâye açılmaz, bunun için ek istek de atılmaz; eski veya öne çıkan hikâyelere bakılmaz.
- Sonuç 24 saatten eskiyse takipten çıkarmadan hemen önce hesaba yeniden bakılır; yeni gönderi veya hikâye görülürse kişi atlanır.
- Hiç gönderisi olmayanlar **Gönderisi yok** sekmesindedir. Okunamayan hesaplar pasif sayılmaz ve seçilemez; **Yeniden dene** ile tekrar okunur.
- Seni geri takip edip etmediklerine bakmaz. Geri takip etmeyenler için **Takip Etmeyenler + Engelle** aracını kullan.
- Profiller arasında 12-20 sn, her 10 profilde bir 2-3 dk bekler. Günde en çok 50 profile bakar; 50 profil yaklaşık 25 dakika sürer.
- Tarama ve takipten çıkma aynı anda çalışmaz. Biri sürerken ötekini istersen araç uyarır; onaylarsan süreni durdurup ötekine geçer.
- Günlük sınır dolunca **Bugün kaç profile daha bakılsın?** alanı çıkar. Adedi yazıp **Bak**'a veya **Devam et**'e basarsan aynı gün sürer; ertesi gün sınır yine 50 olur. Çok yüksek sayılar hız sınırına takılma ihtimalini artırır.
- **Pasif** ve **Gönderisi yok** sekmelerinde ayrı ayrı işaretleyebilirsin; **Takipten çık** ikisini birlikte işler.
- Günde en çok 100 kişiyi takipten çıkarır; her 5 kişide bir 5 dakika mola verir.
- Sınırlar kodun başındadır (`DAILY_SCAN_LIMIT`, `DAILY_UNFOLLOW_LIMIT`). Artıracaksan yavaş yavaş artır.
- Listedeki sayı profilindekinden azsa veya hikâye durumunu güncellemek istersen **Listeyi yenile**'ye bas. Okunan tarihler silinmez. Kapatılmış hesaplar sayıya dahil olup listede görünmeyebilir.
- Tarih 24 saatten eskiyse araç takipten çıkmadan önce son paylaşıma yeniden bakar; yeni paylaşım yapanı atlar.
- Instagram sınır koyar veya uyarı verirse durur ve en az 1 saat (uyarıda 3 saat) bekletir. **Yine de başlat** bu beklemeyi atlar, ama sınır sürüyorsa kısıtlama uzayabilir.
- Takip listen ve sonuçlar yalnız bu tarayıcıda durur, dışarı gönderilmez. Site verilerini silersen tarama baştan başlar.

**Yenilikler**

- **1.4.0** (30 Aralık 2026): Şu an aktif hikâyesi olanlar listede belirtilir ve Hepsini seç onları atlar; ek istek atılmaz. Eksikleri ekle düğmesi Listeyi yenile oldu, hikâye durumunu da günceller.
- **1.3.1** (29 Aralık 2026): Aracın adı Uyuyan Hesaplar oldu (eski adı Pasif Hesaplar); kayıtlı taramaların korunur.
- **1.3.0** (27 Aralık 2026): Pasif ve Gönderisi yok sekmelerinde işaretlediklerin birlikte takipten çıkarılır; günlük takipten çıkma sınırı 100 oldu.
- **1.2.0** (27 Aralık 2026): Devam et artık takipten çıkma sürerken ve bekleme süresinde de çalışır; önce uyarır, kararı sana bırakır. Tarama sürerken de seçtiklerini takipten çıkmaya geçebilirsin.
- **1.1.2** (27 Aralık 2026): Günlük sınır dolunca Devam et düğmesinin hiçbir şey yapmaması giderildi; artık yazdığın adet kadar profile daha bakar.
- **1.1.1** (26 Aralık 2026): Sayfa yenilendikten sonra profil fotoğraflarının görünmemesi giderildi; eskiden bakılanların fotoğrafı "Eksikleri ekle" ile gelir.
- **1.1.0** (26 Aralık 2026): Günlük 50 profil dolunca adet yazıp aynı gün devam edebilirsin.
- **1.0.1** (26 Aralık 2026): Gönderisi olmayan hesaplarda hız sınırına takılıp aynı yerde durma sorunu giderildi.
- **1.0.0** (26 Aralık 2026): Yeni araç: takip ettiklerinden uzun süredir paylaşım yapmayanları bulur.

## Uyarı

Bu araçlar Instagram'ın resmi olmayan web isteklerini kullanır. Instagram bunları değiştirebilir ve çok hızlı işlem yapan hesapları geçici olarak kısıtlayabilir. Gecikmeleri düşürme; kullanım sorumluluğu sana aittir.

## Yeni araç eklemek

1. Kodu `tools/<arac-adi>/<arac-adi>.js` olarak ekle.
2. `tools.json` dosyasına aracın adını, kategorisini (`Takip yönetimi`, `Analiz ve inceleme` veya `Beğeni`), sürümünü, dosya yolunu ve özelliklerini yaz. Görsel anlatım için resmi `docs/img/` klasörüne koyup `guide` listesine ekle. Kopyalama sayfası bu listeyi kendiliğinden okur.
3. Bu README'deki **Araçlar** tablosuna bir satır ve kısa bir bölüm ekle.
