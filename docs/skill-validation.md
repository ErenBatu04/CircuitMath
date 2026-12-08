# CircuitMath Skill doğrulama — 2026-12-06

## Sonuç

12 projeye özel Skill ve 8 teknik referans `agent-setup/project-skills` altında oluşturuldu. Hedef `.agents/skills` içine gerçek yazma girişimi izin politikası tarafından reddedildi. İzin/global ayar değiştirilmedi. Hazırlama tamamlandı; hedefe yerleştirme ve otomatik keşif engelli/doğrulanmadı.

AGENTS.md alternatif koordinasyonu, en fazla 3 alt ajanı, tamamlanan işi tekrarlamamayı ve Skill eşleştirme yolunu içerir. Mevcut `.codex/config.toml` ve rol TOML dosyaları değiştirilmedi.

## Yöntem ve sınırlar

- Kullanıcının istediği skill-creator rehberi tamamıyla okundu; kısa tetikleyici açıklama, görev odaklı gövde ve koşullu references yaklaşımı uygulandı.
- İstek yalnızca CircuitMath kapsamında olduğu için kişisel/global Skill deposuna kurulum yapılmadı. Projede Git deposu yok; yeni depo, commit veya push oluşturulmadı. Dosyalar uzak Git ile eşitlenmiş değildir.
- Resmî konum kaynağı: https://developers.openai.com/codex/skills (https://learn.chatgpt.com/docs/build-skills adresine yönlendi). Belgede `$CWD/.agents/skills` ve YAML name/description belirtildi. Bu dokümantasyon kanıtıdır; yerel sürümün gerçek taramasının kanıtı değildir.
- `python -c "import yaml; ..."` çalıştırma girişimi WindowsApps python.exe erişim hatasıyla başarısız oldu. Rehberin `init_skill.py` ve `quick_validate.py` araçları çalıştırılamadı; resmî doğrulayıcıdan geçtiği iddia edilmez. Yeni bağımlılık kurulmadı.
- Dosyalar elle üretildi. Frontmatter yalnızca basit `name` ve çift tırnaklı `description` içerir; bağımlılıksız kontrol bu dar, geçerli YAML alt kümesini denetler. Genel amaçlı YAML ayrıştırıcı testi değildir. İsteğe bağlı UI metadata dosyası eklenmedi.

## Yapısal doğrulama

Komut: `node docs/validate-project-skills.cjs`

Sonuç: çıkış kodu 0; 12 PASS, 8 çözülen referans, 0 hata. Kontroller: tam 12 klasör, ad/klasör eşleşmesi, frontmatter alanları, açıklama uzunluğu, gövde sınırı, TODO yokluğu, referans dosyaları, tüm 12 rol ve Skill'in eşleştirmede bulunması.

İlk doğrulama çalışması kontrol betiğinde yanlış regex grup indeksinden dolayı başarısız oldu. Betik düzeltildi; tekrar çalışma yukarıdaki 0 hata sonucunu verdi. İlk başarısızlık Skill içerik hatası değildi ve gizlenmedi.

## Bağımsız kullanım kontrolü

Yeni genel alt ajan `skill_acceptance`, geçmiş sohbet aktarılmadan salt okunur görevle çalıştırıldı. `mna-solver`, `oscilloscope`, `math-explanation` ve referanslarını gerçek komutla okudu; PowerShell aritmetik kontrolünü çıkış kodu 0 ile çalıştırdı.

| Senaryo | Gerçek sonuç | Değerlendirme |
| --- | --- | --- |
| C=2 µF, h=1 ms, v_prev=3 V, i_prev=0.2 mA | BE: i=0.002v−0.006 A; trapez: i=0.004v−0.0122 A | Birim ve geçmiş kaynak işaretleri doğru |
| CH1=(8−3), CH2=(7−9) V | CH1=5 V, CH2=−2 V; CH1 tersinde −5 V, CH2 değişmedi | Diferansiyel/kanal bağımsızlığı doğru |
| Sabit 4 V | RMS=4 V; AC RMS=0 V; DC için periyodik frekans uygulanamaz | Uydurma frekans yok |
| Gerilim sonuçları var, Newton izi yok | Matris/iterasyon üretmedi; eksik iz durumunu bildirdi | Veri kökeni korundu |

Koordinatör sonuçları referans formülleriyle karşılaştırdı; dört senaryo tutarlı. Bu üç Skill için sınırlı davranış kanıtıdır; 12 Skill'in tamamının uygulama entegrasyon testi değildir. Simülasyon motoru çalıştırılmadı veya oluşturulmadı.

Alt ajan tamamlanmış sonuç döndürdü; durdurma çağrısı `previous_status.completed` durumunu doğruladı. Araç ayrı kapatma/slot silme sunmadığı için kapatılmış/silinmiş iddiası yoktur.

## Keşif ve kalan iş

`Test-Path .agents/skills` sonucu False. Dolayısıyla hazırlanmış dosyalar belgelenmiş otomatik keşif konumunda değildir. Aktif oturum Skill listesinde yeni adların yüklendiği doğrulanmadı. Açık dosya yoluyla alt ajana aktarım çalıştı.

Manuel kopyalama komutları ve rol eşleştirmeleri `docs/agent-skills.md` içindedir. Kullanıcı kopyaladıktan sonra hedef üzerinde aynı betik çalıştırılmalı ve gerçek Skill seçicisinde adlar gözlenmelidir. Seçicide görünme ile dosya doğrulamasını ayrı kaydet.

React, npm paketi, uygulama kodu, Git deposu veya yayın oluşturulmadı. Sonraki kullanıcı talimatı bekleniyor.
