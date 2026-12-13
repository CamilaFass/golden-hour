import { describe, expect, it } from 'vitest';
import { addDays, dateIn, dayBounds, formatDuration, formatLongDate, formatTime, isValidDate, isValidZone, startOfDay } from '../src/lib/time';

const units = { d: 'd', h: 'h', min: 'min' };

describe('time zones', () => {
  it('finds local midnight', () => {
    expect(new Date(startOfDay('2026-12-13', 'America/Toronto')).toISOString()).toBe('2026-12-13T05:00:00.000Z');
    expect(new Date(startOfDay('2026-12-13', 'America/Sao_Paulo')).toISOString()).toBe('2026-12-13T03:00:00.000Z');
    expect(new Date(startOfDay('2026-07-01', 'Asia/Kolkata')).toISOString()).toBe('2026-06-30T18:30:00.000Z');
  });

  it('knows days can be 23 or 25 hours long', () => {
    const spring = dayBounds('2026-03-08', 'America/Toronto');
    const fall = dayBounds('2026-11-01', 'America/Toronto');
    expect((spring.end - spring.start) / 3_600_000).toBe(23);
    expect((fall.end - fall.start) / 3_600_000).toBe(25);
  });

  it('reads the local date in another zone', () => {
    const ms = Date.parse('2026-12-14T02:00:00Z');
    expect(dateIn(ms, 'America/Toronto')).toBe('2026-12-13');
    expect(dateIn(ms, 'Europe/Paris')).toBe('2026-12-14');
  });

  it('formats times in the place’s zone and language', () => {
    const ms = Date.parse('2026-12-13T21:11:00Z');
    expect(formatTime(ms, 'en', 'America/Toronto')).toBe('4:11 PM');
    expect(formatTime(ms, 'fr', 'America/Toronto')).toBe('16:11');
  });
});

describe('dates', () => {
  it('adds days across months and years', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2027-03-01', -1)).toBe('2027-02-28');
  });

  it('rejects bad input from the address bar', () => {
    expect(isValidDate('2026-12-13')).toBe(true);
    expect(isValidDate('2026-02-31')).toBe(false);
    expect(isValidDate('tomorrow')).toBe(false);
    expect(isValidZone('America/Toronto')).toBe(true);
    expect(isValidZone('Mars/Olympus')).toBe(false);
  });

  it('writes long dates in each language', () => {
    expect(formatLongDate('2026-12-13', 'en')).toBe('Sunday, December 13');
    expect(formatLongDate('2026-12-13', 'fr')).toBe('dimanche 13 décembre');
  });
});

describe('durations', () => {
  it('writes hours and minutes', () => {
    expect(formatDuration(2 * 3_600_000 + 14 * 60_000, units)).toBe('2 h 14 min');
    expect(formatDuration(3 * 3_600_000, units)).toBe('3 h');
    expect(formatDuration(45 * 60_000, units)).toBe('45 min');
    expect(formatDuration(27 * 3_600_000, units)).toBe('1 d 3 h');
  });
});
