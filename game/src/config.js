// Sky Courier: Island Hop - shared tuning constants.
export const WORLD = {
  size: 6400, islandRadius: 2650, tile: 400,
  runwayA: { x: -900, y: -1900, heading: 0, length: 980, width: 64, name: 'South Field' },
  runwayB: { x: 1050, y: 1750, heading: 0, length: 980, width: 64, name: 'North Bay' },
};
export const FLIGHT = {
  maxThrustKtPerSec: 26, dragKtPerSec: 9, brakeKtPerSec: 30,
  rotateKt: 62, stallKt: 54, maxKt: 185,
  climbFpmAtFull: 1500, groundFt: 0, startFuel: 100, fuelPerSecAtFull: 0.42,
};
export const SCORE = { ringPoints: 600, ringTimeBonusSec: 12, landingMax: 2500 };
export function parseSeed(search) {
  const p = new URLSearchParams(search || '');
  const n = Number.parseInt(p.get('seed') || '1', 10);
  return Number.isFinite(n) ? (n >>> 0) || 1 : 1;
}
export function parseShot(search) {
  const p = new URLSearchParams(search || '');
  const s = p.get('shot');
  return s === 'start' || s === 'play' || s === 'end' ? s : null;
}
export const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
export const lerp = (a, b, t) => a + (b - a) * t;
export const degToRad = (d) => (d * Math.PI) / 180;
export const radToDeg = (r) => (r * 180) / Math.PI;
export function angleDelta(a, b) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d < -Math.PI) d += Math.PI * 2;
  return d;
}
export function headingDeg(rad) {
  const d = radToDeg(rad) % 360;
  return d < 0 ? d + 360 : d;
}
