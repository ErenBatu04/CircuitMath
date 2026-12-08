# Doğrulama stratejisi

## Phase 10 — final doğrulama ve yayın hazırlığı (2026-12-08)

Kapsam: yeni özellik yok; regresyon, kritik hata kontrolü, güvenlik ve GitHub Pages hazırlığı. Phase 8B isteğe bağlı olarak ertelenmiş durumdadır. Hiçbir sayısal tolerans veya fiziksel referans değiştirilmedi.

Otomatik kanıt:
- Başlangıç `npm test`: 26 dosya, 640/640 geçti (32.92 s).
- Son `npm test`: 27 dosya, 643/643 geçti (27.27 s). 3 yeni test `tests/label-layout.test.ts` (dikey etiket yerleşimi ve şema dışa aktarımı).
- `npm run typecheck` (`tsc --noEmit`): çıkış 0. `npm run build`: başarılı, uyarı yok; çıktı `/CircuitMath/` taban yoluyla üretildi.
- `npm audit` ve `npm audit --omit=dev`: 0 açık.

Gerçek tarayıcı (uygulama içi tarayıcı, production `dist/` çıktısı GitHub Pages proje sitesini taklit eden yerel statik sunucuyla `http://127.0.0.1:4174/CircuitMath/` altında):
- Bütün JS/CSS parçaları (lazy Matematik, Kod, kaynak, şema, rapor parçaları dahil) alt dizinden 200 ile yüklendi; harici istek veya backend yok.
- Hazır devre açma (RC şarj, ortak emitter, az sönümlü RLC), kaydedilmemiş değişiklik onayı, transient çözüm. RC: 1 kΩ/1 µF, t=10 ms sonunda Vc=0.99995 V; R=2 kΩ olarak düzenlenince Vc=0.9932621 V (analitik 1−e⁻⁵=0.993262). Ortak emitter: NR 10 iterasyon, Q1 ileri aktif, Ib=8.32 µA, Ic=832 µA, KCL terminal toplamı sıfır.
- Boş devre: DC kaynak + direnç + toprak eklendi, pinlere tıklayarak 3 kablo çizildi, CH1 ± probları tuvalden bağlandı, DC çözüm 5 V / 1 kΩ → 5 mA.
- Osiloskop çizimi, Ölçümler, Matematik (topoloji/denklemler) ve Kod (gerçek `src/engine/models.ts` kaynağı) panelleri.
- Kaydet (adlandırma), sayfa yenileme sonrası kayıt ve otomatik kayıt geri yükleme, koyu temanın korunması.
- Geçersiz içe aktarma: bozuk JSON ve yanlış biçim reddedildi, mevcut devre değişmedi. Dışa aktarılan JSON geri içe aktarıldı (4 komponent).
- Dışa aktarma: JSON (7.1 kB), şema SVG ve PNG, osiloskop CSV/SVG/PNG (SVG içinde gerçek iz yolu), CSV başlık ve ham örnekler. İndirme tıklaması JS ile yakalandı; dosyalar diske indirilmedi.
- Akademik rapor: başlık + 13 numaralı bölüm (kaynak kod bölümü varsayılan kapalı, toplam 15 bölüm seçeneği); RC karşılaştırmasında maksimum mutlak hata 7.66e−7 V.
- Konsol: uygulama kaynaklı hata yok. Görülen tek `ERR_FILE_NOT_FOUND`, test sırasında iptal edilmiş blob URL'sini okumaya çalışan doğrulama betiğinden geldi.

Kullanıcı tarafından doğrulanmadı (manuel kontrol gerekli): gerçek dosya indirme (diske kaydedilen dosyalar), tarayıcının yazdırma/PDF önizlemesi, yayınlanmış GitHub Pages adresi.

## Phase 9 — güncel kapsam (2026-12-07)

Kullanıcı Phase 9 kaydetme, açma, dışa aktarma ve paylaşımı yetkilendirdi. Phase 8B (gerçek veriye dayalı akım animasyonu ve gerilim renklendirmesi) kullanıcı kararıyla ertelendi ve geliştirilmedi. Phase 1–8A davranışları, 80 hazır devre ve genel MNA/NR/BE/trapez yolu değiştirilmeden korunur. Phase 10, push ve yayın kapsam dışıdır.

