# Golden Hour

When is the light good? A golden hour planner for photographers: golden hour, blue hour, sunrise and sunset for any place and date, and where the sun will be.

**Live site:** https://camilafass.github.io/golden-hour/ · in English, Français, Português (Brasil) and Español

## Features

- **Search any city** or use your current location. The place and date are kept in the address, so a plan can be shared as a link.
- **Countdown** to the next golden hour, updated live, with an **Add to calendar** button (.ics file with a 30-minute reminder).
- **Timeline of the day:** night, blue hour, golden hour and daylight, with a "now" line.
- **Sun path chart:** the sun's path across the sky seen from above, the golden-hour part highlighted, and sunrise and sunset directions.
- **Next 7 days** of morning and evening golden hours.
- **Works anywhere on Earth,** including polar night and midnight sun, and days when the clocks change (23- or 25-hour days).
- **Four languages,** each with its own address for search engines, and local time and date formats.

## How the times are worked out

Golden hour is when the sun is between 4° below and 6° above the horizon; blue hour is between 6° and 4° below.

`src/lib/sun.ts` calculates the sun's height and compass direction for any moment and place (low-precision formulas from Jean Meeus, *Astronomical Algorithms*). `src/lib/day.ts` then checks the sun's height every minute of the local day and places each change of phase between two checks by linear interpolation. This single approach handles every latitude: when the sun never rises or never sets, there is simply no crossing to find.

Times are shown in the place's own time zone with `Intl.DateTimeFormat`, using the time zone rules built into the browser, so they stay right when a region changes its clock rules.

The tests compare the sun math with [SunCalc](https://github.com/mourner/suncalc), an independent open-source library.

## Privacy

The sun times are calculated in the browser. The only request the page makes is the place search, to [Open-Meteo's free geocoding API](https://open-meteo.com/en/docs/geocoding-api). The Content Security Policy allows that one address and nothing else. Your location, if you share it, never leaves your device. Fonts are self-hosted.

## Built with

- [Astro](https://astro.build): static pages, one per language
- TypeScript, no UI framework
- [Vitest](https://vitest.dev) for unit tests
- GitHub Actions: tests, type check, then deploy to GitHub Pages

## Project layout

| Path | What's inside |
| --- | --- |
| `src/lib/sun.ts` | Sun position |
| `src/lib/day.ts` | Phases of the day, sunrise, sunset, next golden hour |
| `src/lib/time.ts` | Time zones and formatting |
| `src/lib/compass.ts` | Compass directions and the sun path chart |
| `src/lib/geocode.ts`, `ics.ts` | Place search, calendar file |
| `src/i18n/ui.ts` | All text, in four languages |
| `src/components/Planner.astro` | The page |
| `src/scripts/app.ts` | The in-browser logic |
| `tests/` | Unit tests |

## Run it

Needs [Node.js](https://nodejs.org) 22 or newer.

```sh
npm install
npm run dev     # http://localhost:4321
npm test        # unit tests
```

## Related

- [First Frame](https://camilafass.github.io/first-frame/), my beginner photography guide
- [Photo Peek](https://camilafass.github.io/photo-peek/), see a photo's settings and remove its location
