# Teknik karar günlüğü

## D21 — Phase 10 GitHub Pages yayın hazırlığı / kabul edildi (yayın onay bekliyor) / 2026-12-08

- Hedef proje sitesi `https://erenbatu04.github.io/CircuitMath/`. Vite `base` yalnız build ve preview için `/CircuitMath/`; geliştirme sunucusu `/` kalır. Uygulamada router yok (tek sayfa, `#`), bu yüzden 404 yönlendirme dosyası gerekmez. Bütün SVG semboller, şablonlar ve `?raw` kaynaklar paketlenir; `public/` klasörü yok.
- Dağıtım GitHub Actions ile (`actions/upload-pages-artifact` + `actions/deploy-pages`), testler ve typecheck dağıtımdan önce koşar. Depo ayarında Pages kaynağı "GitHub Actions" seçilmelidir.
- Dikey etiket çakışması için yalnız metin yerleşimi değişti: bütün pinleri dikey eksende olan komponentlerde etiket/değer sembolün sağına yazılır. Pin kimlikleri, geometri, netlist ve motor etkilenmez.
- Lisans: kullanıcı onayıyla MIT (2026-12-08). Çalışma zamanı paketindeki üçüncü taraf bağımlılıklar (React, React DOM, Scheduler) da MIT lisanslıdır.

## D20 — Phase 9 yerel kalıcılık ve dosya tabanlı paylaşım / kabul edildi / 2026-12-07

- Kayıt yeri tarayıcı localStorage'dır; sunucu veya hesap yoktur. Gerekçe: statik GitHub Pages hedefi ve gizlilik.
- Dosya biçimi CircuitDocument'ı değiştirmeden saran `circuitmath-circuit` v1 zarfıdır; sürüm göçü `MIGRATIONS` dizisiyle yapılır, daha yeni sürüm reddedilir.
- Simülasyon sonuçları dosyaya yazılmaz; açılan devre yeniden hesaplanır. Böylece dosya küçük kalır ve eski sonuç yanlış devreyle eşleşmez.
- URL ile paylaşım yapılmadı: devre verisi URL'de üçüncü taraflara (geçmiş, kayıtlar, sohbet önizlemeleri) sızar ve büyük devrelerde URL uzunluğu sınırı aşılır. Paylaşım .circuitmath.json dosyasıyla yapılır. Bu karar, D11 ve açık kararlardaki "boyut sınırlı URL paylaşımı" tasarım önerisinin yerini alır.
- Otomatik kayıt adlandırılmış kayıtlardan ayrı tek bir anahtardır ve şablonları değiştirmez.
- Rapor yazdırma için tarayıcının "PDF olarak kaydet" özelliği kullanılır; PDF kütüphanesi eklenmedi.
- Şema dışa aktarımı `react-dom/server` yerine `createRoot` + `flushSync` ile önceden önbelleğe alınan semboller kullanır; ana paket büyümez.

## D19b — Phase 8B ertelendi / 2026-12-07

Kullanıcı kararıyla gerçek veriye dayalı akım animasyonu ve gerilim renklendirmesi (8B) Phase 9'dan önce yapılmadı. Bu özellik ayrı yetkiyle ele alınacaktır.

## Phase 8A — güncel kapsam (2026-12-07)

Kullanıcı Phase 8'i ikiye ayırdı: 8A gelişmiş komponentler/modeller ve yeni hazır devreler; 8B gerçek veriye dayalı akım animasyonu/gerilim renklendirmesi. Yalnız 8A yetkilidir. Önceki fazlar ve 50 şablon korunur. Genel MNA/NR/BE/trapez yolu, kararlı çok terminal pinleri, terminal akımları/güç ve gerçek Matematik/Kod kökeni esastır. Desteklenmeyen fiziksel davranışlar açıkça belirtilir. 8B, push/yayın ve global/korunan ayar değişimleri kapsam dışıdır. Aşağıdaki eski aşama kapsamları tarihseldir. Güncel kabul ve eksikler PROGRESS.md içindedir.


## Phase 7 — güncel kapsam (2026-12-07)

Kullanıcı Phase 7 hazır devre kütüphanesini yetkilendirdi. Phase 1–6 korunur; Matematik/Kod/Osiloskop için kullanıcı manuel tarayıcı onayı vardır. Yeni şablonlar ortak CircuitDocument ve genel MNA/transient yolundadır; immutable orijinalden bütün kimlikleri yeniden üretilen düzenlenebilir kopya açılır. Hazır kanallar gerçek düğümlere bağlıdır, grafik hesaplanmadan gösterilmez. Teorik katalog notları gerçek dinamik çözümden ayrı etiketlenir. Phase 8, push/yayın ve yeni komponent modelleri kapsam dışıdır. Aşağıdaki eski aşama sınırları tarihseldir. Son kabul kanıtı PROGRESS.md içindedir.


## D17 — Phase 6 gerçek matematik/kaynak açıklaması / 2026-12-06

