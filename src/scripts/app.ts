// The page script: finds a place, works out the day's light and draws it.
// Sun times are calculated here in the browser; only the place search goes online.
import { compassIndex, pathData, toChart } from '../lib/compass';
import { goldenHours, nextGolden, phaseAt, planDay, type DayPlan, type Phase, type Segment } from '../lib/day';
import { searchPlaces, type Place } from '../lib/geocode';
import { calendarFile } from '../lib/ics';
import { sunPosition } from '../lib/sun';
import {
  addDays,
  dateIn,
  dayBounds,
  formatDuration,
  formatLongDate,
  formatShortDate,
  formatTime,
  formatZone,
  isValidDate,
  isValidZone,
} from '../lib/time';
import type { Lang, Strings } from '../i18n/ui';

type PageStrings = Strings & { locale: string; geoLang: string; lang: Lang };
const t = JSON.parse(document.getElementById('strings')!.textContent!) as PageStrings;
const fill = (text: string, values: Record<string, string | number>) =>
  text.replace(/\{(\w+)\}/g, (_, key: string) => String(values[key] ?? ''));
const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;

function storage(): Storage | null {
  try {
    return window.localStorage;
  } catch {
    return null; // blocked in some private modes
  }
}

/* ---------- Language: remember the visitor's pick, or follow their browser once ---------- */

const LANG_KEY = 'golden-hour-lang';
document.querySelectorAll<HTMLAnchorElement>('[data-lang]').forEach((link) => {
  link.addEventListener('click', (event) => {
    storage()?.setItem(LANG_KEY, link.dataset.lang!);
    // Keep the same place and date when switching language.
    if (location.search) {
      event.preventDefault();
      location.href = link.pathname + location.search;
    }
  });
});

if (t.lang === 'en' && !storage()?.getItem(LANG_KEY)) {
  const preferred = navigator.languages.map((l) => l.toLowerCase());
  const match = preferred.map((l) => (l.startsWith('pt') ? 'pt-br' : l.slice(0, 2))).find((l) => ['en', 'fr', 'pt-br', 'es'].includes(l));
  if (match && match !== 'en') {
    const link = document.querySelector<HTMLAnchorElement>(`[data-lang="${match}"]`);
    if (link) location.replace(link.pathname + location.search);
  }
}

/* ---------- State: which place and which day ---------- */

const PLACE_KEY = 'golden-hour-place';
const DEFAULT_PLACE: Place = { name: 'Montréal', detail: 'Québec, Canada', latitude: 45.5017, longitude: -73.5673, timeZone: 'America/Toronto' };

function validPlace(p: Partial<Place> | null | undefined): p is Place {
  return (
    !!p &&
    typeof p.name === 'string' &&
    typeof p.latitude === 'number' &&
    Math.abs(p.latitude) <= 90 &&
    typeof p.longitude === 'number' &&
    Math.abs(p.longitude) <= 180 &&
    isValidZone(p.timeZone)
  );
}

function placeFromUrl(params: URLSearchParams): Place | null {
  const p = {
    name: params.get('place')?.slice(0, 100) ?? '',
    detail: params.get('in')?.slice(0, 100) ?? '',
    latitude: Number(params.get('lat')),
    longitude: Number(params.get('lon')),
    timeZone: params.get('tz') ?? '',
  };
  return params.has('lat') && params.has('lon') && validPlace(p) ? p : null;
}

function placeFromStorage(): Place | null {
  try {
    const p = JSON.parse(storage()?.getItem(PLACE_KEY) ?? 'null') as Place | null;
    return validPlace(p) ? { ...p, detail: String(p.detail ?? '') } : null;
  } catch {
    return null;
  }
}

const params = new URLSearchParams(location.search);
let place: Place = placeFromUrl(params) ?? placeFromStorage() ?? DEFAULT_PLACE;
const startDate = params.get('date');
let date = isValidDate(startDate) ? startDate : dateIn(Date.now(), place.timeZone);