Phase 9 kabul kanıtı (2026-12-07):
- Yeni test dosyaları: `persistence-format` (21), `persistence-storage` (9), `export` (10), `report` (5), `persistence-ui` (7); toplam 52 yeni test. Kapsam: biçim alanları, sonuçların dosyaya yazılmaması, gidiş-dönüş eşitliği, bozuk JSON, yeni sürüm reddi, göç, nicelik sınırları, bilinmeyen alanların atılması, kota hatası, bozuk otomatik kayıt, liste/arama/yeniden adlandırma/çoğaltma/silme, kaydedilmemiş değişiklik onayı, başarısız içe aktarmada mevcut devrenin korunması, şema SVG'nin bütün komponentleri ve probları içermesi, CSV'nin ham örnek sayısı, DC/transient ayrımı, eski sonucun reddi, formül enjeksiyonu koruması, raporun gerçek açıklama verisinden bölümleri.
- `npm test`: 26 dosya, 640/640 geçti. `npm run typecheck`: çıkış 0. `npm run build`: başarılı, ana parça yaklaşık 453 kB, uyarı yok.
- Gerçek tarayıcı (yerel Vite, uygulama içi tarayıcı): RC şarj şablonu, otomatik kayıt durumu, sayfa yenilemede geri yükleme, Ctrl+S kaydetme, Ctrl+O kayıtlı devreler, JSON dışa aktarma ve geçerli/geçersiz içe aktarma, şema PNG, osiloskop PNG ve CSV üretimi, raporun 13 etkin bölümü, koyu tema. İndirme tıklaması tarayıcıda gerçek dosya indirmeden JS ile yakalandı; yazdırma iletişim kutusu otomatik açılmadı.

## Phase 8A — güncel kapsam (2026-12-07)

Kullanıcı Phase 8'i ikiye ayırdı: 8A gelişmiş komponentler/modeller ve yeni hazır devreler; 8B gerçek veriye dayalı akım animasyonu/gerilim renklendirmesi. Yalnız 8A yetkilidir. Önceki fazlar ve 50 şablon korunur. Genel MNA/NR/BE/trapez yolu, kararlı çok terminal pinleri, terminal akımları/güç ve gerçek Matematik/Kod kökeni esastır. Desteklenmeyen fiziksel davranışlar açıkça belirtilir. 8B, push/yayın ve global/korunan ayar değişimleri kapsam dışıdır. Aşağıdaki eski aşama kapsamları tarihseldir. Güncel kabul ve eksikler PROGRESS.md içindedir.


## Phase 7 — güncel kapsam (2026-12-07)

Kullanıcı Phase 7 hazır devre kütüphanesini yetkilendirdi. Phase 1–6 korunur; Matematik/Kod/Osiloskop için kullanıcı manuel tarayıcı onayı vardır. Yeni şablonlar ortak CircuitDocument ve genel MNA/transient yolundadır; immutable orijinalden bütün kimlikleri yeniden üretilen düzenlenebilir kopya açılır. Hazır kanallar gerçek düğümlere bağlıdır, grafik hesaplanmadan gösterilmez. Teorik katalog notları gerçek dinamik çözümden ayrı etiketlenir. Phase 8, push/yayın ve yeni komponent modelleri kapsam dışıdır. Aşağıdaki eski aşama sınırları tarihseldir. Son kabul kanıtı PROGRESS.md içindedir.


## Phase 6 gerçekleşen kabul

Başlangıç 235/235 geçti (21.24 s). Son koordinatör tam koşusu: 13 dosya, 270/270 geçti (18.11 s); atlanan veya başarısız test yok. Yeni 28 açıklama/analitik testi ve 7 akademik UI/kaynak testi vardır. Önceki iki ham-iz testi yalnız lazy bölümün açılmasına uyarlandı; sayısal beklentiler korundu.