- Kullanıcı Phase 6'yı yetkilendirdi; Phase 7/push/yayın kapsam dışı. Kullanıcının Phase 5 temel prob/osiloskop manuel tarayıcı doğrulaması ayrıca kaydedilir; otomatik E2E kanıtı sayılmaz.
- `src/explanation/model.ts` salt okunur açıklama adaptörüdür: gerçek netlist, kabul edilmiş result/trace ve aynı elektriksel kimlik. Matris/vektör yeniden çözülmez, ham kayda referanstır. KCL terminal akım yönlerinden; bağımsız KVL çevreleri spanning forest + chord ile üretilir. KVL'nin düğüm farklarından sıfır çıkması fiziksel modelin bağımsız doğrulaması sayılmaz.
- Genel devrede bağlı DAE `E x′+G x+f(x)=s(t)` sunulur; E/G/s(t0) motor izinden alınır. Doğrusal olmayan terimler gerçek diyot modelleridir. Her devreye RC/RL skaler denklemi uygulanmaz. Sayısal RHS geçmişi gerçek companion damgalarından okunur; saklanmamış NR vektörleri, ilk tahmin ve ara eliminasyon matrisleri uydurulmaz.
- Analitik çözüm ayrı referanstır; şablon adına değil doğrulanmış seri çevrim/paralel iki-düğüm topolojisine bağlıdır. Tek kaynaklı direnç ağları/bölücüler, DC kaynaklı veya kaynaksız RC/RL ve seri/paralel RLC; gerçek IC ve bütün sönüm durumları desteklenir. Genel çok kaynaklı/nonlinear ağlar ve dinamik sinüzoidal geçici rejim kapalı formu desteklenmiyor olarak belirtilir. Dirençli ağda sinüzoidal kaynak cebirsel olarak karşılaştırılabilir. Analitik referans üretim motorunu değiştirmez.
- Kapalı formun bütün ham örneklerde mutlak ve sıfır yakınında korunan bağıl hatası hesaplanır. Zaman ayrıklaştırma hatası, lineer çözüm artığı ve model hatası ayrı anlatılır. Yeni h ile karşılaştırma kullanıcı simülasyonudur; açıklama paneli ikinci çözüm çalıştırmaz.
- Kod kaynakları açık allowlist ile Vite `?raw` importlarından gelir. Gerçek dosya/fonksiyon adı ve içerik parmak izi gösterilir; parmak izi kriptografik güvenlik iddiası değildir. Config/dotfile/env/glob kaynakları arayüze eklenmez. Satır numarası, güvenli React metin tabanlı lexical renklendirme, kopyalama ve 100 satırlı sayfalama seçildi.
- KaTeX bağımlılığı yerine native MathML kullanılır; matrisler 16×16 pencerelerle, analitik tablo 20 örnekle gösterilir. Tam boyut ve görünmeyen aralıklar açık kalır. LaTeX kopyalama desteklenen gösterim için yapılır; genel CAS/simgesel sadeleştirme motoru yoktur.
- Matematik/Kod lazy yüklenir. Denklemler kaynak manifestine, kod paneli Matematiğe döner. Osiloskop A/B imleci fiziksel zamanı Matematik incelemesine aktarır; ayrıntılı trace saklanmamışsa matris üretilemez. Mevcut motor/iz bellek sınırları değiştirilmedi.
- Korunan rol/Skill/Git izinleri aşılmaz, global ayar değiştirilmez. Nihai test/performans/belge ve tarayıcı sınırları PROGRESS.md'dedir.

## D16 — Phase 5 dinamik diferansiyel osiloskop / kabul edildi / 2026-12-06

