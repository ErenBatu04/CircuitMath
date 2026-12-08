# Kabul test matrisi

| Alan | Örnek | Beklenen kontrol |
| --- | --- | --- |
| DC | Kaynak ve direnç; seri/paralel ağ | Ohm, KCL, KVL, güç |
| RC | Basamak ve başlangıç gerilimi | Son değer, zaman sabiti, süreklilik |
| RL | Basamak ve başlangıç akımı | Son akım, zaman sabiti, süreklilik |
| RLC | Sönümlü tepki | Kökler, frekans/sönüm, enerji |
| Diyot | İleri/ters çalışma noktası | Model artık/Jacobian tutarlılığı |
| Topoloji | Yüzen alt ağ, çelişen kaynak | Açık tanı, sahte sonuç yok |
| Ölçüm | Bağımsız prob ve polarite | V+−V−, kanal bağımsızlığı |
| Şablon | Parametre değiştir ve tekrar çöz | Ortak motor, eski sonuç yok |

Her test tüm projeyi gereksiz tekrar çalıştırmayı gerektirmez. Önce değişen davranışı kapsayan doğrulamayı çalıştır; ancak yeni hata veya belirsizlik varsa kapsamı genişlet.