- Gerçek genel motorda tek/seri/paralel/çok düğümlü DC, V+I kaynakları ve bölücü; ham matrislerle referans eşitliği ve damga replay; KCL ve KVL çevrelerinde işaretli incidence dengesi; gerçek bilinmeyen/satır birimleri.
- RC şarj/deşarj, RL, seri/paralel RLC aşırı/kritik/az sönüm ve IC; BE/trapez analitik örnek hatası karşılaştırması. Sayısal motor beklenen sonuç diye kullanılmaz; ayrı kapalı form referansları test edilir.
- ±kırpıcı/DC-bias/kenetleyici/doğrultucu; Si/Ge/Schottky/LED/zener ve Shockley/NR kayıtları. Gösterilen denklemler gerçek eğitim/Shockley parametreleriyle tutarlıdır. Unsupported analitik, başarısız/iptal/eski sonuç ve kaydedilmemiş matris açık reddedilir.
- Netlist/matris verisi, gerçek allowlist kaynaklarının dosya metnine eşitliği/parmak izi, kod kopyalama/satır sayfalama, MathML matris 16×16 DOM penceresi, sembolik/numerik ve fiziksel osiloskop imleci→inceleme zamanı callback'i.
- 20.001 zaman noktası/8trace hazırlığı ölçüldü; tekrar zaman seçimi analitik önbelleği kullanır. Performans değerleri CPU mikroölçümdür, fiziksel tarayıcı frame/heap ölçümü değildir.

İlk yeni test koşusunda beş harness/veri varsayımı başarısız oldu; it.each fixture dizisi ve aynı dosyaya ait farklı kaynak bölümleri için obje kimliği varsayımı düzeltildi. UI lazy geçişi sırasında iki eski selector açılır bölüm testine uyarlandı. Fiziksel toleranslar, timeout ve motor kabul kriterleri değiştirilmedi. Phase 5 kullanıcı manuel tarayıcı onayı ayrı kanıttır; Phase 6 browser pencere erişimi approval timeout nedeniyle doğrulanamadı.

Durum: Phase 5 başlangıç 189/189, son 11 dosyada 235/235 test geçti. Önceki DC/transient davranışları korunur; 33 scope-engine ve 13 scope-ui testi eklendi. Sabit prob testleri dinamik modelde aynı davranışı korur. Typecheck/build ve gerçek komut sonuçları PROGRESS.md'dedir. Fiziksel tarayıcı erişimi engellidir; jsdom başarısı görsel E2E yerine sunulmaz. docs/validate-project-skills.cjs yalnız talimat yapısını kontrol eder.

## Phase 5 gerçekleşen kabul

- tests/scope-engine.test.ts: gerçek genel motorda DC/sinüs/common-mode, prob ters işareti/aynı düğüm, bağımsız 4/8/32/128 kanal ve aynı zaman dizisi; kanal ömrü/UUID/monoton ad, ad-renk-stil-görünürlük, tüm kanalları silip yeniden ekleme ve eski v1 JSON migrasyonu. Kanal/prob işlemlerinde solver çağrılmama ve sonuç değişmezliği doğrulanır.
- İstenen devre aileleri scope üzerinden ölçülür: ±seri/±paralel/DC-bias kırpıcı, ±kenetleyici, yarım dalga/köprü/C-filtre doğrultucu, RC şarj/deşarj, RL/RLC çok kanal KVL. Statik diyot referanslarında sonlu Ron/g_off, dinamikte bağımsız üstel/sönümlü referans ve açık tolerans kullanılır.
- Zaman ağırlıklı mean/RMS, seçili pencere uçlarının interpolasyonu, düzensiz motor zamanları, min/max/Vpp/f/T, DC/ramp/yetersiz periyot/değişen tekrar frekans reddi, büyük sonlu gerilim RMS taşma koruması ve dar darbe tepe/çukur azaltması doğrulanır. Ölçüm azaltılmış diziden yapılmaz.
- tests/scope-ui.test.tsx: erişilebilir dinamik kanal yönetimi; geçici boş/negatif/bilimsel sayı girişi; bağımsız gerçek V/div/ofset SVG koordinatları, Time/div/zoom/pan/hover; iki fiziksel imleç Δt/ΔV/1/|Δt|; raw RMS/pencere ve gizli kanal ölçüm tablosu; auto-scale; panel/sekme/tema/kapalı kontrol davranışı.
- Gerçek SVG editöründe pin/kablo/junction ve klavye bağlantısı, topolojiyi değiştirmeyen prob atama, marker taşıma, komponent move/rotate/delete ve bağlantı kaldırma testlidir. Elektriksel edit eski sonucu reddeder; yerleşim/prob değişimi tek sonucu korur.
- Performans testi: gerçek motorun 20.001 örneğinde 4/8/32/128 kanal için hazırlık, full-data ölçüm ve azaltma süreleri ayrı raporlanır. Genel testte eşikler cihaz kapasitesi garantisi olarak kullanılmaz. Hedefli benchmark koşusundaki 32 filtered skip yalnız test seçicisidir; final full suite'te atlanan test yoktur.

