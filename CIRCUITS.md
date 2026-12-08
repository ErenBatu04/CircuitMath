# Hazır devre kütüphanesi — Phase 8A

## Phase 9 — güncel kapsam (2026-12-07)

Kullanıcı Phase 9 kaydetme, açma, dışa aktarma ve paylaşımı yetkilendirdi. Phase 8B (gerçek veriye dayalı akım animasyonu ve gerilim renklendirmesi) kullanıcı kararıyla ertelendi ve geliştirilmedi. Phase 1–8A davranışları, 80 hazır devre ve genel MNA/NR/BE/trapez yolu değiştirilmeden korunur. Phase 10, push ve yayın kapsam dışıdır.

Hazır devreler değişmez kalır. Bir şablon açılınca düzenlenebilir kopya oluşur; bu kopya kaydedildiğinde yeni bir kayıt kimliği alır ve şablon kataloğu etkilenmez. Otomatik kayıt şablonu değil çalışma kopyasını saklar.

## Güncel katalog: 80 düzenlenebilir devre

Phase 7'nin önceki 50 devresi korunur; Phase 8A'da 30 devre eklenmiştir. Orijinaller immutable, açılan kopyaların belge/komponent/pin bağlantı/kablo/junction/kanal kimlikleri bağımsızdır. Hazır sonuç saklanmaz; her grafik ve sayısal değer genel motorda hesaplanır. Aşağıdaki eski Phase 7 kapsam notları tarihseldir.

| Yeni kategori | Adet | Hazır devreler |
| --- | --- | --- |
| BJT | 6 | NPN anahtar; PNP anahtar; ortak emitter; emitter follower; gerilim bölücülü bias; LED sürücü |
| MOSFET | 5 | NMOS anahtar; PMOS anahtar; ortak source; NMOS LED sürücü; CMOS inverter |
| Op-amp | 10 | Tersleyen; terslemeyen; takipçi; toplayıcı; fark; pratik sızıntılı integratör; seri dirençli türev alıcı; karşılaştırıcı; aktif alçak geçiren; aktif yüksek geçiren |
| Transformatör | 4 | İdeal yükseltici; ideal düşürücü; köprü doğrultucu; iki ideal trafoyla orta uç eşdeğeri |
| Ölçüm ve ek | 5 | Yüklü pot bölücüsü; NMOS/flyback bobin; voltmetre/ampermetre/lamba; röle kontrolü; NMOS/flyback röle sürücü |

Tüm yeni devrelerin varsayılan ve değiştirilmiş parametreli kopyaları gerçek motorla testlidir. BJT/MOSFET ölçümleri VBE/VCE/VGS/VDS, op-amp giriş/çıkış, trafo primer/sekonder ve röle bobini/yüküne gerçek bağımsız diferansiyel problarla bağlıdır. Simülasyon ayarları, eğitim notları ve model sınırlamaları belgeyle gelir. Röle sürücüsünde β=.02 A/V² seçilmiştir: önceki .001 değeri maksimum8 mA ile20 mA çekme eşiğini geçemediğinden bağımsız testte düzeltilmiştir; motor akım sonucu zorlanmamıştır.

Schmitt trigger eklenmedi: statik op-amp modeli kararlı dinamik histerezisi doğrulayamadı. Trafo ideal cebirsel, orta uç iki trafo eşdeğeridir; ortak çekirdek/karşılıklı endüktans iddiası yoktur. İntegratörün1 MΩ DC geri beslemesi ve türev alıcının seri1 kΩ direnci açıktır. Tam model denklemleri ve varsayımlar [model sözleşmelerinde](docs/models-phase8a.md).

## Önceki Phase 7 kataloğu (50)


50 düzenlenebilir şablon; bütün grafik/denklem/sonuçlar ortak genel motordan üretilir. Varsayılan kanallar bağlı gelir. Katalog teorisi ilk değerlerin eğitim referansıdır, değiştirilen devrenin gerçek çözümü değildir. Her açılış belge/komponent/kablo/düğüm/kanal kimliklerini yeniden üretir.

## Temel devreler (13)

