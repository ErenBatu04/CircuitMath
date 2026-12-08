# Ölçüm tanımları

- Ortalama: zaman penceresinde integral(v dt)/T. RMS: sqrt(integral(v² dt)/T); DC bileşenini içerir. AC RMS istenirse ortalamayı çıkar ve ayrı etiketle.
- Eşit/düzensiz örneklerde aynı parçalı doğrusal interpolasyonu kullan. Her segmentte ortalama alanı (a+b)Δt/2, kare alanı (a²+ab+b²)Δt/3'tür; RMS kare integralinin toplam süreye bölümünün kareköküdür. Büyük sonlu gerilimlerde kare taşmasını normalizasyonla önle.
- Pencere uçlarını örnekler arasındaysa aynı enterpolasyon kuralıyla kes. T≤0 veya tek örnekte periyot/frekans verme.
- Frekans: en az iki güvenilir aynı yön eşik geçişi ve yeterli periyot kullan; gürültü için histerezis/minimum ayrım tanımla. DC'ye rastgele frekans atama.
- Grafik azaltmada her piksel aralığındaki tepe/çukur korunabilir; ham örnekleri değiştirme. Azaltılmış grafikte imlecin hangi kaynağı kullandığını belirt.
- Kabul örnekleri: ortak modda eşit düğümler sıfır diferansiyel verir; prob yer değiştirmesi işareti çevirir; herhangi bir kanalın siyah ucunu değiştirmek diğerlerini etkilemez. DC RMS=|Vdc|; tam periyot ideal sinüs için RMS=tepe/√2. 4/8/32/128+ kanalda aynı ham zaman dizisini paylaş; kanal ekleme/silme sonucunda solver çağrılmadığını doğrula.
