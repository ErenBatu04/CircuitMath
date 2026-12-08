# Teknik mimari

## Phase 9 — güncel kapsam (2026-12-07)

Kullanıcı Phase 9 kaydetme, açma, dışa aktarma ve paylaşımı yetkilendirdi. Phase 8B (gerçek veriye dayalı akım animasyonu ve gerilim renklendirmesi) kullanıcı kararıyla ertelendi ve geliştirilmedi. Phase 1–8A davranışları, 80 hazır devre ve genel MNA/NR/BE/trapez yolu değiştirilmeden korunur. Phase 10, push ve yayın kapsam dışıdır.

Yeni katmanlar (motor dosyalarına dokunulmadı):
- `src/persistence/format.ts`: dosya zarfı `{format:'circuitmath-circuit', formatVersion:1, application, circuit:{id,name,createdAt,updatedAt}, document, view}`. `document` mevcut CircuitDocument (schemaVersion 1) sözleşmesidir: komponentler, parametreler, konum, dönüş, pinler, kablolar, junction'lar, analiz ayarları, başlangıç koşulları ve osiloskop kanalları (ad, renk, ± prob, V/div, ofset). `view` Time/div ile editör görünümünü (x, y, zoom) taşır. Simülasyon sonucu dosyaya yazılmaz.
- `parseCircuitFile`: boyut sınırı (5 MB), JSON ayrıştırma, biçim/sürüm kontrolü (daha yeni sürüm reddedilir), `MIGRATIONS` zinciri (sürüm 0: çıplak eski CircuitDocument sarılır), meta ve nicelik sınırları (`LIMITS`), mevcut `parseDocument` doğrulaması ve bilinen alan beyaz listesiyle `normalizeDocument`. Hata `CircuitFileError` olarak Türkçe mesajla döner; JSON hiçbir zaman eval/Function ile çalıştırılmaz.
- `src/persistence/storage.ts`: `CircuitRepository` ve anahtarlar `circuitmath.v1.saved.index`, `circuitmath.v1.saved.<id>`, `circuitmath.v1.workspace`. Kota ve erişim hataları `StorageError` ile kullanıcıya gösterilir, yutulmaz. Bozuk otomatik kayıt açılışta hata olarak bildirilir.
- `src/state/usePersistence.ts`: açılış geri yüklemesi (`bootWorkspace`), kaydedilmemiş değişiklik tespiti (`contentKey`, revizyon hariç içerik), 900 ms debounce otomatik kayıt ve `pagehide` anında boşaltma.
- `src/export/schematic.ts`: editörle aynı `ComponentSymbol` çizimlerinden bağımsız SVG; sınırlar bütün devreyi kapsar; beyaz/şeffaf arka plan ve isteğe bağlı prob etiketleri; PNG için tuval üzerinde 2× ölçek.
- `src/export/scope.ts`: CSV ham örnekleri kullanır (`reduceSignal` yalnız ekran içindir), DC ve transient ayrı biçimdedir, eski (stale), iptal edilmiş, başarısız veya analiz türü uyuşmayan sonuç reddedilir. Hücre başındaki = + - @ karakterleri formül enjeksiyonuna karşı korunur.
- `src/report/AcademicReport.tsx`: 15 bölümlü A4 rapor; veriyi `buildExplanation`, `createSignals`/`measure` ve gerçek `?raw` kaynaklarından alır. Sonuç geçersizse sayısal bölümler yerine eksiklik notu gösterir. Rapor ayrı (lazy) parçada yüklenir.

## Phase 8A — güncel kapsam (2026-12-07)

Kullanıcı Phase 8'i ikiye ayırdı: 8A gelişmiş komponentler/modeller ve yeni hazır devreler; 8B gerçek veriye dayalı akım animasyonu/gerilim renklendirmesi. Yalnız 8A yetkilidir. Önceki fazlar ve 50 şablon korunur. Genel MNA/NR/BE/trapez yolu, kararlı çok terminal pinleri, terminal akımları/güç ve gerçek Matematik/Kod kökeni esastır. Desteklenmeyen fiziksel davranışlar açıkça belirtilir. 8B, push/yayın ve global/korunan ayar değişimleri kapsam dışıdır. Aşağıdaki eski aşama kapsamları tarihseldir. Güncel kabul ve eksikler PROGRESS.md içindedir.


## Phase 7 — güncel kapsam (2026-12-07)