- Güncel kullanıcı talimatı eski sabit CH1/CH2 sınırlamasını kaldırır. channels[]/nextChannelOrdinal, kalıcı UUID ve monoton isim sırası seçildi. Varsayılan iki, sabit kanal üst sınırı yoktur. Silme diğer kanal ad/renk/kimlik/probunu değiştirmez. İlk sekiz ayrık renk, sonraki kanallarda altın açıdan renk ve tekrarlanan çizgi stilleri kullanılır; kullanıcı değiştirebilir.
- Problar ideal yüklemeyen pin/junction/wire referanslarıdır. Kabul edilmiş sonucun trace.nodeMapping eşlemesi elektriksel kimlik için tek kaynaktır. Kabloya bağlamak topolojiyi bölmez; taşıma/dönüş bağları ve geçerli sonucu korur. Sonuç documentId/electricalKey uyuşmalı ve success olmalıdır. Başarısız/iptal veriler scope'ta çizilmez; mevcut kabul-örneği tablosu kısmi durumunu açık tutar.
- Ölçüm adaptörü iki orijinal düğüm dizisinin farkını okur, zaman/kanal dizisi kopyalamaz ve motoru çağırmaz. DC sabit gösterim aralığı fiziksel süre değildir. Ham örnekler arasında doğrusal interpolasyon seçildi. Ortalama/RMS zaman ağırlıklı ve pencere uçlarında aynı interpolasyona bağlıdır; kare integral normalizasyonu büyük sonlu gerilimlerde taşmayı önler.
- Frekans: en az üç yükselen orta-seviye geçişi, %5 histerezis, periyotlar arasında %3, genlikler arasında %10 tutarlılık ve periyot başına en az 12 örnek aralığı. Koşul sağlanmazsa f/T null'dır. Bu konservatif kestirim her dalga için frekans garantisi değildir; örnekleme öncesi aliasing yalnız örneklerden dışlanamaz.
- Grafik için yeni npm bağımlılığı yerine SVG seçildi. Bucket ilk/son/min/max gösterimi dar darbeleri ve tepeyi korur. Ortak yaklaşık 12.000 bucket bütçesi kanal sayısıyla paylaşılır; çok yüksek sayıda kanal için kanal başına en az dört bucket, üst kanal sınırı koymaz. Ham ölçüm azaltılmaz. Görünmeyen kanal çizilmez; ölçüm tablosu açılırsa gizli kanallar da hesaplanır.
- UI çizim/ölçümleri kanallar arasında yaklaşık 8 ms bütçeli timer parçalarında yürütür; eski işler iptal/kimlik kontrolüyle reddedilir. Tek kanal taraması atomiktir; bu bir hard gerçek zaman/sonsuz kapasite garantisi değildir. Hover yalnız ham dizide ikili arama/interpolasyon yapar. Sekme/panel kapanınca işler durur; view state korunur. Otomatik ölçek tek history transaction'dır.
- Motor duraklat/tek-adım desteklemez; kontroller kapalı kaldı. Trigger/FFT/coupling, ayrı voltmetre/ampermetre, worker ve Phase 6 kapsamı eklenmedi. Test/benchmark ve gerçek tarayıcı erişim sınırı PROGRESS.md'dedir.
- `.codex/agents/oscilloscope.toml` yazımı koruma nedeniyle reddedildi. Güncel yerel rol `agent-setup/agents/oscilloscope.toml`, dinamik talimat kaynakları ve AGENTS.md yönlendirmesi güncellendi. Global yapılandırma veya güvenlik değişikliği yapılmaz. Git index.lock yazılamadığı için yerel commit ve proje Skill değişikliklerinin Git kaydı engellidir; hazırlanan dosyalar korunur, push yapılmaz.

## D15 — Phase 4 transient, IC ve diyot ailesi / kabul edildi / 2026-12-06

- Kullanıcı Phase 4 kapsamında germanyum/Schottky/zener/LED ve tüm kırpıcı/kenetleyici/doğrultucu testlerini açıkça öne aldı. Phase 5 arayüzü başlatılmaz. Mevcut111 test başlangıçta doğrulandı; toplam189 test ve build kabulüyle önceki davranışlar korundu. Git hâlâ commitsizdir; push/yayın/global/güvenlik değişikliği yapılmaz.
- DC/transient ortak assembly, statik DC_MODELS damgaları ve solveLinear kullanır. C/L ek dal bilinmeyeni üzerinden genel DAE, BE/trapez ve gerçek türev geçmişiyle çözülür. Ayrı devreye özel motor yoktur. Yeni modeller mevcut DC girişinde açıkça transient seçilmesini ister; transient başlangıcında genel nonlinear çalışma noktası çözülür.
- O06 kapandı: varsayılan operating-point, isteğe bağlı kullanıcı C gerilimi/L akımı. t0 tutarlı algebraik çözümü iC0/vL0 üretir; çelişkili veya redundan/singular ideal IC açık hata verir. Kabul edilmemiş adım state'i ilerletmez. Kare kenarı/üçgen köşesinde sol limit entegrasyonu + C/L state korunarak sağ algebraik restart; tam sayı nominal ızgara + gerçek h kullanılır. Sabit adım kullanıcı seçimine bağlı; adaptif hata denetimi yoktur.
- O05 kapandı: beş diyot ailesinde eğitim finiteRon+g_off ve Shockley seçenekleri. Parametreler COMPONENTS.md'de; termal/junction/charge/recovery etkileri yoktur, üretici modeli değildir. g_off=1e−12 S ve Ron=1 Ω görünür; gizli gmin veya üstel akım clipping yok. Zener reverse-exponential knee için Iz ve Vz açık parametredir.
- NR residual+update+terminal KCL/güç kabulü, absV1e−8 V/absI1e−10 A/rel1e−7, max80 varsayılan/1–200 ayarlanabilir. .2 V limiter yalnız Shockley üstel büyüme yönlerinde; PWL ve ordinary reverse bias residual backtracking ile çözülür. Bağımsız incelemenin önerisiyle yüksek ters gerilimde gereksiz500iter sınırı kaldırıldı; ters100V iki modelde2/3iter ile doğrulandı. Yakınsamama gerçek failure trace üretir.
- O07 bu fazın küçük devre kapsamı için sınırlı:128 bilinmeyen/20001 örnek/2M seri ve iz hücresi,0–32 ayrıntılı adım,son16 NR kaydı. Varsayılan8 trace noktası/100 adım örnekleme; kaydedilmeyen ayrıntı uydurulmaz. Gerçek doğrusal solve vektörü ile sönümlü iterate ayrıdır. UI için ortak generator üzerinde cooperative async/AbortController seçildi; yaklaşık8ms event-loop bütçesi tek ağır solve süresi için hard garanti değildir. Worker ve büyük ağ benchmark'ı ileri değerlendirmedir.
- Kaynaklar sinüs/kare/üçgen V/I, editable phase/amplitude/frequency/offset/duty. UI analiz ayarı belge revision'ını ve undo/redo'yu etkiler; eski/iptal edilmiş iş sonuçları karışmaz. Zaman serileri saklanır ve son örnek gösterilir; osiloskop/problar Phase 5'tir.
- Dokuz eşzamanlı jsdom worker UI testlerinde kaynak çekişmesi/timeouts yarattı. Yalnız proje vite.config.ts maxWorkers=2 sınırı seçildi; test timeout'u veya fiziksel tolerans gevşetilmedi. Yeni model/katalog yetenek beklentileri gerekçeli güncellendi; eski111 test silinmedi.

