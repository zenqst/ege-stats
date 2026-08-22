/* Настройки, предметы, категоризация */

import { store, state, DEFAULT_SUBJECTS } from './state.js';

export function defaultSettings(){
  return { subjects: DEFAULT_SUBJECTS.map(s=>({...s})), weekStartsOn:1, dashboardWeeks:8, eventsLimit:200 };
}

export function loadSettings(){
  try{
    const raw = store.get('ege_settings');
    if(!raw) return defaultSettings();
    const parsed = JSON.parse(raw);
    if(!parsed || !Array.isArray(parsed.subjects)) return defaultSettings();
    const subjects = parsed.subjects.map((s,i)=>({
      id: s.id || ('sub'+i),
      name: s.name || 'Предмет',
      prefixes: Array.isArray(s.prefixes)?s.prefixes:[],
      match: ['prefix','contains','regex'].includes(s.match)?s.match:'prefix',
      calendarColors: Array.isArray(s.calendarColors)?s.calendarColors.filter(c=>typeof c==='string'):[],
      calendarIds: Array.isArray(s.calendarIds)?s.calendarIds.filter(c=>typeof c==='string'):[],
      color: s.color || '#9AA2B1',
      goalHoursPerWeek: Number(s.goalHoursPerWeek)||0,
      enabled: s.enabled!==false
    }));
    return {
      subjects,
      weekStartsOn: [0,1,6].includes(Number(parsed.weekStartsOn))?Number(parsed.weekStartsOn):1,
      dashboardWeeks: Math.max(2,Math.min(24,Number(parsed.dashboardWeeks)||8)),
      eventsLimit: Math.max(10,Math.min(1000,Number(parsed.eventsLimit)||200))
    };
  }catch(e){ return defaultSettings(); }
}

export function initSettings(){ state.SETTINGS = loadSettings(); }

let onSave = null;
export function setOnSave(fn){ onSave = fn; }
export function saveSettings(){ try{ store.set('ege_settings',JSON.stringify(state.SETTINGS)); }catch(e){} if(onSave) onSave(); }

export function getSubject(id){ return state.SETTINGS.subjects.find(s=>s.id===id); }

export function categorize(summary, colorId, calendarId){
  const raw=(summary||'').trim();
  const t=raw.toLowerCase();
  const allowed=s=>!(s.calendarIds&&s.calendarIds.length)||s.calendarIds.includes(calendarId);
  for(const s of state.SETTINGS.subjects){
    if(!s.enabled||!allowed(s)) continue;
    for(const p of s.prefixes){
      if(!p) continue;
      const q=p.trim();
      if(s.match==='regex'){
        try{ if(new RegExp(q,'i').test(raw)) return s.id; }catch(e){}
      }else if(s.match==='contains'){
        if(t.includes(q.toLowerCase())) return s.id;
      }else if(t.startsWith(q.toLowerCase())) return s.id;
    }
  }
  if(colorId){
    for(const s of state.SETTINGS.subjects){
      if(!s.enabled||!allowed(s)) continue;
      if(s.calendarColors&&s.calendarColors.includes(String(colorId))) return s.id;
    }
  }
  const other = state.SETTINGS.subjects.find(s=>s.id==='other');
  return other ? other.id : (state.SETTINGS.subjects[state.SETTINGS.subjects.length-1]||{}).id;
}

export function gatherSubjectsFromUI(){
  const rows=document.querySelectorAll('.subject-row');
  const subjects=[];
  rows.forEach(row=>{
    const name=row.querySelector('[data-field="name"]').value.trim()||'Предмет';
    const prefixes=(row.querySelector('[data-field="prefixes"]').value||'').split(',').map(p=>p.trim()).filter(Boolean);
    const match=row.querySelector('[data-field="match"]').value;
    const calendarColors=[...row.querySelectorAll('.cpick.on')].map(b=>b.dataset.cid);
    const calendarIds=[...row.querySelectorAll('.calpick.on')].map(b=>b.dataset.cal);
    const color=row.querySelector('[data-field="color"]').value;
    const goal=parseFloat(row.querySelector('[data-field="goal"]').value)||0;
    const enabled=row.querySelector('[data-field="enabled"]').checked;
    const oldId=state.SETTINGS.subjects[parseInt(row.dataset.idx)]?.id;
    subjects.push({ id: oldId||('sub'+Date.now().toString(36)+Math.random().toString(36).slice(2,5)), name, prefixes, match, calendarColors, calendarIds, color, goalHoursPerWeek:goal, enabled });
  });
  state.SETTINGS.subjects=subjects;
}