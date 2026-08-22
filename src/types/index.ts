export type SubjectId = string;

export interface Subject {
  id: SubjectId;
  name: string;
  prefixes: string[];
  color: string;
  goalHoursPerWeek: number;
  icon?: string;
  enabled: boolean;
}

export interface CalendarEvent {
  id: string;
  summary: string;
  start: number;
  end: number;
  hours: number;
  subjectId: SubjectId;
  source: 'google' | 'ics' | 'demo';
  calendarId?: string;
}

export interface ParsedEvents {
  events: CalendarEvent[];
  skippedAllDay: number;
  skippedOngoing: number;
  skippedBad: number;
}

export interface GoogleCalendar {
  id: string;
  summary: string;
  primary: boolean;
  selected?: boolean;
}

export interface IcsCalendar {
  id: string;
  name: string;
  url: string | null;
  fileName: string | null;
  status: 'new' | 'loading' | 'ready' | 'error';
  error: string | null;
  events: CalendarEvent[] | null;
  skipped: ParsedEvents | null;
}

export interface UserInfo {
  sub: string;
  name: string;
  given_name?: string;
  email: string;
  picture?: string;
}

export interface AppSettings {
  subjects: Subject[];
  weekStartsOn: 0 | 1 | 6;
  defaultView: 'dashboard' | 'events' | 'settings';
  dashboardWeeks: number;
  eventsLimit: number;
  theme: 'light' | 'dark' | 'system';
}

export type ConnectionMode = 'none' | 'google' | 'ics' | 'demo';
