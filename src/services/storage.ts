import type { AppSettings, IcsCalendar, UserInfo } from '../types';

const PREFIX = 'ege_';

const safe = {
  get<T>(key: string, fallback: T): T {
    try {
      const raw = localStorage.getItem(PREFIX + key);
      if (raw === null) return fallback;
      return JSON.parse(raw) as T;
    } catch {
      return fallback;
    }
  },
  set<T>(key: string, value: T) {
    try {
      localStorage.setItem(PREFIX + key, JSON.stringify(value));
    } catch {
      // ignore
    }
  },
  remove(key: string) {
    try {
      localStorage.removeItem(PREFIX + key);
    } catch {
      // ignore
    }
  },
};

export const storage = {
  getSettings: (): AppSettings | null => safe.get<AppSettings | null>('settings', null),
  setSettings: (s: AppSettings) => safe.set('settings', s),

  getIcsCalendars: (): IcsCalendar[] => safe.get<IcsCalendar[]>('ics_cals', []),
  setIcsCalendars: (cals: IcsCalendar[]) => safe.set('ics_cals', cals),

  getAccessToken: (): string | null => safe.get<string | null>('access_token', null),
  setAccessToken: (t: string | null) => (t ? safe.set('access_token', t) : safe.remove('access_token')),

  getUserInfo: (): UserInfo | null => safe.get<UserInfo | null>('user_info', null),
  setUserInfo: (u: UserInfo | null) => (u ? safe.set('user_info', u) : safe.remove('user_info')),

  getTokenExpiry: (): number => safe.get<number>('token_expiry', 0),
  setTokenExpiry: (exp: number) => safe.set('token_expiry', exp),

  getClientIdOverride: (): string | null => safe.get<string | null>('client_id_override', null),
  setClientIdOverride: (id: string | null) =>
    id ? safe.set('client_id_override', id) : safe.remove('client_id_override'),

  clearAuth() {
    safe.remove('access_token');
    safe.remove('user_info');
    safe.remove('token_expiry');
  },
};
