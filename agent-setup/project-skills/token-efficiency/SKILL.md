---
name: token-efficiency
description: "CircuitMath ajan görevlerinde bağlam tüketimini azaltmak, dar arama/okuma ve kısa devir düzenlemek veya mevcut RTK kullanımını seçmek için kullan."
---

# Bağlam ve görev verimliliği

1. Soruyu çözmek için gereken minimum dosya ve sözleşmeyi belirle. Önce `rg` ile dosya/metin ara, sonra ilgili bölümü oku; aynı değişmemiş içeriği tekrar okuma.
2. Bağımsız salt okunur kontrolleri grupla; bağımlı değişiklikleri seri yap. Büyük logları bağlama dökmeden hata çevresi ve özetini çıkar, kanıtı erişilebilir tut.
3. RTK zaten mevcutsa uygun komutlarda mevcut entegrasyonu kullan; global kurulum veya yapılandırma değiştirme. Yoksa standart araçlarla devam et. RTK kısaltması önemli tanıyı gizliyorsa ham ilgili çıktıyı incele.
4. Uzman görevini amaç, yazma kapsamı, bağımlılık, kabul ölçütü ve beklenen çıktı ile sınırla. Gereksiz ajan başlatma; tamamlanmış işi yalnızca yeni kanıt gerektiriyorsa tekrarla.
5. Alt ajan çıktısını sonuç, dosyalar, gerçek doğrulama, sınır ve kalan iş olarak kısa tut. Doğruluk veya başarısız test bilgisini token kazanmak için silme.
6. Caveman'i yalnızca kullanıcının açık manuel isteğinde ve erişilebilir talimatları okuyarak kullan. Context Mode'a bağımlılık oluşturma; yokluğunda iş akışı çalışmaya devam etsin.

Çıktı: gereken kanıtı koruyan kısa görev/sonuç. Daha önce okunmuş bir dosyayı yalnızca değişmişse veya eksik bölüm gerekiyorsa yeniden aç.