Kullanıcı Phase 7 hazır devre kütüphanesini yetkilendirdi. Phase 1–6 korunur; Matematik/Kod/Osiloskop için kullanıcı manuel tarayıcı onayı vardır. Yeni şablonlar ortak CircuitDocument ve genel MNA/transient yolundadır; immutable orijinalden bütün kimlikleri yeniden üretilen düzenlenebilir kopya açılır. Hazır kanallar gerçek düğümlere bağlıdır, grafik hesaplanmadan gösterilmez. Teorik katalog notları gerçek dinamik çözümden ayrı etiketlenir. Phase 8, push/yayın ve yeni komponent modelleri kapsam dışıdır. Aşağıdaki eski aşama sınırları tarihseldir. Son kabul kanıtı PROGRESS.md içindedir.


## Phase 6 açıklama ve kaynak katmanı

`explanation/types.ts` UI'dan bağımsız ortak açıklama sözleşmesidir. `model.ts` compileNetlist ve gerçek result/trace ile topoloji, komponent denklemleri, KCL/KVL, matris/DAE, kayıtlı adım ve kontrol açıklamalarını türetir; solver çağırmaz. `analytic.ts` dar topoloji kanıtıyla ayrı kapalı form referans sağlar. `sources.ts` yalnız açık allowlist'teki gerçek modülleri aynı build'den metin olarak yükler. Büyük ham veriler kopyalanmaz; matrisler gerçek trace referanslarıdır. Açıklama/analitik çıktı boyutu ham örnek sayısıyla sınırlıdır.

App seçili fiziksel zaman ve kaynak bölümünü tutar. Shell sekme yönlendirmesi Matematik↔Kod ve osiloskop imleci→Matematik bağını sağlar. Matematik ve Kod React.lazy/Suspense ile talep üzerine yüklenir. Görünüm penceresi/sayfalama kaynak veriyi değiştirmez. Başarısız/eski sonuçlarda kabul edilmiş çözüm görünümü üretilmez.

Durum: Phase 1–4 genel DC/transient motoru korunur. Phase 5 dinamik osiloskop/problar ve ölçüm adaptörü uygulanmıştır. Worker, ayrıntılı eğitim/kod panelleri ve kalıcılık sonraki kapsamdadır. Aşağıdaki Phase 3/4 uygulama notları kendi fazlarının tarihsel sınırlarını anlatır. Kararlar: [DECISIONS.md](DECISIONS.md).

## Phase 5 ölçüm sözleşmesi

- CircuitDocument.channels: ScopeChannel[] ve nextChannelOrdinal; kalıcı UUID, monoton CH sırası, ad/renk/görünürlük/çizgi stili, V/div ve gerilim ofseti. Silme diğer kanalları yeniden numaralandırmaz. Eski v1 probes.ch1/ch2 belgeleri parseDocument içinde iki kanala açıkça dönüştürülür; yeni JSON yalnız dinamik liste içerir.
- ProbeTarget kararlı pin/junction veya wireId referansıdır. Ölçümde kabul edilmiş sonucun trace.nodeMapping terminal→node kimlik eşlemesine çözülür. Geçici n1/n2 adları kalıcı bağlantı olarak saklanmaz. Kabloya prob bağlamak topolojiyi bölmez. Silinen pin/junction/kablo ilgili ucu null yapar; taşıma/dönüş bağlantıyı korur.
- src/instruments/scope.ts createSignals tek sonuç üzerinde iki ham düğüm dizisinin fark görünümünü üretir. Simülasyon/derleme çağırmaz ve kanal başına zaman/gerilim dizisi kopyalamaz. WeakMap sonuç indeksleri sonuçla birlikte serbest bırakılır. documentId/electricalKey ve success zorunludur; başarısız/iptal/geçersiz sonuç grafiğe alınmaz. Kısmi sonuç yalnız mevcut sonuç tablosunda açık durumuyla gösterilir.
- sampleAt ham örneklerde doğrusal interpolasyon yapar, aralık dışında değer üretmez. Ortalama tam doğrusal segment integrali; RMS aynı segmentin karesinin integrali (a²+ab+b²)Δt/3 üzerinden zaman ağırlıklıdır. Ölçüm penceresi ve sınır interpolasyonu açıkça gösterilir. Grafik için bucket ilk/son/min/max azaltması ölçümlere kaynak olamaz.
- DC sabit çizgi olarak sunulur; çizim koordinatı gerçek transient süre değildir. Transient gerçek times[] kullanır. Her kanalın y=(V−offset)/Vdiv bölme koordinatı ayrı ve etiketlidir; ortak bir volt ekseni izlenimi verilmez. Ortak Time/div yalnız görünümü değiştirir. İmleçler fiziksel zaman saklar, zoom/pan sonrası aynı örneği ölçer.
- Başlat mevcut tek genel çözümü çalıştırır, Durdur gerçek cooperative iptaldir. Duraklat/tek-adım motor tarafından desteklenmediği için kapalı kalır. Kanal/prob/renk/geometri değişiklikleri electricalKey dışında, elektriksel parametre/topoloji/analiz ayarı içinde kalır.

