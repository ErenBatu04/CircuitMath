# Arayüz ve etkileşim tasarımı

## Phase 9 — güncel kapsam (2026-12-07)

Kullanıcı Phase 9 kaydetme, açma, dışa aktarma ve paylaşımı yetkilendirdi. Phase 8B (gerçek veriye dayalı akım animasyonu ve gerilim renklendirmesi) kullanıcı kararıyla ertelendi ve geliştirilmedi. Phase 1–8A davranışları, 80 hazır devre ve genel MNA/NR/BE/trapez yolu değiştirilmeden korunur. Phase 10, push ve yayın kapsam dışıdır.

Arayüz:
- Devreler menüsünde DOSYA (Yeni, Kayıtlı devreler, Kaydet, Farklı kaydet, .circuitmath.json içe/dışa aktar, Dosya ile paylaş) ve DIŞA AKTAR (Şema, Osiloskop, Akademik rapor) bölümleri.
- Kısayollar: Ctrl+S kaydet, Ctrl+Shift+S farklı kaydet, Ctrl+O kayıtlı devreler, Ctrl+Shift+O içe aktar, Ctrl+Shift+E .circuitmath.json dışa aktar. Editör kısayollarıyla (Ctrl+C/V/Z/Y, Delete, R) çakışmaz; tarayıcının kendi kaydet/aç komutlarının yerine geçer.
- Başlıktaki nokta ve durum çubuğu kaydedilmemiş değişikliği ve otomatik kayıt durumunu gösterir. Başka devre açma veya içe aktarma öncesinde kaydedilmemiş değişiklik onayı istenir.
- Silme "Kalıcı olarak sil" onayı ister. Hata ve bilgi mesajları Türkçe bildirimlerle gösterilir.
- Rapor penceresinde bölüm seçimi, matris sınırı, kod satırı sınırı, sembolik/sayısal denklem ve prob etiketi seçenekleri vardır; yazdırırken yalnız A4 sayfa görünür. 70 karakterden uzun makine üretimli denklemler sarılan metin olarak basılır.
- Açık ve koyu tema korunur; rapor sayfası her iki temada beyaz kağıt görünümündedir.

## Phase 8A — güncel kapsam (2026-12-07)

Kullanıcı Phase 8'i ikiye ayırdı: 8A gelişmiş komponentler/modeller ve yeni hazır devreler; 8B gerçek veriye dayalı akım animasyonu/gerilim renklendirmesi. Yalnız 8A yetkilidir. Önceki fazlar ve 50 şablon korunur. Genel MNA/NR/BE/trapez yolu, kararlı çok terminal pinleri, terminal akımları/güç ve gerçek Matematik/Kod kökeni esastır. Desteklenmeyen fiziksel davranışlar açıkça belirtilir. 8B, push/yayın ve global/korunan ayar değişimleri kapsam dışıdır. Aşağıdaki eski aşama kapsamları tarihseldir. Güncel kabul ve eksikler PROGRESS.md içindedir.


## Phase 7 — güncel kapsam (2026-12-07)

Kullanıcı Phase 7 hazır devre kütüphanesini yetkilendirdi. Phase 1–6 korunur; Matematik/Kod/Osiloskop için kullanıcı manuel tarayıcı onayı vardır. Yeni şablonlar ortak CircuitDocument ve genel MNA/transient yolundadır; immutable orijinalden bütün kimlikleri yeniden üretilen düzenlenebilir kopya açılır. Hazır kanallar gerçek düğümlere bağlıdır, grafik hesaplanmadan gösterilmez. Teorik katalog notları gerçek dinamik çözümden ayrı etiketlenir. Phase 8, push/yayın ve yeni komponent modelleri kapsam dışıdır. Aşağıdaki eski aşama sınırları tarihseldir. Son kabul kanıtı PROGRESS.md içindedir.


## Phase 6 akademik paneller