function saveState() {
  storage()?.setItem(PLACE_KEY, JSON.stringify(place));
  const url = new URL(location.href);
  url.search = '';
  url.searchParams.set('place', place.name);
  if (place.detail) url.searchParams.set('in', place.detail);
  url.searchParams.set('lat', place.latitude.toFixed(4));
  url.searchParams.set('lon', place.longitude.toFixed(4));
  url.searchParams.set('tz', place.timeZone);
  if (date !== today()) url.searchParams.set('date', date);
  history.replaceState(null, '', url);
}

/* ---------- Day plans, kept so each day is only worked out once ---------- */

const plans = new Map<string, DayPlan>();
function planFor(day: string): DayPlan {
  const key = `${place.latitude},${place.longitude},${place.timeZone},${day}`;
  let plan = plans.get(key);
  if (!plan) {
    const { start, end } = dayBounds(day, place.timeZone);
    plan = planDay(start, end, place.latitude, place.longitude);
    plans.set(key, plan);
  }
  return plan;
}

const today = () => dateIn(Date.now(), place.timeZone);
const time = (ms: number) => formatTime(ms, t.locale, place.timeZone);
const range = (s: Segment) => fill(t.range, { a: time(s.start), b: time(s.end) });
const direction = (azimuth: number) => t.dirs[compassIndex(azimuth)]!;

/* ---------- Drawing ---------- */

function renderPlace() {
  $('place-name').textContent = place.detail ? `${place.name}, ${place.detail}` : place.name;
  $('zone-note').textContent = fill(t.zoneNote, { zone: formatZone(planFor(date).noon, t.locale, place.timeZone) });
  $<HTMLInputElement>('date').value = date;
  $('day-title').textContent = formatLongDate(date, t.locale);
}

let upcoming: Segment | null = null;

function renderCountdown(now: number) {
  const todayDate = today();
  const week = Array.from({ length: 8 }, (_, i) => planFor(addDays(todayDate, i)));
  const next = nextGolden(now, week);
  const button = $<HTMLButtonElement>('add-cal');
  upcoming = next?.segment ?? null;
  button.hidden = !next;
  if (!next) {
    $('count-label').textContent = t.noneSoon;
    $('count-value').textContent = '';
    $('count-detail').textContent = '';
    return;
  }
  const { segment, ongoing } = next;
  $('count-label').textContent = ongoing ? t.nowLabel : t.nextLabel;
  $('count-value').textContent = formatDuration((ongoing ? segment.end : segment.start) - now, t.units);

  const day = week[next.dayIndex]!;
  const kind = segment.end <= day.noon ? t.morning : segment.start >= day.noon ? t.evening : t.goldenWord;
  const startDay = dateIn(segment.start, place.timeZone);
  const when = startDay === todayDate ? t.todayWord : startDay === addDays(todayDate, 1) ? t.tomorrowWord : formatShortDate(startDay, t.locale);
  $('count-detail').textContent = `${kind}, ${when}, ${range(segment)}`;
}

function renderFacts(plan: DayPlan) {
  const at = (ms: number | null, id: string, dirId: string) => {
    $(id).textContent = ms === null ? '—' : time(ms);
    const az = ms === null ? null : sunPosition(ms, place.latitude, place.longitude).azimuth;
    $(dirId).textContent = az === null ? '' : fill(t.fromDir, { dir: direction(az), n: Math.round(az) });
  };
  at(plan.sunrise, 'sunrise', 'sunrise-dir');
  at(plan.sunset, 'sunset', 'sunset-dir');
  $('daylight').textContent = formatDuration(plan.daylight, t.units);
  const up = plan.noonAltitude > 0;
  $('highest').textContent = up ? fill(t.degHigh, { n: Math.round(plan.noonAltitude) }) : '—';
  $('highest-time').textContent = up ? time(plan.noon) : '';
  const note = $('polar-note');
  note.hidden = !plan.polar;
  note.textContent = plan.polar === 'night' ? t.noRise : plan.polar === 'day' ? t.noSet : '';
}

