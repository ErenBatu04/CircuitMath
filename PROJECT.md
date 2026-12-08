# CircuitMath

## Phase 9 — güncel kapsam (2026-12-07)

Kullanıcı Phase 9 kaydetme, açma, dışa aktarma ve paylaşımı yetkilendirdi. Phase 8B (gerçek veriye dayalı akım animasyonu ve gerilim renklendirmesi) kullanıcı kararıyla ertelendi ve geliştirilmedi. Phase 1–8A davranışları, 80 hazır devre ve genel MNA/NR/BE/trapez yolu değiştirilmeden korunur. Phase 10, push ve yayın kapsam dışıdır.

Phase 9 ürün kapsamı:
- Adlandırılmış devreler tarayıcı localStorage alanına kaydedilir: kaydet, farklı kaydet, listele, ara, aç, yeniden adlandır, çoğalt, onaylı sil, yeni devre.
- Otomatik kayıt adlandırılmış kayıtlardan ayrıdır; sayfa yenilendiğinde çalışma alanı geri yüklenir ve durumu durum çubuğunda görünür.
- `.circuitmath.json` dışa/içe aktarma; doğrulama ve sürüm göçü vardır, içe aktarılan veri kod olarak çalıştırılmaz.
- Şema PNG/SVG, osiloskop PNG/SVG/CSV, yazdırılabilir A4 akademik rapor.
- Paylaşım yalnız dosya yoluyladır; sunucu, hesap veya bulut senkronizasyonu yoktur ve öyle sunulmaz.
- Yerel veriler tarayıcı verisi temizlenirse kaybolabilir; arayüz bunu açıkça söyler ve .circuitmath.json yedeği önerir.

## Phase 8A — güncel kapsam (2026-12-07)

Kullanıcı Phase 8'i ikiye ayırdı: 8A gelişmiş komponentler/modeller ve yeni hazır devreler; 8B gerçek veriye dayalı akım animasyonu/gerilim renklendirmesi. Yalnız 8A yetkilidir. Önceki fazlar ve 50 şablon korunur. Genel MNA/NR/BE/trapez yolu, kararlı çok terminal pinleri, terminal akımları/güç ve gerçek Matematik/Kod kökeni esastır. Desteklenmeyen fiziksel davranışlar açıkça belirtilir. 8B, push/yayın ve global/korunan ayar değişimleri kapsam dışıdır. Aşağıdaki eski aşama kapsamları tarihseldir. Güncel kabul ve eksikler PROGRESS.md içindedir.


## Phase 7 — güncel kapsam (2026-12-07)

Kullanıcı Phase 7 hazır devre kütüphanesini yetkilendirdi. Phase 1–6 korunur; Matematik/Kod/Osiloskop için kullanıcı manuel tarayıcı onayı vardır. Yeni şablonlar ortak CircuitDocument ve genel MNA/transient yolundadır; immutable orijinalden bütün kimlikleri yeniden üretilen düzenlenebilir kopya açılır. Hazır kanallar gerçek düğümlere bağlıdır, grafik hesaplanmadan gösterilmez. Teorik katalog notları gerçek dinamik çözümden ayrı etiketlenir. Phase 8, push/yayın ve yeni komponent modelleri kapsam dışıdır. Aşağıdaki eski aşama sınırları tarihseldir. Son kabul kanıtı PROGRESS.md içindedir.


Durum: Phase 1–5 korunur; Phase 6 gerçek matematik/DAE ve kaynak kodu panelleri uygulandı. Doğrulama ve sınırlar PROGRESS.md içinde. Tarih: 2026-12-06.

## Amaç ve yetki sınırı

Üniversite elektronik ve devre teorisi eğitimi için tarayıcıda çalışan, düzenlenebilir devreler üzerinde genel matematiksel analiz yapan bir simülatör. Kullanıcı sıfırdan devre kurar, hazır devreyi değiştirir, parametreleri düzenler ve gerçek sonuçların denklemden koda dönüşümünü inceler.

Güncel kullanıcı yetkisi Phase 6'dır. Phase 1–5 genel motor/editör/dinamik osiloskop korunur. Gerçek trace üzerinden matematik/DAE, doğrulanmış topolojilerde ayrı analitik karşılaştırma ve aynı build'in gerçek kaynak kodu panelleri geliştirilir. Phase 6 sonunda durulur; Phase 7 hazır devre kütüphanesi başlatılmaz. Önceki yerel commit tamamlanmamıştır. Push/yayın ayrıca açık onay gerektirir. Harici yapay zekâ API'si, ücretli servis veya zorunlu backend yoktur.

## Değişmez gereksinimler

