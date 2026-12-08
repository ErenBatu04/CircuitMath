# Geliştirme sırası ve kabul kapıları

## Phase 9 — güncel kapsam (2026-12-07)

Kullanıcı Phase 9 kaydetme, açma, dışa aktarma ve paylaşımı yetkilendirdi. Phase 8B (gerçek veriye dayalı akım animasyonu ve gerilim renklendirmesi) kullanıcı kararıyla ertelendi ve geliştirilmedi. Phase 1–8A davranışları, 80 hazır devre ve genel MNA/NR/BE/trapez yolu değiştirilmeden korunur. Phase 10, push ve yayın kapsam dışıdır.

Phase 9 kabul kapısı: kaydet/aç/otomatik kayıt/içe-dışa aktarma/rapor testleri, önceki bütün testler, TypeScript ve build geçer; gerçek tarayıcıda temel akış denetlenir. Phase 8B ertelendi ve Phase 10'dan önce veya sonra ayrıca yetkilendirilmelidir. Phase 10 (performans ve GitHub Pages hazırlığı) kullanıcı talimatı olmadan başlatılmaz.

## Phase 8A — güncel kapsam (2026-12-07)

Kullanıcı Phase 8'i ikiye ayırdı: 8A gelişmiş komponentler/modeller ve yeni hazır devreler; 8B gerçek veriye dayalı akım animasyonu/gerilim renklendirmesi. Yalnız 8A yetkilidir. Önceki fazlar ve 50 şablon korunur. Genel MNA/NR/BE/trapez yolu, kararlı çok terminal pinleri, terminal akımları/güç ve gerçek Matematik/Kod kökeni esastır. Desteklenmeyen fiziksel davranışlar açıkça belirtilir. 8B, push/yayın ve global/korunan ayar değişimleri kapsam dışıdır. Aşağıdaki eski aşama kapsamları tarihseldir. Güncel kabul ve eksikler PROGRESS.md içindedir.


## Phase 7 — güncel kapsam (2026-12-07)

Kullanıcı Phase 7 hazır devre kütüphanesini yetkilendirdi. Phase 1–6 korunur; Matematik/Kod/Osiloskop için kullanıcı manuel tarayıcı onayı vardır. Yeni şablonlar ortak CircuitDocument ve genel MNA/transient yolundadır; immutable orijinalden bütün kimlikleri yeniden üretilen düzenlenebilir kopya açılır. Hazır kanallar gerçek düğümlere bağlıdır, grafik hesaplanmadan gösterilmez. Teorik katalog notları gerçek dinamik çözümden ayrı etiketlenir. Phase 8, push/yayın ve yeni komponent modelleri kapsam dışıdır. Aşağıdaki eski aşama sınırları tarihseldir. Son kabul kanıtı PROGRESS.md içindedir.


Durum: Phase 1–6 uygulandı. Gerçek matematik/kod, analitik referans ve performans kanıtı PROGRESS.md'dedir. Phase 7 başlatılmaz; yeni kullanıcı talimatını bekler. Önceki commit tamamlanmamıştır. Numaralar kullanıcının ana şartnamesini izler.