## D14 — Phase 3 genel DC MNA / kabul edildi / 2026-12-06

- Güncel kullanıcı yetkisi Phase 3'tür; Phase 4 ve push/yayın kapsam dışıdır. Phase 1–2 korunur. Önceki Git commit'i yoktur; salt okunur Git kontrolü bu durumu doğruladı. Global/sandbox ayarı değiştirilmez.
- D05'in ilk LU tercihiyle aynı eliminasyon ailesinden satır/sütun dengeleme ve kısmi satır pivotlu Gauss seçildi: basit denetlenebilir gerçek A/b/x ve pivot kaydı; ters matris alınmaz. Ölçeklenmiş pivot eşiği 64·eps·max(1,n); 512 bilinmeyen limiti açık tanı verir. Genel koşul sayısı/ileri hata veya büyük devre performans garantisi yoktur. O04 küçük eğitim DC kapsamı için kapandı; büyük ağ ölçümü sonraki karardır.
- Modüler DCModel doğrulama, dal tahsisi, stamp, denklem ve terminal akımını birleştirir; sourceId/modelVersion izde saklanır. R, bağımsız V/I ve ideal switch modelleri ortak motordadır. Ground 0 V referansıdır. C/L/diyot/AC bu fazda dönüştürülmez, unsupported hata üretir.
- Anahtar açıkta i=0; kapalıda exact0V kısıtı ve a→b dal akımıdır. Küçük/büyük yaklaşık dirençler kullanılmaz. Eşit paralel kaynaklar veya redundan ideal kısa döngülerde belirlenemeyen dal akımları singular; çelişen gerilim kısıtları ayrı hata. Meşru kısa bağlantı başarıyla çözülebilir.
- Orijinal matris artık sınırı absI=1e−10 A, absV=1e−8 V, rel=1e−7; satır ölçeği |b|+Σ|Aij·xj|. Mathematics bağımsız incelemesi 1e12/1e15 V ortak modda cancellation nedeniyle bu testin tek başına yetmediğini gösterdi. Raporlanan terminal akımlarından ayrıca absI+rel·Σ|I| KCL kabulü eklendi; kusurlu çözüm ölçüm olarak yayınlanmaz. Güç kabulü 1e−10 W+rel·Σ|P|, her ara sayı için finite kontrolü vardır.
- Compiler simulationReady katalog/topoloji ön kontrolüdür; sayısal başarı yalnız engine success sonucudur. current-source kataloğa current SI parametresi ve kararlı a/b pinleriyle eklendi; şema v1 bozulmadı.
- DC senkron tek çözüm; App documentId+electricalKey ile sonuç/iz ömrünü kontrol eder. Geometri elektriksel değişiklik sayılmaz. Ham Matematik izi yalnız gerçek kabul edilen çözümden; ayrıntılı eğitim ve gerçek kaynak kodu paneli Phase 6'da. Problar/transient olmadığından scope boş kalır. Worker/IC/nonlinear yöntemler başlatılmadı.
- Simulation Engine, Mathematics ve Testing talimatları genel alt ajanlara açık yollarla aktarıldı; otomatik özel rol keşfi iddia edilmedi. .agents/skills bulunmadığından agent-setup/project-skills açık yolları kullanıldı. Limit sonrası yalnız bekleyen bağımsız inceleme/test kapanışı yeniden görevlendirildi; tamamlanan motor işi tekrarlanmadı.

## D13 — Phase 1–2 uygulama kararları / kabul edildi / 2026-12-06

