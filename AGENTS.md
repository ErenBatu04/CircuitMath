# CircuitMath ajan koordinasyonu

## Phase 8A — güncel kapsam (2026-12-07)

Kullanıcı Phase 8'i ikiye ayırdı: 8A gelişmiş komponentler/modeller ve yeni hazır devreler; 8B gerçek veriye dayalı akım animasyonu/gerilim renklendirmesi. Yalnız 8A yetkilidir. Önceki fazlar ve 50 şablon korunur. Genel MNA/NR/BE/trapez yolu, kararlı çok terminal pinleri, terminal akımları/güç ve gerçek Matematik/Kod kökeni esastır. Desteklenmeyen fiziksel davranışlar açıkça belirtilir. 8B, push/yayın ve global/korunan ayar değişimleri kapsam dışıdır. Aşağıdaki eski aşama kapsamları tarihseldir. Güncel kabul ve eksikler PROGRESS.md içindedir.


## Phase 7 — güncel kapsam (2026-12-07)

Kullanıcı Phase 7 hazır devre kütüphanesini yetkilendirdi. Phase 1–6 korunur; Matematik/Kod/Osiloskop için kullanıcı manuel tarayıcı onayı vardır. Yeni şablonlar ortak CircuitDocument ve genel MNA/transient yolundadır; immutable orijinalden bütün kimlikleri yeniden üretilen düzenlenebilir kopya açılır. Hazır kanallar gerçek düğümlere bağlıdır, grafik hesaplanmadan gösterilmez. Teorik katalog notları gerçek dinamik çözümden ayrı etiketlenir. Phase 8, push/yayın ve yeni komponent modelleri kapsam dışıdır. Aşağıdaki eski aşama sınırları tarihseldir. Son kabul kanıtı PROGRESS.md içindedir.


Bu talimatlar yalnızca CircuitMath proje ağacına uygulanır.

## Mevcut aşama

2026-12-06 güncel kullanıcı talimatı Phase 6 gerçek izden matematik/DAE, analitik referans karşılaştırması ve gerçek kaynak kodu panellerini yetkilendirir. Phase 1–5 korunur; kullanıcı Phase 5 prob/osiloskop temel akışını gerçek tarayıcıda manuel doğrulamıştır. Phase 6 sonunda durulur; Phase 7 hazır devre kütüphanesi, push ve yayın kapsam dışıdır. Aşağıdaki eski aşama kayıtları tarihseldir.

Yalnızca ajan yapılandırmaları, koordinasyon kuralları ve projeye özel Skill'ler oluşturulur. Sonraki kullanıcı talimatı gelmeden React kurulmaz, npm paketi yüklenmez, uygulama kodlanmaz ve Git deposu oluşturulmaz.

## Koordinasyon

- Ana oturum Project Manager olarak çalışır; özel rolün otomatik atandığını varsayma. project_manager alt ajanı yalnızca plan/inceleme danışmanıdır ve başka ajan başlatmaz. Özel ajan seçimi destekleniyorsa doğrudan ilgili uzmanı seç; desteklenmiyorsa `.codex/agents/<rol>.toml` dosyasını okuyup uzmanlık ve çalışma talimatlarını genel alt ajana aktar. Bu yöntemi otomatik özel rol keşfi olarak sunma.
- Aynı anda en fazla 3 alt ajan çalıştır. Gereksiz ajan başlatma ve tamamlanmış görevleri yeni bir gerekçe olmadan tekrar çalıştırma. Araç kapatma sunmuyorsa görevin tamamlandığını doğrula ve bu sınırlamayı bildir.
- Görev için gereken Skill'leri `docs/agent-skills.md` eşleştirmesinden seç; yalnızca ilgili `.agents/skills/<ad>/SKILL.md` ve ihtiyaç duyulan referansları oku. Hedef yerleştirme engelliyse eşleştirmedeki `agent-setup/project-skills` kopyasını açık yolla kullan. Otomatik keşif yoksa yolları göreve açıkça ekle.
- Yalnızca ana koordinatör uzman başlatır. Yapılandırma ana oturum dışında 3 açık alt ajanı sınırlar; araç destekliyorsa bitmiş ajanları kapatıp slotları serbest bırak. Tamamlanmış durum ile kapatılmış durumu ayır.
- Uzmanlar birbirlerini başlatamaz veya görev devredemez. Basit işler için gereksiz ajan başlatma.
- Her görevde amaç, yazılabilir dosyalar, kapsam dışı işler, bağımlılıklar, kabul ölçütleri ve beklenen doğrulama açıkça verilir.
- Her dosyanın aynı anda tek yazarı olur. Koordinatör göreve başlamadan önce docs/agent-progress.md içinde sahipliği kaydeder. Dizin sahipliği alt dosyaları kapsar.
- Ortak tipler, şemalar, paket dosyaları ve yapılandırmalar seri değiştirilir. UI/UX tasarım sistemi ile Circuit Editor etkileşim dosyalarını ayrı ata.
- Çakışma varsa yazmayı durdur ve koordinatöre bildir. Başkasının değişikliğini geri alma. İncelemeyi kararlı çıktı üzerinde yap.
- Yalnızca ana koordinatör ilerleme kaydını günceller. Yeniden başlatmada eski kayıtları gerçek çalışan görevlerle uzlaştır.
- Durumlar: bekliyor, çalışıyor, engelli, doğrulama bekliyor, tamamlandı. Tamamlandı için diff incelemesi ve uygun doğrulama kanıtı gerekir.
- Çıktı kısa ve teknik olur: sonuç, dosyalar, doğrulama komutları/gerçek sonuçlar, sınırlamalar ve kalan işler. Başarısız veya çalıştırılmamış testleri gizleme.