## Phase 4 gerçekleşen kabul

- RC şarj/deşarj, RL step/serbest rejim, seri/paralel RLC bağımsız diferansiyel referanslarla karşılaştırılır. h/h2/h4 örnekleri BE≈2, trapez≈4 hata oranını doğrular. Newton toleransı ile zaman ayrıklaştırma hatası ayrı değerlendirilir: RCτ BE h10µs mutlak hedef .002 V, trapez2e−5 V; gözlenen hata .00183177116 V ve3.06569522e−6 V. RL trapez gözlenen hata3.06569522e−9 A. RLC testlerinde örneğe özel5e−5 V sınırı vardır.
- Kaynak sinüs faz/ofset, zaman akım kaynağı, kare olay sınırları ve üçgen eğimleri; tüm diyot ailelerinde eğitim/bağımsız scalar Shockley kökleri, zener forward/reverse knee, finite-difference Jacobian doğrulanır. Jacobian birimli eşik1e−12 S+1e−6|g|; fiziksel/model farkı zaman hatasıyla karıştırılmaz.
- ±seri/±paralel ve DC bias kırpıcılar, ±kenetleyici, yarım dalga/köprü ve C filtreli doğrultucu gerçek topolojiyle çözülür. Statik PWL referansları Ron/g_off ile tutarlıdır; kenetleyici yerleşme/ripple'ı örneğe özel toleransla karşılaştırılır. İdeal0.7 V düşüm tüm fiziksel diyotlara gerçek diye uygulanmaz.
- Başarılı örneklerde bağımsız KCL ve güç dengesi; BE/trapez constitutive ilişkileri, E·Δx/h+Gx−s DAE artığı ve LC enerji davranışı kontrol edilir. Trapez LC enerjiyi korur, BE sayısal sönüm üretir. Bu sonucun arbitrary transient devrede bütün güçleri sıfır saymakla karışmaması gerekir.
- IC/ideal kaynak çelişkisi, raw zorunlu parametre eksikliği, invalid step/sample/trace limitleri, NR iterasyon sınırı ve geç başarısız adım, abort accepted-prefix ve gerçek failed trace doğrulanır. Saklanmayan adımlar sampled olarak açık; stamp replay gerçek A/b ve doğrusal vektörle tutarlıdır. Sönümlü iterate ile linearSolution farklı olabilir.
- Regresyonlar:100 V reversePWL/Shockley gereksiz global voltage limiter olmadan yakınsar; .1 s/10µs nominal ızgarası tam10001 örnek üretir. UI gerçek RC çizimi → ayar/userIC → Start → sonuç/iz → değişiklikte invalidation ve Durdur akışını test eder; scope boş kalır.
- npm.cmd test artık yerel maxWorkers=2 ile çalışır. Test süre sınırları değişmedi. Başlangıç/ara başarısızlıklar ve son kabul komutları PROGRESS.md'de ayrıdır.

## Phase 3 gerçekleşen kabul

