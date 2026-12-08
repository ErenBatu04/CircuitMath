---
name: code-review
description: "CircuitMath TypeScript değişikliklerinde tip güvenliği, modülerlik, test edilebilirlik, hata yönetimi ve güvenlik incelemesi için kullan."
---

# Kod incelemesi

1. İnceleme kapsamını, kararlı diff'i ve ilgili sözleşmeleri belirle. Başkasının devam eden dosyasını değiştirme; gerekirse sahibinden kararlı çıktı bekle.
2. Bulguları kullanıcı etkisi ve somut dosya konumuyla önceliklendir. Varsayımsal stil tercihlerini hata diye sunma; kanıt ile belirsizliği ayır.
3. TypeScript sınırlarında unknown değerleri daralt; any, unsafe cast, null varsayımı ve birim karışmasını denetle. Dış netlist ve paylaşılan veriyi çalışma zamanında doğrula.
4. Motor, serileştirme ve UI sorumluluklarını ayır; gizli ortak mutable state, döngüsel bağımlılık, eski simülasyon sonucu ve zamanlama yarışlarını incele.
5. Sayısal hata/tekillik/yakınsamama durumlarının tipli ve görünür aktarıldığını doğrula. Hataları yutan catch veya sahte varsayılan sonuçları işaretle.
6. SVG/HTML girdisi, dosya içe aktarma, URL/paylaşma verisi ve sırların loglanmasını incele. Girdiyi kod olarak çalıştırma; çıktı boyutu ve kaynak tüketimi sınırlarını değerlendir.
7. Değişen davranışa uygun anlamlı test kanıtını değerlendir. Çalıştırmadığın testi çalışmış gösterme; kod yoksa bulgu uydurma.

Çıktı: önem sırasıyla bulgular, konum ve etkisi, doğrulama kanıtı, açık riskler. Bulgu yoksa bunu söyle ve incelemenin sınırını belirt. İnceleme isteği düzeltme yetkisi vermiyorsa yalnızca raporla.
