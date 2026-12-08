import type { NetlistElement } from './types';

/** Sampled hysteresis: state is evaluated only at accepted time-grid boundaries. */
export function nextRelayState(element: NetlistElement, closed: boolean, coilCurrent: number): boolean {
  const magnitude = Math.abs(coilCurrent);
  if (!closed && magnitude >= element.parameters.pickupCurrent) return true;
  if (closed && magnitude <= element.parameters.dropoutCurrent) return false;
  return closed;
}
export function relayEquation(e: NetlistElement): string {
  const p = e.parameters;
  return `Vcp−Vcn=${p.coilResistance}·Icoil+${p.coilInductance}·dIcoil/dt; Icp=Icoil, Icn=−Icoil; E=L·Icoil²/2. Icom=(Vcom−Vno)/Rcontact, Ino=−Icom; Rcontact=q?${p.onResistance}:${p.offResistance} Ω. q closes at |Icoil|≥${p.pickupCurrent} A, opens at |Icoil|≤${p.dropoutCurrent} A, otherwise retains accepted q; q0=${p.initialClosed}. Hysteresis transitions occur on accepted time-grid boundaries followed by algebraic restart preserving C/L/coil states. No mechanical delay/bounce/arc/core model; event timing is quantized by h.`;
}
