import type { AppSettings, Subject } from '../types';

export const DEFAULT_SUBJECTS: Subject[] = [
  {
    id: 'rus',
    name: 'Русский',
    prefixes: ['русский:'],
    color: '#F0534F',
    goalHoursPerWeek: 7,
    enabled: true,
  },
  {
    id: 'mat',
    name: 'Профмат',
    prefixes: ['профмат:'],
    color: '#2D6CDF',
    goalHoursPerWeek: 10,
    enabled: true,
  },
  {
    id: 'inf',
    name: 'Информатика',
    prefixes: ['инфа:', 'информатика:'],
    color: '#17B26A',
    goalHoursPerWeek: 7,
    enabled: true,
  },
  {
    id: 'other',
    name: 'Другое',
    prefixes: [],
    color: '#9AA2B1',
    goalHoursPerWeek: 3,
    enabled: true,
  },
];

export const DEFAULT_SETTINGS: AppSettings = {
  subjects: DEFAULT_SUBJECTS,
  weekStartsOn: 1,
  defaultView: 'dashboard',
  dashboardWeeks: 8,
  eventsLimit: 200,
  theme: 'system',
};

export const GOOGLE_CLIENT_ID = '791069531610-v4fuv772sld5q48kigj5p3i3ec09n1v1.apps.googleusercontent.com';
export const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/calendar.readonly openid email profile';
export const GOOGLE_API = 'https://www.googleapis.com/calendar/v3';