Matematikte sekiz açılır bölüm: topoloji, temel elektriksel denklemler, Kirchhoff, MNA, DAE/ODE, sayısal yöntem, analitik karşılaştırma, hata analizi. Sembolik/sayısal seçim, yerel MathML, açık birimler, kopyalama ve LaTeX gösterimi vardır. Matrisler boyutları belirtilerek pencerelenir; ham iz yalnız isteğe bağlı açılır. Geçici/eksik kayıtlar tamamlanmış iz gibi sunulmaz.

Kodda gerçek netlist/matris ve model/damga/Gauss/BE/trapez/Newton/diferansiyel prob bölümleri seçilir. Gerçek dosya/fonksiyon ve kaynak içerik kimliği, numaralı/renklendirilmiş satırlar, kopyalama ve sayfalama vardır. Denklemin kod bağlantısı Kod sekmesini, geri düğmesi Matematik sekmesini açar. Osiloskopta A/B zamanını inceleme düğmeleri bulunur. Mevcut tema ve alt panel yüksekliği davranışı korunur.

Durum: Phase 1–4 Figma tarzı kabuk/editör ve gerçek motor korunur. Phase 5 dinamik osiloskop/problar alt paneldedir. Açık/koyu tema, boyutlandırma ve daraltma korunur; sekme/panel kapanınca osiloskop ayarları kaybolmaz ve gizli hesap işleri iptal edilir. Akışlar jsdom testleriyle doğrulanır; gerçek tarayıcı erişim engeli PROGRESS.md'de belirtilir. Ayrıntılı eğitim/kod Phase 6'yı bekler.

Phase 4 ayarları: DC/transient, başlangıç/bitiş zamanı/adım, BE/trapez, DC çalışma noktası/kullanıcı IC; gelişmiş bölümde tolerans/NR/iz sınırları. Uygula undo edilebilir belge değişikliğidir; eski sonuçlar geçersizleşir. Transient çalışırken Başlat kapalı, Durdur aktiftir. Durdurma kısmi veriyi açık etiketler; edit ve unmount iptal eder. Hata başarısız örnek üretmez. Ölçümler son kabul edilen örneği ve örnek/süre metadata'sını gösterir; ham seriler korunur, grafik eklenmez. Duraklat/tek-adım bu sürümde etkin değildir.

## Yerleşim

| Bölge | İçerik ve davranış |
| --- | --- |
| Üst çubuk | CircuitMath logosu; Devreler; kaydet; undo/redo; başlat, duraklat, durdur, tek adım; tema; ayarlar |
| Devreler menüsü | Yeni boş devre ve kategorili hazır devreler aynı girişte; destek/henüz hazır değil bilgisi |
| Sol panel | Arama, kategoriler, standart elektronik semboller; sürükle-bırak ve tıklayıp ekleme; daraltılabilir |
| Merkez | Noktalı, genişletilebilir sanal sonsuz SVG tuval; zoom/pan, snap; okunabilir etiketler |
| Bağlamsal pencere | Seçili komponent yakınında değer, birim, model ve kaynak parametreleri; ekran kenarında içeri taşınır |
| Alt panel | Aç/kapat ve yükseklik sürükleme; Osiloskop (varsayılan), Ölçümler, Matematik, Kod |

Sabit sağ özellik paneli yoktur. Matematik ve kod kullanıcı sekmesini açmadan yüklenmez/gösterilmez. Alt panel açılış tercihi korunabilir. Dar ekranda araçlar gruplanır; özellik penceresi tuvali tamamen kapatmaz. Masaüstü editörü ilk hedef, mobil düzenleme kapsamı açık karardır.

## Editör komutları

Komponent taşıma ve döndürme, pin kimliğini korur. Kablo çizimi pinden/junction'dan başlar, geçerli uca bağlanır; segment üzerine dal ekleme açık junction oluşturur. Bağlantısız kesişimler ile elektriksel birleşimler görsel olarak ayrılır. Kablo güzergâhının değiştirilmesi topolojiyi değiştirmez.

