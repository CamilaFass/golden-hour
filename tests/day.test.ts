import { describe, expect, it } from 'vitest';
import SunCalc from 'suncalc';
import { goldenHours, nextGolden, phaseAt, planDay } from '../src/lib/day';
import { dayBounds, formatTime } from '../src/lib/time';

const MTL = { lat: 45.5017, lon: -73.5673, tz: 'America/Toronto' };

function plan(date: string, place = MTL) {
  const { start, end } = dayBounds(date, place.tz);
  return planDay(start, end, place.lat, place.lon);
}
const minutesApart = (a: number, b: number) => Math.abs(a - b) / 60_000;

describe('a normal day (Montréal, December 13, 2026)', () => {
  const day = plan('2026-12-13');
  const ref = SunCalc.getTimes(new Date(Date.parse('2026-12-13T17:00:00Z')), MTL.lat, MTL.lon);

  // SunCalc's quick sunrise shortcut is itself about a minute off its own sun position,
  // so we allow two minutes here; the exact times are checked in the next test.
  it('finds sunrise and sunset close to SunCalc', () => {
    expect(minutesApart(day.sunrise!, ref.sunrise.getTime())).toBeLessThan(2);
    expect(minutesApart(day.sunset!, ref.sunset.getTime())).toBeLessThan(2);
  });

  // NOAA's solar formulas agree to within a minute (sunrise 7:26–7:27, sunset 16:11).
  it('gives the expected local times (sunrise 7:26, sunset 16:11)', () => {
    expect(formatTime(day.sunrise!, 'fr-CA', MTL.tz)).toBe('7 h 26');
    expect(formatTime(day.sunset!, 'fr-CA', MTL.tz)).toBe('16 h 11');
  });

  it('has the four phases in order, covering the whole day without gaps', () => {
    expect(day.segments.map((s) => s.phase)).toEqual(['night', 'blue', 'golden', 'day', 'golden', 'blue', 'night']);
    expect(day.segments[0]!.start).toBe(day.start);
    expect(day.segments.at(-1)!.end).toBe(day.end);
    for (let i = 1; i < day.segments.length; i++) expect(day.segments[i]!.start).toBe(day.segments[i - 1]!.end);
  });

  it('starts golden hour when the sun is 4° below the horizon, like SunCalc', () => {
    SunCalc.addTime(-4, 'goldenStartMorning', 'goldenEndEvening');
    const t = SunCalc.getTimes(new Date(Date.parse('2026-12-13T17:00:00Z')), MTL.lat, MTL.lon) as unknown as Record<string, Date>;
    const { morning, evening } = goldenHours(day);
    expect(minutesApart(morning!.start, t.goldenStartMorning!.getTime())).toBeLessThan(2);
    expect(minutesApart(evening!.end, t.goldenEndEvening!.getTime())).toBeLessThan(2);
    expect(minutesApart(evening!.start, ref.goldenHour.getTime())).toBeLessThan(2);
  });

  it('adds up the daylight', () => {
    expect(Math.abs(day.daylight - (day.sunset! - day.sunrise!))).toBeLessThan(1000);
  });

  it('knows the noon sun is low in December', () => {
    expect(day.noonAltitude).toBeGreaterThan(20);
    expect(day.noonAltitude).toBeLessThan(22);
    expect(day.polar).toBeNull();
  });
});

describe('days when the clocks change', () => {
  it('handles a 23-hour day', () => {
    const day = plan('2026-03-08');
    expect((day.end - day.start) / 3_600_000).toBe(23);
    expect(day.sunrise).not.toBeNull();
  });
});

describe('far north (Tromsø)', () => {
  const tromso = { lat: 69.6492, lon: 18.9553, tz: 'Europe/Oslo' };

  it('has no sunrise in December, but a golden glow at midday', () => {
    const day = plan('2026-12-13', tromso);
    expect(day.polar).toBe('night');
    expect(day.sunrise).toBeNull();
    expect(day.sunset).toBeNull();
    expect(goldenHours(day).allDay).not.toBeNull();
  });

  it('has no sunset in June', () => {
    const day = plan('2026-06-21', tromso);
    expect(day.polar).toBe('day');
    expect(day.sunset).toBeNull();
    expect(day.segments.every((s) => s.phase === 'day' || s.phase === 'golden')).toBe(true);
  });
});

describe('next golden hour', () => {
  const days = [plan('2026-12-13'), plan('2026-12-14')];
  const { morning, evening } = goldenHours(days[0]!);

  it('finds the evening one after lunch', () => {
    const next = nextGolden(Date.parse('2026-12-13T18:00:00Z'), days)!;
    expect(next.segment.start).toBe(evening!.start);
    expect(next.ongoing).toBe(false);
  });

  it('says when one is happening now', () => {
    const next = nextGolden(morning!.start + 60_000, days)!;
    expect(next.ongoing).toBe(true);
    expect(next.segment.end).toBe(morning!.end);
  });

  it('moves on to tomorrow at night', () => {
    const next = nextGolden(Date.parse('2026-12-14T03:00:00Z'), days)!;
    expect(next.dayIndex).toBe(1);
  });

  it('returns nothing when there is none', () => {
    expect(nextGolden(days[1]!.end, days)).toBeNull();
  });
});

describe('phases', () => {
  it('uses the photographers’ limits', () => {
    expect(phaseAt(-7)).toBe('night');
    expect(phaseAt(-5)).toBe('blue');
    expect(phaseAt(0)).toBe('golden');
    expect(phaseAt(5.9)).toBe('golden');
    expect(phaseAt(6)).toBe('day');
  });
});
