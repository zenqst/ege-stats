import type { AppSettings, CalendarEvent } from '../types';
import { fmtDuration, plural } from './classify';

export { fmtDuration, plural };

export interface WeekBucket {
  start: number;
  end: number;
  label: string;
  hours: Record<string, number>;
}

export interface Stats {
  totals: Record<string, { hours: number; count: number }>;
  totalHours: number;
  count: number;
  avgHours: number;
  first: CalendarEvent | null;
  last: CalendarEvent | null;
  weeks: WeekBucket[];
}

export function buildWeeks(settings: AppSettings, anchor: Date = new Date()): WeekBucket[] {
  const weekMs = 7 * 864e5;
  const dayMs = 864e5;
  const shift = (anchor.getDay() + 7 - settings.weekStartsOn) % 7;
  const weekStart = new Date(anchor);
  weekStart.setHours(0, 0, 0, 0);
  weekStart.setDate(weekStart.getDate() - shift);
  const weeks: WeekBucket[] = [];
  const fmt = new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' });
  for (let i = settings.dashboardWeeks - 1; i >= 0; i--) {
    const ws = new Date(weekStart);
    ws.setDate(weekStart.getDate() - i * 7);
    const start = ws.getTime();
    const end = start + weekMs;
    weeks.push({
      start,
      end,
      label: fmt.format(new Date(start)) + ' – ' + fmt.format(new Date(end - dayMs)),
      hours: {},
    });
  }
  return weeks;
}

export function computeStats(events: CalendarEvent[], settings: AppSettings): Stats {
  const totals: Record<string, { hours: number; count: number }> = {};
  for (const s of settings.subjects) {
    totals[s.id] = { hours: 0, count: 0 };
  }
  let totalHours = 0;
  let last: CalendarEvent | null = null;
  let first: CalendarEvent | null = null;
  const weeks = buildWeeks(settings);
  const weekMs = 7 * 864e5;

  for (const ev of events) {
    totals[ev.subjectId] = totals[ev.subjectId] || { hours: 0, count: 0 };
    totals[ev.subjectId].hours += ev.hours;
    totals[ev.subjectId].count += 1;
    totalHours += ev.hours;
    if (!last || ev.end > last.end) last = ev;
    if (!first || ev.start < first.start) first = ev;
    const idx = Math.floor((ev.start - weeks[0].start) / weekMs);
    if (idx >= 0 && idx < weeks.length) {
      weeks[idx].hours[ev.subjectId] = (weeks[idx].hours[ev.subjectId] || 0) + ev.hours;
    }
  }

  return {
    totals,
    totalHours,
    count: events.length,
    avgHours: events.length ? totalHours / events.length : 0,
    first,
    last,
    weeks,
  };
}

export function subjectShare(hours: number, total: number): number {
  return total > 0 ? Math.round((hours / total) * 100) : 0;
}

export function goalProgress(hours: number, goal: number): number {
  return goal > 0 ? Math.min(100, Math.round((hours / goal) * 100)) : 0;
}

export function formatDate(d: Date): string {
  return new Intl.DateTimeFormat('ru-RU', { day: 'numeric', month: 'short' }).format(d);
}

export function formatDateTime(d: Date): string {
  return new Intl.DateTimeFormat('ru-RU', {
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}