- O01 kapandı: kullanıcı npm.cmd ile paketleri kurdu; lockfile gerçek sürümleri sabitliyor (React 19.3.1, Vite 7.3.8, Tailwind 4.3.5, Vitest 4.1.12, TS 5.9.3). Typecheck/test/build geçti. Kullanıcının bildirdiği allowScripts uyarısına rağmen derleme çalıştı; betik izni/güvenlik ayarı değiştirilmedi. Audit 0 bilgisi kullanıcı beyanıdır; ağ üzerinden ayrı audit yapılmadı.
- O02 Phase 2 temeli kapandı: şema v1, kararlı pin/junction uçları; parametreler SI sayıdır, boyut/gösterim birimleri sürümlü katalogdan gelir. Geometriden bağımsız simulationRevision tam kanonik JSON anahtarıdır; kısa hash kullanılmadığı için hash çakışması varsayımı yoktur. JSON parser sürüm, kimlik, pin, model ve değerleri çalışma zamanında doğrular; dosya metni sınırı 2 milyon karakterdir. Gelecek sürüm migrasyonları ayrı fazdır.
- O03 temel SVG tercihi korundu: etkileşim, topoloji ve zoom/pan entegrasyon testleri geçti. Geometri endpoint referanslarının yerine geçmez. Görsel tarayıcı/performance kontrolü tamamlanamadı; büyük ağ/cihaz kapasitesi onayı verilmedi.
- Tarihçe en fazla 100 önceki snapshot tutar; undo/redo revision'ı monoton artırır. Kopyalama yeni instance/pin referansları üretir; dış komponent bağlantısı kopyaya taşınmaz. Wire branch oluşturarak junction açma ve sonrasında pin bağlantısı iki geri alınabilir işlemdir.
- Netlist yalnız topoloji derleyicisidir: pin netleri, ground referansı, SI parametreleri ve tanılar. simulationReady daima false; MNA/damgalama/matris motoru yoktur. Floating/ideal-kaynak sayısal tanıları Phase 3+ kapsamıdır.
- Veri düğmesi devre JSON'u/netlistini salt okunur gösterir; alt Kod sekmesi gerçek motor kaynağı henüz bulunmadığını açıklar. Şablonlar, kayıt, problar ve grafikleri hazırmış gibi gösterilmez.
- Yerel commit kullanıcıca yetkilidir. Yazar bilgisi yalnız commit komutuna uygulanır; global ayar/push yok. `.git/index.lock` yazma izni engeli nedeniyle staging başarısız; commit üretilmiş sayılmaz. Güvenlik kısıtı aşılmadı.

## D12 — Phase 1–2 uygulama yetkisi ve başlangıç altyapısı / 2026-12-06

Yeniden bağlantı sonrası aynı kurulum tekrar denendi; ENOTFOUND sürdü. Bu nedenle yeni paket aralıkları değiştirilmedi, ortamın ağ/güvenlik ayarlarına müdahale edilmedi. O01 açık kaldı; Phase 2, Phase 1 doğrulama kapısını bekliyor. Bağımlılık eksikliğiyle biten typecheck/test/build denemeleri PROGRESS.md'de kayıtlıdır.

Yeni kullanıcı talimatı Phase 1 ve ardından Phase 2'yi, yerel paket kurulumu ve Git başlatmayı yetkilendiriyor. Phase 1'in gerçek typecheck/test/build kabulünden önce Phase 2 başlamaz. Phase 3, uzak push/yayın kapsam dışıdır. Eski Phase 0 yetki sınırları tarihsel kayıttır.

Node 24.23.0, npm 11.21.3, Git 2.56.1 ve RTK 1.3.0 bulundu. React 19, Vite 7, plugin-react 5, Tailwind 4, Vitest 4 ve TypeScript 5.9 uyumlu ana sürüm aralıkları başlangıç olarak seçildi; kesin çözüm lockfile ve test/build ile doğrulanacak. Bu seçim güncel en son sürüm iddiası değildir. Tailwind resmî Vite eklentisi ve CSS import yaklaşımı kullanılır. Şimdilik grafik/KaTeX/engine paketi eklenmez; o paneller açık boş durum gösterir.

Paket sunucusu erişimi `ENOTFOUND registry.npmjs.org` ile başarısız; bu oturumun npm önbelleğinde gerekli paketler bulunamadı. Güvenlik/global ayar değiştirilmedi. Kullanıcıdan kendi terminalinde projede `npm install` çalıştırması istendi. Kurulum ve doğrulama tamamlanana kadar O01 kapanmış sayılmaz. Resmî kurulum kaynakları: https://vite.dev/guide/ , https://tailwindcss.com/docs/installation/using-vite , https://vitest.dev/guide/ .

Tarih: 2026-12-06. Kabul edildi: bu görev için mimari varsayılan; uygulanmış/benchmark edilmiş anlamına gelmez. Önerildi: belirtilen kabul kapısında doğrulanmadan kalıcı teknoloji veya fiziksel model taahhüdü değildir.

## D01 — Tek gerçek veri ve çözüm yolu / kabul edildi

Problem: editör, şablon ve eğitim panellerinin farklı devreler/sonuçlar göstermesi. Karar: sürümlü CircuitDocument → derleyici → genel netlist → MNA → aynı sonuç/iz. Alternatif olan şablona özel hesap ve panel içinde ikinci çözücü reddedildi. Etki: bütün katmanlar elektriksel revision ve kimlik eşlemesi taşır. Değiştirme koşulu: ancak aynı akademik tutarlılığı koruyan yeni sözleşme ve testlerle. Kanıt: kullanıcı şartnamesi §§5–9; sayısal mimari incelemesi.