## Phase 4 yürütülebilir genişletme

- DC ve transient src/engine/assembly.ts matris/damga kaydedicisini, DC_MODELS statik katkılarını ve aynı solveLinear pivotlu çözümünü paylaşır. Genel topoloji dışında özel devre çözümü yoktur. src/engine/transient.ts C/L companion, nonlinear Jacobian, başlangıç ve kabul yaşam döngüsünü ekler.
- transient-types.ts TransientSettings, TransientResult ve gerçek iz sözleşmesidir. simulateTransient(document, overrides?) ve simulateTransientAsync(document, overrides?, {signal,onProgress}) aynı generator yolunu kullanır. Document analizi transient ise ayarlar belgeden alınır; API overrides sonucu settings alanında görünür. simulationRevision belge snapshot'ını tanımlar; overrides kullanan dış çağrılar kimliği settings ile birlikte değerlendirmelidir.
- Genel DAE E·dx/dt+G·x+f(x)=s(t), gerçek bilinmeyen sırası ve düğüm eşlemesinden oluşturulur. Her C/L ek dal akımı bilinmeyenidir. C satırı C·d(Va−Vb)/dt−iC=0 [A]; L satırı Va−Vb−L·diL/dt=0 [V]. E/G, nonlinear komponent denklemleri, kaynak başlangıç vektörü ve waveform denklemleri izde vardır.
- BE ve trapez gerçek h ile uygulanır. C için BE i=C/h(v−vprev), trapez i=2C/h(v−vprev)−iprev. L için BE v=L/h(i−iprev), trapez v=2L/h(i−iprev)−vprev. User IC anında C gerilimi ve L akımı algebraik kısıt olarak çözülür; iC(0)/vL(0) ayrıca tutarlı çıkarılır. Varsayılan operating-point C açık/L kısa başlangıcıdır. Çelişkili/redundan ideal IC veya yüksek indeksli singular topoloji açık başlangıç hatasıdır.
- waveforms.ts sinüs/kare/üçgen V/I ve DC kaynakları SI zamanda değerlendirir. Faz radyan; sinüs ve üçgen sıfırdan yükselir, kare sağdan süreklidir. Kare duty varsayılan .5; üçgen köşeleri ve kare kenarları adımı böler. Nominal tStart+k·h tam sayı ızgarası yuvarlamadan oluşan sahte son adımı önler. Olayda sol limite integrasyon ve C/L state'i değişmeden sağ tarafa algebraik restart yapılır; eventRestart ayrı gerçek izdir.
- nonlinear.ts eğitim ve Shockley modellerinin gerçek i(v) ve di/dv'sini verir. NR aynı genel MNA ile doğrusallaştırır; final fiziksel F artığı ve birimli Δx koşulu birlikte, ayrıca terminal KCL/güç kabul edilir. Üstel akım sessiz kırpılmaz. Yönlü .2 V junction limiti yalnız Shockley üstel büyüme yönlerinde (zener ters dahil), ardından fiziksel artıkla backtracking damping uygulanır. Max80 varsayılan, ayarlanabilir1–200; yakınsamayan adım yayınlanmaz.
- Trace her seçilen adımın gerçek A,b,stamps,linearizationPoint,linearSolution,x,h,method ve son16 NR kaydını içerir. Sönümlü x ile doğrusal solve vektörü ayrı tutulur. Saklanmayan adım/iterasyon sayısı açıkça belirtilir. Başarısız adım trace.failure accepted:false olarak korunur; hesaplanmamış artık null ve fiziksel kontroller yoktur. Kabul edilmemiş state geçmişe/seriye yazılmaz.
- TransientResult times[], nodeVoltages[node][], componentCurrents[id][], componentVoltages[id][] dizileri aynı indeks/zaman düzenindedir. Durum success/failed/cancelled; son iki durumda yalnız önceki kabul edilmiş örnekler kalabilir. Tüm sonuçlar documentId/simulationRevision/settings taşır; UI eski işi/snapshot'ı aktif sonuç yapmaz. JSON uyumlu number[] biçimi Phase 5'in ham kaynağıdır; grafik azaltması yoktur.
- UI Analiz ayarları DC/transient, start/end/h, yöntem, IC, NR toleransları ve iz sınırlarını düzenler; undo/redo ve electricalKey kapsamındadır. Start/Stop AbortController ile çalışır, edit/unmount iptal eder. Async yol yaklaşık8ms bütçede event loop'a döner; tek solve aşaması atomiktir. Worker/hard gerçek zaman yanıt garantisi yoktur. Scope boş kalır; son örnek tabloları ve gerçek ham iz gösterilir.
- Sınırlar:128 transient bilinmeyen,20001 örnek,2 milyon seri hücresi,2 milyon iz hücresi,0–32 ayrıntılı adım (varsayılan8),son16 NR kaydı. TraceEvery varsayılan100. Bellek tahmini numeric diziler+serileştirilmiş izi kapsar; JS heap/resident ölçümü değildir. Performans örneği PROGRESS.md'de; genel koşulluluk veya sınırsız devre garantisi yoktur.

