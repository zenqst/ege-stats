import { useAppStore } from '../store/appStore';
import { Plus, Trash2, GripVertical } from 'lucide-react';
import type { Subject } from '../types';

export function SettingsPage() {
  const { settings, updateSubject, addSubject, removeSubject, reorderSubjects, setSettings } = useAppStore();

  function updateGlobalSetting<K extends keyof typeof settings>(key: K, value: (typeof settings)[K]) {
    setSettings({ ...settings, [key]: value });
  }

  function addNewSubject() {
    const id = 'sub_' + Date.now().toString(36);
    addSubject({ id, name: 'Новый предмет', prefixes: [], color: '#8A5CF6', goalHoursPerWeek: 5, enabled: true });
  }

  return (
    <main className="flex-1 p-6">
      <div className="max-w-4xl mx-auto space-y-6">
        <section className="card">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-bold">Предметы</h2>
            <button onClick={addNewSubject} className="btn small">
              <Plus size={14} /> Добавить предмет
            </button>
          </div>
          <div className="space-y-3">
            {settings.subjects.map((s, i) => (
              <SubjectRow
                key={s.id}
                subject={s}
                index={i}
                onChange={(patch) => updateSubject(s.id, patch)}
                onRemove={() => removeSubject(s.id)}
                onMove={(dir) => {
                  const ids = settings.subjects.map((x) => x.id);
                  const idx = ids.indexOf(s.id);
                  const next = idx + dir;
                  if (next < 0 || next >= ids.length) return;
                  [ids[idx], ids[next]] = [ids[next], ids[idx]];
                  reorderSubjects(ids);
                }}
              />
            ))}
          </div>
        </section>

        <section className="card">
          <h2 className="text-base font-bold mb-4">Общие настройки</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="block text-sm font-semibold text-[var(--muted)]">
              Неделя начинается с
              <select
                className="input mt-2"
                value={settings.weekStartsOn}
                onChange={(e) => updateGlobalSetting('weekStartsOn', Number(e.target.value) as 0 | 1 | 6)}
              >
                <option value={1}>Понедельника</option>
                <option value={6}>Субботы</option>
                <option value={0}>Воскресенья</option>
              </select>
            </label>
            <label className="block text-sm font-semibold text-[var(--muted)]">
              Недель на дашборде
              <input
                type="number"
                min={2}
                max={24}
                className="input mt-2"
                value={settings.dashboardWeeks}
                onChange={(e) => updateGlobalSetting('dashboardWeeks', Math.max(2, Math.min(24, Number(e.target.value))))}
              />
            </label>
            <label className="block text-sm font-semibold text-[var(--muted)]">
              Событий в списке
              <input
                type="number"
                min={10}
                max={1000}
                className="input mt-2"
                value={settings.eventsLimit}
                onChange={(e) => updateGlobalSetting('eventsLimit', Math.max(10, Math.min(1000, Number(e.target.value))))}
              />
            </label>
          </div>
        </section>
      </div>
    </main>
  );
}

interface SubjectRowProps {
  subject: Subject;
  index: number;
  onChange: (patch: Partial<Subject>) => void;
  onRemove: () => void;
  onMove: (dir: number) => void;
}

function SubjectRow({ subject, index, onChange, onRemove, onMove }: SubjectRowProps) {
  return (
    <div className="flex items-start gap-3 p-3 border border-[var(--line)] rounded-xl bg-[var(--bg)]">
      <div className="flex flex-col pt-1">
        <button disabled={index === 0} onClick={() => onMove(-1)} className="text-[var(--muted)] hover:text-[var(--ink)] disabled:opacity-30"><GripVertical size={14} /></button>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-[1.2fr_1fr_80px_100px_90px_auto] gap-3 flex-1">
        <input
          className="input"
          value={subject.name}
          onChange={(e) => onChange({ name: e.target.value })}
          placeholder="Название"
        />
        <input
          className="input"
          value={subject.prefixes.join(', ')}
          onChange={(e) => onChange({ prefixes: e.target.value.split(',').map((p) => p.trim()).filter(Boolean) })}
          placeholder="Префиксы через запятую"
        />
        <input
          type="color"
          className="input h-10 px-1"
          value={subject.color}
          onChange={(e) => onChange({ color: e.target.value })}
        />
        <label className="text-xs font-semibold text-[var(--muted)] flex flex-col">
          Цель/неделя
          <input
            type="number"
            min={0}
            className="input mt-1"
            value={subject.goalHoursPerWeek}
            onChange={(e) => onChange({ goalHoursPerWeek: Number(e.target.value) })}
          />
        </label>
        <label className="flex items-center gap-2 text-sm font-semibold text-[var(--muted)]">
          <input
            type="checkbox"
            checked={subject.enabled}
            onChange={(e) => onChange({ enabled: e.target.checked })}
            className="w-4 h-4"
          />
          Вкл.
        </label>
        <button onClick={onRemove} className="text-[var(--muted)] hover:text-red-600"><Trash2 size={18} /></button>
      </div>
    </div>
  );
}