## D02 — TypeScript motoru ve web kabuğu / kabul edildi

React + TypeScript + Vite, Tailwind CSS, KaTeX, Vitest; gerektiğinde Playwright. Kullanıcının altyapı tercihi korunur. React bileşen etkileşimini, TypeScript sınırların denetlenmesini, Vite statik derlemeyi, Tailwind ortak tasarım token'larını sağlar. Motor bağımsız TS modülüdür; ilk aşamada çok paketli monorepo zorunlu değildir. Harici backend/AI/ücretli servis alternatifi kapsam dışıdır. Kesin sürümler ve Node uyumluluğu Phase 1'de resmî belgelerden yeniden kontrol edilerek lockfile'a sabitlenir; bu görevde paket yoktur.

## D03 — Özel SVG editörü / mimari tercih, prototip doğrulaması bekliyor

React Flow özel node ve kimlikli handle destekler [S1]; temel sürükleme/seçim/zoom işlerini azaltabilir. Elektriksel pinlerin yönsüz bağlantısı, serbest ortogonal kablolama, segmentten dallanma ve junction topolojisi yine uygulama sözleşmesi gerektirir. Bu bir React Flow yetersizliği iddiası değildir; CircuitMath için mühendislik değerlendirmesidir.

Karar: özel SVG görünümü ve açık elektriksel bağlantı grafiği. Gerekçe: sembol/pin koordinatları ve kablo/junction etkileşimi tek kontrol altında kalır. Alternatif React Flow, Phase 2'de özel SVG prototipi temel kabulü karşılamazsa yeniden değerlendirilir. Risk: seçim, hit-test, klavye ve undo yükü bize aittir. Kapı: döndürülmüş pin, kablo dalı, kesişme, pan/zoom ve undo topolojiyi doğru korumalıdır. Henüz iki prototipin performans karşılaştırması yapılmadı.

## D04 — Osiloskop grafik adaptörü / önerildi

Tarihsel ilk aday uPlot, alternatif Plotly.js idi. Phase 5 D16 ile harici grafik bağımlılığı eklenmeden özel SVG ve ham-veriden bağımsız ölçüm adaptörü seçildi. Dinamik kanalların V/div/ofset/çizgi ve fiziksel imleç eşlemesi kontrol altında kalır; min/max azaltması ve ortak çizim bütçesi ile 20.001 ham örnekte çok kanal işlem benchmark'ı raporlanır. Başlangıçtaki 2×100.000 grafik hedefi motorun mevcut 20.001 örnek sınırının üzerindedir ve bu fazda gerçek motor senaryosu diye sunulmaz. Tarayıcı frame/heap ölçümü yoktur; DOM maliyeti kabul edilemez olursa aynı ölçüm API'sinde Canvas adaptörü yeniden değerlendirilir.

## D05 — Yoğun LU ve sayısal yöntemler / kabul edildi

İlk küçük eğitim ağlarında kısmi pivotlu yoğun LU; açık ters matris yok. DC MNA, doğrusal olmayan F/J ve NR; transient'te önce BE ardından trapez. Alternatif seyrek/WASM çözücü ölçüm olmadan eklenmez. Etki: bellek yaklaşık O(n²), yoğun çözüm yaklaşık O(n³); büyük ağ desteği vaat edilmez. Phase 3 tolerans/ölçek profili, Phase 4 adım ve IC politikası sayısal testle kilitlenir. Değiştirme: benchmark veya koşulluluk testleri bunu gerektirirse aynı motor sözleşmesi içinde yeni solver.

## D06 — Worker sınırı / sözleşme kabul edildi, etkinleştirme ölçüme bağlı

UI'dan bağımsız, seri hale getirilebilir jobId/revision mesajları; eski cevap reddi ve iptal. Vite worker derleme desteği sunar [S3]. Phase 3 küçük DC ana iş parçacığında doğrulanabilir; Phase 4 uzun transient sırasında yanıt verme hedefi için worker beklenir. Alternatif erken worker zorunluluğu hata ayıklamayı gereksiz büyütebilir. Kesin tampon/bellek politikası ölçümle belirlenir; SharedArrayBuffer veya özel sunucu başlıklarına bağımlılık kurulmaz.

## D07 — Gerçek iz ve kaynak eşlemesi / kabul edildi

Tam iz bütçeli, özet iz sürekli; kaydedilmeyen adım açıklanmaz. Kaynak metni aynı build'deki gerçek engine dosyalarından paketlenir. KaTeX trust kapalı, hata metni güvenli metin olarak gösterilir; güvenlik seçenekleri resmî belgede açıklanır [S4]. Alternatif genel örnek kodlar üretim kodu olarak sunulmaz. Kapı Phase 6: gösterilen matrisi izden yeniden kurma ve kaynak/build eşlemesi. Analitik çözümler sınırlı ve doğrulanmış referanslar olarak kalır.

