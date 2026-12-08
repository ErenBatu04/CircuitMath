# Komponent ve model kataloğu

## Phase 9 — güncel kapsam (2026-12-07)

Kullanıcı Phase 9 kaydetme, açma, dışa aktarma ve paylaşımı yetkilendirdi. Phase 8B (gerçek veriye dayalı akım animasyonu ve gerilim renklendirmesi) kullanıcı kararıyla ertelendi ve geliştirilmedi. Phase 1–8A davranışları, 80 hazır devre ve genel MNA/NR/BE/trapez yolu değiştirilmeden korunur. Phase 10, push ve yayın kapsam dışıdır.

Komponent modelleri değişmedi. Kayıt dosyası her komponentin `kind`, `modelId`, birimli parametreleri, konumu, dönüşü ve kararlı pin kimlikleriyle tam olarak geri yüklenmesini sağlar. Şema dışa aktarımı editördeki aynı SVG sembollerini kullanır; anahtar komponentinde açık/kapalı durumu ayrı çizilir.

## Phase 8A — güncel kapsam (2026-12-07)

Kullanıcı Phase 8'i ikiye ayırdı: 8A gelişmiş komponentler/modeller ve yeni hazır devreler; 8B gerçek veriye dayalı akım animasyonu/gerilim renklendirmesi. Yalnız 8A yetkilidir. Önceki fazlar ve 50 şablon korunur. Genel MNA/NR/BE/trapez yolu, kararlı çok terminal pinleri, terminal akımları/güç ve gerçek Matematik/Kod kökeni esastır. Desteklenmeyen fiziksel davranışlar açıkça belirtilir. 8B, push/yayın ve global/korunan ayar değişimleri kapsam dışıdır. Aşağıdaki eski aşama kapsamları tarihseldir. Güncel kabul ve eksikler PROGRESS.md içindedir.


## Phase 7 — güncel kapsam (2026-12-07)

Kullanıcı Phase 7 hazır devre kütüphanesini yetkilendirdi. Phase 1–6 korunur; Matematik/Kod/Osiloskop için kullanıcı manuel tarayıcı onayı vardır. Yeni şablonlar ortak CircuitDocument ve genel MNA/transient yolundadır; immutable orijinalden bütün kimlikleri yeniden üretilen düzenlenebilir kopya açılır. Hazır kanallar gerçek düğümlere bağlıdır, grafik hesaplanmadan gösterilmez. Teorik katalog notları gerçek dinamik çözümden ayrı etiketlenir. Phase 8, push/yayın ve yeni komponent modelleri kapsam dışıdır. Aşağıdaki eski aşama sınırları tarihseldir. Son kabul kanıtı PROGRESS.md içindedir.


Phase 6 açıklaması mevcut 14 modelin gerçek parametre/birimlerini ve sınırlamalarını gösterir. Direnç/C/L/kaynak/anahtar ile eğitim sonlu-Ron+g_off ve Shockley/zener modelleri anlatılır; üretim motoruna yeni fiziksel model eklenmedi. Sabit ideal 0.7 V düşüm, termal/junction/recovery etkileri kullanılıyormuş gibi gösterilmez. Kaynak kodu `models.ts`, `transient.ts`, `nonlinear.ts`, `waveforms.ts` gerçek içeriklerine bağlıdır.

Durum: Phase 4'te 14 katalog türü vardır. R/DC V/DC I/ground/switch için mevcut DC ve transient; C/L, AC V/I, silisyum/germanyum/Schottky/zener/LED için transient analizi desteklenir. simulationStatus dc veya transient'tir; ayrı DC girişinde dinamik/nonlinear türler açıkça transient seçilmesini ister. Phase 3 DC davranışları korunmuştur.

Yeni parametreler: C initialVoltage [V], L initialCurrent [A], kaynak waveform=0 sinüs/1 kare/2 üçgen, duty, amplitude/frequency/phase/offset. Diyot ailesi anode/cathode pinlerini korur; diodeModel=0 eğitim, 1 Shockley. Opsiyonel yeni alanlar eski şema v1 belgelerinde katalog varsayılanlarıyla tamamlanır; zorunlu fiziksel parametre eksikliği reddedilir.

Eğitim modeli ideal sabit düşüm anahtarı değildir: i=g_off·v+max((v−Vf)/Ron,0); zenerde ayrıca −max((−v−Vz)/Ron,0). Varsayılan Ron=1 Ω, açık kaçak iletkenliği g_off=1e−12 S görünür ve düzenlenebilirdir. Shockley i=g_off·v+Is·expm1(v/(nVt)); Vt=.02585 V. Is/n varsayılanları Si1e−12/1, Ge1e−6/1.3, Schottky1e−9/1.05, LED1e−20/2; bunlar eğitim parametreleridir, belirli bir ticari parçanın veri sayfası değildir. Vf varsayılanları .7/.3/.3/2 V'dur.

