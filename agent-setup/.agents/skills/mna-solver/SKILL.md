---
name: mna-solver
description: "CircuitMath genel MNA motorunda matris damgalama, Newton-Raphson, transient entegrasyon veya yakınsama sorunu üzerinde çalışırken kullan."
---

# Genel MNA çözücüsü

1. Ortak netlist/model sözleşmesini ve bilinmeyen sırasını doğrula: referans dışı düğüm gerilimleri, ardından gerekli dal akımları. İşaret konvansiyonunu sabitle.
2. Her elemanı ortak damgalama arayüzünden geçir. Devre adı veya hazır örnek kimliği üzerinden özel hesap yazma. Matris ve sağ taraf katkılarını eleman kimliğiyle izlenebilir tut.
3. Açık ters matris alma; uygun pivotlama ile doğrusal sistemi çöz. Tekillik, yüzen düğüm ve çelişen ideal kaynakları tanıla. Gerilim ve akım bilinmeyenlerinin ölçeklerini ayrı ele al.
4. Doğrusal olmayan elemanlarda artık ve Jacobian kur; Newton düzeltmesini çöz. Hem artık hem güncelleme testini, iterasyon sınırını ve başarısızlık nedenini kaydet. Gerekiyorsa sönümleme uygula; fiziksel modeli sessizce değiştirme.
5. Transient için başlangıç koşulunu, zaman adımını ve yöntemi belirt. Yalnızca kabul edilen adımda geçmiş durumu ilerlet; reddedilen adımda geri yükle. Yakınsama ile zaman çözünürlüğü hatasını ayır.
6. İzlerde kullanılan matris, yöntem ve zaman adımı gerçekten çözülen sistemle aynı olsun. Başarısız adımı başarılı dalga olarak yayınlama.

Damga veya entegrasyon geliştirirken [sayısal referansı](references/numerics.md) oku. Çıktı: değişen model/sözleşme, yöntem, tolerans, artık, iterasyon ve analitik doğrulama kanıtı. Referans hesabı için `circuit-analysis`, testler için `circuit-validation` kullan.