## D08 — Pin/junction referanslı bağımsız ölçüm / kabul edildi

Problar geçici node sırasına değil kararlı terminal referansına bağlanır; her derlemede çözülür. V+−V−, ideal yüklemeyen ölçüm; boş prob boş grafik. Alternatif ortak siyah toprak kullanıcı şartnamesine aykırıdır. Tel halkalarında belirlenemeyen akım için animasyon yok; keyfî akım bölüşümü alternatifi reddedildi. Kapı Phase 5/8: bağımsız kanal, silinen uç, ters polarite ve belirsiz tel testleri.

## D09 — Şablon yetenek kapısı / kabul edildi

Phase 7 kütüphanesi yalnızca doğrulanmış modellere bağlı kayıtları açar. Zener/BJT/MOSFET/op-amp ve trafo şablonları Phase 8'e bağlıdır. Tam listeyi Phase 7'de çalışıyor göstermek alternatifi reddedildi. Katalog kaydı ile çalıştırılabilir şablon ayrıdır. Model doğrulandığında kabul testleriyle açılır.

## D10 — Faz ve bağımlılık sırası / kabul edildi

Kullanıcının Phase 0–10 numaraları korunur. Phase 1 kabuk, Phase 2 veri/pin/topoloji ve temel editör, Phase 3 genel DC. AGENTS.md içindeki önceki motor önceliği, Phase 2'nin ortak sözleşme/temel editörle sınırlanması ve motor bağımlı davranışların Phase 3 sonrasına bırakılmasıyla uzlaştırılır. Bu yeni kullanıcı şartnamesi görev kapsamı için belirleyicidir. Phase 1–2 sonuç üretmez. Paylaşılan tip/paket/model dosyaları seri değiştirilir. Her uzmanlığı her fazda çağırma alternatifi gereksiz bağlam/çakışma nedeniyle reddedildi.

## D11 — Statik yayın ve kalıcılık / hedef kabul edildi, ayrıntı açık

GitHub Pages statik hedef, Vite base ayarı proje alt yoluna uygun olmalıdır [S5]. İlk arayüz tek çalışma ekranı; rota eklenirse hash routing adayıdır. Devre JSON'u birincil taşınabilir biçim, yerel kayıt adaptörü ve backend gerektirmeyen boyut sınırlı URL paylaşımı Phase 9 tasarımıdır. Bulut veritabanı zorunluluğu yoktur. Phase 10 Pages build kontrolü yayın onayı değildir. Repo oluşturma bu görevde yetkili değildir; push/yayın her zaman açık onay ister.

## Açık kararlar ve kapatma kapıları

| Kimlik | Belirsizlik / risk | Öneri ve kapanış ölçütü | En geç |
| --- | --- | --- | --- |
| O01 | Kesin paket/Node sürümleri, lisanslar | Resmî uyumluluk kontrolü; yerel typecheck/build; lockfile | Phase 1 |
| O02 | Şema, simulationRevision/hash, migration sınırı | Kimlik/pin/topoloji fixture'ları ve eski sonuç testleri | Phase 2 |
| O03 | SVG kablo routing, hit-test, erişilebilirlik yükü | Dar etkileşim prototipi; D03 kabulü | Phase 2 |
| O04 | Ölçekleme/pivot eşiği, toleranslar | D14 ile küçük DC kapsamında kapandı: satır/sütun ölçekleme, birimli matris ve bağımsız terminal KCL/güç artığı; büyük ağ kapasitesi ayrı kalır | Phase 3 |
| O05 | Diyot/Shockley | D15 ile kapandı; açık eğitim/Shockley parametreleri, beş aile, Jacobian/NR ve zener doğrulandı | Phase 4 |
| O06 | IC ve olay zamanları | D15 ile kapandı; operating-point/user IC, algebraik başlangıç, event restart ve kabul geçmişi; yüksek indeksli singular topoloji açık hata | Phase 4 |
| O07 | Worker/ham örnek/iz bellek bütçesi | Ölçülen cihaz/tarayıcıyla süre ve bellek raporu; açık limit | Phase 4–6 |
| O08 | Grafik adayı ve frekans ölçüm algoritması | D16 ile dinamik kanal kapsamında kapandı: SVG/azaltma, zaman ağırlıklı RMS, konservatif periyodiklik ve CPU benchmark; gerçek tarayıcı frame/heap profili açık sınır | Phase 5 |
| O09 | Genel analitik açıklama kapsamı | Yalnız desteklenen aileler; iz doğruluğu ve yoksa açık mesaj | Phase 6 |
| O10 | Zener, transistor, op-amp, röle/trafo modelleri | Model kaynağı, sınırlar, bağımsız referans testleri | Phase 8 |
| O11 | Yerel DB, paylaşım sıkıştırması/URL sınırı | JSON schema migration ve round-trip; fazla boyutta dosya yolu | Phase 9 |
| O12 | Mobil düzenleme, büyük devre kapasitesi, AC sweep/FFT | Ölçüm ve ayrı kapsam kararı; mevcut fazlar bunları vaat etmez | İlgili genişletme öncesi |

