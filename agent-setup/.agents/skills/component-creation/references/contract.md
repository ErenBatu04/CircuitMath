# Sözleşme kontrol listesi

Bu liste mevcut uygulama tiplerinin yerine yeni zorunlu alan adları tanımlamaz; uygulama başladığında ortak sözleşmeye eşleştir.

- Komponent: kararlı instance ID, type/model ID, sürüm, yerel konum/dönüş, parametreler, pin kimlikleri.
- Pin: kararlı terminal ID, yerel x/y, terminal rolü ve görünür etiket. İki terminale aynı ID verme.
- Parametre: sayısal temel değer, fiziksel boyut, gösterim birimi, aralık/sınır dahil bilgisi, varsayılan, gerekirse model kaynağı.
- Model: terminal sırası, desteklenen DC/AC/transient modları, durum değişkenleri, başlangıç koşulları, çalışma sınırları ve hata tanıları.
- Önek: m=milli, M=mega; büyük/küçük harf dönüşümüyle anlam bozma. İç hesapta biçimlendirilmiş metin kullanma.
- SVG: dışarıdan gelen işaretlemeyi güvenli kabul etme; script, olay işleyicisi ve harici kaynakları engelle. Yalnızca kontrollü sembol verisini render et.
