import { GOOGLE_API } from './defaults';
import { requestToken } from './googleAuth';
import type { GoogleCalendar, CalendarEvent, ParsedEvents } from '../types';

let accessToken: string | null = null;

export function setAccessToken(token: string | null) {
  accessToken = token;
}

export function getAccessToken(): string | null {
  return accessToken;
}

export async function apiFetch(url: string) {
  const go = () =>
    fetch(url, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  let res = await go();
  if (res.status === 401) {
    try {
      accessToken = await requestToken(false);
      res = await go();
    } catch {
      // leave original 401 response
    }
  }
  if (!res.ok) {
    let msg = `HTTP ${res.status}`;
    try {
      const j = (await res.json()) as { error?: { message?: string } };
      msg = j.error?.message || msg;
    } catch {
      // ignore
    }
    throw new Error(msg);
  }
  return (await res.json()) as Record<string, unknown>;
}

export async function fetchCalendarList(): Promise<GoogleCalendar[]> {
  let pageToken: string | null = null;
  const out: GoogleCalendar[] = [];
  do {
    const p = new URLSearchParams({ maxResults: '250' });
    if (pageToken) p.set('pageToken', pageToken);
    const d = await apiFetch(`${GOOGLE_API}/users/me/calendarList?${p}`);
    const items = (d.items || []) as GoogleCalendar[];
    out.push(...items);
    pageToken = (d.nextPageToken as string) || null;
  } while (pageToken);
  out.sort(
    (a, b) =>
      (b.primary ? 1 : 0) - (a.primary ? 1 : 0) ||
      (a.summary || '').localeCompare(b.summary || '', 'ru'),
  );
  return out;
}

export async function fetchAllEvents(calendarId: string): Promise<Record<string, unknown>[]> {
  const nowIso = new Date().toISOString();
  let pageToken: string | null = null;
  const items: Record<string, unknown>[] = [];
  do {
    const p = new URLSearchParams({
      singleEvents: 'true',
      orderBy: 'startTime',
      timeMax: nowIso,
      maxResults: '2500',
    });
    if (pageToken) p.set('pageToken', pageToken);
    const d = await apiFetch(
      `${GOOGLE_API}/calendars/${encodeURIComponent(calendarId)}/events?${p}`,
    );
    items.push(...((d.items || []) as Record<string, unknown>[]));
    pageToken = (d.nextPageToken as string) || null;
  } while (pageToken);
  return items;
}

function makeEventId(ev: Record<string, unknown>, sMs: number, eMs: number): string {
  return String(ev.id || '') + '_' + sMs + '_' + eMs;
}

export function parseGoogleItems(
  items: Record<string, unknown>[],
  classify: (summary: string) => string,
): ParsedEvents {
  const now = Date.now();
  const events: CalendarEvent[] = [];
  let skippedAllDay = 0;
  let skippedOngoing = 0;
  let skippedBad = 0;

  for (const ev of items) {
    if (ev.status === 'cancelled') continue;
    const s = ev.start as Record<string, string> | undefined;
    const e = ev.end as Record<string, string> | undefined;
    if (!s || !e) {
      skippedBad++;
      continue;
    }
    if (s.date || e.date) {
      skippedAllDay++;
      continue;
    }
    if (!s.dateTime || !e.dateTime) {
      skippedBad++;
      continue;
    }
    const sMs = Date.parse(s.dateTime);
    const eMs = Date.parse(e.dateTime);
    if (isNaN(sMs) || isNaN(eMs) || eMs <= sMs) {
      skippedBad++;
      continue;
    }
    if (eMs > now) {
      skippedOngoing++;
      continue;
    }
    const summary = String(ev.summary || '').trim() || '(без названия)';
    events.push({
      id: makeEventId(ev, sMs, eMs),
      summary,
      start: sMs,
      end: eMs,
      hours: (eMs - sMs) / 36e5,
      subjectId: classify(summary),
      source: 'google',
    });
  }
  events.sort((a, b) => a.start - b.start);
  return { events, skippedAllDay, skippedOngoing, skippedBad };
}
