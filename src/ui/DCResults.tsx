import type { DCResult, DCSuccess } from '../engine';

const number = (value: number) => Number(value.toPrecision(7)).toString();

export function DCMeasurements({ result, stale }: { result: DCResult | null; stale: boolean }) {
  if (stale) return <div className="cm-analysis-empty"><p>Önceki sonuçlar geçersiz</p><span>Devrenin elektriksel içeriği değişti. Başlat ile yeniden hesaplayın.</span></div>;
  if (!result) return <div className="cm-analysis-empty"><p>Henüz DC sonucu yok</p><span>Devrenizi bağlayıp Başlat düğmesine basın.</span></div>;
  if (result.status === 'failed') return <div className="cm-dc-results" role="alert"><h3>DC çözümü başarısız</h3><ul>{result.diagnostics.map((diagnostic, index) => <li key={index}>{diagnostic.componentId && <strong>{diagnostic.componentId}: </strong>}{diagnostic.nodeId && <strong>{diagnostic.nodeId}: </strong>}{diagnostic.message}</li>)}</ul></div>;
  return <div className="cm-dc-results">
    <p className="cm-dc-summary">DC çözümü tamamlandı · İki uçta akım A → B. Çok uçta terminal akımları komponent içine pozitiftir; P = Σ Vpin Ipin. Pozitif güç tüketimdir.</p>
    {!!result.diagnostics.length && <ul aria-label="Model uyarıları">{result.diagnostics.map((d, i) => <li key={i}>{d.message}</li>)}</ul>}
    <div className="cm-dc-grid">
      <table aria-label="Düğüm gerilimleri"><caption>Düğüm gerilimleri</caption><thead><tr><th>Düğüm / bağlı uçlar</th><th>Gerilim (V)</th></tr></thead><tbody>
        {result.trace.nodeMapping.map(node => <tr key={node.nodeId}><td title={node.terminals.join(', ')}>{node.nodeId}{node.reference ? ' (toprak)' : ''}<small>{node.terminals.join(', ')}</small></td><td>{number(result.nodeVoltages[node.nodeId])}</td></tr>)}
      </tbody></table>
      <table aria-label="Komponent ölçümleri"><caption>Komponent ölçümleri · birincil gerilim/akım çifti ve toplam güç</caption><thead><tr><th>Eleman / ölçüm çifti</th><th>Gerilim (V)</th><th>Akım (A)</th><th>Güç (W)</th></tr></thead><tbody>
        {result.components.map(component => <tr key={component.componentId}><td>{component.label}<small>{component.nodeA} → {component.nodeB}</small></td><td>{number(component.voltage)}</td><td>{number(component.current)}</td><td>{number(component.power)}</td></tr>)}
      </tbody></table>
    </div>
    {result.components.some(c => c.terminalCurrents && Object.keys(c.terminalCurrents).length > 2) && <p className="cm-dc-summary">Birincil çift: BJT C/E, MOSFET D/S, op-amp OUT/V−, transformatör primer, potansiyometre A/B, röle bobini. Çok uçta toplam güç bu çiftin V × I çarpımı değildir.</p>}
    {result.components.some(c => c.terminalCurrents) && <table aria-label="DC terminal akımları"><caption>Gerçek terminal akımları · komponent içine pozitif</caption><thead><tr><th>Eleman / uç</th><th>Akım (A)</th><th>Çalışma bölgesi</th></tr></thead><tbody>{result.components.flatMap(c => Object.entries(c.terminalCurrents ?? {}).map(([pin, current]) => <tr key={`${c.componentId}-${pin}`}><td>{c.label} · {pin}</td><td>{number(current)}</td><td>{c.region ?? '—'}</td></tr>))}</tbody></table>}
    <p className="cm-dc-summary">Maks. terminal KCL artığı: {number(result.trace.checks.maxKCL)} A · Maks. gerilim kısıtı artığı: {number(result.trace.residual.maxConstraint)} V · Ölçekli matris artığı: {number(result.trace.residual.maxScaled)} · Toplam güç: {number(result.trace.checks.powerSum)} W</p>
    <p className="cm-dc-summary">Görünen değerler yuvarlatılmıştır; doğrulama tam duyarlıklı çözümden yapılır.</p>
  </div>;
}

/** Render only on the selected math tab; all data comes from the actual accepted solve. */
export function DCTraceView({ result, stale }: { result: DCResult | null; stale: boolean }) {
  if (stale || !result || result.status !== 'success') return <div className="cm-analysis-empty"><p>{stale ? 'Önceki çözüm izi geçersiz' : 'Henüz geçerli DC çözüm izi yok'}</p><span>Geçerli bir DC devresini Başlat ile çözün.</span></div>;
  return <TraceContent result={result} />;
}

function TraceContent({ result }: { result: DCSuccess }) {
  return <div className="cm-dc-results"><h3>Gerçek DC çözüm izi · A x = b</h3><p className="cm-dc-summary">Düğüm eşlemesi, komponent denklemleri, KCL/kaynak kısıtları, damgalar ve çözüm aynı motor çalışmasına aittir. Ayrıntılı eğitim paneli sonraki aşamadadır.</p><pre tabIndex={0} aria-label="DC çözüm izi">{JSON.stringify(result.trace, null, 2)}</pre></div>;
}
