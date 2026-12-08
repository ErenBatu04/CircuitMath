---
name: math-explanation
description: "CircuitMath matematik panelinde gerçek motor denklemleri, MNA matrisleri, diferansiyel denklemler ve çözüm adımlarını açıklarken kullan."
---

# Motordan matematik açıklaması

1. Açıklanacak simülasyon çalışmasının kimliğini, netlist sürümünü, analiz ayarlarını ve kabul edilen adımını seç. Eski çalışmanın izlerini güncel devreyle birleştirme.
2. Bilinmeyen sırasını ve düğüm/komponent etiketlerini motorun eşleştirmesinden al. Matris elemanlarını gerçek damgalama kayıtlarıyla ilişkilendir.
3. Fiziksel denklem, ayrık zaman denklemi ve sayısal çözüm adımını ayrı göster. Newton iterasyonu veya entegrasyon yöntemi gerçekten kullanıldıysa parametre ve artıklarını açıkla.
4. SI birimleri ve işaretleri koru; ekrandaki yuvarlatmayı çözüm verisinden ayır. Görünür yuvarlatma nedeniyle artık farklıysa belirt.
5. Eksik izde bağımsız hesapla boşluk doldurma; hangi açıklamanın üretilemediğini söyle. Analitik eğitim örneğini motor çıktısı diye sunma.
6. Kaynak kodu panelinde gerçekten kullanılan modül/fonksiyona ve sürüme bağlan; temsili kodu gerçek çalışma kodu olarak gösterme.

Çıktı: veri kökeni, denklem ve matris eşleştirmesi, birimli sonuç, çözüm tanıları ve açıklanamayan alanlar. İz sözleşmesi üzerinde çalışırken [iz gereksinimlerini](references/trace.md) oku.
