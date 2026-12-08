import type { TransientResult } from '../engine';

const number = (v: number) => Number(v.toPrecision(7)).toString();
export function TransientMeasurements({ result, stale, running, progress }: { result: TransientResult | null; stale: boolean; running: boolean; progress: string }) {
  if (stale) return <div className="cm-analysis-empty"><p>Önceki sonuçlar geçersiz</p><span>Devre veya analiz ayarları değişti. Başlat ile yeniden hesaplayın.</span></div>;
  if (running) return <div className="cm-analysis-empty"><p>Transient analiz çalışıyor</p><span>{progress} · Durdur ile iptal edebilirsiniz.</span></div>;
  if (!result) return <div className="cm-analysis-empty"><p>Henüz transient sonucu yok</p><span>Analiz ayarlarını kontrol edip Başlat düğmesine basın.</span></div>;
  if (result.status === 'failed') return <div className="cm-dc-results" role="alert"><h3>Transient çözümü başarısız</h3><ul>{result.diagnostics.map((d, i) => <li key={i}>{d.componentId ? `${d.componentId}: ` : ''}{d.message}</li>)}</ul><p>{result.times.length} kabul edilmiş zaman noktası; başarısız adım sonuçlara eklenmedi.</p></div>;
  const last = result.times.length - 1;
  return <div className="cm-dc-results"><h3>{result.status === 'cancelled' ? 'Transient analiz durduruldu · kısmi veri' : 'Transient analiz tamamlandı'}</h3>
    <p className="cm-dc-summary">{result.times.length} zaman noktası · {result.settings.method} · Son kabul zamanı: {last >= 0 ? number(result.times[last]) : '—'} s · Süre: {number(result.summary.elapsedMs)} ms</p>
    <p className="cm-dc-summary">Tablolar son kabul edilen örneği gösterir. Osiloskop kanalları bağımsız diferansiyel gerilim ölçer; akım kanalı değildir.</p>
    {result.components.some(c => c.terminals && Object.keys(c.terminals).length > 2) && <p className="cm-dc-summary">Birincil çift: BJT C/E, MOSFET D/S, op-amp OUT/V−, transformatör primer, potansiyometre A/B, röle bobini. Terminal akımları komponent içine pozitif, toplam güç ΣVpin Ipin olarak gösterilir.</p>}
    {!!result.diagnostics.length && <ul aria-label="Model uyarıları">{result.diagnostics.map((d, i) => <li key={i}>{d.message}</li>)}</ul>}
    {last >= 0 && <div className="cm-dc-grid"><table aria-label="Transient düğüm gerilimleri"><caption>Son örnek · düğüm gerilimleri</caption><thead><tr><th>Düğüm</th><th>Gerilim (V)</th></tr></thead><tbody>{Object.entries(result.nodeVoltages).map(([node, values]) => <tr key={node}><td>{node}</td><td>{number(values[last])}</td></tr>)}</tbody></table>
      <table aria-label="Transient komponent ölçümleri"><caption>Son örnek · komponentler</caption><thead><tr><th>Eleman</th><th>Gerilim (V)</th><th>Akım (A)</th><th>Güç (W)</th></tr></thead><tbody>{result.components.map(c => <tr key={c.componentId}><td>{c.label}</td><td>{number(result.componentVoltages[c.componentId][last])}</td><td>{number(result.componentCurrents[c.componentId][last])}</td><td>{number(result.componentPowers?.[c.componentId]?.[last] ?? result.componentVoltages[c.componentId][last] * result.componentCurrents[c.componentId][last])}</td></tr>)}</tbody></table></div>}
    {last >= 0 && result.terminalCurrents && <table aria-label="Transient terminal akımları"><caption>Son örnek · gerçek terminal akımları · komponent içine pozitif</caption><thead><tr><th>Eleman / uç</th><th>Akım (A)</th><th>Çalışma bölgesi</th></tr></thead><tbody>{result.components.flatMap(c => Object.entries(result.terminalCurrents?.[c.componentId] ?? {}).map(([pin, values]) => <tr key={`${c.componentId}-${pin}`}><td>{c.label} · {pin}</td><td>{number(values[last])}</td><td>{result.componentRegions?.[c.componentId]?.[last] ?? '—'}</td></tr>))}</tbody></table>}
    <p className="cm-dc-summary">En fazla NR iterasyonu: {result.summary.maxIterations} · En büyük ölçekli artık: {number(result.summary.maxResidual)} · Saklanan ayrıntılı iz: {result.trace.steps.length} · Pozitif güç tüketimdir; C/L enerjisi zamanla değişebilir.</p>
  </div>;
}
export function TransientTraceView({ result, stale }: { result: TransientResult | null; stale: boolean }) {
  if (!result || stale) return <div className="cm-analysis-empty"><p>{stale ? 'Önceki çözüm izi geçersiz' : 'Henüz transient çözüm izi yok'}</p></div>;
  return <div className="cm-dc-results"><h3>Gerçek transient çözüm izi · {result.status}</h3><p className="cm-dc-summary">Genel DAE, integrasyon ve NR kayıtları gerçek hesaplamadan gelir. Ayrıntılı iz örneklenir; saklanmayan adımlar üretilmiş gibi gösterilmez. Başarısız veya iptal edilmiş çalışma tamamlanmış çözüm değildir.</p><pre tabIndex={0} aria-label="Transient çözüm izi">{JSON.stringify(result.trace, null, 2)}</pre></div>;
}
