---
name: project-memory
description: "CircuitMath proje kararlarını, görev sahipliğini, ilerlemeyi, tamamlanmış işleri ve sonraki adımları kalıcı proje dosyalarında tutarken kullan."
---

# Kalıcı proje belleği

1. Önce `docs/agent-progress.md` ve görevle ilgili en güncel karar kaydını oku. Tarihsel ifadeyi güncel gerçeklik kabul etme; çalışan ajanlar ve dosyalarla uzlaştır.
2. Ana koordinatör olarak görev başlamadan amaç, tek dosya sahibi, yazılabilir kapsam, kapsam dışı işler, bağımlılık, kabul ölçütü ve beklenen doğrulamayı kaydet. Uzman olarak yalnızca koordinatöre devir çıktısı ver.
3. Durumları bekliyor, çalışıyor, engelli, doğrulama bekliyor, tamamlandı olarak kullan. Tamamlandı için diff incelemesi ve uygun gerçek doğrulama kanıtı iste.
4. Mimari kararı gerekçesi, alternatifleri, etkilediği sözleşme ve geçersiz kılma koşuluyla `docs/decisions.md` içinde tut. Kullanıcı kararını tahminle değiştirme.
5. Sonraki adımı bağımlılık ve engeliyle yaz; tamamlanan işi gerekçesiz tekrar planlama. Dosya/komut bağlantısı ver; tüm sohbeti veya büyük logları kopyalama.
6. Dosyaya gizli bilgi ekleme. Oturum sonunda güncel durumu ve kalan belirsizliği kısa devir notuna dönüştür.

Kayıt biçimi gerektiğinde [bellek şemasını](references/records.md) oku. Bellek kaydı için kullanıcı dosya değişikliğini yasakladıysa dosya yazma; salt okunur sonuç ve kaydedilemeyen durumu bildir.