- 10 istenen devre ailesi aynı simulateDC → compileNetlist → solveDC yolunu kullanır. Bağımsız referans karşılaştırması absV=1e−8 V, absI=1e−10 A, rel=1e−7. Her başarılı fixture'ın düğüm KCL'si, kaynak V kısıtı, R/I/anahtar denklemi ve güç dengesi tam duyarlıklı veriden ayrıca hesaplanır.
- Motor Ax−b toleransı satır birimine göre abs+rel·(|b|+Σ|Aij·xj|); komponent terminal KCL kabulü absI+rel·Σ|I|. Motor güç kabulü 1e−10 W+rel·Σ|P|; bağımsız test güç kontrolü daha sıkı 1e−12 W+rel·Σ|P|. Uygulama toleransı test geçirtmek için gevşetilmedi.
- Damga katkılarından A/b yeniden kurulur; gerçek unknown/x ve component/node sonuç eşlemesi, kaynak yönü ve SI parametreler test edilir. Sıfır ön pivot, 1e−9–1e15 Ω ölçeği ve snapshot değişmezliği doğrulanır.
- Eksik ground, kopuk pin, floating R adası/current-source-only/open-switch yolu, çelişkili kaynak/halkalar, eşit paralel kaynak singular durumu, geçerli kısa bağlantı, unsupported kind/model/sürüm, R≤0, NaN/±Infinity, fractional switch ve türetilmiş iletkenlik/güç taşması test edilir.
- Bağımsız Mathematics incelemesi büyük ortak gerilimlerde matris cancellation kusuru buldu; terminal akımlarından ayrı KCL kabulü eklendi. 1e12/1e15 V ortak mod örnekleri matris artığı küçük olsa bile kcl-balance-error ile reddedilir. Bozuk kablo derleme hatasında documentId/simulationRevision korunması regresyonu vardır.
- jsdom UI testi: Start → gerçek 10 mA/±0.1 W, 2 mA akım kaynağıyla 2 V, ham iz, elektriksel edit sonrası ölçüm/iz kaldırma, geometri değişiminde sonucu koruma, yeniden çözme ve boş osiloskop. Gerçek tarayıcı E2E/görsel testi erişim zaman aşımı nedeniyle doğrulanmadı.

## Kurallar

Referanslar motordan bağımsız analitik hesap veya kaynağı belirtilmiş veri olmalıdır. Üretim motoru beklenen değerleri üretip kendisini doğrulayamaz. Her rapor: giriş/model sürümü, analiz yöntemi/adım/IC, beklenen ve gerçek değer, fiziksel tolerans, geçti/kaldı/çalıştırılmadı içerir.

Sayısal karşılaştırma: |sonuç−referans| ≤ absTol + relTol·|referans|. Küçük iyi koşullu DC testleri için başlangıç hedefi absTolV=1e−8 V, absTolI=1e−10 A, relTol=1e−7. Bunlar test hedefidir; NR varsayılanı veya her probleme tek tolerans değildir. KCL satırları A, gerilim kısıtları V birimiyle ölçeklenir. Testi geçirmek için tolerans sessizce değiştirilmez. Güç/enerji toleransı devrenin ölçeğiyle testte açık belirlenir.

## Kabul matrisi

