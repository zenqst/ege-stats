import { useAppStore } from '../store/appStore';
import { computeStats, fmtDuration, formatDateTime, subjectShare } from '../services/stats';

export function StatsCards() {
  const { events, settings } = useAppStore();
  const stats = computeStats(events, settings);
  const enabled = settings.subjects.filter((s) => s.enabled);
  const leader = enabled.reduce((a, b) => (stats.totals[b.id]?.hours || 0) > (stats.totals[a.id]?.hours || 0) ? b : a, enabled[0]);

  if (!events.length) {
    return (
      <div className="card text-center py-16">
        <div className="text-4xl mb-3">🗓️</div>
        <h3 className="text-lg font-bold mb-2">Прошедших событий пока нет</h3>
        <p className="text-[var(--muted)] max-w-md mx-auto text-sm">
          В выбранном календаре не найдено завершённых событий. Проверьте префиксы предметов в настройках.
        </p>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-4">
      <div className="card">
        <div className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Всего времени</div>
        <div className="text-[26px] font-extrabold tracking-tight mt-2">{fmtDuration(stats.totalHours)}</div>
        <div className="text-xs text-[var(--muted)] mt-1">за всё время</div>
      </div>
      <div className="card">
        <div className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Событий прошло</div>
        <div className="text-[26px] font-extrabold tracking-tight mt-2">{stats.count}</div>
        <div className="text-xs text-[var(--muted)] mt-1">событий</div>
      </div>
      <div className="card">
        <div className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Средняя сессия</div>
        <div className="text-[26px] font-extrabold tracking-tight mt-2">{fmtDuration(stats.avgHours)}</div>
        <div className="text-xs text-[var(--muted)] mt-1">на одно занятие</div>
      </div>
      <div className="card">
        <div className="text-xs font-semibold uppercase tracking-wider text-[var(--muted)]">Последнее занятие</div>
        <div className="text-xl font-extrabold tracking-tight mt-2">{stats.last ? formatDateTime(new Date(stats.last.end)) : '—'}</div>
        <div className="text-xs text-[var(--muted)] mt-1">{leader?.name || ''}</div>
      </div>

      {enabled.map((s) => {
        const t = stats.totals[s.id] || { hours: 0, count: 0 };
        const share = subjectShare(t.hours, stats.totalHours);
        return (
          <div key={s.id} className="card">
            <div className="flex items-center gap-2">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: s.color }}></span>
              <span className="font-bold text-sm">{s.name}</span>
              <span className="ml-auto text-xs text-[var(--muted)] bg-[var(--soft)] px-2 py-0.5 rounded-full font-semibold">{t.count} соб.</span>
            </div>
            <div className="text-[22px] font-extrabold my-3">{fmtDuration(t.hours)}</div>
            <div className="h-2 rounded-full bg-[var(--soft)] overflow-hidden">
              <div className="h-full rounded-full transition-all" style={{ width: `${share}%`, background: s.color }}></div>
            </div>
            <div className="text-xs text-[var(--muted)] mt-2">{share}% всего времени</div>
          </div>
        );
      })}
    </div>
  );
}