- Tek dirençli DC devre (`dc-resistor`): 10 V / 1 kΩ = 10 mA. Pozitif güç dirençte tüketimdir.
- Seri direnç devresi (`series`): Eşit 1 kΩ dirençler 10 V gerilimi ikiye böler; akım 5 mA.
- Paralel direnç devresi (`parallel`): Her iki dirençte 10 V vardır; kollar 10 mA ve 5 mA çeker.
- Seri-paralel karma devre (`mixed`): R2∥R3=500 Ω; çıkış 10/3 V.
- Gerilim bölücü (`divider`): Vout=Vin R2/(R1+R2)=20/3 V.
- Akım bölücü (`current-divider`): 10 mA iletkenlik oranıyla bölünür; kollar 20/3 mA ve 10/3 mA.
- Çok düğümlü Kirchhoff devresi (`kirchhoff-nodes`): Düğüm akımlarının işaretli toplamı sıfırdır; simetrik orta düğümler 5 V.
- Çok çevreli Kirchhoff devresi (`kirchhoff-loops`): Çevre denklemleri gerçek bağlantı grafiğinden türetilir; köprü kolunda simetride akım sıfırdır.
- Thevenin eşdeğeri (`thevenin`): 10 V ve iki 1 kΩ bölücünün port eşdeğeri Vth=5 V, Rth=500 Ω. RL=1 kΩ ile Vout=10/3 V. Bu eşdeğer öğretim örneğidir; otomatik port çıkarımı yapılmaz.
- Norton eşdeğeri (`norton`): Thevenin Vth=5 V/Rth=500 Ω ile eşdeğer In=10 mA, Rn=500 Ω; yük gerilimi 10/3 V. Otomatik eşdeğer çıkarımı yoktur.
- Wheatstone köprüsü (`wheatstone`): Dengeli köprüde R1/R2=R3/R4 olduğundan orta düğümler eşittir ve köprü akımı sıfırdır.
- Süperpozisyon örneği (`superposition`): Doğrusal ağda Vout=(10+5)/3=5 V. Kaynakları tek tek 0 V yaparak katkıları manuel inceleyin; otomatik süperpozisyon analizi yoktur.
- Maksimum güç transferi örneği (`max-power`): RL=Rs=1 kΩ koşulunda yük gücü V²/(4Rs)=25 mW olur. RL değerini değiştirerek karşılaştırın; otomatik sweep yoktur.

## Kırpıcılar (10)

- Pozitif seri kırpıcı (`positive-series`): Pozitif yarı dalga geçirilmez; adlandırma kaldırılan yarı dalgayı belirtir. Sonlu Ron=1 Ω, Vf=.7 V ve g_off ile model kullanılır. Giriş 5 Vtepe, 50 Hz.
- Pozitif DC kaynaklı seri kırpıcı (`positive-series-bias`): Pozitif yarı dalga geçirilmez; adlandırma kaldırılan yarı dalgayı belirtir. Sonlu Ron=1 Ω, Vf=.7 V ve g_off ile model kullanılır. Bias kaynağı 2 V; eşik kaynak polaritesiyle birlikte değişir.
- Pozitif paralel kırpıcı (`positive-parallel`): Pozitif yarı dalga sınırlanır; adlandırma kaldırılan yarı dalgayı belirtir. Sonlu Ron=1 Ω, Vf=.7 V ve g_off ile model kullanılır. Giriş 5 Vtepe, 50 Hz.
- Pozitif DC kaynaklı paralel kırpıcı (`positive-parallel-bias`): Pozitif yarı dalga sınırlanır; adlandırma kaldırılan yarı dalgayı belirtir. Sonlu Ron=1 Ω, Vf=.7 V ve g_off ile model kullanılır. Bias kaynağı 2 V; eşik kaynak polaritesiyle birlikte değişir.
- Negatif seri kırpıcı (`negative-series`): Negatif yarı dalga geçirilmez; adlandırma kaldırılan yarı dalgayı belirtir. Sonlu Ron=1 Ω, Vf=.7 V ve g_off ile model kullanılır. Giriş 5 Vtepe, 50 Hz.
- Negatif DC kaynaklı seri kırpıcı (`negative-series-bias`): Negatif yarı dalga geçirilmez; adlandırma kaldırılan yarı dalgayı belirtir. Sonlu Ron=1 Ω, Vf=.7 V ve g_off ile model kullanılır. Bias kaynağı -2 V; eşik kaynak polaritesiyle birlikte değişir.
- Negatif paralel kırpıcı (`negative-parallel`): Negatif yarı dalga sınırlanır; adlandırma kaldırılan yarı dalgayı belirtir. Sonlu Ron=1 Ω, Vf=.7 V ve g_off ile model kullanılır. Giriş 5 Vtepe, 50 Hz.
- Negatif DC kaynaklı paralel kırpıcı (`negative-parallel-bias`): Negatif yarı dalga sınırlanır; adlandırma kaldırılan yarı dalgayı belirtir. Sonlu Ron=1 Ω, Vf=.7 V ve g_off ile model kullanılır. Bias kaynağı -2 V; eşik kaynak polaritesiyle birlikte değişir.
- Çift taraflı kırpıcı (`double-clipper`): Çıkış yaklaşık ±2.7 V ile sınırlanır; sonlu iletim direnci nedeniyle eşik ötesinde küçük eğim vardır.
- Zener diyotlu gerilim sınırlayıcı (`zener-limiter`): Pozitif kırılma yaklaşık 5.1 V, negatif ileri iletim yaklaşık −.7 V. Sonlu Ron/kaçak modele dahildir.