## Katmanlar ve bağımlılıklar

| Önerilen sınır | Sorumluluk | Bağımlılık kuralı |
| --- | --- | --- |
| domain | Sürümlü belge, pinler, birimler, topoloji, şema doğrulama | React/DOM yok |
| compiler | Belgeyi elektriksel netlist ve kimlik eşlemesine dönüştürme | domain |
| engine | Model damgaları, matris çözümü, DC/transient, iz | domain sözleşmeleri; UI yok |
| runtime | İş kimliği, worker, iptal, adımlama, sonuç ömrü | engine |
| editor | SVG görünümü, komutlar, seçim, kablolama | domain; motora doğrudan yazamaz |
| instruments | Diferansiyel problar ve ham veriden ölçümler | sonuç sözleşmesi |
| explanation | İzden denklem/matris ve kaynak eşlemesi | sonuç/iz; ikinci çözücü yok |
| presentation/persistence | React panelleri, temalar; dosya/yerel kayıt adaptörleri | açık katman API'leri |

Başlangıçta tek Vite projesi içinde mantıksal paket sınırları önerilir. Bağımsız engine giriş noktası yalnızca TypeScript sözleşmelerini dışa açar; ayrı yayınlanan npm paketi/monorepo gerekmiyor. Kesin klasörler Phase 1–2'de belirlenir.

```mermaid
flowchart TD
  E["Editör komutları"] --> D["Sürümlü devre belgesi"]
  D --> C["Doğrulama ve netlist derleyici"]
  C --> R["Çalıştırma yöneticisi"]
  R --> M["Genel MNA motoru"]
  M --> O["Sonuç, tanı ve çözüm izi"]
  O --> P["Prob ölçümü ve osiloskop"]
  O --> X["Matematik ve kod eşlemesi"]
  O --> A["Gerilim ve akım görünümü"]
```

## Belge ve kimlik sözleşmesi

Yürütülebilir belge sözleşmeleri src/domain/types.ts, catalog.ts ve document.ts içindedir. Aşağıdaki tablo uzun vadeli tasarımı özetler; mevcut adlar id/title ve simulationRevision çıktısına eşlenir. Mevcut analiz dc/ground'dur; Phase 3'te tek çalışma noktası çözülür.

## Phase 3 yürütülebilir DC sınırı

