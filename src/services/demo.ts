import type { CalendarEvent, SubjectId } from '../types';

function mulberry32(a: number) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function makeDemoEvents(classify: (summary: string) => SubjectId): CalendarEvent[] {
  const rnd = mulberry32(20260822);
  const now = Date.now();
  const dayMs = 864e5;
  const start = now - 70 * dayMs;
  const topics: Record<SubjectId, string[]> = {
    rus: ['сочинение', 'тесты часть 2', 'ударения и нормы', 'пунктуация', 'анализ текста'],
    mat: ['стереометрия', 'производная', 'уравнения', 'планиметрия', 'вероятность', 'параметры'],
    inf: ['графы', 'динамическое программирование', 'алгоритмы', 'базы данных', 'логика', 'задача 24'],
    other: ['Пробник полный', 'Орг. собрание', 'Школьная консультация', 'Разбор апелляции'],
  };
  const events: CalendarEvent[] = [];
  for (let d = 0; d < 70; d++) {
    const n = Math.floor(rnd() * 3);
    for (let i = 0; i < n; i++) {
      const r = rnd();
      const cat: SubjectId = r < 0.34 ? 'rus' : r < 0.66 ? 'mat' : r < 0.92 ? 'inf' : 'other';
      const hour = 14 + Math.floor(rnd() * 6);
      const durMin = [60, 90, 90, 120, 150][Math.floor(rnd() * 5)];
      const dt = new Date(start + d * dayMs);
      dt.setHours(hour, 0, 0, 0);
      const s = dt.getTime();
      if (s >= now) continue;
      const e = Math.min(s + durMin * 6e4, now - 6e4);
      if (e <= s) continue;
      const topic = topics[cat][Math.floor(rnd() * topics[cat].length)];
      const prefix =
        cat === 'rus' ? 'Русский' : cat === 'mat' ? 'Профмат' : cat === 'inf' ? (rnd() < 0.5 ? 'Инфа' : 'Информатика') : '';
      const summary = prefix ? `${prefix}: ${topic}` : topic;
      events.push({
        id: 'demo_' + s + '_' + i,
        summary,
        start: s,
        end: e,
        hours: (e - s) / 36e5,
        subjectId: classify(summary),
        source: 'demo',
      });
    }
  }
  events.sort((a, b) => a.start - b.start);
  return events;
}
