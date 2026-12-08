---
name: circuit-validation
description: "CircuitMath motorunu analitik referans, Kirchhoff artıkları, bağlantı hataları, hata toleransı ve yakınsama açısından doğrularken kullan."
---

# Devre doğrulama

1. Netlist/model sürümünü ve analiz ayarlarını sabitle. Beklenen sonucu motordan bağımsız analitik yöntem veya güvenilir referanstan çıkar.
2. Mutlak ve bağıl toleransı fiziksel birim ve problem ölçeğiyle gerekçelendir. Genel karşılaştırma: |sonuç−referans| ≤ absTol + relTol·|referans|; sıfır çevresinde absTol belirleyicidir.
3. DC direnç ağı, RC/RL geçişi, RLC ve doğrusal olmayan çalışma noktaları için göreve uygun küçük testleri seç. Tüm devrelerin genel motor yolunu kullandığını doğrula.
4. KCL/KVL ve güç dengesini ham sonuçlarla denetle. Transient enerji değişimini kaynak gücü ve kayıplarla karşılaştır; depolama varken toplam gücü yanlışlıkla sıfıra zorlama.
5. Eksik toprak, yüzen düğüm, kısa/açık devre, geçersiz parametre, çelişen ideal kaynak, tekil matris ve yakınsamama durumlarını sınırlarıyla test et.
6. Zaman adımı küçültülünce çözüm değişimini ve Newton toleransını ayrı değerlendir. Başarısız testi geçirtmek için toleransı sessizce gevşetme.

Çıktı: test/komut, beklenen ve gerçek sonuç, tolerans, geçti/kaldı/çalıştırılmadı durumu. Kapsam ve referans seçiminde [test matrisi](references/test-matrix.md) kullan. Analitik hesap gerektiğinde `circuit-analysis` oku.