| Faz | Önkoşul ve somut çıktı | Kabul ölçütü ve beklenen kanıt |
| --- | --- | --- |
| 0 — Hafıza/mimari | Ana şartname; dokuz kök belge, veri akışı ve karar günlüğü | Gereksinim haritası tam; doküman bağlantıları geçerli; açık kararlar fazlara bağlı; uygulama/paket/Git değişikliği yok; uzman incelemesi kaydedildi |
| 1 — Altyapı/kabuk | Phase 0 + yeni yetki; React/TS/Vite, Tailwind, test düzeni ve temel ekran | Typecheck ve üretim build geçer; Vitest temel UI davranışları geçer; üst çubuk/sol panel/tema/alt sekmeler çalışır; osiloskop boş; motor hazır değil durumu doğru; sabit sağ panel yok |
| 2 — Ortak veri ve temel editör | Phase 1; şema/pin/model yetenek sözleşmesi önce seri kesinleşir | Stable pin, rotate/move, wire/junction/crossing, snap, zoom/pan, multi-select, copy/paste/delete, context menu/properties ve undo/redo testleri geçer; geometri elektriksel topolojiyi değiştirmez; model desteği olmadan simülasyon yok |
| 3 — Genel DC MNA | Phase 2 netlist compiler ve sözleşmeler; uygulandı | R, DC V/I, ground, ideal açık/kapalı anahtar; ölçeklenmiş pivotlu genel solver; analitik R ağları, kaynak polaritesi, KCL/KVL/güç ve hata testleri; gerçek matris/iz ve DC ölçümleri; TESTING.md ve PROGRESS.md kanıtları |
| 4 — Transient/diyot | Phase 3; uygulandı | C/L, sinüs/kare/üçgen V/I; BE/trapez; beş diyot ailesi, zener kırılması; RC/RL/RLC/enerji/mertebe/Jacobian ve tüm kırpıcı/kenetleyici/doğrultucu testleri; 189 test/build; sınırlı gerçek DAE/NR izi, zaman serisi, cooperative iptal; performans sınırları PROGRESS.md |
| 5 — Dinamik ölçüm/osiloskop | Phase 4 kararlı sonuç sözleşmesi | Varsayılan iki, sabit sınırsız dinamik kanal; kalıcı kimlik, ad/renk/görünürlük ve bağımsız ± problar; V/div/ofset, Time/div, auto-scale, zoom/pan, iki imleç; min/max/Vpp/ortalama/RMS ve güvenilir f/T; tek sonuçtan kopyasız ölçüm, geçersiz prob/sonuç reddi; analitik/UI testleri ve çok kanal benchmark. Ayrı voltmetre/ampermetre komponenti bu güncel kullanıcı görevine dahil değildir. |
| 6 — Matematik/kod | Phase 3–5 sonuç/trace/source eşlemesi | Gerçek düğüm ve KCL/KVL/komponent denklemleri, MNA/x/rhs, dinamik ve NR adımları; iz yeniden kurma kabulü; gerçek kaynak/build eşleşmesi; uygun referansta analitik karşılaştırma ve hata; eksik iz açık mesaj; lazy panel yükleme |
| 7 — Hazır devreler | Doğrulanmış temel/dinamik/diyot modelleri + editör | CIRCUITS.md içindeki Phase 7 kayıtlarının her biri düzenlenebilir ve testli; immutable orijinal korunur; değişen parametreler genel motordan yeni sonuç üretir; yeni boş devre aynı menüde; gelişmiş modele bağlı kayıtlar bekliyor |
| 8A — Gelişmiş modeller ve devreler | Phase 7 + kullanıcı yetkisi; pasif/ölçüm, BJT, MOSFET, op-amp, ideal trafo ve doğrulanabilir röle ayrı kabul edilir | Çok terminal MNA; bağımsız Jacobian/analitik/KCL/güç; gerçek Matematik/Kod/osiloskop; yeni şablonlar ve eski50 regresyon; typecheck/test/build; model sınırları ve eksikler |
| 8B — Akım/gerilim görselleştirmesi | 8A temeli ve ayrıca kullanıcı yetkisi; henüz başlatılmadı | Gerçek sonuçtan kapatılabilir akım animasyonu, gerilim renklendirmesi ve görsel geliştirme; belirsiz tel akımı üretilmez |
| 9 — Kalıcılık/paylaşım | Kararlı şema ve migration; Phase 8 ürün temeli | Yerel kaydet/yeniden aç; JSON import/export round-trip; hatalı/sürüm dışı/büyük dosya atomik reddi; paylaşım formatı; SVG/PNG dışa aktarma; kimlik ve parametreler korunur; rapor export sonraki kapsam olarak görünür |
| 10 — Sağlamlaştırma/Pages | Önceki kapsamın kabulü | Gerekli birim/entegrasyon/E2E, benchmark ve erişilebilirlik kontrolleri geçer; Pages alt yolunda asset/worker/font/kod kaynağı yüklenir; zorunlu backend/API yok; yayın hazırlığı kanıtlıdır; push/yayın yalnız açık onayla |

