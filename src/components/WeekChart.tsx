import {
  Chart as ChartJS,
  CategoryScale,
  LinearScale,
  BarElement,
  Title,
  Tooltip,
  Legend,
} from 'chart.js';
import { Bar } from 'react-chartjs-2';
import { useAppStore } from '../store/appStore';
import { computeStats, fmtDuration } from '../services/stats';

ChartJS.register(CategoryScale, LinearScale, BarElement, Title, Tooltip, Legend);

export function WeekChart() {
  const { events, settings } = useAppStore();
  const stats = computeStats(events, settings);
  const enabled = settings.subjects.filter((s) => s.enabled);

  if (!events.length) return null;

  const data = {
    labels: stats.weeks.map((w) => w.label),
    datasets: enabled.map((s) => ({
      label: s.name,
      data: stats.weeks.map((w) => +(w.hours[s.id] || 0).toFixed(2)),
      backgroundColor: s.color,
      borderRadius: 4,
      categoryPercentage: 0.62,
      barPercentage: 0.9,
    })),
  };

  return (
    <div className="card mb-4">
      <h2 className="text-base font-bold mb-4">Часы по неделям <span className="font-medium text-[var(--muted)] text-xs">(последние {settings.dashboardWeeks} недель)</span></h2>
      <div className="relative h-[280px]">
        <Bar
          data={data}
          options={{
            responsive: true,
            maintainAspectRatio: false,
            plugins: {
              legend: { position: 'bottom', labels: { usePointStyle: true, pointStyle: 'circle', boxHeight: 6, padding: 16 } },
              tooltip: {
                callbacks: { label: (c) => ` ${c.dataset.label}: ${fmtDuration(c.parsed.y ?? 0)}` },
              },
            },
            scales: {
              x: { stacked: true, grid: { display: false } },
              y: { stacked: true, beginAtZero: true, grid: { color: '#EEF0F6' }, ticks: { callback: (v) => `${v} ч` } },
            },
          }}
        />
      </div>
    </div>
  );
}
