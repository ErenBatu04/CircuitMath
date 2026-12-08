import type { ComponentKind } from '../domain/types';

export interface ComponentSymbolProps {
  kind: ComponentKind;
  parameters?: Record<string, number>;
}

/** Local symbol geometry. Electrical endpoints are defined by the shared catalog. */
export function ComponentSymbol({ kind, parameters = {} }: ComponentSymbolProps) {
  const label = (name: string, x: number, y: number) => <text x={x} y={y} fill="currentColor" stroke="none" fontSize="8" fontFamily="ui-sans-serif, sans-serif" textAnchor="middle">{name}</text>;
  return <g fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {kind === 'resistor' && <path d="M-40 0h20 M-20-8h40v16h-40Z M20 0h20" />}
    {kind === 'capacitor' && <path d="M-40 0h33 M-7-17v34 M7-17v34 M7 0h33" />}
    {kind === 'polarized-capacitor' && <><path d="M-40 0h33 M-7-17v34 M10-17q-9 17 0 34 M6 0h34 M-25-17h10 M-20-22v10" />{label('+', -34, -6)}{label('−', 34, -6)}</>}
    {kind === 'potentiometer' && <><path d="M-40 0h20 M-20-8h40v16h-40Z M20 0h20 M0-40v27 M-5-20l5 7 5-7" />{label('A', -33, 13)}{label('B', 33, 13)}{label('W', 10, -31)}</>}
    {kind === 'lamp' && <><path d="M-40 0h20 M20 0h20 M-14-14 14 14 M-14 14 14-14" /><circle r="20" /></>}
    {kind === 'inductor' && <path d="M-40 0h20 c0-16 10-16 10 0 c0-16 10-16 10 0 c0-16 10-16 10 0 c0-16 10-16 10 0 h20" />}
    {(['diode', 'germanium-diode', 'schottky-diode', 'led', 'zener'].includes(kind)) && <>
      <path d="M-40 0h24 M-16-14 12 0-16 14Z M12 0h28" />
      {kind === 'zener' ? <path d="M5-21h7v42h7" /> : kind === 'schottky-diode' ? <path d="M5-16h7v32h7" /> : <path d="M12-16v32" />}
      {kind === 'led' && <path d="M-4-19 5-28 M0-28h5v5 M10-17 19-26 M14-26h5v5" />}
    </>}
    {(kind === 'dc-source' || kind === 'ac-source') && <>
      <path d="M-40 0h20 M20 0h20" />
      <circle r="20" />
      {kind === 'dc-source' ? <path d="M-13 0h10 M-8-5v10 M4 0h10" /> : <path d="M-14 0c4-14 10-14 14 0s10 14 14 0" />}
    </>}
    {(kind === 'current-source' || kind === 'ac-current-source') && <>
      <path d="M-40 0h20 M20 0h20" /><circle r="20" />
      <path d="M-12 0h24 M5-6l7 6-7 6" />
      {kind === 'ac-current-source' && <path d="M-8 10q4-6 8 0t8 0" />}
    </>}
    {kind === 'ground' && <path d="M0-20V0 M-18 0h36 M-12 7h24 M-5 14H5" />}
    {kind === 'switch' && <>
      <path d="M-40 0h25 M15 0h25" />
      <circle cx="-12" r="3" /><circle cx="12" r="3" />
      <path d={parameters.closed === 1 ? 'M-9 0H9' : 'M-10-2 12-19'} />
    </>}
    {(kind === 'npn' || kind === 'pnp') && <>
      <path d="M-40 0h25 M-15-18v36 M-15-10 20-30v-10 M-15 10 20 30v10" />
      <path d={kind === 'npn' ? 'M16 28 4 27 9 18Z' : 'M-10 13 2 14-3 23Z'} fill="currentColor" strokeWidth=".8" />
      {label('B', -32, -7)}{label('C', 31, -29)}{label('E', 31, 34)}
    </>}
    {(kind === 'nmos' || kind === 'pmos') && <>
      <path d="M-40 0h20 M-20-19v38 M-12-20v10 M-12-5V5 M-12 10v10 M-12-15H20v-25 M-12 15H20v25 M-12 0H8v15" />
      <path d={kind === 'nmos' ? 'M-3-4l-8 4 8 4' : 'M-10-4l8 4-8 4'} />
      {label('G', -32, -7)}{label('D', 31, -29)}{label('S', 31, 34)}
    </>}
    {kind === 'opamp' && <>
      <path d="M-22-30 29 0-22 30Z M-40-20h18 M-40 20h18 M29 0h11 M0-40v23 M0 40V17" />
      <path d="M-18-20h9 M-18 20h9 M-13.5 15.5v9" />
      {label('V+', 12, -31)}{label('V−', 12, 35)}{label('OUT', 40, -8)}
    </>}
    {kind === 'transformer' && <>
      <path d="M-40-20h17 M-23-20c13 0 13 10 0 10c13 0 13 10 0 10c13 0 13 10 0 10c13 0 13 10 0 10h-17 M40-20H23 M23-20c-13 0-13 10 0 10c-13 0-13 10 0 10c-13 0-13 10 0 10c-13 0-13 10 0 10h17 M-5-25v50 M5-25v50" />
      <circle cx="-28" cy="-13" r="2" fill="currentColor" /><circle cx="28" cy="-13" r="2" fill="currentColor" />
      {label('P1', -33, -27)}{label('P2', -33, 33)}{label('S1', 33, -27)}{label('S2', 33, 33)}
    </>}
    {kind === 'relay' && <>
      <path d="M-40-20h12v40h-12 M-28-15h22v30h-22Z M-6 0H8 M8-3v6 M14-20h26 M14 20h26 M14-20 29 12" />
      {label('+', -35, -26)}{label('−', -35, 33)}{label('COM', 27, -27)}{label('NO', 29, 33)}
    </>}
    {(kind === 'voltmeter' || kind === 'ammeter') && <>
      <path d="M-40 0h20 M20 0h20" /><circle r="20" />
      <text y="6" textAnchor="middle" fill="currentColor" stroke="none" fontSize="19" fontFamily="ui-sans-serif, sans-serif">{kind === 'voltmeter' ? 'V' : 'A'}</text>
      {label('+', -31, -7)}{label('−', 31, -7)}
    </>}
  </g>;
}

export default ComponentSymbol;
