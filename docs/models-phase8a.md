# Phase 8A model sözleşmeleri

Bu modeller eğitim içindir; belirli bir üreticinin SPICE kartı değildir. Bütün elemanlar aynı netlist, genel MNA, pivotlu doğrusal çözüm, Newton-Raphson ve transient BE/trapez yolundan geçer. Fiziksel kabul sınırları değişmez: absV=1e−8 V, absI=1e−10 A, relative=1e−7; güç sınırı 1e−10 W + relative·Σ|P|. Parametreler sonlu SI değerleridir; alan sınırları katalogdan, elektriksel ilişkiler motor doğrulamasından geçer.

## Terminal ve sonuç sözleşmesi

`ComponentDefinition.pins[]` iki/üç/dört/beş ve daha fazla kararlı pin kimliğini taşır. Kablo ve diferansiyel prob kimliğe bağlanır; dönüş/taşıma kimliği değiştirmez. Gerçek akımlar her pin için komponent içine pozitiftir. ΣIpin=0 ve P=ΣVpin·Ipin kullanılır. DC `terminalCurrents`, `terminalVoltages`, `operatingPoint`, `region`; transient aynı zaman indeksinde terminal akımları, güçler, çalışma noktaları ve bölge serilerini verir. Eski `voltage/current` alanları birincil ölçüm çiftidir: BJT C/E, MOS D/S, op-amp OUT/V−, trafo primer, pot A/B, röle bobini. Çok uçta bu çiftin V·I çarpımı toplam güç değildir.

## BJT — reciprocal Ebers–Moll

Pinler B,C,E. σ NPN için +1, PNP için −1. αF=βF/(βF+1), αR=βR/(βR+1). Transport doyma akımı Is ile αF·IES=αR·ICS=Is karşılıklılığı korunur.

IF=(Is/αF)·expm1(σ(VB−VE)/VT), IR=(Is/αR)·expm1(σ(VB−VC)/VT).

IC=σ(αF·IF−IR), IE=σ(−IF+αR·IR), IB=−IC−IE. Analitik Jacobian aynı üstel fonksiyonların türevlerinden kurulur. Kesim, ileri aktif, ters aktif ve doyum normalize BE/BC jonksiyon polariteleriyle etiketlenir. Etiket bir sabit .7 V eşiği değildir; çok küçük ileri bias akımı da üstel modeldedir.

Varsayılan Is=1e−14 A, βF=100, βR=1, VT=.02585 V; hepsi sonlu ve >0. Early etkisi, beta rolloff, kırılma, jonksiyon/depolama kapasitansı ve termal dinamik yoktur. Transient yarı statik I–V modeli kullanır. Üstel taşma başarı sayılmaz; limitör yalnız başlangıç/NR adımını sınırlar, kabul gerçek model artığıyla yapılır. .65 V başlangıç tahmini model gerilimi veya sabit sonuç değildir.

## MOSFET — Shichman–Hodges kanal modeli

Üç pin G,D,S; Bulk pini ve gövde etkisi desteklenmez. NMOS σ=+1, PMOS σ=−1. Eşik parametresi iki polaritede de pozitif büyüklüktür. Normalize düşük potansiyelli D/S ucu etkin source olur; ters D/S durumunda akım ve türevler birlikte yeniden eşlenir.

u=σ(VG−Vsource)−|VT|, w=σ(Vdrain−Vsource)≥0.

u≤0: I=0. 0≤w<u: I=β(uw−w²/2)(1+λw). w≥u: I=(β/2)u²(1+λw). Etkin drain akımı σI, source akımı −σI, IG=0. β zaten geometriyi içeren katsayıdır; ayrıca W/L uygulanmaz. Varsayılan |VT|=1 V (≥0), β=.001 A/V² (>0), λ=0 V⁻¹ (≥0). λ iki bölgede de aynı denklemde kullanılır; bölge sınırında akım/türev sürekliliği korunur.

Gövde diyodu, gövde etkisi, gate sızıntısı, kapasitans, kısa kanal ve yük depolama yoktur. Sıfır gate akımı floating gate'e referans sağlamaz. İki ideal λ=0 kanalın tam dengeli doyumu belirlenemeyen çıkış yaratabilir; singular hata gizli gmin ile örtülmez.

## Op-amp — sonlu ve beslemeli statik model

Pinler plus,minus,out,vp,vn. Vmid=(Vvp+Vvn)/2. Vtarget=clamp(Vmid+A0(Vplus−Vminus), Vvn+headroom, Vvp−headroom). Iout=(Vout−Vtarget)/Rout. Iplus=(Vplus−Vminus)/Rin, Iminus=−Iplus. Kaynaklayan çıkış akımı V+ beslemesinden, akım çeken çıkış V− beslemesine döner; toplam terminal akımı/güç gerçek besleme akımlarıyla tutarlıdır. Sıfır boşta akımlı sınıf B eğitim eşdeğeridir.

Varsayılan A0=1e5, Rin=1 GΩ, Rout=10 Ω (hepsi >0), headroom=0 V (≥0). Besleme sırası ve pay aralığı doğrulanır. Tüm terminal potansiyellerinin aynı miktarda ötelenmesi akımları değiştirmez. Çıkıştaki Rout düşümü dahil gerçek terminal çıkışı hesaplanır; iç hedef ile yüklenen çıkış farklıdır.