Karar sahibi ana koordinatördür; sayısal kararlar ilgili uzman değerlendirmesiyle kapatılır. Başarısız kapı kararın gerekçesini yeniden açar, toleransları sessizce gevşetmez.

## Başlıca riskler

Genel motor doğruluğu ve koşulluluk (O04–06), SVG etkileşim kapsamı (O03), tam iz belleği (O07), gelişmiş model sayısı (O10), fazlar arası destek iddiası (D09) ve ham ölçümün görsel azaltmayla karışması (D04) yüksek önceliklidir. Kontrolü: küçük analitik referanslardan ilerleme, yetenek kapıları ve açık sonuç kökeni. Bu görev uygulanmış motor veya performans kanıtı üretmez.

## Resmî teknik kaynaklar

2026-12-06 tarihinde incelendi. Bunlar API/yetenek dayanağıdır; CircuitMath benchmark sonucu değildir.

- S1 [React Flow handles](https://reactflow.dev/learn/customization/handles)
- S2 [uPlot resmî proje sayfası](https://leeoniya.github.io/uPlot/)
- S3 [Vite worker desteği](https://vite.dev/guide/features#web-workers)
- S4 [KaTeX güvenlik seçenekleri](https://katex.org/docs/security)
- S5 [Vite statik dağıtım](https://vite.dev/guide/static-deploy)


## Phase7 uygulama kaydı

50 şablon:13temel/10kırpıcı/4kenetleyici/6doğrultucu/11dinamik/6filtre. src/library/index.ts metadata ve immutable ortak belgeleri tutar; bütün kimlikler instantiateTemplate ile yeniden üretilir. App→openDocument ortak undo komutudur; önceki sonuç temizlenir, belgeye bağlı viewport ve scope başlangıç ayarı yenilenir. Shell altı desteklenen kategoriyi açar. CircuitLibrary arama,12kart sayfalama ve gerçek SVG önizleme kullanır; mevcut çalışma için iptal edilebilir uyarı vardır. Hazır bağımsız problar gerçek düğümlere bağlıdır; Time/div metadata ile, V/div kanal verisiyle gelir. Eğitim notları gerçek hesaplanan matematikten ayrıdır. Lineer örnekler trapez; diyotlu örnekler BE, kenetleyiciler .2s/25µs ile gerçek devre davranışını korur. Bağımsız referans testinde bulunan trapez ringing tolerans gevşetilmeden bu ayarla giderildi. Motor/model/sayısal kabul sınırları değiştirilmedi. Merkez uçlu trafo, BJT/MOSFET/opamp, ACsweep/Bode ve otomatik portanalizi eklenmedi. Tam katalog CIRCUITS.md, son kanıt PROGRESS.md.


## D19 — Phase 8A modeller ve 8B ayrımı / 2026-12-07

Kullanıcı yalnız8A yetkisi verdi; eski tekPhase8 planı 8A modeller/devreler ve8B görselleştirme olarak ayrıldı. İkiuç current()/power varsayımı yerine bütün terminallerin akımları/Jacobianı ve ΣVI kabulü seçildi. Ayrı şablon motoru yoktur. ÜstelBJT/modeltaşma gerçek hata; gizli gmin/akımkırpma/toleransgenişletme yoktur. Kaynak/direnç/jonksiyon/iletimdeMOS ilk tahminleri yalnız NR başlangıcını değiştirir. Denenen genel meritdeğişimi eskiShockley regresyonu yaratınca geri alındı; fiziksel finalkabul korundu.

Ebers–Moll karşılıklılığı ve PMOS/NMOS ters D/S analitik türevleri bağımsız testlidir. Op-amp orta ray hedefi, Rin/Rout ve sınıfB besleme akımları ortakpotansiyel ötelemesine invariant ve güç tutarlıdır; ideal sanal kısa motor varsayımı değildir. Statik pozitifgeri besleme birden çok kök taşıdığı için güvenilir Schmitt şablonu eklenmedi. Gerekçe dinamik kararlılık/histerezis kanıtının yokluğudur; sonraki fiziksel içdinamik modeliyle yeniden değerlendirilebilir.

Trafo ideal cebirsel oran modelidir; karşılıklı endüktans/çekirdek yoktur, DC fizikselmanyetik davraniş diye sunulmaz. Orta uç devresi ikiidealtrafo eşdeğeridir. Röle seriRL, finitecontact ve accepted-grid histerezisle uygulanır; olaylokalizasyonu yerine gerçek h çözünürlüğü açıkça kabul edildi. KontakNR'de sabittir; IC/enerji korunur. Mekanikgecikme/sıçrama/ark kapsam dışıdır. Detay [model sözleşmesinde](docs/models-phase8a.md).

Yerel yeni bağımlılık/global/izin değişikliği yok. .git korunan yazımı aşılmaz; push/yayın yapılmaz. Browsergörsel doğrulama ayrı raporlanır, jsdom yerine sunulmaz.
