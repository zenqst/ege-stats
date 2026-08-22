import { useAppStore } from '../store/appStore';
import { fmtDuration, formatDateTime, plural } from '../services/stats';

export function EventsList() {
  const { events, settings, skipped } = useAppStore();
  const sorted = [...events].sort((a, b) => b.start - a.start);
  const limit = settings.eventsLimit;
  const visible = sorted.slice(0, limit);

  if (!events.length) return null;

  const parts: string[] = [];
  if (skipped.skippedAllDay) parts.push(`${skipped.skippedAllDay} целодн. пропущено`);
  if (skipped.skippedOngoing) parts.push(`${skipped.skippedOngoing} ещё идёт / впереди`);
  if (skipped.skippedBad) parts.push(`${skipped.skippedBad} без времени`);

  return (
    <div className="card">
      <h2 className="text-base font-bold mb-4">Прошедшие события</h2>
      <div className="max-h-[420px] overflow-y-auto -m-2 p-2">
        {visible.map((ev) => {
          const subject = settings.subjects.find((s) => s.id === ev.subjectId);
          return (
            <div key={ev.id} className="flex items-center gap-3 p-3 rounded-xl hover:bg-[var(--bg)] transition">
              <span className="w-2 h-2 rounded-full flex-none" style={{ background: subject?.color || '#9AA2B1' }}></span>
              <div className="min-w-0 flex-1">
                <div className="text-sm font-semibold truncate">{ev.summary}</div>
                <div className="text-xs text-[var(--muted)]">{formatDateTime(new Date(ev.start))} · {subject?.name || 'Другое'}</div>
              </div>
              <div className="text-xs font-bold px-2.5 py-1 bg-[var(--soft)] rounded-full whitespace-nowrap">{fmtDuration(ev.hours)}</div>
            </div>
          );
        })}
        {sorted.length > limit && (
          <div className="text-xs text-[var(--muted)] text-center pt-3">
            …и ещё {sorted.length - limit} {plural(sorted.length - limit, 'событие', 'события', 'событий')}
          </div>
        )}
      </div>
      {parts.length > 0 && (
        <div className="text-xs text-[var(--muted)] mt-4 flex items-center gap-2 flex-wrap">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="#9AA2B1" strokeWidth="2"/><path d="M12 8v5M12 16h.01" stroke="#9AA2B1" strokeWidth="2" strokeLinecap="round"/></svg>
          Не учтено: {parts.join(' · ')}
        </div>
      )}
    </div>
  );
}