| Alan | Bağımsız referans / senaryo | Kabul |
| --- | --- | --- |
| Kimlik/topoloji | Aynı devrenin taşınmış/döndürülmüş yerleşimi | Aynı elektriksel netlist/hash; pinId korunur |
| Junction | Bağlantısız çizgi kesişmesi, sonra açık junction | Yalnız ikinci işlem netleri birleştirir; undo geri ayırır |
| Kopyalama | İç/dış bağlantılı çoklu seçim | Yeni kimlik; iç bağlantılar korunur; dış bağlantı kendiliğinden kurulmaz |
| DC temel | 10 V + 1 kΩ | R akımı +10 mA, kaynak akımı −10 mA; referans ve KCL/KVL/güç tutarlı |
| DC ağ | Seri/paralel, 10 V ve iki 1 kΩ bölücü; köprü | Bölücü orta nokta 5 V; analitik ağ ve simetri; ortak motor yolu |
| Kaynaklar | Akım kaynağı polaritesi, referans dışı iki düğümlü V kaynağı | MNA kısıtı/rhs işaretleri ve dal akımları doğru |
| Topoloji hatası | Ground yok, floating alt ağ, kopuk pin | Anlaşılır kimlikli tanı; geçerli sonuç yok |
| İdeal kaynak | Paralel 5 V/10 V; ayrıca paralel eşit 5 V | İlkinde çelişki; ikincide belirlenemeyen dal akımı/tekillik gizlenmez |
| Parametre | R≤0, C/L≤0, NaN/Infinity, yanlış birim, bilinmeyen model | Model/alan hatası; bozuk matris oluşturulmaz |
| RC | R=1 kΩ, C=1 µF, 0→1 V basamak, vC(0)=0 | vC(t)=1−exp(−t/1 ms); t=τ'da yaklaşık 0.63212056 V; seçilen h ile hata raporu |
| RL | R=1 kΩ, L=1 H, 0→1 V basamak, iL(0)=0 | iL(t)=1 mA·(1−exp(−t/1 ms)); IC ve son değer doğru |
| RLC | Ayrık köklü sönümlü seri/paralel örnek | Bağımsız diferansiyel çözüm, sönüm/frekans ve enerji dengesi |
| Yöntem mertebesi | Düzgün RC/RL çözümünde h,h/2,h/4 | Asimptotik bölgede BE hata oranı yaklaşık 2, trapez yaklaşık 4; süreksizlik çevresi ayrı |
| IC ve adım | Kullanıcı IC, çelişen ideal koşul, reddedilmiş NR adımı | Başlangıç politikası açık; çelişki reddi; geçmiş yalnız kabulde ilerler |
| Süreksizlik | Kare dalga/anahtar olayı | Adım olay sınırına oturur; örnek zamanı doğru; trapez ringing saklanmaz |
| Diyot/NR | İleri/ters çalışma, bağımsız scalar kök; sonlu fark türevi | Model akımı ve Jacobian tutarlı; hem artık hem düzeltme kabulü; iterasyon sınırı hata |
| Problar | Va=5 V,Vb=2 V; ters uç; aynı net; dinamik kanal | +3 V, −3 V, 0 V; herhangi bir kanal değişimi diğerini etkilemez |
| Boş/geçersiz prob | Tek uç eksik, uç silinmesi, bütün kanallar boş | İlgili kanal boş/tanılı; örnek grafik veya eski canlı sonuç yok |
| Ölçüm | DC ve tam periyot 2 V tepe sinüs | DC RMS=|V|; sinüs RMS=√2 V, Vpp=4 V; ham veri/toleranslı integral |
| Düzensiz zaman | Farklı adım aralıklı bilinen örnek dizisi | RMS zaman ağırlıklı; basit örnek ortalaması kullanılmaz |
| f/T | Bilinen periyodik sinüs; DC; tek basamak; kısa pencere | Sinüste yeterli periyotla doğru f/T; diğerlerinde tanımsız; algoritma ve eşik kayıtlı |
| İz doğruluğu | Seçili DC ve transient/NR adımı | Damgalardan A/b veya J/F yeniden kurulur; aynı x ile ölçekli artık tutar |
| Kod kökeni | SourceId, model/method ve build sürümü | Gösterilen metin gerçekten kullanılan engine kaynağıyla eşleşir |
| Şablon | Aç, değer değiştir, ekle/sil, tekrar çöz | Orijinal değişmez; yeni sonuç genel motor yolu; hardcoded şablon sonucu yok |
| Animasyon | Akım ters çevirme, sıfır akım, ideal tel döngüsü | Doğru yön/duraklama; belirsiz tel akımı canlandırılmaz |
| Yaşam döngüsü | Çalışırken elektriksel edit, gecikmiş worker, pause/step/stop | Eski cevap reddi; tek adım bir kabul adımı; iptal veri üretmez |
| Kalıcılık | JSON round-trip, migration, büyük/hatalı dosya | Kimlik/birim/topoloji korunur; hata atomik; orijinal veri kaybolmaz |

RLC'de depolanan enerji varken anlık toplam gücü hatalı biçimde sıfıra zorlama: kaynak gücü, direnç kaybı ve depolama enerjisinin değişimi birlikte karşılaştırılır. Çıkış örneklerini seyrelterek ölçüm testini geçirme; ölçümler ham çözüm verisinden yapılır.

## Araç ve kapsam

Vitest: saf derleyici/model/solver/ölçüm ve komut testleri. UI etkileşim testleri davranışa odaklanır. Playwright: uçtan uca kablo/prob/şablon/kayıt ve Pages alt yolu gerektiğinde. Uygulama kurulunca komut adları package.json ile belirlenir; bu görevde varsayımsal komut çalıştı denmez.