Çoklu seçim, dikdörtgen seçim, kopyala/yapıştır, silme, sağ tık menüsü ve undo/redo komut temellidir. Yapıştırma yeni kimlikler üretir; seçimin iç bağlantılarını taşır, dış uçları sessizce başka devreye bağlamaz. Silme komutu bağlı kablo/prob etkisini tutarlı işlem içinde yönetir. Form alanında yazarken editör kısayolları tetiklenmez. Escape geçici kabloyu/menüyü kapatır, odak açan araca geri döner. Klavye ile ekleme/seçim/döndürme ve görünür odak Phase 2 kabulündedir; kesin tuş haritası o aşamada kaydedilir.

Özellik formu geçici metin ile geçerli SI değeri ayırır; birim/prefix açık gösterilir. Geçersiz giriş son geçerli modeli sessizce değiştirmez. Uygulanan değişiklik undo edilebilir ve elektriksel sonuçları geçersiz kılar.

## Çalıştırma durumları

Genel hedef: boş → hazır → çalışıyor → duraklatıldı → tamamlandı; ayrıca hata/iptal. Phase 3 Başlat boş devrede kapalıdır; komponent içeren devrede doğrulama ve tek senkron DC çözümü yapar. Başarıda Ölçümler otomatik açılır, hata halinde komponent/düğüm kimlikli tanılar gösterilir. Duraklat/durdur/tek zaman adımı etkin değildir. Elektriksel değişiklik eski sonuç/izi gizler ve yeniden hesaplama ister; yalnız geometri değişikliği geçerli sonucu korur. Osiloskopta sahte sinyal veya DC'den üretilmiş zaman dalgası gösterilmez. Transient yaşam döngüsü sonraki fazdadır.

## Osiloskop ve ölçümler

- Varsayılan CH1/CH2, ekle/sil ile dinamik kanal listesi; ad, renk, çizgi stili, görünürlük, bağımsız V/div ve dikey gerilim ofseti. Liste kaydırılıp daraltılır; silme diğer kanal kimliklerini/bağlantılarını değiştirmez. Ortak Time/div, otomatik ölçek, zoom/pan ve sıfırlama vardır.
- Her kanalda iki bağımsız uç: kırmızı (+), siyah (−). Seçim listesinden veya prob bağlantı aracını seçip tuvalde pin/kablo/junction'a tıklayarak bağlanır; klavye Enter/Space alternatifi vardır. Tuval etiketi kanal renginde çerçeve ve ad taşır; uç polarite rengi değişmez. Bağlantı kaldırılıp yeniden atanabilir.
- Koyu grafik 10 yatay × 8 dikey bölmedir; ortak zaman ekseni ve her kanalın V/div/ofset bilgisi açık görünür. Dikey eksen bölme cinsindendir, farklı V/div değerleri tek ortak volt ölçeği gibi sunulmaz. DC çizgisi sabittir ve süre ekseni olarak etiketlenmez.
- Bağlantısız kanalda boş alan ve prob bağlama yönlendirmesi görülür. Bütün kanallar bağlantısızsa veya sonuç geçersiz/başarısızsa örnek sinüs gösterilmez.
- Eğitim notu: Bu simülatör ideal bağımsız diferansiyel ölçüm yapar. Gerçek fiziksel osiloskoplarda kanal toprakları ortak olabilir; bağlantı şekli cihazın güvenlik ve topraklama koşullarına bağlıdır.
- Hover ve açılabilir iki imleç ham örneklerin doğrusal interpolasyonundan zaman/gerilim gösterir; Δt, kanal bazında ΔV ve uygun 1/Δt görünür. Min/max/Vpp/ortalama/RMS/frekans/periyot tüm sonuç veya görünür zaman penceresiyle birlikte sunulur. Yetersiz periyot ve DC için frekans/periyot ölçülemiyor olarak gösterilir.
- Trigger, AC/DC coupling ve FFT sonraki kapsamdır; tamamlanmadan aktif kontrol olarak sunulmaz.

