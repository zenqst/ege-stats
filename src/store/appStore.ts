import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  AppSettings,
  CalendarEvent,
  ConnectionMode,
  GoogleCalendar,
  IcsCalendar,
  ParsedEvents,
  Subject,
  UserInfo,
} from '../types';
import { DEFAULT_SETTINGS } from '../services/defaults';

interface AppState {
  mode: ConnectionMode;
  accessToken: string | null;
  user: UserInfo | null;
  googleCalendars: GoogleCalendar[];
  icsCalendars: IcsCalendar[];
  settings: AppSettings;
  events: CalendarEvent[];
  skipped: ParsedEvents;
  loading: boolean;
  loadText: string;
  view: 'dashboard' | 'events' | 'settings';

  setMode: (mode: ConnectionMode) => void;
  setAccessToken: (token: string | null) => void;
  setUser: (user: UserInfo | null) => void;
  setGoogleCalendars: (cals: GoogleCalendar[]) => void;
  setIcsCalendars: (cals: IcsCalendar[] | ((prev: IcsCalendar[]) => IcsCalendar[])) => void;
  setSettings: (settings: AppSettings | ((prev: AppSettings) => AppSettings)) => void;
  setEvents: (events: CalendarEvent[], skipped: ParsedEvents) => void;
  setLoading: (loading: boolean, text?: string) => void;
  setView: (view: 'dashboard' | 'events' | 'settings') => void;
  updateSubject: (id: string, patch: Partial<Subject>) => void;
  addSubject: (subject: Subject) => void;
  removeSubject: (id: string) => void;
  reorderSubjects: (ids: string[]) => void;
}

const initialSkipped: ParsedEvents = { events: [], skippedAllDay: 0, skippedOngoing: 0, skippedBad: 0 };

export const useAppStore = create<AppState>()(
  persist(
    (set) => ({
      mode: 'none',
      accessToken: null,
      user: null,
      googleCalendars: [],
      icsCalendars: [],
      settings: DEFAULT_SETTINGS,
      events: [],
      skipped: initialSkipped,
      loading: false,
      loadText: '',
      view: 'dashboard',

      setMode: (mode) => set({ mode }),
      setAccessToken: (token) => set({ accessToken: token }),
      setUser: (user) => set({ user }),
      setGoogleCalendars: (cals) => set({ googleCalendars: cals }),
      setIcsCalendars: (cals) =>
        set((state) => ({
          icsCalendars: typeof cals === 'function' ? cals(state.icsCalendars) : cals,
        })),
      setSettings: (settings) =>
        set((state) => ({
          settings: typeof settings === 'function' ? settings(state.settings) : settings,
        })),
      setEvents: (events, skipped) => set({ events, skipped }),
      setLoading: (loading, text = '') => set({ loading, loadText: text }),
      setView: (view) => set({ view }),

      updateSubject: (id, patch) =>
        set((state) => ({
          settings: {
            ...state.settings,
            subjects: state.settings.subjects.map((s) => (s.id === id ? { ...s, ...patch } : s)),
          },
        })),
      addSubject: (subject) =>
        set((state) => ({
          settings: { ...state.settings, subjects: [...state.settings.subjects, subject] },
        })),
      removeSubject: (id) =>
        set((state) => ({
          settings: {
            ...state.settings,
            subjects: state.settings.subjects.filter((s) => s.id !== id),
          },
        })),
      reorderSubjects: (ids) =>
        set((state) => {
          const map = new Map(state.settings.subjects.map((s) => [s.id, s]));
          return {
            settings: {
              ...state.settings,
              subjects: ids.map((id) => map.get(id)).filter(Boolean) as Subject[],
            },
          };
        }),
    }),
    {
      name: 'ege-app-store',
      partialize: (state) => ({
        settings: state.settings,
        icsCalendars: state.icsCalendars,
        mode: state.mode,
        view: state.view,
      }),
    },
  ),
);