function renderTimeline(plan: DayPlan) {
  const length = plan.end - plan.start;
  const pct = (ms: number) => `${(((ms - plan.start) / length) * 100).toFixed(3)}%`;

  const bar = $('bar');
  bar.replaceChildren(
    ...plan.segments.map((s) => {
      const el = document.createElement('div');
      el.className = `seg seg-${s.phase}`;
      el.style.width = `${(((s.end - s.start) / length) * 100).toFixed(3)}%`;
      el.title = `${t[s.phase]}, ${range(s)}`;
      return el;
    }),
  );

  const ticks = $('ticks');
  const labels: HTMLElement[] = [];
  for (let h = 0; h < 24; h += 3) {
    const ms = plan.start + h * 3_600_000;
    if (ms >= plan.end) break;
    const span = document.createElement('span');
    span.style.left = pct(ms);
    span.textContent = time(ms);
    // On narrow screens, show every other label so they don't overlap.
    if (h % 6 !== 0) span.className = 'tick-minor';
    labels.push(span);
  }
  ticks.replaceChildren(...labels);

  const legend = (phase: Phase, id: string) => {
    const segs = plan.segments.filter((s) => s.phase === phase);
    $(id).textContent = segs.length ? segs.map(range).join('\n') : t.none;
  };
  legend('blue', 'blue-times');
  legend('golden', 'golden-times');
  legend('day', 'day-times');
}

function renderNow(plan: DayPlan, now: number) {
  const marker = $('now');
  const showing = now >= plan.start && now < plan.end;
  marker.hidden = !showing;
  if (!showing) return;
  marker.style.left = `${(((now - plan.start) / (plan.end - plan.start)) * 100).toFixed(3)}%`;
  const { altitude } = sunPosition(now, place.latitude, place.longitude);
  $('now-sun').style.top = `calc(var(--plot-height) * ${(skyScale(plan)(altitude) / SKY_H).toFixed(4)})`;
}

const SVG = 'http://www.w3.org/2000/svg';
function svg(tag: string, attrs: Record<string, string | number>, text?: string): SVGElement {
  const el = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
  if (text) el.textContent = text;
  return el;
}

/* The sun's height through the day. An inverse-sinh scale gives the degrees around the
   horizon, where golden and blue hour happen, most of the room, and stays smooth. */
const SKY_W = 1000;
const SKY_H = 240;
const bend = (altitude: number) => Math.asinh(altitude / 8);

function skyScale(plan: DayPlan): (altitude: number) => number {
  const heights = plan.path.map((p) => p.altitude);
  const top = bend(Math.max(15, ...heights)) + 0.15;
  const bottom = bend(Math.min(-15, ...heights)) - 0.15;
  return (altitude) => ((top - bend(altitude)) / (top - bottom)) * SKY_H;
}

function renderCurve(plan: DayPlan) {
  const y = skyScale(plan);
  const x = (ms: number) => ((ms - plan.start) / (plan.end - plan.start)) * SKY_W;
  const band = (from: number, to: number, name: string) =>
    svg('rect', { x: 0, y: y(from), width: SKY_W, height: y(to) - y(from), class: name });

  // One line per phase, so each stretch of the path takes the colour of its light.
  const lines: Record<Phase, string> = { night: '', blue: '', golden: '', day: '' };
  plan.path.slice(1).forEach((point, i) => {
    const prev = plan.path[i]!;
    const phase = phaseAt((prev.altitude + point.altitude) / 2);
    lines[phase] += `M${x(prev.time).toFixed(1)} ${y(prev.altitude).toFixed(1)}L${x(point.time).toFixed(1)} ${y(point.altitude).toFixed(1)}`;
  });

  $('curve').replaceChildren(
    svg('rect', { x: 0, y: y(0), width: SKY_W, height: SKY_H - y(0), class: 'ground' }),
    band(6, -4, 'band-golden'),
    band(-4, -6, 'band-blue'),
    svg('line', { x1: 0, y1: y(0), x2: SKY_W, y2: y(0), class: 'horizon' }),
    ...(Object.keys(lines) as Phase[]).map((phase) => svg('path', { d: lines[phase], class: `sun-${phase}` })),
  );
  $('deg-high').style.top = `${((y(6) / SKY_H) * 100).toFixed(2)}%`;
  $('deg-low').style.top = `${((y(-6) / SKY_H) * 100).toFixed(2)}%`;
}

