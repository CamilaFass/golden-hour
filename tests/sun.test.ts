import { describe, expect, it } from 'vitest';
import SunCalc from 'suncalc';
import { sunPosition } from '../src/lib/sun';

// SunCalc is a well-known open-source library, used here only to check our own math.
const places = [
  { name: 'Montréal', lat: 45.5017, lon: -73.5673 },
  { name: 'São Paulo', lat: -23.5505, lon: -46.6333 },
  { name: 'Tromsø', lat: 69.6492, lon: 18.9553 },
  { name: 'Quito', lat: -0.1807, lon: -78.4678 },
];
const moments = ['2026-12-13T15:00:00Z', '2026-06-21T03:30:00Z', '2026-03-20T12:00:00Z', '2027-09-02T22:10:00Z'];

describe('sun position', () => {
  for (const p of places) {
    for (const m of moments) {
      it(`matches SunCalc in ${p.name} at ${m}`, () => {
        const ms = Date.parse(m);
        const ours = sunPosition(ms, p.lat, p.lon);
        const theirs = SunCalc.getPosition(new Date(ms), p.lat, p.lon);
        expect(ours.altitude).toBeCloseTo((theirs.altitude * 180) / Math.PI, 3);
        const theirAzimuth = ((theirs.azimuth * 180) / Math.PI + 180 + 360) % 360;
        expect(ours.azimuth).toBeCloseTo(theirAzimuth, 3);
      });
    }
  }

  it('puts the noon sun in the south in the northern hemisphere, and north in the southern', () => {
    // Around 17:00 UTC is solar noon in Montréal; 15:00 UTC in São Paulo.
    expect(sunPosition(Date.parse('2026-12-13T16:55:00Z'), 45.5017, -73.5673).azimuth).toBeCloseTo(180, -1);
    const sp = sunPosition(Date.parse('2026-06-21T15:05:00Z'), -23.5505, -46.6333).azimuth;
    expect(Math.min(sp, 360 - sp)).toBeLessThan(10);
  });
});
