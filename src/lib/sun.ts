// Where the sun is in the sky, for any place and moment.
// Based on the formulas in Jean Meeus, "Astronomical Algorithms", simplified to the
// low-precision version (accurate to well under a minute for sunrise and sunset),
// which is all a photographer needs. No network, no API key.

const RAD = Math.PI / 180;
const DAY_MS = 86_400_000;
const J1970 = 2_440_588;
const J2000 = 2_451_545;
const OBLIQUITY = RAD * 23.4397; // tilt of the Earth's axis

/** Days since noon on January 1, 2000 (UTC), the epoch the formulas below use. */
function daysSinceJ2000(ms: number): number {
  return ms / DAY_MS - 0.5 + J1970 - J2000;
}

function sunCoordinates(days: number) {
  const meanAnomaly = RAD * (357.5291 + 0.98560028 * days);
  const center = RAD * (1.9148 * Math.sin(meanAnomaly) + 0.02 * Math.sin(2 * meanAnomaly) + 0.0003 * Math.sin(3 * meanAnomaly));
  const perihelion = RAD * 102.9372;
  const longitude = meanAnomaly + center + perihelion + Math.PI; // ecliptic longitude
  return {
    declination: Math.asin(Math.sin(OBLIQUITY) * Math.sin(longitude)),
    rightAscension: Math.atan2(Math.sin(longitude) * Math.cos(OBLIQUITY), Math.cos(longitude)),
  };
}

export interface SunPosition {
  /** Degrees above the horizon (negative when the sun is below it). */
  altitude: number;
  /** Compass bearing in degrees: 0 = north, 90 = east, 180 = south, 270 = west. */
  azimuth: number;
}

/** The sun's position at a moment (milliseconds since 1970, UTC) seen from a place. */
export function sunPosition(ms: number, latitude: number, longitude: number): SunPosition {
  const days = daysSinceJ2000(ms);
  const { declination, rightAscension } = sunCoordinates(days);
  const lat = RAD * latitude;
  const siderealTime = RAD * (280.16 + 360.9856235 * days) + RAD * longitude;
  const hourAngle = siderealTime - rightAscension;

  const altitude = Math.asin(Math.sin(lat) * Math.sin(declination) + Math.cos(lat) * Math.cos(declination) * Math.cos(hourAngle));
  // Measured from south, turning west; converted to a compass bearing below.
  const fromSouth = Math.atan2(Math.sin(hourAngle), Math.cos(hourAngle) * Math.sin(lat) - Math.tan(declination) * Math.cos(lat));

  return {
    altitude: altitude / RAD,
    azimuth: (fromSouth / RAD + 180 + 360) % 360,
  };
}