- compileNetlist(document) açık pin/junction uçlarını union-find ile birleştirir; ground pinleri 0 referansını paylaşır. simulationReady yalnız katalog/topoloji ön kontrolüdür; fiziksel/sayısal başarı solveDC tarafından belirlenir. Geometri elektriksel eşitlik yaratmaz.
- src/engine/index.ts: simulateDC(document), solveDC(netlist), solveLinear(A,b), model kaydı ve tipler. Motor React/DOM kullanmaz. simulateDC derleme hatasında da hesaplanabilir elektriksel snapshot kimliğini korur.
- src/engine/types.ts DCModel arayüzü model/sürüm, yetenekler, parametre doğrulama, dal bilinmeyeni, gerilim yolu/kısıtı, denklem, damga ve terminal akımını birleştirir. StampContext matris/rhs ekleme ve düğüm/dal indekslerine erişim sağlar. Gelecek C/L companion ve diyot Jacobian modelleri bu matris katkı sınırını genişletebilir; henüz transient/nonlinear yöntem uygulanmaz.
- src/engine/models.ts R, V, I ve ideal anahtar damgalarını içerir. Ground derleyici referansıdır. Desteklenmeyen kind/model/sürüm açık tanıdır; sessiz eleman atlama yapılmaz.
- Bilinmeyen sırası referans dışı düğüm gerilimleri, ardından V kaynakları/kapalı anahtarların a→b akımlarıdır. A ve b damga sırasında her componentId/sourceId ile kaydedilir; gösterim için ikinci matris veya çözüm oluşturulmaz.
- src/engine/linear.ts orijinal A/b'yi değiştirmeden satır ve sütun dengeleme, kısmi satır pivotlamalı Gauss eliminasyonu ve geri yerine koyma uygular. Pivot eşiği ölçeklenmiş matris üzerinde 64·Number.EPSILON·max(1,n). Ters matris yoktur. Yoğun çözücü 512 bilinmeyenle sınırlıdır; karmaşıklık O(n³), matris/iz belleği O(n²). Genel koşul sayısı veya ileri hata garantisi verilmez.
- Ax−b artığı orijinal A/V satırlarında denetlenir: absI=1e−10 A, absV=1e−8 V, rel=1e−7; tolerans abs+rel·(|b|+Σ|Aij·xj|). Ayrıca raporlanan terminal akımlarından bağımsız node KCL kontrolü absI+rel·Σ|I| kullanır; büyük ortak gerilimlerin matris çarpımındaki kaybı başarı sayılmaz. Güç dengesi 1e−10 W+rel·Σ|P| ile denetlenir. Tüm türetilen ara sayılar sonlu olmalıdır.
- Referansa gerilim yolu R/V/kapalı anahtar üzerinden aranır; akım kaynağı veya açık anahtar tek başına referans sağlamaz. İdeal gerilim kısıt grafiğinde yönlü toplam çelişkisi ile eşit redundan kaynakların singular durumu ayrılır. Her kısa bağlantı hata değildir.
- DCResult success/failed ayrımı taşır. Başarılı sonuçta nodeVoltages, component voltage/current/power ve DCTrace vardır; başarısız sonuçta kullanılabilir komponent ölçümleri sunulmaz, varsa kısmi matris izi açıkça başarısızdır. Trace nodeMapping/unknowns/stamps/componentEquations/equations/A/b/x/residual/solver/checks ve engine/model sürümlerini içerir.
- Başlat tek senkron DC çözümüdür; duraklat/durdur/tek zaman adımı bu aşamada etkin değildir. App sonuç documentId ve simulationRevision'ını güncel belgeyle karşılaştırır; elektriksel değişiklikte ölçümler ve ham iz kaldırılır, yeniden hesaplama istenir. Geometri değişikliği sonucu geçersiz kılmaz. Osiloskop boş kalır; kaynak kodu paneli sonraki fazı bekler.

| Kayıt | Asgari içerik ve kural |
| --- | --- |
| CircuitDocument | schemaVersion, id, revision, başlık, components, junctions, wires, analysisSettings, channels[], nextChannelOrdinal; görünüm ayrı bölüm |
| ComponentInstance | Kararlı id, kind, modelId/modelVersion, parametreler; position/rotation elektriksel parametre değildir |
| PinRef | componentId + tanımda sabit pinId; pinId sıra/görsel koordinattan türetilmez |
| Junction | Kararlı id; görsel konum elektriksel eşitlik sağlamaz |
| Wire | id, iki endpoint (PinRef veya junctionId), çizim güzergâhı; uçlar bağlantıyı belirler |
| Parameter | SI sayısal değer ve boyut; gösterim birimi/prefix ayrı; NaN/Infinity ve boyut uyuşmazlığı reddedilir |
| AnalysisSettings | Tür, zaman aralığı/adım, integrasyon, IC modu, model seçenekleri ve toleranslar |
| ProbeChannel | Kanal id, enabled, positive/negative terminal referansları; görsel V/div ölçümü değiştirmez |

Elektriksel bağlantı açık uç grafiğinden hesaplanır. Kesişen çizgiler otomatik bağlanmaz. Kablo dalı ekleme komutu ilgili segmenti bir junction ile böler; ortak junction'a bağlanan teller tek net olur. Izgara/sürükleme yalnızca geometriyi değiştirir. Ground sembolleri tek referans netini birleştirir; referans MNA'da 0 V, satır/sütun dışında tutulur.

Derleyici bağlanmış uçları birleştirerek nodeId üretir; netlist sırasını deterministik tutar. nodeId derleme sonucudur, kalıcı prob kimliği değildir. Problar pin/junction uçlarına kaydedilir, her derlemede nodeId'ye çözülür. Silinen uçtaki prob geçersizleşir. Geçici açık kablo editörde bulunabilir; simülasyonda tanı üretir. Pin sayısı/model sürümü değişikliği açık migrasyon gerektirir.