Zener Shockley ters kırılma terimi −Iz·(exp((−v−Vz)/(nVt))−exp(−Vz/(nVt))) kullanır; varsayılan Vz=5.1 V, Iz=1 mA. Bu tanımda −Vz civarında yaklaşık −Iz akımı vardır; eğitim modelinde kırılma eşiğinde ters eğim yeni başlar. Termal etkiler, junction/depolama kapasitansı ve reverse recovery modellenmez. Her gerçek kullanılan denklem izde vardır; gizli gmin veya üstel akım kırpması yoktur.

Phase 3 model kaydı src/engine/models.ts içindedir. Direnç R>0 sonlu SI değeriyle dört iletkenlik katkısı yapar. V kaynağı ek dal akımı ve gerilim kısıtı; I kaynağı a→b yönünde rhs katkısı üretir. Açık anahtar tam 0 A; kapalı anahtar yaklaşık direnç yerine tam 0 V kısıtı ve ek dal akımı kullanır. İdeal kısa devre döngüsünde akımlar belirlenemiyorsa singular tanısı verilir. Her elemanda v=Va−Vb, i yönü a→b ve p=vi pozitifi tüketimdir.

## Ortak sözleşme

Her tanım: kind/modelId/modelVersion, standart SVG sembolü, sabit yerel pinId listesi ve konumları, terminal yönü, düzenlenebilir birimli parametreler, sınırlar, desteklenen analizler ve model doğrulama durumu taşır. Döndürme pin kimliğini değiştirmez. Model, sembol ve instance verisi ayrıdır. Sürükleme/palet görünürlüğü model desteği anlamına gelmez.

| Durum | Kullanıcıya sunum |
| --- | --- |
| Planlandı | Henüz eklenemez veya açıkça planlandı |
| Sembol hazır, model eksik | Eğitim önizlemesi olabilir; simülasyon engellenir |
| Model deneysel | Sınırları görünür; doğrulanmış olarak sunulmaz |
| Doğrulandı | Yalnızca geçtiği analiz/model aralığında kullanılabilir |

## Aşamalı envanter

| Grup | Komponent | Pin/parametre ve model hedefi | Hedef faz |
| --- | --- | --- | --- |
| Pasif | Direnç | a,b; R [Ω] >0; doğrusal iletkenlik | 3 |
| Pasif | Potansiyometre | a,w,b; toplam Ω, konum; iki direnç, uç limitinin açık politikası | 8 |
| Pasif | Kondansatör | a,b; C [F] >0, IC [V]; BE/trapez | 4 |
| Pasif | Polarize kondansatör | +,−; C, IC, gerilim sınırı; aynı ideal C ve ters polarite uyarısı | 8 |
| Pasif | Bobin | a,b; L [H] >0, IC [A]; dal bilinmeyeni ve BE/trapez | 4 |
| Pasif | Transformatör | p1,p2,s1,s2; Lp,Ls,k ve nokta yönleri; karşılıklı endüktans modeli | 8 |
| Diyot | Silisyum | anode,cathode; ilk parça doğrusal model, sonra Shockley Is/n/Vt | 4 |
| Diyot | Germanyum | anode,cathode; doğrulanmış ayrı model parametreleri | 4 |
| Diyot | Zener | anode,cathode; ileri ve ters kırılma eğrisi, Vz [V], model sınırları | 4 |
| Diyot | Schottky | anode,cathode; parametreli doğrusal olmayan model | 4 |
| Diyot | LED | anode,cathode; I–V modeli; ışık akıma bağlı gösterim, sabit 0.7 V varsayılmaz | 4 |
| Transistör | NPN BJT | c,b,e; başlangıç Ebers-Moll adayı; parametreler/doğrulama açık | 8 |
| Transistör | PNP BJT | c,b,e; PNP işaretleriyle aynı model ailesi | 8 |
| Transistör | NMOS | d,g,s,b; ilk eğitim modeli aday, body bağlantısı açık | 8 |
| Transistör | PMOS | d,g,s,b; eşlenmiş polarite ve model doğrulaması | 8 |
| Kaynak | DC gerilim | +,−; V [V]; MNA kısıtı | 3 |
| Kaynak | DC akım | a,b; I [A], a→b; rhs katkısı | 3 |
| Kaynak | AC gerilim / sinüs | +,−; offset [V], peak amplitude [V], f [Hz], phase [rad], delay [s] | 4 |
| Kaynak | AC akım | a,b; offset/amplitude [A], f, phase, delay | 4 |
| Kaynak | Kare dalga | Kaynak türüne göre iki uç; amplitude/offset, duty, frekans, kenar zamanları | 4 |
| Kaynak | Üçgen dalga | Kaynak türüne göre iki uç; amplitude/offset, frekans, faz | 4 |
| Kaynak | Fonksiyon jeneratörü | Ortak kaynak waveform seçicisi; sinüs/kare/üçgen; rastgele çalıştırılabilir kod yok | 4, gelişimi 8 |
| Kaynak | Toprak | ref; ortak referans 0 V | 3 |
| Diğer | Anahtar | a,b; closed=0/1; DC açıkta i=0, kapalıda v=0 ve dal akımı; zaman olayları sonraki faz | 3 DC, dinamik sonraki faz |
| Diğer | Buton | a,b; basılı durumu, olay zamanı; anahtar modeli | 8 |
| Diğer | Röle | coil+/coil−, common/NO/NC; bobin ve eşikli kontak; histerezis kararı açık | 8 |
| Diğer | Lamba | a,b; ilk açıkça ideal dirençli lamba; termal model sonraki karar | 8 |
| Diğer | Op-amp | in+,in−,out,V+,V−; sonlu kazanç ve rail sınırı adayı | 8 |
| Ölçüm | Voltmetre | +,−; ideal sonsuz giriş direnci, net farkı | 5 |
| Ölçüm | Ampermetre | a,b; seri 0 V kaynak akım bilinmeyeni; topoloji etkisi açık | 5 |
| Ölçüm | Osiloskop probları | Dinamik her kanal için bağımsız +/−; pin/junction/kablo referansı, ideal yüklemeyen V+−V− | 5 |

