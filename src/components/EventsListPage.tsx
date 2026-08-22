import { useAppStore } from '../store/appStore';
import { fmtDuration, formatDateTime } from '../services/stats';

export function EventsListPage() {
  const { events, settings } = useAppStore();
  const sorted = [...events].sort((a, b) => b.start - a.start);

  return (
    <main className="flex-1 p-6">
      <div className="max-w-4xl mx-auto card">
        <h2 className="text-base font-bold mb-4">Все события ({sorted.length})</h2>
        <div className="space-y-1 max-h-[70vh] overflow-y-auto -m-2 p-2">
          {sorted.map((ev) => {
            const subject = settings.subjects.find((s) => s.id === ev.subjectId);
            return (
              <div key={ev.id} className="flex items-center gap-3 p-3 rounded-xl hover:bg-[var(--bg)] transition">
                <span className="w-2 h-2 rounded-full flex-none" style={{ background: subject?.color || '#9AA2B1' }}></span>
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold">{ev.summary}</div>
                  <div className="text-xs text-[var(--muted)]">{formatDateTime(new Date(ev.start))} — {formatDateTime(new Date(ev.end))} · {subject?.name || 'Другое'}</div>
                </div>
                <div className="text-xs font-bold px-2.5 py-1 bg-[var(--soft)] rounded-full whitespace-nowrap">{fmtDuration(ev.hours)}</div>
              </div>
            );
          })}
          {!sorted.length && (
            <div className="text-center text-[var(--muted)] py-12">Нет событий для отображения</div>
          )}
        </div>
      </div>
    </main>
  );
}
