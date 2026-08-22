import { useEffect, useState } from 'react';
import { useAppStore } from '../store/appStore';
import { fetchAllEvents, parseGoogleItems, setAccessToken as setApiToken } from '../services/googleCalendar';
import { fetchIcs, occurrencesFromIcs, parseIcs } from '../services/icsParser';
import { makeDemoEvents } from '../services/demo';
import { createClassifier } from '../services/classify';
import { toast } from '../components/Toast';
import type { CalendarEvent, IcsCalendar, ParsedEvents } from '../types';

async function loadIcsCalendar(cal: IcsCalendar, classifier: (s: string) => string) {
  if (!cal.url) return;
  cal.status = 'loading';
  cal.error = null;
  try {
    const text = await fetchIcs(cal.url);
    const res = occurrencesFromIcs(parseIcs(text), classifier);
    cal.events = res.events;
    cal.skipped = res;
    cal.status = 'ready';
  } catch (e) {
    cal.status = 'error';
    cal.error = e instanceof Error ? e.message : 'ошибка загрузки';
  }
}

export function useLoadData() {
  const store = useAppStore();
  const { mode, accessToken, googleCalendars, icsCalendars, settings } = store;
  const [selected, setSelected] = useState('__all__');
  const classifier = createClassifier(settings);

  useEffect(() => {
    setApiToken(accessToken);
  }, [accessToken]);

  useEffect(() => {
    if (mode === 'none') return;
    let cancelled = false;
    async function load() {
      store.setLoading(true, 'Загрузка…');
      try {
        const allEvents: CalendarEvent[] = [];
        const skipped: ParsedEvents = { events: [], skippedAllDay: 0, skippedOngoing: 0, skippedBad: 0 };

        if (mode === 'demo') {
          allEvents.push(...makeDemoEvents(classifier));
          skipped.skippedAllDay = 1;
        } else if (mode === 'google') {
          const gCals = selected === '__all__'
            ? googleCalendars
            : googleCalendars.filter((c) => `gcal:${c.id}` === selected);
          for (const g of gCals) {
            const items = await fetchAllEvents(g.id);
            const res = parseGoogleItems(items, classifier);
            allEvents.push(...res.events);
            skipped.skippedAllDay += res.skippedAllDay;
            skipped.skippedOngoing += res.skippedOngoing;
            skipped.skippedBad += res.skippedBad;
          }
        }

        if (mode === 'ics' || mode === 'google') {
          const iCals = selected === '__all__'
            ? icsCalendars.filter((c) => c.url)
            : icsCalendars.filter((c) => `ics:${c.id}` === selected);
          for (const c of iCals) {
            if (c.status !== 'ready' || !c.events) await loadIcsCalendar(c, classifier);
            if (c.status === 'ready' && c.events) {
              allEvents.push(...c.events);
              skipped.skippedAllDay += c.skipped?.skippedAllDay || 0;
              skipped.skippedBad += c.skipped?.skippedBad || 0;
            }
          }
          store.setIcsCalendars((prev) => [...prev]);
        }

        allEvents.sort((a, b) => a.start - b.start);
        if (!cancelled) {
          store.setEvents(allEvents, skipped);
          const stamp = new Intl.DateTimeFormat('ru-RU', { hour: '2-digit', minute: '2-digit' }).format(new Date());
          store.setLoading(false, `Обновлено в ${stamp} · ${allEvents.length} событий`);
        }
      } catch (err) {
        console.error(err);
        const msg = err instanceof Error ? err.message : String(err);
        toast('Ошибка: ' + msg);
        store.setLoading(false);
      }
    }

    load();
    return () => { cancelled = true; };
  }, [mode, selected, googleCalendars, icsCalendars, settings, store, classifier]);

  return { selected, setSelected };
}