Belge değişiklikleri komut/undo işlemleridir; geri alma revision'ı geriye sarmaz, yeni monoton revision üretir. Geometri ve tema değişikliği çözümü geçersiz kılmak zorunda değildir. Elektriksel içerik ve analiz ayarlarından ayrı simulationRevision/hash türetilir. Derleme eşlemesi bu elektriksel sürümle korunur. Kesin hash algoritması Phase 2 açık kararıdır.

## Netlist ve model kayıt defteri

Netlist: netlistVersion, simulationRevision, referans, deterministik node listesi, component/pin→node eşlemesi, branch unknown eşlemesi ve SI parametreli model örnekleri. Şablon adı çözüm davranışını seçmez. Model registry kind/model sürümünü tanıma bağlar; desteklenen analizler ve doğrulama durumu açık metadata'dır. Derleyici desteklenmeyen modeli simülasyondan önce reddeder.

Model sözleşmesi: pin sırası/polaritesi, parametre doğrulama, bilinmeyen tahsisi, DC damga veya artık/Jacobian katkısı, transient geçmiş durumu, başlangıç koşulu ve terminal akımı çıktısı. Sayısal türev/akım tanımı aynı fiziksel modelle tutarlı olmalıdır. Her katkı componentId ve equationId ile izlenir.

## Genel MNA

Bilinmeyenler x: referans dışı düğüm gerilimleri, ardından ideal gerilim kaynakları/bobin gibi gerekli dal akımları. v_ab = v_a − v_b; eleman akımı a'dan b'ye pozitif. Bağımsız kaynak gerilimi aynı polariteye göre tanımlıdır. Pasif elemanda p = v_ab i_ab pozitif tüketimdir.

Doğrusal sistem [G B; C D] x = [j; e]. Direnç g=1/R dört iletkenlik katkısı yapar; a→b akım kaynağı j_a−=I, j_b+=I. Gerilim kaynağı v_a−v_b=E için ek akım bilinmeyeni ve kısıt satırı eklenir. Referansa ait girdiler atlanır. Açık matris tersi alınmaz; Phase 3 aynı eliminasyon ailesinden ölçeklenmiş kısmi pivotlu yoğun Gauss kullanır. Küçük eğitim devrelerinde denetlenebilirlik gerekçesidir; büyük sistemlerde seyrek çözücü için benchmark gerekir.

Gelecek model hedefi: kararlı DC'de kondansatör açık, bobin dal bilinmeyeniyle ideal kısa devredir. Phase 3 bu modelleri dönüştürmez; açık desteklenmeyen komponent hatası verir. İlerideki dönüşüm tekillik yaratabilir, sonuç zorlanmaz. Sıfır ohm direnç sonsuz iletkenlik olarak damgalanmaz; Phase 3 değer hatası verir, ideal bağlantı için kablo veya kapalı anahtar kullanılır.

Doğrusal olmayan sistem F(x)=0; J(x_k) Δx=−F(x_k). NR için hem ölçekli artık hem güncelleme sınırı, iterasyon üst sınırı, gerekirse sönümleme kullanılır. A/V satırları ile V/A bilinmeyenleri farklı mutlak tolerans taşır. Tek bir birimsiz epsilon yeterli değildir. Limitör, gmin, source stepping gibi kurtarma yöntemleri kullanılırsa izde değer ve etkileri görünür; sessiz model değişikliği yapılamaz.

## Transient ve çalıştırma yaşam döngüsü

İlk yöntem sabit adımlı Backward Euler; aynı model sözleşmesinde trapez de uygulanır. h her kabul adımının gerçek süresidir. C için i=C dv/dt, L için v=L di/dt. BE: i_n=C/h(v_n−v_prev); v_n=L/h(i_n−i_prev). Trapez: i_n=2C/h(v_n−v_prev)−i_prev; v_n=2L/h(i_n−i_prev)−v_prev. Bu ilişkiler genel matris/model katkılarıdır.

Varsayılan IC DC çalışma noktasıdır. Kullanıcı IC seçeneği ayrı ve görünürdür; C gerilimi/L akımı ideal kaynak kısıtlarıyla çelişirse hata verilir. UIC/kısıtlı başlangıç ayrıntısı Phase 4 öncesi netleştirilir. Kare/anahtar süreksizliklerinde adım olay zamanına bölünür; trapez salınımı ve BE sönümü ayrı tanılanır. Adaptif adım ileri iyileştirmedir; ilk sürümde doğruluk h ve h/2 karşılaştırmasıyla gösterilir.