Phase 8 tek ve çok büyük değişiklik olarak uygulanmaz: pasif/anahtar modelleri, diyot ailesi, BJT/MOSFET, op-amp/trafo ve animasyon ayrı kabul edilen dilimlerdir. Her dilim önceki çalışan ürünün üzerine eklenir. Tüm katalog tamamlanmadan tüm komponentler destekleniyor denmez.

## Phase 1 için önerilen görev sırası

1. Yeni kullanıcı yetkisiyle ortamı salt okunur denetle; Node/npm ve kesin bağımlılık uyumluluğunu doğrula. Global ayar değiştirme. Paket kapsamını ve sürümlerini kaydet.
2. Paket/yapılandırma dosyalarının tek sahibi ana koordinatör olarak React/TypeScript/Vite ve Tailwind temelini kur; typecheck/build ve Vitest düzenini doğrula. Git/uzak depo kurulumu ayrı kapsam kararı olarak tutulur.
3. Tasarım token'ları, açık/koyu tema, üst çubuk, daraltılabilir sol panel ve boş çalışma alanını oluştur. Sonraki işlevleri henüz hazır değil durumunda göster.
4. Açılır ve boyutlanabilir alt paneli, dört sekmeyi ve boş osiloskop durumunu tamamla. Matematik/kod sekmesi isteğe bağlıdır. Sabit sağ panel ekleme.
5. İlgili UI davranış testlerini, typecheck ve build'i çalıştır; ekranı tarayıcıda gözden geçir. Kullanıcıya çalışan Phase 1 kapsamını ve Phase 2 bağımlılıklarını bildir, ilerlemeyi güncelle.

## Koordinasyon ve devir

Ana oturum Project Manager'dır. Görev sahipliği önce docs/agent-progress.md'ye yazılır; her görev amaç, yazılabilir dosya, kapsam dışı, bağımlılık ve kabul kanıtı taşır. En fazla 3 alt ajan; yalnız ana koordinatör başlatır. Phase 1'de yapılandırmalar seri, UI işleri ancak sözleşme kararlıysa ayrılır. UI/UX tasarım sistemi ile editör etkileşimi dosyaları farklı sahiplerdedir. Gereksiz uzman başlatılmaz.

12 rol ve 12 proje talimatı eşleştirmesi korunur: [docs/agent-skills.md](docs/agent-skills.md). Görevle ilgili olanlar okunur. Özel rol seçimi yoksa rol TOML talimatı genel alt ajana açıkça aktarılır; otomatik keşif olarak sunulmaz. Tamamlandı ile kapatıldı farklıdır; araç kapatmayı sunmuyorsa raporlanır.


## Phase7 uygulama kaydı

50 şablon:13temel/10kırpıcı/4kenetleyici/6doğrultucu/11dinamik/6filtre. src/library/index.ts metadata ve immutable ortak belgeleri tutar; bütün kimlikler instantiateTemplate ile yeniden üretilir. App→openDocument ortak undo komutudur; önceki sonuç temizlenir, belgeye bağlı viewport ve scope başlangıç ayarı yenilenir. Shell altı desteklenen kategoriyi açar. CircuitLibrary arama,12kart sayfalama ve gerçek SVG önizleme kullanır; mevcut çalışma için iptal edilebilir uyarı vardır. Hazır bağımsız problar gerçek düğümlere bağlıdır; Time/div metadata ile, V/div kanal verisiyle gelir. Eğitim notları gerçek hesaplanan matematikten ayrıdır. Lineer örnekler trapez; diyotlu örnekler BE, kenetleyiciler .2s/25µs ile gerçek devre davranışını korur. Bağımsız referans testinde bulunan trapez ringing tolerans gevşetilmeden bu ayarla giderildi. Motor/model/sayısal kabul sınırları değiştirilmedi. Merkez uçlu trafo, BJT/MOSFET/opamp, ACsweep/Bode ve otomatik portanalizi eklenmedi. Tam katalog CIRCUITS.md, son kanıt PROGRESS.md.
