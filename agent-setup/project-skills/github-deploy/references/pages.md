# Pages kontrolleri

- Kullanıcı/kurum sitesi ile proje sitesini ayır; proje sitesinin repo alt yolu varsa Vite base ayarını buna göre doğrula.
- Mutlak kök asset yollarının alt yolda bozulmadığını build çıktısı üzerinden kontrol et.
- SPA yönlendirmesinin yenilemede 404 üretme davranışını değerlendir; gerekiyorsa hash routing veya belgelenmiş statik fallback seçimini kullanıcı akışıyla doğrula.
- Mevcut lockfile ve paket yöneticisini kullan; build sırasında gereksiz bağımlılık yükseltme yapma.
- Workflow izinlerini gereken en düşük seviyede tut; action sürümlerini mevcut proje standardına göre seç ve yayın aşamasında güncel resmî belgelerden doğrula.
- Onayda uzak hedef/branch ve yayın etkisi açık olsun. Önceki bir hazırlık isteğini push/yayın onayı sayma.
- Üretim URL'si doğrulanmadıysa durumu yalnızca hazırlanmış olarak raporla.
