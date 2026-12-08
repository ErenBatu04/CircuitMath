# Açıklama izi gereksinimleri

- Çalışma kimliği, netlist/model sürümü, analiz türü ve ayarlar.
- Referans düğümü, bilinmeyen indeksleri, dal akımı yönleri ve fiziksel birimler.
- Eleman bazında matris/sağ taraf katkıları; gerekirse seyrek giriş listesi.
- Zaman, h, yöntem, kabul/red durumu ve kullanılan geçmiş durum.
- Newton iterasyon numarası, artık normu, düzeltme normu, ölçekler ve sönümleme.
- Çözüm vektörü, hata tanısı ve ilgili gerçek kaynak kodu konumu/sürümü.

İzler büyükse seçili zaman/iterasyonu tembel yükle. Sunum katmanı motorun ham matrisini değiştirmesin; görüntü sıralaması dönüşümünü ayrıca sakla. Yakınsamayan iterasyonları nihai çözümle karıştırma.