## Matematik, kod ve animasyon

Matematikte gerçek düğüm adları, KCL/KVL/komponent denklemleri, MNA matrisi, bilinmeyen/kaynak vektörü, dinamik denklemler ve sayısal adımlar gösterilir. NR tablosu gerçek iterasyonları açar. Analitik çözüm yalnızca uygun devre/modelde ve kökeni belirtilerek gösterilir; hata karşılaştırması aynı koşulları kullanır. Seçilen denklem komponentle karşılıklı vurgulanabilir.

Kod panelinde seçilen damga/yöntemin gerçekten kullanılan kaynağı ve sürümü gösterilir. Kaynağı olmayan iz için açık eksik bilgi mesajı vardır. KaTeX hesap sonucu üretmez.

Animasyon aç/kapat: akım noktaları, yön/büyüklük ölçeği, gerilim renkleri, diyot iletim/kesim durumu. Belirsiz tel akımında hareket yoktur. Duraklatılmış simülasyonda görüntü sabit sonuç anını gösterir. Reduced-motion tercihine uyulur.

## Phase 1 görünür kapsamı

Gerçek çalışan kabuk: üst çubuk, sol arama/kategori/daraltma, boş tuval görünümü, tema ve alt sekmeler/panel yüksekliği. Kaydet/simülasyon gibi sonraki özellikler açıklamalı devre dışıdır. Editör işlemleri Phase 2'de; grafik ve motor davranışları kendi kabul kapılarında açılır.


## Phase7 uygulama kaydı

50 şablon:13temel/10kırpıcı/4kenetleyici/6doğrultucu/11dinamik/6filtre. src/library/index.ts metadata ve immutable ortak belgeleri tutar; bütün kimlikler instantiateTemplate ile yeniden üretilir. App→openDocument ortak undo komutudur; önceki sonuç temizlenir, belgeye bağlı viewport ve scope başlangıç ayarı yenilenir. Shell altı desteklenen kategoriyi açar. CircuitLibrary arama,12kart sayfalama ve gerçek SVG önizleme kullanır; mevcut çalışma için iptal edilebilir uyarı vardır. Hazır bağımsız problar gerçek düğümlere bağlıdır; Time/div metadata ile, V/div kanal verisiyle gelir. Eğitim notları gerçek hesaplanan matematikten ayrıdır. Lineer örnekler trapez; diyotlu örnekler BE, kenetleyiciler .2s/25µs ile gerçek devre davranışını korur. Bağımsız referans testinde bulunan trapez ringing tolerans gevşetilmeden bu ayarla giderildi. Motor/model/sayısal kabul sınırları değiştirilmedi. Merkez uçlu trafo, BJT/MOSFET/opamp, ACsweep/Bode ve otomatik portanalizi eklenmedi. Tam katalog CIRCUITS.md, son kanıt PROGRESS.md.


## Phase 8A komponent ve ölçüm arayüzü

Kategoriler pasif, kaynak, diyot, transistör, analog/entegre, manyetik, anahtar/röle, ölçüm olarak genişledi. Semboller B/C/E, G/D/S, op-amp giriş/besleme, trafo nokta ve ölçüm polaritelerini taşır. Hitbox ve etiket/değer konumu dönmüş pin geometrisine göre genişler; palet ve şablon önizlemesi yüksek sembolleri kırpmaz. Parametre penceresi Türkçe fiziksel kapsam/sınır açıklamasını gösterir.

Ölçümler bütün gerçek terminal akımlarını komponent içine pozitif sunar; birincil gerilim/akım çiftleri ayrı açıklanır ve çok uçta toplam güç ΣVI'dir. Ters C, ideal trafo ve röle zaman çözünürlüğü uyarıları görünür. Osiloskop aynı bağımsız ± gerilim kanallarını kullanır; terminal akımı gerilim kanalı gibi sunulmaz. Görsel animasyon/renklendirme 8B'de kalır.