AC kaynak zaman alanındaki uyarımdır; AC küçük işaret frekans analizi tamamlandı anlamına gelmez. Sinüs dalgası, AC gerilim ve fonksiyon jeneratörü ortak kaynak modelini paylaşabilir; farklı menü girdileri farklı çözücü yaratmaz. Tepe genliği/RMS karışıklığı formda önlenir.

## Model kabulü

Her model için pin/polarite testi, SI parametre sınırları, terminal akımları, desteklenen DC/transient davranışı, türev tutarlılığı (doğrusal olmayan modeller), analitik veya bağımsız referans ve hata senaryoları gerekir. Is/n/Vt, zener kırılması, transistor modeli ve op-amp sınırları doğrulanmadan sayısal varsayılan değerler akademik gerçek gibi verilmez. Ayrıntılı kabul [TESTING.md](TESTING.md) içindedir.


## Phase7 uygulama kaydı

50 şablon:13temel/10kırpıcı/4kenetleyici/6doğrultucu/11dinamik/6filtre. src/library/index.ts metadata ve immutable ortak belgeleri tutar; bütün kimlikler instantiateTemplate ile yeniden üretilir. App→openDocument ortak undo komutudur; önceki sonuç temizlenir, belgeye bağlı viewport ve scope başlangıç ayarı yenilenir. Shell altı desteklenen kategoriyi açar. CircuitLibrary arama,12kart sayfalama ve gerçek SVG önizleme kullanır; mevcut çalışma için iptal edilebilir uyarı vardır. Hazır bağımsız problar gerçek düğümlere bağlıdır; Time/div metadata ile, V/div kanal verisiyle gelir. Eğitim notları gerçek hesaplanan matematikten ayrıdır. Lineer örnekler trapez; diyotlu örnekler BE, kenetleyiciler .2s/25µs ile gerçek devre davranışını korur. Bağımsız referans testinde bulunan trapez ringing tolerans gevşetilmeden bu ayarla giderildi. Motor/model/sayısal kabul sınırları değiştirilmedi. Merkez uçlu trafo, BJT/MOSFET/opamp, ACsweep/Bode ve otomatik portanalizi eklenmedi. Tam katalog CIRCUITS.md, son kanıt PROGRESS.md.


## Phase 8A model envanteri

Katalog14'ten26türe çıktı; 12yeni türün tamamı ortak netlist/editör/prob/parametre sözleşmesinde. NPN/PNP reciprocal Ebers–Moll (kesim/ileri aktif/ters aktif/doyum), NMOS/PMOS üç uçlu uzun kanal Shichman–Hodges (kesim/triode/doyum/ters D-S), sonlu kazançlı beslemeli statik op-amp, ideal cebirsel dört uçlu trafo, iki dirençli pot, ideal polarize C, yüklemeyen voltmetre, seri ideal ampermetre, sabit R lamba, RL bobinli histerezisli SPST röle eklendi.

Yeni modeller DC+transient destekler; polarize C transient seçimindedir. Eski dinamik/diyot/AC kaynakların ayrı DC kısıtları korunur; gelişmiş ağlar ortak çalışma noktası yolunu kullanır. Bütün denklemler, parametre varsayılanları/aralıkları, akım işaretleri ve fiziksel eksikler [model sözleşmelerinde](docs/models-phase8a.md). Gerçek üretici SPICE eşdeğerliği, MOSbody/parazitik, op-amp bant/slew, manyetik çekirdek/k modeli ve mekanik röle etkileri iddia edilmez.