Performans başlangıç senaryoları (henüz ölçülmedi): 200 komponent/400 kablo editör etkileşimi; yaklaşık 100 bilinmeyenli DC; 2×100.000 örnek grafik. Ölçüm makinesi/tarayıcı, p50/p95 süre, ana thread bloklanması, bellek ve iz modu raporlanır. İlk etkileşim hedefi p95 <100 ms, uzun işler sırasında kontrol yanıtı <100 ms; bunlar kapasite garantisi değildir. Phase 2/4/5 ölçümüyle bütçeler karara bağlanır. Sınırsız devre/örnek vaat edilmez.

Phase 10: temiz kurulum/typecheck/build, ilgili testler, açık/koyu tema, klavye odak/kontrast, import sınırları, backend gerektirmeyen kullanım; Pages alt yolunda worker, KaTeX fontları ve gerçek kaynak metni erişimi. Yerel build kanıtı uzaktan yayın yapıldığı anlamına gelmez.

## Phase 0 gerçek doğrulama kaydı

Sonuçlar ve komutlar [PROGRESS.md](PROGRESS.md) içinde tutulur. Belge kontrolü: dokuz dosyanın varlığı/UTF-8 okunabilirliği, yerel Markdown bağlantıları, gereksinim haritası, kapsam dışı dosyaların hash karşılaştırması, yeni paket/Git/uygulama olmaması. Salt okunur uzman incelemesi sayısal tasarım risklerini değerlendirir; çalışan solver testi yerine geçmez.


## Phase7 uygulama kaydı

50 şablon:13temel/10kırpıcı/4kenetleyici/6doğrultucu/11dinamik/6filtre. src/library/index.ts metadata ve immutable ortak belgeleri tutar; bütün kimlikler instantiateTemplate ile yeniden üretilir. App→openDocument ortak undo komutudur; önceki sonuç temizlenir, belgeye bağlı viewport ve scope başlangıç ayarı yenilenir. Shell altı desteklenen kategoriyi açar. CircuitLibrary arama,12kart sayfalama ve gerçek SVG önizleme kullanır; mevcut çalışma için iptal edilebilir uyarı vardır. Hazır bağımsız problar gerçek düğümlere bağlıdır; Time/div metadata ile, V/div kanal verisiyle gelir. Eğitim notları gerçek hesaplanan matematikten ayrıdır. Lineer örnekler trapez; diyotlu örnekler BE, kenetleyiciler .2s/25µs ile gerçek devre davranışını korur. Bağımsız referans testinde bulunan trapez ringing tolerans gevşetilmeden bu ayarla giderildi. Motor/model/sayısal kabul sınırları değiştirilmedi. Merkez uçlu trafo, BJT/MOSFET/opamp, ACsweep/Bode ve otomatik portanalizi eklenmedi. Tam katalog CIRCUITS.md, son kanıt PROGRESS.md.


## Phase 8A kabul kapsamı

advanced-components:26→stablepin/form/sembol, dört dönüş, ayrıterminalneti, copy/yeniUUID/JSON, parametre aralıkları. advanced-models: reciprocalBJT, MOSpolarite/bölge/reverseD-S, sonlufarkJacobian, opampcommonmode/railtürevleri. advanced-engine: ortakDC/transient KCL/güç, finiteparams, NRbaşarı/başarısızlık, floating/ref/short, polarizeC RC/uyarı, trafooran/power, röleBE/trapez/histerezis/state/IC/kararsızDC. advanced-explanation: gerçekkaynak, nonlinearFvslinearsolve, bütünpinKCL/güç/OP, relayG(qref)farkı/enerji.

advanced-library:30yenişablonun herdefault ve1%parametreedit çözümü, clone/immutable/parse/scope/gerçekMath/terminalKCL/power; bağımsızBJTüstel/MOSkazanç/opampgain-phase/trafooran-doğrultma/potyüklübölücü/metre/röleRL referansları. Önceki50şablon tests/library-engine.test.ts içinde PHASE7_TEMPLATES üzerinden aynı135kabulü korur; testler yeni şablon varsayımından ayrılmıştır. Appintegration5pin→simülasyon→Matematik→gerçekadvancedkaynak→scope/dinamikkanal akışını test eder. Lazyimport beklemesi deterministik act+vi.dynamicImportSettled kullanır; timeout/keyfîtolerans genişletilmez. Finaltamtest/typecheck/build ve gerçekperformans PROGRESS.md'dedir.