## Kenetleyiciler (4)

- Pozitif kenetleyici (`positive-clamper`): Çıkış pozitif yöne kaydırılır. RC=1 s ≫ T=.02 s; ilk şarj geçişi ile son çevrimdeki kenetleme farklıdır. Diyot düşümü ve yük ripple oluşturur.
- DC kaynaklı pozitif kenetleyici (`positive-clamper-bias`): Bias 2 V; alt kenet seviyesi yaklaşık 1.3 V. RC=1 s; ilk geçiş ve periyodik yerleşme ayrı incelenir.
- Negatif kenetleyici (`negative-clamper`): Çıkış negatif yöne kaydırılır. RC=1 s ≫ T=.02 s; ilk şarj geçişi ile son çevrimdeki kenetleme farklıdır. Diyot düşümü ve yük ripple oluşturur.
- DC kaynaklı negatif kenetleyici (`negative-clamper-bias`): Bias -2 V; üst kenet seviyesi yaklaşık -1.3 V. RC=1 s; ilk geçiş ve periyodik yerleşme ayrı incelenir.

## Doğrultucular (6)

- Pozitif yarım dalga doğrultucu (`positive-half-wave`): Pozitif yarı dalga geçirilir; çıkışın tekrar frekansı 50 Hz. Sonlu diyot düşümüyle tepe yaklaşık 4.3 V; ideal sıfır düşüm ortalama referansı 1.5915494309189535 V, gerçek model bununla aynı değildir.
- Negatif yarım dalga doğrultucu (`negative-half-wave`): Negatif yarı dalga geçirilir; çıkışın tekrar frekansı 50 Hz. Sonlu diyot düşümüyle tepe yaklaşık -4.3 V; ideal sıfır düşüm ortalama referansı -1.5915494309189535 V, gerçek model bununla aynı değildir.
- Tam dalga köprü doğrultucu (`bridge`): İki diyot seri iletir; tepe yaklaşık 10−1.4=8.6 V, tekrar frekansı 100 Hz. Trafo taklit edilmez.
- Kondansatör filtreli yarım dalga doğrultucu (`half-filter`): C=100 µF ve RL=10 kΩ ile RC=1 s. Kondansatör tepelerde şarj olur; arada boşalır. Ripple yaklaşık I/(f_r C), f_r=50 Hz; bu küçük ripple referansıdır.
- Kondansatör filtreli köprü doğrultucu (`bridge-filter`): C=100 µF ve RL=10 kΩ ile RC=1 s. Kondansatör tepelerde şarj olur; arada boşalır. Ripple yaklaşık I/(f_r C), f_r=100 Hz; bu küçük ripple referansıdır.
- Zener diyotlu gerilim regülatörü (`zener-regulator`): Zener ters kırılmada yaklaşık 5.1 V sağlar. Seri direnç akımı yük ve zener arasında bölünür; kaynak/yük değişiminde regülasyon koşulu kontrol edilmelidir.

## Dinamik devreler (11)