Bant genişliği, slew rate, gecikme, giriş ofseti, bias akımı, çıkış akım limiti yoktur. Tek beslemede sıfır diferansiyel giriş iç hedefi orta raya koyar; dual simetrik beslemede orta ray 0 V'dur. Negatif geri besleme gerçek bağlı sistemdir; ideal sanal kısa varsayımı motor denklemi yerine kullanılmaz. Pozitif geri beslemede birden fazla cebirsel kök olabilir; Newton kökü kararlılık kanıtı değildir. Bu modelle güvenilir dinamik Schmitt trigger şablonu sunulmaz.

## İdeal cebirsel transformatör

Pinler p1,p2,s1,s2; noktalar p1 ve s1. n=Np/Ns>0, varsayılan2. Vp=nVs, Is1=−nIp1, Ip2=−Ip1, Is2=−Is1. Tek ek primer akım bilinmeyeni ve ortak MNA satırı gerilim/akım oranlarını aynı damgada uygular. Pp+Ps=0; primer/sekonder arasında galvanik iletkenlik eklenmez.

DC'de aynı oran yalnız ideal cebirsel eşdeğerdir: fiziksel manyetik transformatörün DC çalıştığı anlamına gelmez; uyarı üretilir. Manyetizasyon, sonlu Lp/Ls, k/M, başlangıç manyetik enerjisi, kaçak, çekirdek doyumu ve kayıp modeli yoktur. Yalıtılmış sekonderin ortak modu tek başına belirlenmez; açık referans/yük bağlantısı gerekir. Örnekler referansı açıkça içerir. Orta uç örneği iki ideal transformatörün ortak primer/seri yarım sekonder eşdeğeridir; ortak çekirdek modeli iddiası yoktur.

## Diğer elemanlar

| Eleman | Gerçek model ve sınır |
| --- | --- |
| Potansiyometre A,W,B | R_AW=max(xR,Rmin), R_WB=max((1−x)R,Rmin). R=10 kΩ, x=.5, Rmin=.001 Ω; R,Rmin>0, 0≤x≤1, Rmin≤R. Uçta sonlu direnç açıkça gösterilir; uçta toplam direnç tam R yerine R+Rmin olabilir. |
| Polarize C (+/−) | Normal ideal C ile aynı dal, IC, BE/trapez ve E matrisi; C>0. Ters gerilim uyarısı, hasar/ESR/sızıntı yok. |
| Voltmetre A/B | V=VA−VB, IA=IB=0. Devreyi yüklemez ve floating düğüme gerilim yolu sağlamaz. |
| Ampermetre A/B | Seri ideal 0 V dal bilinmeyeni; IA=−IB. Paralel ideal gerilim bağlantısı çelişki/singular hata verebilir. |
| Lamba A/B | Sabit R>0, I=V/R, P=V²/R. Isıl direnç/ışık veya animasyon taklidi yok. |
| Röle CP/CN/COM/NO | Seri RL bobin; açık/kapalı sonlu dirençli SPST. |Icoil| çekme eşiğine erişince kapanır, bırakma eşiğine inince açılır; arada önceki durum korunur. Durum NR içinde sabittir, yalnız kabul sınırında ilerler. Olay çözünürlüğü gerçek zaman adımıdır; adaptif eşik lokalizasyonu yoktur. Gecikme/sıçrama/ark yoktur. |

Röle eşikleri dropout<pickup; Roff>Ron>0; bobin R,L>0. IC ve başlangıç kontak durumu belge parametresidir. DC kontak durumu aynı histerezis ve sınırlandırılmış tutarlılık döngüsüyle çözülür; tutarsız/kararsız kontak ağı başarılı gösterilmez. R/L bobin manyetik enerji .5LI² taşır; bağımsız R/L ayrıklaştırma ve durum testleri gerekir. Olaydaki algebraik yeniden çözüm depolanan C/L/bobin durumunu korur. Bu zaman ızgarası modeli fiziksel mekanik olay zamanını tam bulduğu iddiasında değildir.

## Kaynak kökeni ve bağımsız doğrulama

Model denklemlerinin yürütülebilir kaynağı `src/engine/advanced.ts`, damga/NR/BE/trapez/durum yaşam döngüsü `src/engine/transient.ts` içindedir. Matematik katmanı gerçek model denklemini ve kayıtlı matris/damgaları kullanır; Kod paneli aynı build'in gerçek kaynak metnini yükler. KCL bütün pinleri, güç ΣVI'yi kullanır. Çok portlu eleman sahte iki uçlu KVL dalına indirgenmez; bağlı kısıtlar MNA/DAE'de gösterilir.

Bağımsız testler: polarite ve çalışma bölgeleri, sonlu fark Jacobian, ortak potansiyel öteleme, ΣI=0 ve pasif güç, analitik kazanç/üstel/RC/RL, ideal trafo oranı/güç, yüklü pot bölücüsü, metrelere yükleme ve hata, röle histerezis/durum. Newton başarısı tek başına fiziksel kabul değildir. Kesin komutlar/sayılar ve performans PROGRESS.md'dedir.

Referans okuma (2026-12-07): [ngspice resmî dokümantasyonu](https://ngspice.sourceforge.io/docs.html), [ngspice MOS Level 1](https://nmg.gitlab.io/ngspice-manual/mosfets/mosfetmodels_nmos_pmos/moslevel1.html). Ebers–Moll ve uzun kanal kare kanunu model aileleri için kullanılır; buradaki kısıtlı eğitim denklemleri ngspice/üretici modelinin tam implementasyonu değildir. Op-amp, ideal trafo, röle ve sonlu uç direnci modelleri bu projenin açıkça tanımlanmış eşdeğerleridir.
