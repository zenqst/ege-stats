/* Центральное состояние и утилиты */

export const store = {
  _mem: Object.create(null),
  get(k){ try { return window.localStorage.getItem(k); } catch(e){ return (k in this._mem) ? this._mem[k] : null; } },
  set(k,v){ try { window.localStorage.setItem(k,v); } catch(e){ this._mem[k]=v; } },
  del(k){ try { window.localStorage.removeItem(k); } catch(e){ delete this._mem[k]; } }
};

export const $ = id => document.getElementById(id);

export const GOOGLE_CLIENT_ID = '791069531610-v4fuv772sld5q48kigj5p3i3ec09n1v1.apps.googleusercontent.com';
export const SCOPE = 'https://www.googleapis.com/auth/calendar.readonly openid email profile https://www.googleapis.com/auth/drive.file';
export const API = 'https://www.googleapis.com/calendar/v3';
export const APP_VERSION = '1.7.0';
export const PALETTE = ['#F0534F','#2D6CDF','#17B26A','#E5A50A','#8A5CF6','#12B5CB'];
export const DEFAULT_SUBJECTS = [
  { id:'rus', name:'Русский', prefixes:['русский:'], match:'prefix', calendarColors:[], color:'#F0534F', goalHoursPerWeek:7, enabled:true },
  { id:'mat', name:'Профмат', prefixes:['профмат:'], match:'prefix', calendarColors:[], color:'#2D6CDF', goalHoursPerWeek:10, enabled:true },
  { id:'inf', name:'Информатика', prefixes:['инфа:','информатика:'], match:'prefix', calendarColors:[], color:'#17B26A', goalHoursPerWeek:7, enabled:true },
  { id:'other', name:'Другое', prefixes:[], match:'prefix', calendarColors:[], color:'#9AA2B1', goalHoursPerWeek:3, enabled:true }
];

export const state = {
  mode: 'none',
  accessToken: null,
  googleConnected: false,
  googleCalendars: [],
  icsCalendars: [],
  loading: false,
  chartInstance: null,
  SETTINGS: null,
  events: [],
  skipped: { skippedAllDay: 0, skippedOngoing: 0, skippedBad: 0 },
  theme: 'light',
  lastUser: null,
  calendarColors: null,
  comparePeriod: 'week',
  syncStatus: 'off',
  syncBusy: false
};

export const esc = s => String(s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

export function fmtDur(h){
  const m = Math.round(h*60), H = Math.floor(m/60), M = m%60;
  if (H===0) return M+' мин';
  if (M===0) return H+' ч';
  return H+' ч '+M+' мин';
}

export const dFmt  = new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short'});
export const dtFmt = new Intl.DateTimeFormat('ru-RU',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'});

export function plural(n,one,few,many){
  const a=Math.abs(n)%100,b=a%10;
  if(a>10&&a<20)return many;
  if(b>1&&b<5)return few;
  if(b===1)return one;
  return many;
}

export function themeVars(){
  const cs = getComputedStyle(document.documentElement);
  const v = k => cs.getPropertyValue(k).trim();
  return {
    muted: v('--muted') || '#6F7787',
    line:  v('--line')  || '#E7E9F2',
    card:  v('--card')  || '#FFFFFF',
    ink:   v('--ink')   || '#181A20'
  };
}