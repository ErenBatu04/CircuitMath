---
name: circuit-template
description: "CircuitMath kütüphanesine düzenlenebilir netlist tabanlı örnek devre eklerken veya hazır devreleri doğrularken kullan."
---

# Düzenlenebilir hazır devre

1. Öğretim hedefini ve desteklenen analiz/modelleri seç. Ortak netlist, pin ve komponent sözleşmelerinden üret; ayrı bir hazır-devre veri modeli kurma.
2. Komponent kimliklerini, parametreleri, bağlantıları, toprağı ve kaynak polaritelerini tanımla. Başlangıç koşullarını ve analiz ayarlarını devre verisinde tut.
3. Yeni ve hazır devreyi aynı açma/düzenleme/kaydetme akışından geçir. Kullanıcı bir elemanı değiştirince yeni netlist genel motorda yeniden çözülsün.
4. Hazır dalga, sabit simülasyon sonucu, devre kimliğine özel formül veya gizli sonuç önbelleği ekleme. Analitik beklenen değerleri yalnızca test fikstüründe ayrı tut.
5. Bağlantı bütünlüğü, model desteği ve örneklerin seri açılışta kimlik çakışması üretmediğini doğrula. Orijinal şablonu değiştirmeden kullanıcı kopyası oluştur.
6. En az bir parametreyi değiştirerek çözüme etkisini doğrula; kaydet/aç turunda devre eşdeğerliğini karşılaştır. Başarısız örneği çalışan örnek gibi listeleme.

Çıktı: amaç, netlist konumu, model gereksinimleri, düzenlenebilirlik ve gerçek motor doğrulaması. Motor henüz yoksa yalnızca veri/sözleşme taslağını raporla. Analitik kontrol için `circuit-validation` kullan.
