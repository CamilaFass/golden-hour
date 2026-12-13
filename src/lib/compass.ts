// Turns sun positions into compass words and into points on a round sun-path chart.
import type { PathPoint } from './day';

/** Which of 8 compass directions a bearing points to: 0 = north, 1 = northeast, … 7 = northwest. */
export function compassIndex(azimuth: number): number {
  return Math.round((((azimuth % 360) + 360) % 360) / 45) % 8;
}

/**
 * Places a sun position on a round chart seen from above: north at the top, east on the right,
 * the horizon on the outer circle and the point straight overhead in the center.
 */
export function toChart(altitude: number, azimuth: number, center: number, radius: number): { x: number; y: number } {
  const r = (radius * (90 - Math.max(0, Math.min(90, altitude)))) / 90;
  const a = (azimuth * Math.PI) / 180;
  return { x: round(center + r * Math.sin(a)), y: round(center - r * Math.cos(a)) };
}

/** SVG path data for the parts of the sun's path that are above the horizon. */
export function pathData(points: PathPoint[], center: number, radius: number, keep: (p: PathPoint) => boolean = () => true): string {
  let d = '';
  let drawing = false;
  for (const p of points) {
    if (p.altitude >= 0 && keep(p)) {
      const { x, y } = toChart(p.altitude, p.azimuth, center, radius);
      d += `${drawing ? 'L' : 'M'}${x} ${y} `;
      drawing = true;
    } else {
      drawing = false;
    }
  }
  return d.trim();
}

function round(n: number) {
  return Math.round(n * 10) / 10;
}
