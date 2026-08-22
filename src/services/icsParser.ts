import type { CalendarEvent, ParsedEvents } from '../types';

export async function fetchIcs(url: string): Promise<string> {
  const attempts = [
    url,
    'https://api.allorigins.win/raw?url=' + encodeURIComponent(url),
    'https://corsproxy.io/?url=' + encodeURIComponent(url),
  ];
  let lastErr: Error | null = null;
  for (const u of attempts) {
    try {
      const res = await fetch(u, { redirect: 'follow' });
      if (!res.ok) throw new Error('HTTP ' + res.status);
      const text = await res.text();
      if (text && text.includes('BEGIN:VCALENDAR')) return text;
      throw new Error('ответ не похож на календарь');
    } catch (e) {
      lastErr = e instanceof Error ? e : new Error(String(e));
    }
  }
  throw lastErr || new Error('не удалось загрузить — сохраните файл по ссылке и загрузите его сюда');
}

function unfoldIcs(text: string): string[] {
  const lines = text.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const out: string[] = [];
  for (const line of lines) {
    if ((line.startsWith(' ') || line.startsWith('\t')) && out.length) {
      out[out.length - 1] += line.slice(1);
    } else {
      out.push(line);
    }
  }
  return out;
}

const unescapeIcs = (s: string) =>
  String(s)
    .replace(/\\n/gi, '\n')
    .replace(/\\,/g, ',')
    .replace(/\\;/g, ';')
    .replace(/\\\\/g, '\\');

interface IcsParams {
  [key: string]: string;
}

interface IcsValue {
  params: IcsParams;
  value: string;
}

export interface IcsEvent {
  [key: string]: IcsValue[];
}

export function parseIcs(text: string): IcsEvent[] {
  const lines = unfoldIcs(text);
  const events: IcsEvent[] = [];
  let cur: IcsEvent | null = null;
  for (const raw of lines) {
    if (!raw.trim()) continue;
    const idx = raw.indexOf(':');
    if (idx < 0) continue;
    const segs = raw.slice(0, idx).split(';');
    const value = raw.slice(idx + 1);
    const key = segs[0].toUpperCase();
    if (key === 'BEGIN' && value.trim().toUpperCase() === 'VEVENT') {
      cur = {};
      continue;
    }
    if (key === 'END' && value.trim().toUpperCase() === 'VEVENT') {
      if (cur) events.push(cur);
      cur = null;
      continue;
    }
    if (!cur) continue;
    const params: IcsParams = {};
    for (let i = 1; i < segs.length; i++) {
      const eq = segs[i].indexOf('=');
      if (eq > 0) {
        params[segs[i].slice(0, eq).toUpperCase()] = segs[i]
          .slice(eq + 1)
          .replace(/^"|"$/g, '');
      }
    }
    (cur[key] = cur[key] || []).push({ params, value });
  }
  return events;
}

const getV = (ev: IcsEvent, k: string): IcsValue | null => (ev[k] && ev[k][0]) || null;

const tzFmtCache: Record<string, Intl.DateTimeFormat> = {};

function tzOffsetMs(tz: string, utcMs: number): number {
  try {
    let dtf = tzFmtCache[tz];
    if (!dtf) {
      dtf = tzFmtCache[tz] = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        hour12: false,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
    }
    const parts: Record<string, string> = {};
    dtf.formatToParts(new Date(utcMs)).forEach((p) => (parts[p.type] = p.value));
    const hour = parts.hour === '24' ? 0 : +parts.hour;
    return Date.UTC(+parts.year, +parts.month - 1, +parts.day, hour, +parts.minute, +parts.second) - utcMs;
  } catch {
    return 0;
  }
}

function wallToUtcMs(y: number, mo0: number, d: number, h: number, mi: number, s: number, tz: string): number {
  const wall = Date.UTC(y, mo0, d, h, mi, s);
  let ms = wall - tzOffsetMs(tz, wall);
  ms = wall - tzOffsetMs(tz, ms);
  return ms;
}

interface ParsedDate {
  ms: number;
  allDay: boolean;
}

function parseIcsDate(value: string, params?: IcsParams): ParsedDate | null {
  const v = value.trim();
  if ((params && params['VALUE'] === 'DATE') || /^\d{8}$/.test(v)) {
    return { ms: Date.UTC(+v.slice(0, 4), +v.slice(4, 6) - 1, +v.slice(6, 8)), allDay: true };
  }
  const m = /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(v);
  if (!m) return null;
  const Y = +m[1];
  const Mo = +m[2] - 1;
  const D = +m[3];
  const h = +m[4];
  const mi = +m[5];
  const s = +m[6];
  if (m[7] === 'Z') return { ms: Date.UTC(Y, Mo, D, h, mi, s), allDay: false };
  const tz = params && params.TZID;
  if (tz) return { ms: wallToUtcMs(Y, Mo, D, h, mi, s, tz), allDay: false };
  return { ms: new Date(Y, Mo, D, h, mi, s).getTime(), allDay: false };
}

function parseIcsDuration(v: string): number | null {
  const m = /^([+-]?)P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(v.trim());
  if (!m) return null;
  const sign = m[1] === '-' ? -1 : 1;
  return (
    sign *
    (((+(m[2] || 0)) * 7 + +(m[3] || 0)) * 864e5 +
      (+(m[4] || 0)) * 36e5 +
      (+(m[5] || 0)) * 6e4 +
      (+(m[6] || 0)) * 1e3)
  );
}