- Bütün özel ve hazır devreler aynı genel MNA motoruna gider. Şablon kimliğine göre üretim hesabı ve sabit dalga grafiği yasaktır. Analitik referanslar doğrulama içindir.
- Motor React/DOM'dan bağımsız modüler TypeScript sınırında çalışır. DC, transient, Newton-Raphson, Backward Euler ve trapez gerçek denklem çözümleridir. AC frekans analizi sonraki kapsamdır.
- Matematik gerçek topoloji, matrisler ve çözüm izlerinden; kod paneli çalıştırılan motorun gerçek kaynaklarından beslenir. Açıklanamayan bilgi uydurulmaz.
- SVG sembollerin pin kimlikleri kararlı, parametreleri birimli ve modelleri sürümlüdür. Modeli tamamlanmayan komponent simülasyona hazır gösterilmez.
- Varsayılan iki kanal, sınırsız sayıda eklenebilir/silinebilir kanal listesi bulunur; pratik kapasite ölçülerek raporlanır. Her kanal kalıcı kimlik, düzenlenebilir ad/renk, görünürlük, V/div, dikey konum ve bağımsız kırmızı (+)/siyah (-) problar taşır. V+ - V- ideal ölçümü devreyi yüklemez; siyah uçlar ortak toprak değildir. Eksik prob/geçersiz sonuç boş grafik verir.
- Akım noktaları, gerilim renkleri ve diyot durumu yalnızca geçerli simülasyon verisinden gelir. Animasyon kapatılabilir.
- Geçersiz topoloji, parametre, prob veya sayısal çözüm başarı gibi sunulmaz; eski sonuçlar güncel sonuç yerine kullanılamaz.

## Gereksinim haritası

| Şartname bölümü | Yetkili proje belgesi | Kabul kaydı |
| --- | --- | --- |
| 1 amaç, 2 teknoloji | PROJECT.md, ARCHITECTURE.md, DECISIONS.md | ROADMAP.md Phase 0–1 |
| 3 arayüz | DESIGN.md | ROADMAP.md Phase 1–2 |
| 4 komponentler | COMPONENTS.md | TESTING.md, Phase 3–4 ve 8 |
| 5 hazır devreler | CIRCUITS.md | TESTING.md, Phase 7–8 |
| 6 motor | ARCHITECTURE.md | TESTING.md, Phase 3–4 |
| 7 osiloskop | DESIGN.md, ARCHITECTURE.md | TESTING.md, Phase 5 |
| 8 matematik, 9 kod | ARCHITECTURE.md, DESIGN.md | TESTING.md, Phase 6 |
| 10 animasyon | DESIGN.md, ARCHITECTURE.md | ROADMAP.md Phase 8 |
| 11 kaydetme/paylaşma | ARCHITECTURE.md | ROADMAP.md Phase 9 |
| 12 hatalar | ARCHITECTURE.md | TESTING.md |
| 13 ajanlar | AGENTS.md, docs/agent-skills.md | docs/agent-progress.md |
| 14 fazlar | ROADMAP.md | PROGRESS.md |
| 15 kalıcı hafıza, 16 mevcut görev | Bu dokuz kök belge | PROGRESS.md |

## Belgelerin sorumluluğu

[ARCHITECTURE.md](ARCHITECTURE.md): sözleşmeler ve veri akışı. [DESIGN.md](DESIGN.md): etkileşimler. [COMPONENTS.md](COMPONENTS.md): model kapsamı. [CIRCUITS.md](CIRCUITS.md): şablon kataloğu. [ROADMAP.md](ROADMAP.md): sıralama ve kabul kapıları. [DECISIONS.md](DECISIONS.md): karar gerekçeleri ve belirsizlikler. [TESTING.md](TESTING.md): kanıt yöntemi. [PROGRESS.md](PROGRESS.md): mevcut ürün durumu.

Koordinasyon [AGENTS.md](AGENTS.md) içindedir. [docs/agent-progress.md](docs/agent-progress.md) görev sahipliğini tutar; PROGRESS.md ürün durumunu tutar. Eski kayıtlar silinmez. Kararların tek kaynağı kökteki DECISIONS.md'dir; ayrı docs/decisions.md oluşturulmaz. Kullanıcının açık kök dosya adları esas alınmıştır.

## Tamamlanma tanımı

Bir özellik ancak davranışı çalışıyor, uygun doğrulaması geçiyor, kapsam/model sınırları açıklanıyor ve ilgili doküman güncelleniyorsa tamamlanır. Bir fazın tamamlanması bütün gelecekteki modellerin var olduğu anlamına gelmez. Her faz önceki çalışan davranışı korur; henüz olmayan özellik açıkça bekliyor durumundadır.


## Phase 8A ürün kapsamı

12 yeni tür: potansiyometre, polarize C, lamba, NPN/PNP, NMOS/PMOS, op-amp, ideal transformatör, voltmetre, ampermetre, RL bobinli SPST röle. 30 yeni düzenlenebilir şablonla toplam80. Modeller/varsayımlar [Phase8A model sözleşmesinde](docs/models-phase8a.md). Matematik/Kod gerçek motor kaynaklarına, ölçümler bütün terminal akımları ve toplam güce bağlıdır. Phase8B animasyonu/gerilim renklendirmesi eklenmedi. Schmitt trigger statik modelin dinamik kararlılığı kanıtlanamadığı için çalışan kataloğa alınmadı.
