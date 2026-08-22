import { Settings, LayoutDashboard, List, LogOut } from 'lucide-react';
import { useState } from 'react';
import { useAppStore } from '../store/appStore';
import { revokeToken } from '../services/googleAuth';
import type { ConnectionMode } from '../types';

function StatusChip({ mode, readyCount }: { mode: ConnectionMode; readyCount: number }) {
  if (mode === 'google') {
    return (
      <span className="status-chip on">
        <span className="sdot"></span>Google подключен
      </span>
    );
  }
  if (mode === 'demo') {
    return (
      <span className="status-chip demo">
        <span className="sdot"></span>Демо-режим
      </span>
    );
  }
  if (readyCount > 0) {
    return (
      <span className="status-chip on">
        <span className="sdot"></span>
        {readyCount} iCal
      </span>
    );
  }
  return (
    <span className="status-chip">
      <span className="sdot"></span>Не подключено
    </span>
  );
}

export function Header() {
  const { mode, user, view, setView } = useAppStore();
  const readyCount = useAppStore((s) => s.icsCalendars.filter((c) => c.status === 'ready').length);

  return (
    <header className="sticky top-0 z-20 bg-[var(--card)] border-b border-[var(--line)] h-16 px-6 flex items-center justify-between">
      <div className="flex items-center gap-3">
        <div className="flex items-end gap-[3px] h-[22px]">
          <i className="block w-[6px] h-3 rounded-[3px] bg-[var(--rus)]"></i>
          <i className="block w-[6px] h-5 rounded-[3px] bg-[var(--mat)]"></i>
          <i className="block w-[6px] h-4 rounded-[3px] bg-[var(--inf)]"></i>
        </div>
        <div className="font-extrabold text-[17px] tracking-tight">
          ЕГЭ-Трекер <span className="text-[var(--muted)] font-semibold">/ время подготовки</span>
        </div>
      </div>

      <div className="flex items-center gap-3">
        <StatusChip mode={mode} readyCount={readyCount} />

        {mode !== 'none' && (
          <nav className="hidden sm:flex items-center gap-1">
            <button
              onClick={() => setView('dashboard')}
              className={[
                'flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-semibold transition',
                view === 'dashboard' ? 'bg-[var(--soft)] text-[var(--ink)]' : 'text-[var(--muted)] hover:bg-[var(--soft)]',
              ].join(' ')}
            >
              <LayoutDashboard size={16} /> Статистика
            </button>
            <button
              onClick={() => setView('events')}
              className={[
                'flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-semibold transition',
                view === 'events' ? 'bg-[var(--soft)] text-[var(--ink)]' : 'text-[var(--muted)] hover:bg-[var(--soft)]',
              ].join(' ')}
            >
              <List size={16} /> События
            </button>
            <button
              onClick={() => setView('settings')}
              className={[
                'flex items-center gap-2 px-3 py-1.5 rounded-lg text-sm font-semibold transition',
                view === 'settings' ? 'bg-[var(--soft)] text-[var(--ink)]' : 'text-[var(--muted)] hover:bg-[var(--soft)]',
              ].join(' ')}
            >
              <Settings size={16} /> Настройки
            </button>
          </nav>
        )}

        {user && (
          <div className="flex items-center gap-2.5">
            <Avatar user={user} />
            <div className="hidden md:block leading-tight">
              <div className="text-[13px] font-bold">{user.name || user.email}</div>
              <div className="text-[11px] text-[var(--muted)]">{user.email}</div>
            </div>
          </div>
        )}

        {mode !== 'none' && (
          <button
            onClick={signOut}
            className="btn ghost small"
            title="Выйти"
          >
            <LogOut size={14} />
            <span className="hidden sm:inline">Выйти</span>
          </button>
        )}
      </div>
    </header>
  );
}

function signOut() {
  const store = useAppStore.getState();
  if (store.accessToken) revokeToken(store.accessToken);
  store.setAccessToken(null);
  store.setUser(null);
  store.setGoogleCalendars([]);
  store.setEvents([], { events: [], skippedAllDay: 0, skippedOngoing: 0, skippedBad: 0 });
  store.setMode('none');
  store.setView('dashboard');
}

function Avatar({ user }: { user: { name?: string; email: string; picture?: string } }) {
  const [error, setError] = useState(false);
  const initial = (user.name || user.email || '?').charAt(0).toUpperCase();
  return (
    <div className="w-[34px] h-[34px] rounded-full bg-[var(--soft)] flex items-center justify-center text-[13px] font-extrabold overflow-hidden">
      {user.picture && !error ? (
        <img
          src={user.picture}
          alt=""
          className="w-full h-full object-cover"
          onError={() => setError(true)}
        />
      ) : (
        initial
      )}
    </div>
  );
}