## Teknik değişmezler

- React, TypeScript, Vite; modern sade profesyonel arayüz ve GitHub Pages üzerinden yayınlanabilir yapı hedeflenir.
- Bütün devreler aynı genel amaçlı MNA motorundan geçer. Hazır devreye özel üretim hesabı veya sabit sonuç yasaktır.
- DC/transient, Newton-Raphson, Backward Euler ve trapez yöntemleri gerçek matris ve diferansiyel denklem çözümlerine dayanır.
- Matematik paneli gerçek motor denklemleri ve çözüm izleriyle tutarlı olur. Kaynak kodu paneli gerçek kullanılan kodu gösterir.
- SVG komponentler kararlı pin kimliği, birimli düzenlenebilir parametre ve uyumlu model taşır. Hazır devreler düzenlenebilir ortak devre verileridir.
- Yeni ve hazır devreler ortak kütüphaneden açılır. Kaydetme, paylaşma ve dışarı aktarma hedefleri korunur.
- Editör sürükle-bırak, pin/kablo/düğüm, döndürme, zoom/pan, undo/redo, kopyala/yapıştır, çoklu seçim ve bağlamsal özellik pencereleri sunar.
- Dinamik her kanal bağımsız kırmızı (+) ve siyah (-) problarla V+ - V- ölçer. Varsayılan CH1/CH2'ye yeni kalıcı kimlikli kanallar eklenebilir; siyah uçlar zorunlu ortak toprak değildir.
- Osiloskop, akım animasyonu ve gerilim renklendirmesi gerçek simülasyon verisine dayanır. Animasyon kapatılabilir.

## Geliştirme sırası

Kullanıcı yetkilendirdikten sonra: ortak veri/pin/model sözleşmeleri ve kabul ölçütleri; analitik referanslarla DC MNA; transient ve doğrusal olmayan modeller; komponentler ve düzenlenebilir devreler; arayüz/editör; osiloskop ve matematik/kod panelleri; animasyon; kaydetme/paylaşma/dışarı aktarma; performans ve Pages hazırlığı. Testler her aşamaya eşlik eder. Bağımlılıklar çözülmeden paralel iş başlatma.

## Araçlar ve sınırlar

- Model ebeveynden miras alınır. Rol dosyaları desteklenen low/medium/high reasoning effort kullanır. Basit görevlerde low; karmaşık matematik ve sayısal çözümde high kullan. Göreve uygun desteklenen ayarı seç.
- RTK kullanılabiliyorsa mevcut entegrasyondan yararlan; global kurulumu değiştirme.
- Context Mode'a bağımlılık oluşturma. Caveman yalnızca manuel talep üzerine kullanılır. Unslop için bu kullanıcının ui-design kapsamındaki gerektiğinde kullanım izni geçerlidir; mevcut erişilebilir talimatlarla kullan, kurulum veya global değişiklik yapma.
- Global Codex ayarlarını, global Skill kurulumlarını, sandbox/güvenlik izinlerini ve kalıcı sistem ortamını değiştirme. Projeye özel Skill değişikliklerini yalnızca kullanıcı görevi kapsamında yap.
- Kullanıcının açık onayı olmadan uzak depoya push veya yayın yapma. Gizli bilgileri dosya, log veya depoya ekleme.
- TOML tanımları kalıcı rol tanımlarıdır; sürekli çalışan süreçler değildir. Dosya sahipliği ve uzmanların delege etmemesi talimat düzeyindedir; işletim sistemi kilidi veya ayrı güvenlik sınırı değildir.
- Mevcut araç özel rol seçimini sunmuyorsa genel alt ajanı özel rol yüklenmiş gibi tanıtma. Yeni desteklenen proje oturumunda rol keşfini doğrula.
- Phase 5 rol güncellemesi: `.codex/agents/oscilloscope.toml` bu ortamda salt okunurdur. Dinamik kanal talimatının güncel kopyası `agent-setup/agents/oscilloscope.toml` içindedir; rol aktarırken bu kopyayı kullan. Eski sabit CH1/CH2 talimatı geçersizdir. Bu not otomatik rol keşfi veya güvenlik ayarı değişikliği değildir.

## Phase 0 proje belleği

2026-12-06 kullanıcı ana şartnamesiyle yalnız Phase 0 dokümantasyonu yetkilidir. Mevcut koordinasyon ve güvenlik kuralları korunur; uygulama geliştirmesi sonraki talimatı bekler.

- Önce [PROJECT.md](PROJECT.md), [PROGRESS.md](PROGRESS.md) ve [DECISIONS.md](DECISIONS.md) üzerinden güncel kapsamı/kararları oku.
- Mimari ve veri sözleşmeleri: [ARCHITECTURE.md](ARCHITECTURE.md); etkileşimler: [DESIGN.md](DESIGN.md).
- Kataloglar: [COMPONENTS.md](COMPONENTS.md), [CIRCUITS.md](CIRCUITS.md).
- Faz sırası ve kabul kapıları: [ROADMAP.md](ROADMAP.md); doğrulama: [TESTING.md](TESTING.md).
- Ürün ilerlemesi PROGRESS.md, görev/dosya sahipliği docs/agent-progress.md içindedir. Kararların tek kaynağı kullanıcının istediği kök DECISIONS.md dosyasıdır.
- Kullanıcının Phase 0–10 sırası geçerlidir: Phase 1 kabuk, Phase 2 ortak veri/pin/topoloji ve temel editör; motor bağımlı özellikler Phase 3 genel DC kabulünden önce etkinleştirilmez. Yeni faz kendiliğinden başlatılmaz.