Geçmiş durum yalnızca yakınsamış ve kabul edilen adımda ilerler. Reddedilen adım geri alınır. Duraklat kabul sınırında durur; tek adım bir kabul edilmiş zaman adımıdır, NR iterasyonu değildir. DC tek çözüm işlemidir. Durdur/iptal mevcut işi sonlandırır; devam yeni bir jobId alır. Hata öncesi geçerli örnekler kısmi sonuç olarak etiketlenebilir; başarısız adımdan sonra veri eklenmez.

Runtime request: jobId, simulationRevision, netlist, ayarlar, traceMode. Response: aynı kimlikler, engineVersion/modelVersions, status, zaman/gerilim/eleman akım dizileri, tanılar ve trace metadata. Eski iş/sürüm cevabı gösterilmez. Worker aktarımı için seri hale getirilebilir mesajlar ve sahipliği açık Float64Array blokları kullanılır; transfer edilen tampon yeniden kullanılmaz. Worker Phase 4'te yanıt verme ölçümüne göre devreye alınır, sözleşmesi önceden korunur.

## Sonuç, iz ve kaynak doğruluğu

Result durumu success/partial/failed/cancelled olarak ayrılır. Sonuç aynı snapshot ve ayarlara bağlıdır. Ham örnekler ölçümün kaynağıdır; grafik için azaltılmış veri ölçüme sokulmaz. Bellek bütçesi aşıldığında açık durdurma/iz sınırlama politikası gerekir.

Trace: bilinmeyen sırası, denklem kimlikleri, component damga katkıları, A veya J, rhs veya −F, x/Δx, zaman/adım, iterasyon, artıklar, sönüm ve kabul nedeni. Tam iz yalnızca istenen/bütçelenen adımlarda tutulur; özet iz kapsamı görünürdür. Kaydedilmemiş ayrıntı varmış gibi gösterilmez. Tekrar üretim ancak aynı immutable snapshot/ayar/sürümle yapılır ve ayrı yeniden çalıştırma olarak etiketlenir.

Matematik paneli derleyici eşlemesi + gerçek trace'ten KCL, kaynak KVL kısıtları, komponent denklemleri, MNA, x/rhs, diferansiyel ilişkiler ve NR adımlarını oluşturur. Analitik açıklama yalnızca uygulanabilirliği doğrulanmış sınırlı referanslarda sunulur; genel sembolik çözücü vaat edilmez. Karşılaştırma mutlak/bağıl hata ve referans kökenini belirtir.

Kod paneli üretim motorunun kullanılan kaynak dosyalarını build sırasında metin olarak paketler; model/method/sourceId/build kimliğiyle trace'e eşler. Gerçek kaynakla eşleşmeyen örnek veya yalnızca son sürüm kodu eski sonuçla sunulmaz. KaTeX yalnızca biçimlendirmedir, hesaplama yapmaz.

## Osiloskop ve animasyon

Problar kabul edilmiş sonucun düğüm eşlemesiyle netlere çözülür. Dinamik kanalların her biri V+−V− hesaplar; aynı netin iki ucu 0 V verir. Eksik/silinmiş uç ilgili kanalı boş ve tanılı yapar. Bir kanalın problemi diğer kanalı bozmaz; motor hatası tüm kanalları etkiler. İdeal problar devreyi yüklemez.

Ölçümler zaman damgalı ham örneklerden hesaplanır. RMS = sqrt(integral(v² dt)/T); düzensiz adımda zaman ağırlığı gerekir. Min/max/Vpp görünen ölçüm penceresinde hesaplanır. Frekans/periyot yalnızca yeterli, kararlı tekrar varsa geçerli; DC, tek geçiş ve yetersiz pencerede tanımsızdır. İmleç örnek veya enterpolasyon tercihini açık gösterir.

Gerilim rengi referansa göre düğüm geriliminden, diyot durumu modelin çalışma durumundan gelir. Eleman terminal akımı belirlenebilir; ideal tellerin kapalı çevrimlerinde tekil tel akımı netlistten her zaman belirlenemez. Yalnızca KCL ile tek anlamlı belirlenen tel/dal akımı canlandırılır; belirsiz tellerde nokta gösterilmez. Görsel animasyon hızı fiziksel zamanla aynı olmak zorunda değildir, ölçek belirtilir.

## Kalıcılık ve hata sınırı

