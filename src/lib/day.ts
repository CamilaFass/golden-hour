// Splits a day into night, blue hour, golden hour and daylight, and finds sunrise and sunset.
import { sunPosition } from './sun';

export type Phase = 'night' | 'blue' | 'golden' | 'day';

/** Sun heights (degrees) where the light changes. */
export const LIMITS = {
  blueStart: -6, // end of night: civil twilight begins
  goldenStart: -4, // blue hour turns golden
  horizon: -0.833, // sunrise and sunset: top of the sun touches the horizon (with refraction)
  goldenEnd: 6, // golden hour turns into ordinary daylight
} as const;

export function phaseAt(altitude: number): Phase {
  if (altitude < LIMITS.blueStart) return 'night';
  if (altitude < LIMITS.goldenStart) return 'blue';
  if (altitude < LIMITS.goldenEnd) return 'golden';
  return 'day';
}

export interface Segment {
  phase: Phase;
  start: number;
  end: number;
}

export interface PathPoint {
  time: number;
  altitude: number;
  azimuth: number;
}

export interface DayPlan {
  start: number;
  end: number;
  segments: Segment[];
  sunrise: number | null;
  sunset: number | null;
  /** Moment the sun is highest, and how high it gets. */
  noon: number;
  noonAltitude: number;
  /** How long the sun is up (above the horizon) on this day, in milliseconds. */
  daylight: number;
  /** The sun never rises (polar night) or never sets (midnight sun) on this day. */
  polar: 'night' | 'day' | null;
  /** The sun's position every 10 minutes, for drawing its path. */
  path: PathPoint[];
}

const MINUTE = 60_000;

/**
 * Plans one day, from `start` to `end` (milliseconds, UTC). These are the local midnights,
 * so a day can be 23 or 25 hours long when the clocks change.
 * The sun's height is checked every minute; each change of phase is placed between two
 * checks by linear interpolation, which is accurate to a few seconds.
 */
export function planDay(start: number, end: number, latitude: number, longitude: number): DayPlan {
  const segments: Segment[] = [];
  const path: PathPoint[] = [];
  let sunrise: number | null = null;
  let sunset: number | null = null;
  let noon = start;
  let noonAltitude = -90;
  let lowest = 90;
  let daylight = 0;

  let prevTime = start;
  let prev = sunPosition(start, latitude, longitude).altitude;
  let current: Segment = { phase: phaseAt(prev), start, end };

  for (let time = start; time <= end; time += MINUTE) {
    const pos = sunPosition(time, latitude, longitude);
    const alt = pos.altitude;
    if (alt > noonAltitude) {
      noonAltitude = alt;
      noon = time;
    }
    lowest = Math.min(lowest, alt);
    if ((time - start) % (10 * MINUTE) === 0) path.push({ time, altitude: alt, azimuth: pos.azimuth });

    if (time > start) {
      const crossing = (limit: number) => prevTime + ((limit - prev) / (alt - prev)) * (time - prevTime);
      if (prev >= LIMITS.horizon && alt >= LIMITS.horizon) daylight += time - prevTime;
      else if (prev >= LIMITS.horizon) daylight += crossing(LIMITS.horizon) - prevTime;
      else if (alt >= LIMITS.horizon) daylight += time - crossing(LIMITS.horizon);
      if (prev < LIMITS.horizon && alt >= LIMITS.horizon && sunrise === null) sunrise = crossing(LIMITS.horizon);
      if (prev >= LIMITS.horizon && alt < LIMITS.horizon) sunset = crossing(LIMITS.horizon);

      const phase = phaseAt(alt);
      if (phase !== current.phase) {
        // Find which limit was crossed (the one between the two heights, nearest the old one).
        const crossed = [LIMITS.blueStart, LIMITS.goldenStart, LIMITS.goldenEnd]
          .filter((l) => (prev < l && alt >= l) || (prev >= l && alt < l))
          .sort((a, b) => Math.abs(a - prev) - Math.abs(b - prev))[0]!;
        const at = crossing(crossed);
        segments.push({ ...current, end: at });
        current = { phase, start: at, end };
      }
    }
    prevTime = time;
    prev = alt;
  }
  segments.push({ ...current, end });

  let polar: DayPlan['polar'] = null;
  if (noonAltitude < LIMITS.horizon) polar = 'night';
  else if (lowest >= LIMITS.horizon) polar = 'day';

  return { start, end, segments, sunrise, sunset, noon, noonAltitude, daylight, polar, path };
}

/** The golden hours of a day: the one before the highest sun, and the one after it. */
export function goldenHours(plan: DayPlan): { morning: Segment | null; evening: Segment | null; allDay: Segment | null } {
  const golden = plan.segments.filter((s) => s.phase === 'golden');
  // When the sun stays low all day (far north in winter), one golden stretch spans noon.
  const allDay = golden.find((s) => s.start <= plan.noon && s.end >= plan.noon) ?? null;
  if (allDay) return { morning: null, evening: null, allDay };
  return {
    morning: golden.filter((s) => s.end <= plan.noon).at(-1) ?? null,
    evening: golden.find((s) => s.start >= plan.noon) ?? null,
    allDay: null,
  };
}

export interface NextGolden {
  segment: Segment;
  ongoing: boolean;
  /** Index of the day (in the list passed in) it starts or is happening on. */
  dayIndex: number;
}

/**
 * The golden hour happening now, or the next one to come, from a list of consecutive days.
 * A golden hour that runs past midnight is joined with its continuation on the next day.
 */
export function nextGolden(now: number, plans: DayPlan[]): NextGolden | null {
  for (let i = 0; i < plans.length; i++) {
    for (const seg of plans[i]!.segments) {
      if (seg.phase !== 'golden' || seg.end <= now) continue;
      let end = seg.end;
      // Continues into the next day?
      for (let j = i + 1; j < plans.length && end === plans[j - 1]!.end; j++) {
        const first = plans[j]!.segments[0]!;
        if (first.phase !== 'golden') break;
        end = first.end;
      }
      return { segment: { phase: 'golden', start: seg.start, end }, ongoing: seg.start <= now, dayIndex: i };
    }
  }
  return null;
}
