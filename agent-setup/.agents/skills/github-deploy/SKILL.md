---
name: github-deploy
description: "CircuitMath için yetkilendirilmiş Git işlemleri, güvenli commit, Vite build veya GitHub Pages hazırlığı ve yayınında kullan."
---

# Git ve Pages

1. Önce mevcut aşamayı ve kullanıcı yetkisini kontrol et. Projede Git veya uygulama yoksa kendiliğinden oluşturma; geliştirme/yayın yetkisini bu Skill'in varlığından çıkarma.
2. Mevcut durum, branch, remote ve diff'i oku. Kullanıcının değişikliklerini koru; yalnızca görev dosyalarını stage et. Reset/clean, force push veya toplu stage ile ilgisiz değişiklikleri dahil etme.
3. Sır, token, yerel ortam dosyası ve derleme çıktısını incele. Kimlik bilgilerini dosyaya/loga koyma. Commit öncesi gerekli doğrulamayı çalıştır ve somut davranışı anlatan kısa mesaj kullan.
4. Vite build için mevcut paket yöneticisi ve script'leri kullan. GitHub Pages hedefinde repo alt yolu/base, asset URL, rota yenileme ve statik barındırma sınırlarını doğrula.
5. Yayını somut build ve incelenebilir diff ile hazırla. Kullanıcının açık onayı olmadan push veya yayın yapma; önce hazır sonucu ve hedefi göster. Global Git ayarı veya güvenlik izni değiştirme.
6. Yetkilendirilmiş yayın sonrası gerçek URL, asset yüklenmesi ve ilgili kullanıcı akışını kontrol et. Başarısız CI veya Pages işlemini başarılı sayma.

Çıktı: değişen dosyalar, build/test sonuçları, commit/yayın durumu ve engeller. Pages hazırlığında [yayın kontrollerini](references/pages.md) oku.
