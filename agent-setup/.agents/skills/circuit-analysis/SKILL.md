---
name: circuit-analysis
description: "CircuitMath devrelerinde Kirchhoff, düğüm, çevre, DC ve AC analizi veya analitik referans hesabı gerektiğinde kullan."
---

# Devre analizi

1. Netlist, analiz türü, referans düğümü ve kaynak polaritelerini belirle. Eksik parametre veya bağlantı varsa dur ve eksikliği bildir.
2. SI birimlerine dönüştür; dal akımı yönlerini ve pasif işaret kuralını tanımla. İdeal ve gerçek model varsayımlarını ayır.
3. Düğüm analizinde KCL kur; ideal gerilim kaynağında süper düğüm veya MNA seç. Çevre analizini uygun düzlemsel devrede uygula; akım kaynağında süper çevre kullan. Bağımlı kaynakları koru.
4. Kararlı DC ile başlangıç anını ayır. Kondansatörü açık, bobini kısa devre kabul etmeden önce ideal kararlı DC koşullarını doğrula.
5. AC küçük işarette önce DC çalışma noktasını belirle; frekans, fazör işareti ve RMS/tepe konvansiyonunu belirt. Empedansların karmaşık kısmını koru.
6. KCL/KVL ve güç dengesiyle kontrol et. Analitik referansı üretim motorunun yerine koyma.

Çıktı: varsayımlar, denklemler, birimli sonuç, kontrol artıkları ve geçerlilik sınırı. Motor çalıştırılmadıysa analitik hesap olduğunu belirt.

AC veya başlangıç koşulu ayrıntısı gerektiğinde [konvansiyonları](references/conventions.md) oku. Motor değişikliklerinde `mna-solver`, karşılaştırmada `circuit-validation` kullan.