- RC şarj devresi (`rc-charge`): RC=1 ms; vC=1−exp(−t/RC), user vC0=0.
- RC deşarj devresi (`rc-discharge`): Kaynak yok; user vC0=1 V. vC=exp(−t/RC), RC=1 ms.
- AC kaynaklı RC devresi (`rc-ac`): RC=1 ms; sinüzoidal geçici rejim sonrasında çıkış genliği/fazı düşük geçiren transferle belirlenir.
- RL geçici rejim devresi (`rl-step`): L/R=1 ms; iL=1 mA(1−exp(−t/τ)), vL=exp(−t/τ).
- RL doğal tepki devresi (`rl-natural`): Başlangıç iL=1 mA; iL=i0 exp(−tR/L). Kaynaksız enerji dirençte harcanır.
- AC kaynaklı RL devresi (`rl-ac`): L/R=1 ms; bobin gerilimi yüksek frekanslarda girişe yaklaşır.
- Seri RLC devresi (`rlc-series`): L=.1 H,C=100 µF; ω0=1/√LC=316.2277660168379 rad/s; α=R/2L=100. α ile ω0 karşılaştırılarak sönüm sınıfı doğrulanır.
- Aşırı sönümlü RLC (`rlc-over`): L=.1 H,C=100 µF; ω0=1/√LC=316.2277660168379 rad/s; α=R/2L=500. α ile ω0 karşılaştırılarak sönüm sınıfı doğrulanır.
- Kritik sönümlü RLC (`rlc-critical`): L=.1 H,C=100 µF; ω0=1/√LC=316.2277660168379 rad/s; α=R/2L=316.2277660168379. α ile ω0 karşılaştırılarak sönüm sınıfı doğrulanır.
- Az sönümlü RLC (`rlc-under`): L=.1 H,C=100 µF; ω0=1/√LC=316.2277660168379 rad/s; α=R/2L=50. α ile ω0 karşılaştırılarak sönüm sınıfı doğrulanır.
- Paralel RLC devresi (`rlc-parallel`): Paralel RLC: α=1/(2RC)=50 s⁻¹, ω0≈316.23 rad/s. Başlangıç vC=iL=0; bağlı DAE çözülür.

## Filtreler (6)

- RC alçak geçiren filtre (`rc-low`): Çıkış C üzerindedir; fc=1/(2πRC). Transient tek frekanslı sinüs kullanılır; AC sweep/Bode motoru yoktur.
- RC yüksek geçiren filtre (`rc-high`): Çıkış R üzerindedir; fc=1/(2πRC). Transient tek frekanslı sinüs kullanılır; AC sweep/Bode motoru yoktur.
- RL alçak geçiren filtre (`rl-low`): Çıkış R üzerindedir; fc=R/(2πL). Transient tek frekanslı sinüs kullanılır; AC sweep/Bode motoru yoktur.
- RL yüksek geçiren filtre (`rl-high`): Çıkış L üzerindedir; fc=R/(2πL). Transient tek frekanslı sinüs kullanılır; AC sweep/Bode motoru yoktur.
- RLC bant geçiren filtre (`rlc-bandpass`): Seri RLC, çıkış R. f0=1/(2π√LC). Transient tek frekanslı sinüs kullanılır; AC sweep/Bode motoru yoktur.
- RLC bant durduran filtre (`rlc-notch`): Çıkış seri LC toplamıdır. Rezonansta ideal LC toplam empedansı sıfır olur; f0=1/(2π√LC). Transient tek frekanslı sinüs kullanılır; AC sweep/Bode motoru yoktur.

## Destek sınırları

Orta uçlu trafo doğrultucu eklenmedi: fiziksel transformatör modeli yok. BJT/MOSFET/op-amp/trafo şablonları Phase8 sonrasıdır. Zener mevcut doğrulanmış modele dayanır. Frekans taraması/Bode/otomatik Thevenin-Norton-port veya süperpozisyon analiz düğmesi yoktur; bunlar eğitim notu ve düzenlenebilir devrelerdir.

## Tarihsel plan

# Hazır devre kütüphanesi

Durum: kullanıcıya sunulan hazır şablon kütüphanesi Phase 7 planıdır. Phase 4 tests/transient-fixtures.ts ve transient-engine.test.ts içinde kırpıcı/kenetleyici/doğrultucu dahil bağımsız doğrulama devreleri vardır; bunlar test verileridir ve hazır devre menüsü tamamlanmış sayılmaz. Üretim motoru bu kimliklere göre özel hesap yapmaz.

## Şablon sözleşmesi

Şablonlar sürümlü CircuitDocument/netlist verisidir: templateId, sürüm, kategori, açıklama, gereken model/analiz yetenekleri, komponent/pin/kablo/junction verisi, başlangıç ayarları ve önerilen prob noktaları. Orijinal kayıt immutable'dır. Açma işlemi yeni documentId ve instance kimlikleri üretir, kullanıcı kopyasını düzenler. Yeni boş devre aynı menü ve aynı veri modeliyle açılır.