Phase 9 hedefi: sürümlü JSON import/export, yerel devre listesi, tekrar açma, bağlantıda taşınabilen boyut sınırına sahip paylaşım formatı, SVG/PNG devre görseli. Yerel kayıt adaptörü küçük tercihleri ve devre verisini ayırır; devreler için IndexedDB adayıdır. URL paylaşımı backend gerektirmez; fazla büyük veri için JSON dosya paylaşımı gerekir. Sonuç/iz ve undo geçmişi varsayılan devre paylaşımına eklenmez. Rapor dışa aktarma sonraki kapsamdır.

| Tanı | Beklenen davranış |
| --- | --- |
| Eksik toprak; bağlantısız uç; floating node | İlgili pin/net vurgusu; simülasyon başlamaz veya topoloji tanısı |
| Çelişen ideal kaynak; singular matrix | Kaynak/topoloji kimlikleriyle hata; LU başarısı uydurulmaz |
| Kısa devre | Meşru bağlantı ile kaynak kısa devresi ayrılır; her düşük empedans hata sayılmaz |
| Geçersiz değer/model/şema | Alan ve beklenen birim/sürüm gösterilir; import atomik reddedilir |
| NR yakınsamama; sayısal kararsızlık | Son kabul zamanı, artık, yöntem ve önerilen ayar; sahte devam yok |
| Geçersiz prob | Kanal özel hata; son geçerli eğri güncelmiş gibi kalmaz |

Her singular matrisin nedeni kesin bulunamayabilir; bilinen topoloji tanısı ile sayısal pivot tanısı ayrı raporlanır. Düzenleme sonrası eski sonuçlar aktif ölçümden kaldırılır. Şema boyut sınırları, metin kaçışları ve KaTeX trust kapalı yaklaşımı import sınırında değerlendirilir.


## Phase7 uygulama kaydı

50 şablon:13temel/10kırpıcı/4kenetleyici/6doğrultucu/11dinamik/6filtre. src/library/index.ts metadata ve immutable ortak belgeleri tutar; bütün kimlikler instantiateTemplate ile yeniden üretilir. App→openDocument ortak undo komutudur; önceki sonuç temizlenir, belgeye bağlı viewport ve scope başlangıç ayarı yenilenir. Shell altı desteklenen kategoriyi açar. CircuitLibrary arama,12kart sayfalama ve gerçek SVG önizleme kullanır; mevcut çalışma için iptal edilebilir uyarı vardır. Hazır bağımsız problar gerçek düğümlere bağlıdır; Time/div metadata ile, V/div kanal verisiyle gelir. Eğitim notları gerçek hesaplanan matematikten ayrıdır. Lineer örnekler trapez; diyotlu örnekler BE, kenetleyiciler .2s/25µs ile gerçek devre davranışını korur. Bağımsız referans testinde bulunan trapez ringing tolerans gevşetilmeden bu ayarla giderildi. Motor/model/sayısal kabul sınırları değiştirilmedi. Merkez uçlu trafo, BJT/MOSFET/opamp, ACsweep/Bode ve otomatik portanalizi eklenmedi. Tam katalog CIRCUITS.md, son kanıt PROGRESS.md.


## Phase 8A yürütülebilir mimari

Netlist terminal sözlüğü çok terminali korur; pin şeması katalogla doğrulanır. domain/advanced-catalog.ts SI parametreleri/sabit uçları tanımlar. engine/advanced.ts Ebers–Moll, Shichman–Hodges ve statik beslemeli op-amp'ın terminal akımlarını/analitik Jacobianını; engine/relay.ts histerezis kuralını tanımlar. transient.ts ortak assembly/solveLinear/NR/BE/trapez yolunu genişletir. Gelişmiş DC solveOperatingPoint aynı algebraik adımı kullanır; eski lineer DC yolu korunur. Yeni DC/transient terminal akımları ve P=ΣVpinIpin genel fiziksel kabulde kullanılır. Nihai toleranslar korunur.

Röle q durumu Newton boyunca dondurulur; yalnız kabul edilmiş ızgara sınırında değişip depolanan durumları koruyan algebraik restart yapılır. Tutarsız DC durum döngüsü sınırlandırılır ve hata üretir. DAE G(qref) başlangıç snapshotını saklar; gerçek G(q) farkı açıklamada açıkça belirtilir. Matris izi yalnız gerçek damga/lineerleştirme/kabul vektörünü taşır. Büyük serilerin bütçesi terminal ve çalışma noktası dizilerini de kapsar. Gelişmiş motor sınırı128bilinmeyen, lineer eski DC512; worker/adaptif eşik lokalizasyonu yoktur. Model ayrıntıları [burada](docs/models-phase8a.md).
