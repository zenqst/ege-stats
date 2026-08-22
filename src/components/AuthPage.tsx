import { useEffect, useRef, useState } from 'react';
import { Calendar, FileUp, Info, Loader2 } from 'lucide-react';
import { useAppStore } from '../store/appStore';
import { toast } from './Toast';
import { fetchCalendarList, setAccessToken as setApiToken } from '../services/googleCalendar';
import { fetchUserInfo, isClientIdConfigured, loadGoogleScript, requestToken, silentSignIn, waitForGoogleSdk } from '../services/googleAuth';
import { fetchIcs, occurrencesFromIcs, parseIcs } from '../services/icsParser';
import { makeDemoEvents } from '../services/demo';
import { createClassifier, plural } from '../services/classify';
import { storage } from '../services/storage';
import type { IcsCalendar } from '../types';

export function AuthPage() {
  const store = useAppStore();
  const [googleLoading, setGoogleLoading] = useState(false);
  const [icsUrl, setIcsUrl] = useState('');
  const [icsName, setIcsName] = useState('');
  const [adding, setAdding] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const classifier = createClassifier(store.settings);

  useEffect(() => {
    loadGoogleScript().catch(() => {});
  }, []);

  useEffect(() => {
    const storedToken = storage.getAccessToken();
    if (!storedToken) return;
    setGoogleLoading(true);
    silentSignIn()
      .then(async (token) => {
        if (!token) return;
        store.setAccessToken(token);
        setApiToken(token);
        const info = await fetchUserInfo(token);
        if (info) store.setUser(info);
        const cals = await fetchCalendarList();
        store.setGoogleCalendars(cals);
        store.setMode('google');
        store.setView('dashboard');
        toast('Сессия восстановлена');
      })
      .catch(() => {})
      .finally(() => setGoogleLoading(false));
  }, [store]);

  async function signInWithGoogle() {
    if (!isClientIdConfigured()) {
      toast('Client ID не настроен');
      return;
    }
    setGoogleLoading(true);
    try {
      await waitForGoogleSdk();
      const token = await requestToken(true);
      store.setAccessToken(token);
      setApiToken(token);
      storage.setAccessToken(token);
      const info = await fetchUserInfo(token);
      if (info) {
        store.setUser(info);
        storage.setUserInfo(info);
      }
      const cals = await fetchCalendarList();
      store.setGoogleCalendars(cals);
      store.setMode('google');
      store.setView('dashboard');
      toast(info?.given_name ? `Добро пожаловать, ${info.given_name}!` : 'Вход выполнен');
    } catch (err) {
      console.error(err);
      const msg = err instanceof Error ? err.message : String(err);
      toast('Не удалось войти' + (msg ? ': ' + msg : ''));
    } finally {
      setGoogleLoading(false);
    }
  }

  async function addByUrl() {
    const url = icsUrl.trim();
    if (!url) {
      toast('Вставьте секретный адрес в формате iCal');
      return;
    }
    if (!/^https:\/\//i.test(url)) {
      toast('Ссылка должна начинаться с https://');
      return;
    }
    if (/\/public\/basic\.ics/.test(url)) {
      toast('Это публичный адрес — нужен «Секретный адрес в формате iCal»');
      return;
    }
    const name = icsName.trim() || 'Календарь';
    const cal: IcsCalendar = {
      id: makeId(),
      name,
      url,
      fileName: null,
      status: 'loading',
      error: null,
      events: null,
      skipped: null,
    };
    store.setIcsCalendars((prev) => [...prev, cal]);
    setAdding(true);
    try {
      const text = await fetchIcs(url);
      const res = occurrencesFromIcs(parseIcs(text), classifier);
      cal.events = res.events;
      cal.skipped = res;
      cal.status = 'ready';
      toast(`«${name}»: ${res.events.length} ${plural(res.events.length, 'событие', 'события', 'событий')}`);
    } catch (e) {
      cal.status = 'error';
      cal.error = e instanceof Error ? e.message : 'ошибка загрузки';
      toast('Не получилось: ' + cal.error);
    } finally {
      setAdding(false);
      setIcsUrl('');
      setIcsName('');
      store.setIcsCalendars((prev) => [...prev]);
    }
  }

  async function addByFile(file: File | null) {
    if (!file) return;
    const name = icsName.trim() || file.name.replace(/\.ics$/i, '') || 'Календарь';
    const cal: IcsCalendar = {
      id: makeId(),
      name,
      url: null,
      fileName: file.name,
      status: 'loading',
      error: null,
      events: null,
      skipped: null,
    };
    store.setIcsCalendars((prev) => [...prev, cal]);
    try {
      const text = await file.text();
      if (!text.includes('BEGIN:VCALENDAR')) throw new Error('файл не похож на календарь (.ics)');
      const res = occurrencesFromIcs(parseIcs(text), classifier);
      cal.events = res.events;
      cal.skipped = res;
      cal.status = 'ready';
      toast(`«${name}»: ${res.events.length} ${plural(res.events.length, 'событие', 'события', 'событий')}`);
    } catch (e) {
      cal.status = 'error';
      cal.error = e instanceof Error ? e.message : 'не удалось прочитать файл';
      toast('Не получилось: ' + cal.error);
    }
    store.setIcsCalendars((prev) => [...prev]);
  }

  function startDemo() {
    const events = makeDemoEvents(classifier);
    store.setEvents(events, { events, skippedAllDay: 1, skippedOngoing: 0, skippedBad: 0 });
    store.setMode('demo');
    store.setView('dashboard');
    toast('Демо-режим включён');
  }

  return (
    <main className="flex-1 p-6">
      <div className="max-w-3xl mx-auto bg-white border border-[var(--line)] rounded-3xl p-10">
        <h1 className="text-3xl font-extrabold tracking-tight">Сколько часов вы уже подготовились?</h1>
        <p className="text-[var(--muted)] mt-3 leading-relaxed">
          Сервис находит прошедшие события по префиксам и считает время по каждому предмету.
        </p>
        <div className="mt-8 flex flex-col gap-4">
          <button
            onClick={signInWithGoogle}
            disabled={googleLoading}
            className="w-full flex items-center justify-center gap-3 px-5 py-3.5 rounded-xl border-2 border-[var(--line)] bg-white font-semibold hover:bg-[var(--soft)] disabled:opacity-60"
          >
            {googleLoading ? <Loader2 className="animate-spin" size={20} /> : <Calendar size={20} />}
            Войти через Google
          </button>

          <details className="border border-[var(--line)] rounded-xl p-4 bg-[var(--bg)]">
            <summary className="cursor-pointer text-sm font-semibold text-[var(--muted)] flex items-center gap-2">
              <Info size={14} /> Client ID уже вшит — менять не нужно
            </summary>
            <p className="text-[var(--muted)] text-sm mt-3 leading-relaxed">
              Чтобы вход заработал, в Google Cloud Console включите Google Calendar API и добавьте адрес сайта в Authorized JavaScript origins.
            </p>
          </details>

          <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-[var(--muted)] my-1">
            <span className="h-px flex-1 bg-[var(--line)]"></span>
            или без входа в Google
            <span className="h-px flex-1 bg-[var(--line)]"></span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-[200px_1fr] gap-3">
            <input
              className="input"
              placeholder="Название"
              value={icsName}
              onChange={(e) => setIcsName(e.target.value)}
            />
            <input
              className="input"
              placeholder="https://calendar.google.com/calendar/ical/…/basic.ics"
              value={icsUrl}
              onChange={(e) => setIcsUrl(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addByUrl()}
            />
          </div>
          <div className="flex flex-wrap gap-3">
            <button onClick={addByUrl} disabled={adding} className="btn flex-1 min-w-[170px]">
              {adding ? <Loader2 className="animate-spin" size={16} /> : <Calendar size={16} />}
              + Добавить по iCal-ссылке
            </button>
            <button onClick={() => fileRef.current?.click()} className="btn ghost flex-1 min-w-[170px]">
              <FileUp size={16} /> Загрузить файл .ics
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".ics,text/calendar"
              className="hidden"
              onChange={(e) => addByFile(e.target.files?.[0] || null).then(() => (e.target.value = ''))}
            />
          </div>

          <IcsList />

          {store.icsCalendars.some((c) => c.status === 'ready') && (
            <button onClick={() => { store.setMode('ics'); store.setView('dashboard'); }} className="btn">
              Открыть статистику →
            </button>
          )}

          <div className="flex items-center gap-3 text-xs font-semibold uppercase tracking-wider text-[var(--muted)] my-1">
            <span className="h-px flex-1 bg-[var(--line)]"></span>
            или
            <span className="h-px flex-1 bg-[var(--line)]"></span>
          </div>
          <button onClick={startDemo} className="btn ghost">
            Посмотреть демо-режим
          </button>
        </div>
      </div>
    </main>
  );
}

function makeId(): string {
  return 'c' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
}

function IcsList() {
  const { icsCalendars, setIcsCalendars } = useAppStore();
  if (!icsCalendars.length) {
    return (
      <div className="text-xs text-[var(--muted)] bg-[var(--bg)] border border-[var(--line)] rounded-lg p-3 leading-relaxed">
        iCal-календарей пока нет. Секретный адрес: Google Календарь → ⚙️ Настройки → календарь → «Интеграция календаря» → «Секретный адрес в формате iCal».
      </div>
    );
  }
  const palette = ['#F0534F', '#2D6CDF', '#17B26A', '#E5A50A', '#8A5CF6', '#12B5CB'];
  return (
    <div className="flex flex-col gap-2">
      {icsCalendars.map((c, i) => (
        <div key={c.id} className="flex items-center gap-3 border border-[var(--line)] rounded-xl p-3 bg-white">
          <span className="w-2.5 h-2.5 rounded-full flex-none" style={{ background: palette[i % palette.length] }}></span>
          <div className="flex-1 min-w-0">
            <div className="text-sm font-bold truncate">{c.name}</div>
            <div className="text-xs text-[var(--muted)]">
              {c.status === 'loading' && <span className="spinner mr-2"></span>}
              {c.status === 'loading' && 'Загрузка…'}
              {c.status === 'ready' && c.events && `✓ ${c.events.length} событий`}
              {c.status === 'error' && <span className="text-red-600">✕ {c.error}</span>}
              {c.status === 'new' && 'ожидает загрузки'}
            </div>
          </div>
          <button
            onClick={() => setIcsCalendars((prev) => prev.filter((x) => x.id !== c.id))}
            className="w-7 h-7 rounded-lg bg-[var(--soft)] text-[var(--muted)] hover:bg-red-100 hover:text-red-600 flex items-center justify-center"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}
