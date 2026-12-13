import { describe, expect, it } from 'vitest';
import { compassIndex, pathData, toChart } from '../src/lib/compass';
import { toPlaces } from '../src/lib/geocode';
import { calendarFile } from '../src/lib/ics';

describe('compass', () => {
  it('names the nearest of 8 directions', () => {
    expect(compassIndex(0)).toBe(0);
    expect(compassIndex(122)).toBe(3); // southeast
    expect(compassIndex(238)).toBe(5); // southwest
    expect(compassIndex(350)).toBe(0);
  });

  it('draws the horizon on the outer ring and overhead in the middle', () => {
    expect(toChart(0, 90, 100, 80)).toEqual({ x: 180, y: 100 });
    expect(toChart(90, 0, 100, 80)).toEqual({ x: 100, y: 100 });
    expect(toChart(45, 180, 100, 80)).toEqual({ x: 100, y: 140 });
  });

  it('leaves out the part of the path below the horizon', () => {
    const d = pathData(
      [
        { time: 0, altitude: -5, azimuth: 100 },
        { time: 1, altitude: 10, azimuth: 120 },
        { time: 2, altitude: 20, azimuth: 150 },
      ],
      100,
      80,
    );
    expect(d.startsWith('M')).toBe(true);
    expect(d.split('L')).toHaveLength(2);
  });
});

describe('place search results', () => {
  it('keeps the useful parts and skips places with no time zone', () => {
    const places = toPlaces([
      { name: 'Montréal', latitude: 45.5, longitude: -73.6, timezone: 'America/Toronto', admin1: 'Québec', country: 'Canada' },
      { name: 'Nowhere', latitude: 0, longitude: 0 },
    ]);
    expect(places).toEqual([{ name: 'Montréal', detail: 'Québec, Canada', latitude: 45.5, longitude: -73.6, timeZone: 'America/Toronto' }]);
  });
});

describe('calendar file', () => {
  it('makes a valid event with a reminder', () => {
    const ics = calendarFile(
      { start: Date.parse('2026-12-13T20:20:00Z'), end: Date.parse('2026-12-13T21:30:00Z'), title: 'Golden hour', location: 'Montréal, Canada', description: 'Light; warm' },
      Date.parse('2026-12-13T12:00:00Z'),
    );
    expect(ics).toContain('DTSTART:20261213T202000Z');
    expect(ics).toContain('DTEND:20261213T213000Z');
    expect(ics).toContain('LOCATION:Montréal\\, Canada');
    expect(ics).toContain('DESCRIPTION:Light\\; warm');
    expect(ics).toContain('TRIGGER:-PT30M');
    expect(ics.split('\r\n')[0]).toBe('BEGIN:VCALENDAR');
  });
});
