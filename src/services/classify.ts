import type { AppSettings, SubjectId } from '../types';

export function createClassifier(settings: AppSettings) {
  return (summary: string): SubjectId => {
    const t = summary.trim().toLowerCase();
    const enabled = settings.subjects.filter((s) => s.enabled);
    for (const sub of enabled) {
      for (const prefix of sub.prefixes) {
        if (t.startsWith(prefix.toLowerCase())) return sub.id;
      }
    }
    const other = settings.subjects.find((s) => s.id === 'other');
    return other?.id || settings.subjects[settings.subjects.length - 1]?.id || 'other';
  };
}

export function plural(n: number, one: string, few: string, many: string): string {
  const a = Math.abs(n) % 100;
  const b = a % 10;
  if (a > 10 && a < 20) return many;
  if (b > 1 && b < 5) return few;
  if (b === 1) return one;
  return many;
}

export function fmtDuration(h: number): string {
  const m = Math.round(h * 60);
  const H = Math.floor(m / 60);
  const M = m % 60;
  if (H === 0) return M + ' мин';
  if (M === 0) return H + ' ч';
  return H + ' ч ' + M + ' мин';
}
