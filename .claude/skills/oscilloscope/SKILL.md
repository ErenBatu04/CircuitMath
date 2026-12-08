---
name: oscilloscope
description: "CircuitMath dinamik çok kanallı diferansiyel prob, gerçek dalga grafiği, V/div, time/div, imleç, ham veriden ölçüm ve kanal performansı geliştirirken kullan."
---

# Osiloskop

1. Varsayılan iki, sabit sınırı olmayan ScopeChannel listesi tut. Her kanalın kalıcı kimliğini, monoton CH sırasını, adını, rengini, görünürlüğünü, çizgi stilini, V/div ve ofsetini koru; silme diğer kanalları değiştirmesin. Her kanala bağımsız kırmızı (+)/siyah (-) prob ata, V(+)−V(-) ölç; ortak toprak dayatma.
2. Pin/junction/wire referanslarını aynı kabul edilmiş sonucun terminal→node eşlemesine çöz. Tek DC/transient sonucundan kopyasız fark görünümü üret; kanal başına derleme/simülasyon yapma. Eksik/yüzen prob, başarısız/iptal veya eski elektriksel sonuç için açık boş durum göster. Bağlantı ve geometri değişiminde geçerli sonucu koru.
3. V/div, time/div, kanal ofseti ve görünür pencereyi simülasyon verisini değiştirmeyen görünüm ayarları olarak uygula. Kanal birimlerini, renklerini ve prob polaritesini göster.
4. İmleçte zaman ve kanal değerlerini belirt. En yakın örnek veya enterpolasyon yöntemini açıkça seç; örnek aralığı dışında değer uydurma.
5. Min/max, ortalama, RMS ve frekansı tanımlı zaman penceresinden hesapla. Yetersiz periyot, DC, aliasing veya düzensiz örnekleme durumunu tanıla.
6. Ekran için bucket ilk/son/min/max azaltmasını ölçüm kaynağı yapma. Gizli kanalı çizme; çok kanalda ölçüm ve çizimi iptal edilebilir parçalarda yürüt. Sabit kanal sınırı yerine gerçek süre/örnek/kanal benchmark'ını ve tarayıcı doğrulama sınırını raporla. DC yatay çizim aralığını fiziksel transient zaman gibi sunma.

Ölçüm veya örnek azaltma geliştirirken [ölçüm referansını](references/measurements.md) oku. Çıktı: prob çiftleri, veri/pencere, ölçüm yöntemi, birimler ve doğrulama.
