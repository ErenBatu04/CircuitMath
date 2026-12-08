# Damgalama ve entegrasyon

MNA: [G B; C D] [v; i]=[j; e]. Referans düğümünün satır/sütununu ekleme. G yalnızca iletkenlikten ibaret olmak zorunda değildir; kontrollü kaynaklar bloklara katkı yapabilir.

Direnç a-b: g=1/R; Gaa ve Gbb +=g, Gab ve Gba -=g. Toprağa denk gelen terimleri atla. R=0 değerini sonsuz iletkenlikle temsil etme; açıkça desteklenen ideal kısa devre modelini kullan veya reddet.

a'dan b'ye bağımsız akım kaynağı I: ja-=I, jb+=I. Gerilim kaynağı va-vb=E için yeni akım bilinmeyeni k ekle: B(a,k)=+1, B(b,k)=-1; C(k,a)=+1, C(k,b)=-1; ek=E. Akım yönü a'dan b'ye seçilir.

Newton: F(x)=0 için J(xk) Δx=-F(xk); xk+1=xk+λΔx, 0<λ≤1. Eleman türevlerini aynı modelin artık fonksiyonundan türet. Kabul ölçütünde her bilinmeyen için absTol+relTol*ölçek kullan; gerilim ve akım absTol değerlerini birimleriyle ayır. Son iterasyon sınırına ulaşmayı başarı sayma.

C için i=C dv/dt, akım yönü a-b, v=va-vb:
- Backward Euler: i_n=(C/h)v_n-(C/h)v_prev.
- Trapez: i_n=(2C/h)v_n-(2C/h)v_prev-i_prev.

L için v=L di/dt:
- Backward Euler: v_n-(L/h)i_n=-(L/h)i_prev.
- Trapez: v_n-(2L/h)i_n=-(2L/h)i_prev-v_prev.

Bu ifadeleri seçilen MNA akım yönüyle tutarlı damgala. Trapez geçmiş akımı/gerilimini yalnızca kabul edilen adımdan al. Değişken h için her adımda katsayıları yeniden oluştur.

Backward Euler sayısal sönüm üretir; trapez süreksizliklerde salınım üretebilir. Adım küçültme, yöntem değişimi veya source stepping gibi stratejileri açıkça kaydet. Yakınsamayı sağlamak için fark edilmeden gmin veya tolerans ekleme; kullanılırsa değeri ve çözüm etkisini raporla.