function renderChart(plan: DayPlan, now: number) {
  const C = 140;
  const R = 110;
  const parts: SVGElement[] = [
    svg('circle', { cx: C, cy: C, r: R, class: 'ring' }),
    svg('circle', { cx: C, cy: C, r: (R * 60) / 90, class: 'grid' }),
    svg('circle', { cx: C, cy: C, r: (R * 30) / 90, class: 'grid' }),
  ];
  const [n, e, s, w] = t.cardinal;
  parts.push(
    svg('text', { x: C, y: C - R - 14, class: 'label label-n' }, n),
    svg('text', { x: C + R + 15, y: C, class: 'label' }, e),
    svg('text', { x: C, y: C + R + 15, class: 'label' }, s),
    svg('text', { x: C - R - 15, y: C, class: 'label' }, w),
  );

  for (const ms of [plan.sunrise, plan.sunset]) {
    if (ms === null) continue;
    const edge = toChart(0, sunPosition(ms, place.latitude, place.longitude).azimuth, C, R);
    parts.push(svg('line', { x1: C, y1: C, x2: edge.x, y2: edge.y, class: 'ray' }));
  }
  const path = pathData(plan.path, C, R);
  if (path) parts.push(svg('path', { d: path, class: 'path' }));
  const golden = pathData(plan.path, C, R, (p) => phaseAt(p.altitude) === 'golden');
  if (golden) parts.push(svg('path', { d: golden, class: 'path-golden' }));

  // Where to put the sun dot: now (if today and the sun is up), else at evening golden hour, else at noon.
  let dot: { ms: number; note: string } | null = null;
  const nowPos = sunPosition(now, place.latitude, place.longitude);
  const { evening } = goldenHours(plan);
  if (now >= plan.start && now < plan.end && nowPos.altitude >= 0) dot = { ms: now, note: t.dotNow };
  else if (evening) dot = { ms: evening.start, note: t.dotGolden };
  else if (plan.noonAltitude > 0) dot = { ms: plan.noon, note: t.dotNoon };
  if (dot) {
    const pos = sunPosition(dot.ms, place.latitude, place.longitude);
    const xy = toChart(pos.altitude, pos.azimuth, C, R);
    parts.push(svg('circle', { cx: xy.x, cy: xy.y, r: 10, class: 'sun' }));
  }
  $('chart').replaceChildren(...parts);
  $('dot-note').textContent = dot?.note ?? '';

  const tip = $('rise-tip');
  if (plan.sunrise !== null && plan.sunset !== null) {
    const rise = sunPosition(plan.sunrise, place.latitude, place.longitude).azimuth;
    const set = sunPosition(plan.sunset, place.latitude, place.longitude).azimuth;
    tip.textContent = fill(t.riseTip, { dir: direction(rise), n: Math.round(rise), dir2: direction(set), n2: Math.round(set) });
  } else {
    tip.textContent = plan.polar === 'night' ? t.noRise : plan.polar === 'day' ? t.noSet : '';
  }
}

function renderWeek() {
  const rows = Array.from({ length: 7 }, (_, i) => {
    const day = addDays(date, i);
    const g = goldenHours(planFor(day));
    const tr = document.createElement('tr');
    const th = document.createElement('th');
    th.scope = 'row';
    th.textContent = formatShortDate(day, t.locale);
    tr.append(th);
    if (g.allDay) {
      const td = document.createElement('td');
      td.colSpan = 2;
      td.textContent = fill(t.allDayGolden, { r: range(g.allDay) });
      tr.append(td);
    } else {
      for (const seg of [g.morning, g.evening]) {
        const td = document.createElement('td');
        td.textContent = seg ? range(seg) : '—';
        tr.append(td);
      }
    }
    return tr;
  });
  $('week').replaceChildren(...rows);
}

