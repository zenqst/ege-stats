import { RefreshCw } from 'lucide-react';
import { useAppStore } from '../store/appStore';
import { useLoadData } from '../hooks/useLoadData';
import { StatsCards } from './StatsCards';
import { WeekChart } from './WeekChart';
import { EventsList } from './EventsList';

export function Dashboard() {
  const { mode, googleCalendars, icsCalendars, loading, loadText } = useAppStore();
  const { selected, setSelected } = useLoadData();

  const options: { value: string; label: string }[] = [];
  if (mode === 'demo') {
    options.push({ value: 'demo', label: 'Демо-календарь подготовки' });
  } else {
    googleCalendars.forEach((c) => options.push({ value: `gcal:${c.id}`, label: c.summary + (c.primary ? ' (основной)' : '') }));
    icsCalendars.filter((c) => c.status === 'ready' || c.url).forEach((c) => options.push({ value: `ics:${c.id}`, label: c.name }));
  }

  return (
    <main className="flex-1 p-6">
      <div className="max-w-6xl mx-auto">
        <div className="flex flex-wrap items-end gap-4 mb-6">
          <div className="flex-1 min-w-[220px]">
            <label className="block text-xs font-semibold uppercase tracking-wider text-[var(--muted)] mb-2">Календарь</label>
            <select className="input" value={selected} onChange={(e) => setSelected(e.target.value)}>
              {options.length > 1 && <option value="__all__">Все календари</option>}
              {options.map((o) => (
                <option key={o.value} value={o.value}>{o.label}</option>
              ))}
            </select>
          </div>
          <button
            onClick={() => setSelected(selected)}
            disabled={loading}
            className="btn small"
          >
            {loading ? <RefreshCw className="animate-spin" size={14} /> : <RefreshCw size={14} />}
            Обновить
          </button>
          <div className="ml-auto text-sm text-[var(--muted)] flex items-center gap-2 pb-2">
            {loading && <span className="spinner"></span>}
            {loadText}
          </div>
        </div>

        <StatsCards />
        <WeekChart />
        <EventsList />
      </div>
    </main>
  );
}