interface RRule {
  [key: string]: string;
}

function parseRRule(v: string): RRule {
  const out: RRule = {};
  v.split(';').forEach((part) => {
    const i = part.indexOf('=');
    if (i > 0) out[part.slice(0, i).toUpperCase()] = part.slice(i + 1);
  });
  return out;
}

function parseUntil(v: string): number {
  const m = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z?)?$/.exec(v.trim());
  if (!m) return Infinity;
  return Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0), +(m[6] || 0));
}

function buildExSet(ev: IcsEvent): Set<number> {
  const set = new Set<number>();
  (ev['EXDATE'] || []).forEach((item) => {
    item.value.split(',').forEach((v) => {
      const d = parseIcsDate(v.trim(), item.params);
      if (d) set.add(d.ms);
    });
  });
  return set;
}

const DAY_CODE: Record<string, number> = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

interface Occurrence {
  start: number;
  end: number;
}

function expandRecurring(S: number, durMs: number, rruleValue: string, exSet: Set<number>, now: number): Occurrence[] {
  const r = parseRRule(rruleValue);
  const interval = Math.max(1, parseInt(r.INTERVAL) || 1);
  const until = r.UNTIL ? parseUntil(r.UNTIL) : Infinity;
  const maxCount = r.COUNT ? parseInt(r.COUNT) : Infinity;
  const DAY = 864e5;
  const CAP = 3000;
  const out: Occurrence[] = [];
  let produced = 0;
  const freq = (r.FREQ || '').toUpperCase();

  if (freq === 'DAILY') {
    let t = S;
    while (t <= now && t <= until && produced < maxCount && out.length < CAP) {
      produced++;
      if (!exSet.has(t)) out.push({ start: t, end: t + durMs });
      t += interval * DAY;
    }
  } else if (freq === 'WEEKLY' || freq === '') {
    let weekdays: number[] | undefined;
    if (r.BYDAY) {
      weekdays = r.BYDAY.split(',')
        .map((c) => DAY_CODE[c.trim().toUpperCase().slice(-2)])
        .filter((x) => x !== undefined)
        .sort((a, b) => a - b);
    }
    if (!weekdays || !weekdays.length) weekdays = [new Date(S).getUTCDay()];
    const baseDay = Math.floor(S / DAY);
    const weekStartDay = baseDay - new Date(baseDay * DAY).getUTCDay();
    const timeOfDay = S - baseDay * DAY;
    let w = 0;
    outer: while (w < 2600) {
      for (const wd of weekdays) {
        const t = (weekStartDay + w * 7 * interval + wd) * DAY + timeOfDay;
        if (t < S) continue;
        if (t > now || t > until || produced >= maxCount || out.length >= CAP) break outer;
        produced++;
        if (!exSet.has(t)) out.push({ start: t, end: t + durMs });
      }
      w++;
    }
  } else {
    if (S <= now && S <= until && !exSet.has(S)) out.push({ start: S, end: S + durMs });
  }
  return out;
}

export function occurrencesFromIcs(rawEvents: IcsEvent[], classify: (summary: string) => string): ParsedEvents {
  const now = Date.now();
  const events: CalendarEvent[] = [];
  let skippedAllDay = 0;
  let skippedBad = 0;
  for (const ev of rawEvents) {
    const st = getV(ev, 'STATUS');
    if (st && st.value.trim().toUpperCase() === 'CANCELLED') continue;
    const dtS = getV(ev, 'DTSTART');
    if (!dtS) {
      skippedBad++;
      continue;
    }
    const s = parseIcsDate(dtS.value, dtS.params);
    if (!s) {
      skippedBad++;
      continue;
    }
    if (s.allDay) {
      skippedAllDay++;
      continue;
    }
    let durMs: number | null = null;
    const dtE = getV(ev, 'DTEND');
    if (dtE) {
      const e = parseIcsDate(dtE.value, dtE.params);
      if (e && !e.allDay) durMs = e.ms - s.ms;
    }
    if (durMs == null) {
      const dur = getV(ev, 'DURATION');
      if (dur) durMs = parseIcsDuration(dur.value);
    }
    if (durMs == null || durMs <= 0) {
      skippedBad++;
      continue;
    }
    const rrule = getV(ev, 'RRULE');
    const occs = rrule
      ? expandRecurring(s.ms, durMs, rrule.value, buildExSet(ev), now)
      : [{ start: s.ms, end: s.ms + durMs }];
    const summary = unescapeIcs((getV(ev, 'SUMMARY') || { value: '' }).value).trim() || '(без названия)';
    let n = 0;
    for (const o of occs) {
      if (o.end > now) continue;
      events.push({
        id: String(ev.UID?.[0]?.value || '') + '_' + o.start + '_' + n++,
        summary,
        start: o.start,
        end: o.end,
        hours: (o.end - o.start) / 36e5,
        subjectId: classify(summary),
        source: 'ics',
      });
    }
  }
  events.sort((a, b) => a.start - b.start);
  return { events, skippedAllDay, skippedOngoing: 0, skippedBad };
}