Önerilen prob noktaları kendiliğinden bağlı kanal sayılmaz; kullanıcı bağlantıyı seçmeden osiloskop boştur. Komponent ekleme/silme, değer değiştirme ve yeniden kablolama genel editör komutlarıdır. Şablon kimliği çözücüye özel dal seçtiremez. Üretim grafiği daima güncel netlistten hesaplanır; test fixture'ındaki beklenen değerler kullanıcı sonucu olarak yüklenmez.

## Katalog ve bağımlılıkları

| Kategori | Şablonlar | Gerekli yetenek | Hedef |
| --- | --- | --- | --- |
| Temel | Seri direnç; paralel direnç; karma devre; gerilim bölücü; akım bölücü | R, DC V/I, ground | 7 |
| Devre teorisi | Thevenin; Norton; süperpozisyon; Wheatstone köprüsü | Genel DC ağı; test kaynağı ve port tanımları | 7 |
| Kırpıcı | Pozitif seri; negatif seri; pozitif paralel; negatif paralel; DC kaynaklı seri kırpıcılar; DC kaynaklı paralel kırpıcılar; çift yönlü kırpıcı | Dalga kaynağı, R, diyot, DC bias | 7 |
| Kenetleyici | Pozitif; negatif; DC kaynaklı pozitif; DC kaynaklı negatif kenetleyici | C, diyot, kaynak; IC/yerleşme süresi | 7 |
| Doğrultucu | Yarım dalga; tam dalga; köprü; kondansatör filtreli doğrultucu | Diyot, C, dalga kaynakları; merkez uçlu sürümde transformatör | 7; trafo sürümü 8 |
| Zener | Zener gerilim regülatörü; zener sınırlayıcı | Ters kırılması doğrulanmış zener modeli | 8 |
| Dinamik | RC; RL; seri RLC; paralel RLC | C/L, transient yöntemleri | 7 |
| Filtre | Alçak geçiren; yüksek geçiren; bant geçiren; bant durduran | Pasif RLC ve transient; frekans taraması sonraki kapsam | 7 |
| Transistör | BJT anahtarlama; ortak emetör yükselteç; MOSFET anahtarlama | Doğrulanmış BJT/MOSFET | 8 |
| Op-amp | Eviren; evirmeyen; toplayıcı; integral alıcı; türev alıcı | Op-amp, besleme rayları; C ve transient | 8 |

Phase 7 bütün listenin çalıştığını iddia etmez. Phase 8 modellerine bağlı kayıtlar planlandı/engelli gösterilir; yalnızca çalışan ve test edilen şablonlar açılabilir. Her DC bias kırpıcının polarite varyantı ayrı metadata/bağlantı verisiyle tarif edilir.

## Akademik kapsamın sınırları

- Thevenin/Norton şablonu öğretici kaynak/ağ/port içerir. Eşdeğerin otomatik çıkarılması ancak açık port ve açık/kısa/test-kaynağı analizleri genel motorla doğrulanırsa sunulur. Kısa devre akımı ideal kaynakla çelişiyorsa tanı gerekir.
- Süperpozisyon yalnızca doğrusal devre/modelde geçerlidir; bağımsız kaynaklar uygun biçimde sıfırlanır, bağımlı kaynaklar korunur. Doğrusal olmayan diyot ağına doğrudan uygulanmaz.
- Tam dalga merkez uçlu trafo sürümü Phase 8'e bağlıdır. Phase 7'de eşdeğer iki zıt fazlı kaynak kullanılacaksa bu ideal eşdeğer açık etiketlenir; transformatör varmış gibi gösterilmez.
- Filtrelerin zaman alanı tepki/kararlı sinüs ölçümü yapılabilir. Genel AC frekans taraması yol haritası dışındaki sonraki uzantıdır.
- İntegral/türev alıcıda başlangıç koşulları ve ideal model sınırları; kenetleyicide zaman sabiti ve periyodik yerleşme açık ayarlardır.

Her şablon için topoloji geçerliliği, bağımsız referans, parametre değişimiyle yeniden çözüm, kimliklerin yeniden üretimi, orijinalin korunması, JSON round-trip (Phase 9) ve ortak motor yolu kabulü gerekir. Karşılaştırmalı testler [TESTING.md](TESTING.md) içindedir.
