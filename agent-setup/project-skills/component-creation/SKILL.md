---
name: component-creation
description: "CircuitMath için SVG elektriksel sembol, kararlı pin, birimli parametre veya simülasyon modeli oluştururken ve değiştirirken kullan."
---

# Komponent oluşturma

1. Ortak komponent ve model sözleşmesini oku; alanları bağımsız bir şemayla çoğaltma. Yeni ortak tipleri koordinatöre seri değişiklik olarak bildir.
2. Tür kimliği, sürüm, varsayılan parametre, SI temel değeri, gösterim birimi ve geçerli aralığı belirle. Sayısal girişte NaN, sonsuz, boş ve belirsiz birim öneklerini reddet.
3. SVG sembolünü yerel koordinatlarda çiz; pin kimliklerini sıralama veya görüntü etiketinden bağımsız sabit tut. Görsel pin ucu, bağlantı hitbox'ı ve elektriksel terminal aynı dönüşümü kullansın.
4. Döndürme, taşıma ve zoom sonrası pin koordinatlarını doğrula. Wire bağlantısını ekran pikseline değil kararlı pin kimliğine bağla. Polarite ve terminal sırasını görünür kıl.
5. Modeli genel motora uygun damga/akım/gerilim sözleşmesine bağla. Desteklenmeyen modeli açıkça bildir; görsel sembol var diye hesap desteği varmış gibi sunma.
6. Parametre düzenlemede undo/redo ve serileştirme bütünlüğünü koru. Kaydedip yeniden açınca kimlik, değer, birim ve terminal eşleşmesini karşılaştır.

Çıktı: sembol/pin/parametre/model değişiklikleri, desteklenen analizler ve doğrulama kanıtı. Sözleşme ayrıntısı gerektiğinde [kontrol listesini](references/contract.md) oku. Tuval etkileşimi sahibinin dosyalarını koordinasyonsuz değiştirme.