function render() {
  const now = Date.now();
  const plan = planFor(date);
  renderPlace();
  renderCountdown(now);
  renderFacts(plan);
  renderTimeline(plan);
  renderCurve(plan);
  renderNow(plan, now);
  renderChart(plan, now);
  renderWeek();
}

/** Every 30 seconds: move the countdown, the "now" line and the sun dot. */
function tick() {
  const now = Date.now();
  const plan = planFor(date);
  renderCountdown(now);
  renderNow(plan, now);
  renderChart(plan, now);
}

function setPlace(next: Place) {
  const wasToday = date === today();
  place = next;
  if (wasToday) date = today(); // "today" may be a different date in the new place
  plans.clear();
  saveState();
  render();
}

function setDate(next: string) {
  if (!isValidDate(next)) return;
  date = next;
  saveState();
  render();
}

/* ---------- Place search ---------- */

const status = $('search-status');
const results = $('results');
const resultsList = $('results-list');
const placeInput = $<HTMLInputElement>('place');
let searchAbort: AbortController | null = null;

function choose(p: Place) {
  results.hidden = true;
  status.textContent = '';
  placeInput.value = '';
  setPlace(p);
  $('place-name').focus({ preventScroll: true });
}

$('search-form').addEventListener('submit', async (event) => {
  event.preventDefault();
  const query = placeInput.value.trim();
  if (!query) return;
  searchAbort?.abort();
  searchAbort = new AbortController();
  status.textContent = t.searching;
  results.hidden = true;
  try {
    const found = await searchPlaces(query, t.geoLang, searchAbort.signal);
    if (found.length === 0) {
      status.textContent = t.noResults;
    } else if (found.length === 1) {
      choose(found[0]!);
    } else {
      status.textContent = '';
      resultsList.replaceChildren(
        ...found.map((p) => {
          const li = document.createElement('li');
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = p.name;
          if (p.detail) {
            const detail = document.createElement('span');
            detail.textContent = p.detail;
            button.append(detail);
          }
          button.addEventListener('click', () => choose(p));
          li.append(button);
          return li;
        }),
      );
      results.hidden = false;
      resultsList.querySelector('button')?.focus();
    }
  } catch (error) {
    if ((error as Error).name !== 'AbortError') status.textContent = t.searchError;
  }
});

$('locate').addEventListener('click', () => {
  const button = $<HTMLButtonElement>('locate');
  if (!('geolocation' in navigator)) {
    status.textContent = t.locError;
    return;
  }
  button.disabled = true;
  status.textContent = t.locating;
  navigator.geolocation.getCurrentPosition(
    (pos) => {
      button.disabled = false;
      const { latitude, longitude } = pos.coords;
      choose({
        name: t.myLocation,
        detail: `${latitude.toFixed(2)}, ${longitude.toFixed(2)}`,
        latitude,
        longitude,
        // Your own device's time zone: right for where you are standing.
        timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      });
    },
    () => {
      button.disabled = false;
      status.textContent = t.locError;
    },
    { timeout: 15_000, maximumAge: 600_000 },
  );
});

/* ---------- Date controls and calendar ---------- */

$<HTMLInputElement>('date').addEventListener('change', (event) => setDate((event.target as HTMLInputElement).value));
$('prev').addEventListener('click', () => setDate(addDays(date, -1)));
$('next').addEventListener('click', () => setDate(addDays(date, 1)));
$('today').addEventListener('click', () => setDate(today()));

$('add-cal').addEventListener('click', () => {
  if (!upcoming) return;
  const ics = calendarFile({
    start: upcoming.start,
    end: upcoming.end,
    title: t.calTitle,
    location: place.detail && place.name !== t.myLocation ? `${place.name}, ${place.detail}` : place.detail || place.name,
    description: t.calDesc,
  });
  const url = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = 'golden-hour.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
});

$('place-name').tabIndex = -1;
saveState();
render();
setInterval(tick, 30_000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') tick();
});
