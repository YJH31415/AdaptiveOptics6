export type Star = {
  id: string; name: string; common: string; raHours: number; decDeg: number; magnitude: number;
};

export const STARS: Star[] = [
  { id: 'polaris', name: 'Polaris', common: '북극성', raHours: 2.5303, decDeg: 89.2641, magnitude: 1.98 },
  { id: 'sirius', name: 'Sirius', common: '시리우스', raHours: 6.7525, decDeg: -16.7161, magnitude: -1.46 },
  { id: 'vega', name: 'Vega', common: '베가', raHours: 18.6156, decDeg: 38.7837, magnitude: 0.03 },
  { id: 'arcturus', name: 'Arcturus', common: '아크투루스', raHours: 14.2610, decDeg: 19.1824, magnitude: -0.05 },
  { id: 'betelgeuse', name: 'Betelgeuse', common: '베텔게우스', raHours: 5.9195, decDeg: 7.4071, magnitude: 0.50 },
  { id: 'capella', name: 'Capella', common: '카펠라', raHours: 5.2782, decDeg: 45.9980, magnitude: 0.08 },
  { id: 'rigel', name: 'Rigel', common: '리겔', raHours: 5.2423, decDeg: -8.2016, magnitude: 0.13 },
  { id: 'procyon', name: 'Procyon', common: '프로키온', raHours: 7.6550, decDeg: 5.2250, magnitude: 0.34 },
];

const rad = (d: number) => d * Math.PI / 180;
const deg = (r: number) => r * 180 / Math.PI;

export function julianDate(date: Date): number {
  return date.getTime() / 86400000 + 2440587.5;
}

export function localSiderealDegrees(date: Date, longitudeDeg: number): number {
  const jd = julianDate(date);
  const t = (jd - 2451545.0) / 36525;
  const gmst = 280.46061837 + 360.98564736629 * (jd - 2451545) +
    0.000387933 * t * t - t * t * t / 38710000;
  return ((gmst + longitudeDeg) % 360 + 360) % 360;
}

export function horizontalCoordinates(star: Star, date: Date, latitudeDeg: number, longitudeDeg: number) {
  const hourAngle = rad(((localSiderealDegrees(date, longitudeDeg) - star.raHours * 15 + 540) % 360) - 180);
  const dec = rad(star.decDeg);
  const lat = rad(latitudeDeg);
  const sinAlt = Math.sin(dec) * Math.sin(lat) + Math.cos(dec) * Math.cos(lat) * Math.cos(hourAngle);
  const altitude = deg(Math.asin(Math.max(-1, Math.min(1, sinAlt))));
  const azimuth = (deg(Math.atan2(
    -Math.sin(hourAngle) * Math.cos(dec),
    Math.sin(dec) * Math.cos(lat) - Math.cos(dec) * Math.sin(lat) * Math.cos(hourAngle),
  )) + 360) % 360;
  return { altitude, azimuth };
}

export function formatRa(hours: number): string {
  const h = Math.floor(hours);
  const mFloat = (hours - h) * 60;
  const m = Math.floor(mFloat);
  return `${String(h).padStart(2, '0')}h ${String(m).padStart(2, '0')}m ${((mFloat - m) * 60).toFixed(1)}s`;
}

export function formatDec(value: number): string {
  const sign = value < 0 ? '−' : '+';
  const abs = Math.abs(value);
  const d = Math.floor(abs);
  const mFloat = (abs - d) * 60;
  const m = Math.floor(mFloat);
  return `${sign}${d}° ${String(m).padStart(2, '0')}′ ${((mFloat - m) * 60).toFixed(0)}″`;
}