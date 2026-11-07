/* Точка входа: состояние, действия, обработчики */

import { $, state, store, plural, dtFmt, fmtDur, APP_VERSION } from './state.js';
import { initSettings, saveSettings, defaultSettings, gatherSubjectsFromUI } from './settings.js';
import { computeStats, makeDemoEvents, computeStreaks, weekdayStats, computeAchievements, computeComparison } from './stats.js';
import {
  probeStorage, fetchUserInfo, fetchCalendarList, fetchCalendarColors, fetchAllEvents, parseGoogleItems,
  loadIcsCalendar, makeId, restoreIcsCals, saveIcsCals, mapAuthError, requestToken,
  parseIcs, occurrencesFromIcs, ENV_BLOCKED_MSG
} from './calendar.js';
import {
  setLoading, showView, updateHeader, renderUser, renderCalList, buildSelector,
  renderSubjectsList, fillSettingsControls, renderAll, matchHint
} from './render.js';

/* ================= элементы ================= */
const calNameInput=$('calNameInput'),calUrlInput=$('calUrlInput'),addCalBtn=$('addCalBtn'),fileBtn=$('fileBtn'),icsFileInput=$('icsFileInput');
const calList=$('calList'),openStatsBtn=$('openStatsBtn'),demoBtn=$('demoBtn'),openIcalBtn=$('openIcalBtn'),icalPanel=$('icalPanel');
const calendarSelect=$('calendarSelect'),refreshBtn=$('refreshBtn'),manageBtn=$('manageBtn');
const signInBtn=$('signInBtn'),signInLabel=$('signInLabel'),envWarn=$('envWarn');
const themeBtn=$('themeBtn'),signOutBtn=$('signOutBtn');

/* ================= утилиты ================= */
let toastTimer = null;
function toast(msg){
  const t = $('toast'); if (!t) return;
  t.textContent = msg; t.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove('show'), 5200);
}
window.addEventListener('error', e => console.error('[ЕГЭ-Трекер]', e.message));
window.addEventListener('unhandledrejection', e => console.error('[ЕГЭ-Трекер]', e.reason));

/* ================= перенос настроек между устройствами ================= */
function downloadBlob(name,content,mime){
  const blob=new Blob([content],{type:mime});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob); a.download=name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(a.href),2000);
}
function downloadJson(name,obj){
  downloadBlob(name,JSON.stringify(obj,null,2),'application/json');
}
function exportSettings(){
  const data={
    app:'ege-tracker',version:APP_VERSION,exportedAt:new Date().toISOString(),
    settings:state.SETTINGS,
    theme:state.theme,
    icsCalendars:state.icsCalendars.filter(c=>c.url).map(c=>({id:c.id,name:c.name,url:c.url}))
  };
  downloadJson('ege-settings.json',data);
  toast('Файл настроек скачан');
}
function applyImported(data,withIcs){
  if(data.settings&&Array.isArray(data.settings.subjects)){
    state.SETTINGS=data.settings;
    saveSettings();
  }
  if(data.theme)applyTheme(data.theme);
  if(withIcs&&Array.isArray(data.icsCalendars)){
    state.icsCalendars=data.icsCalendars.map(c=>({...c,fileName:null,events:null,skipped:null,status:'new',error:null}));
    saveIcsCals();
    renderCalList();
    if(state.icsCalendars.length){
      Promise.all(state.icsCalendars.map(loadIcsCalendar)).then(()=>renderCalList());
    }
  }
  renderSubjectsList(); fillSettingsControls();
  if(state.mode!=='none')loadStats();
}
function importSettings(file){
  if(!file)return;
  const reader=new FileReader();
  reader.onload=()=>{
    try{
      const data=JSON.parse(reader.result);
      if(!data||!data.settings||!Array.isArray(data.settings.subjects))throw new Error('не похоже на файл настроек');
      applyImported(data,true);
      toast('Настройки импортированы');
    }catch(e){ toast('Не удалось импортировать: '+(e.message||'ошибка')); }
  };
  reader.readAsText(file);
}
function shareSettings(){
  const data={app:'ege-tracker',settings:state.SETTINGS,theme:state.theme};
  const url=location.origin+location.pathname+'#s='+btoa(unescape(encodeURIComponent(JSON.stringify(data))));
  if(navigator.clipboard&&navigator.clipboard.writeText){
    navigator.clipboard.writeText(url).then(()=>toast('Ссылка с настройками скопирована'),()=>promptCopy(url));
  }else promptCopy(url);
}
function promptCopy(url){ try{ window.prompt('Скопируйте ссылку и откройте её на другом устройстве:',url); }catch(e){} }
function parseShareHash(){
  const m=location.hash.match(/^#s=(.+)$/);
  if(!m)return false;
  try{
    const data=JSON.parse(decodeURIComponent(escape(atob(m[1]))));
    if(data.settings&&Array.isArray(data.settings.subjects)){
      state.SETTINGS=data.settings;
      saveSettings();
    }
    if(data.theme)state.theme=data.theme;
    history.replaceState(null,'',location.pathname+location.search);
    return true;
  }catch(e){ console.warn('Плохая ссылка с настройками:',e); return false; }
}

/* ================= экспорт отчёта ================= */
function subjectName(id){ return (state.SETTINGS.subjects.find(s=>s.id===id)||{name:'?'}).name; }
function csvEscape(v){
  const s=String(v==null?'':v);
  return /[",;\n]/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
}
function exportCsv(){
  if(!state.events.length){ toast('Нет событий для экспорта'); return; }
  const rows=[['Дата начала','Дата конца','Название','Предмет','Часы']];
  [...state.events].sort((a,b)=>a.start-b.start).forEach(e=>{
    rows.push([dtFmt.format(new Date(e.start)),dtFmt.format(new Date(e.end)),e.summary,subjectName(e.subjectId),e.hours.toFixed(2)]);
  });
  const stats=computeStats(state.events);
  rows.push([],['Предмет','Часов','Занятий','%']);
  state.SETTINGS.subjects.filter(s=>s.enabled).forEach(s=>{
    const t=stats.totals[s.id]||{h:0,n:0};
    rows.push([s.name,t.h.toFixed(2),String(t.n),stats.totalH>0?Math.round(t.h/stats.totalH*100)+'%':'0%']);
  });
  const csv='\uFEFF'+rows.map(r=>r.map(csvEscape).join(';')).join('\r\n');
  downloadBlob('ege-report.csv',csv,'text/csv;charset=utf-8');
  toast('CSV-отчёт скачан');
}
function exportJson(){
  if(!state.events.length){ toast('Нет событий для экспорта'); return; }
  const stats=computeStats(state.events);
  const report={
    exportedAt:new Date().toISOString(),
    version:APP_VERSION,
    settings:state.SETTINGS,
    totals:stats.totals,
    totalHours:stats.totalH,
    count:stats.count,
    weeks:stats.weeks,
    streaks:computeStreaks(state.events),
    weekdays:weekdayStats(state.events),
    achievements:computeAchievements(state.events),
    comparison:computeComparison(state.events,state.comparePeriod||'week'),
    events:state.events
  };
  downloadBlob('ege-report.json',JSON.stringify(report,null,2),'application/json');
  toast('JSON-отчёт скачан');
}

/* ================= PWA ================= */
let deferredPrompt=null;
if('serviceWorker' in navigator){
  window.addEventListener('load',()=>{
    navigator.serviceWorker.register('sw.js').catch(e=>console.warn('[ЕГЭ-Трекер] SW:',e));
    navigator.serviceWorker.getRegistration().then(r=>r&&r.update()).catch(()=>{});
  });
}
window.addEventListener('beforeinstallprompt',e=>{
  e.preventDefault();
  deferredPrompt=e;
  $('installBtn').classList.remove('hidden');
});
$('installBtn').addEventListener('click',async()=>{
  if(!deferredPrompt)return;
  deferredPrompt.prompt();
  try{ await deferredPrompt.userChoice; }catch(e){}
  deferredPrompt=null;
  $('installBtn').classList.add('hidden');
});
window.addEventListener('appinstalled',()=>{
  deferredPrompt=null;
  $('installBtn').classList.add('hidden');
  toast('Приложение установлено');
});

/* ================= тема ================= */
function applyTheme(theme){
  state.theme=theme;
  document.documentElement.dataset.theme=theme;
  themeBtn.innerHTML=theme==='dark'?'<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42"/></svg>':'<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20.5 14.5A8.5 8.5 0 0 1 9.5 3.5 8.5 8.5 0 1 0 20.5 14.5Z"/></svg>';
  themeBtn.title=theme==='dark'?'Светлая тема':'Тёмная тема';
  store.set('ege_theme',theme);
  const tc=document.querySelector('meta[name="theme-color"]');
  if(tc)tc.setAttribute('content',theme==='dark'?'#0F1115':'#F6F7FB');
  if(state.mode!=='none'&&state.events.length){
    try{ renderAll(computeStats(state.events),{events:state.events,...state.skipped}); }catch(e){}
  }
}

/* ================= iCal действия ================= */
async function addByUrl(){
  const url=calUrlInput.value.trim();
  if(!url){toast('Вставьте секретный адрес в формате iCal');calUrlInput.focus();return;}
  if(!/^https:\/\//i.test(url)){toast('Ссылка должна начинаться с https://');return;}
  if(/\/public\/basic\.ics/.test(url)){toast('Это публичный адрес — нужен «Секретный адрес в формате iCal»');return;}
  const name=calNameInput.value.trim()||'Календарь';
  const cal={id:makeId(),name,url,fileName:null,events:null,skipped:null,status:'loading',error:null};
  state.icsCalendars.push(cal);saveIcsCals();renderCalList();
  await loadIcsCalendar(cal);
  renderCalList();
  toast(cal.status==='ready'?`«${name}»: ${cal.events.length} ${plural(cal.events.length,'прошедшее событие','прошедших события','прошедших событий')}`:`Не получилось: ${cal.error}`);
  calUrlInput.value='';
}
async function addByFile(file){
  if(!file)return;
  const name=calNameInput.value.trim()||file.name.replace(/\.ics$/i,'')||'Календарь';
  const cal={id:makeId(),name,url:null,fileName:file.name,events:null,skipped:null,status:'loading',error:null};
  state.icsCalendars.push(cal);renderCalList();
  try{
    const text=await file.text();
    if(!text.includes('BEGIN:VCALENDAR'))throw new Error('файл не похож на календарь (.ics)');
    const res=occurrencesFromIcs(parseIcs(text),cal.id);
    cal.events=res.events;cal.skipped=res;cal.status='ready';
    toast(`«${name}»: ${res.events.length} ${plural(res.events.length,'прошедшее событие','прошедших события','прошедших событий')}`);
  }catch(e){cal.status='error';cal.error=e.message||'не удалось прочитать файл';}
  renderCalList();
  calNameInput.value='';
}

/* ================= загрузка и статистика ================= */
async function loadStats(){
  if(state.loading)return;
  const sel=calendarSelect.value;
  if(!sel)return;
  setLoading(true,'Загрузка…');
  try{
    let events=[],skipped={skippedAllDay:0,skippedOngoing:0,skippedBad:0};
    if(state.mode==='demo'){
      events=makeDemoEvents();skipped.skippedAllDay=1;
    }else{
      let gCals=[],iCals=[];
      if(sel==='__all__'){ gCals=state.googleConnected?state.googleCalendars:[]; iCals=state.icsCalendars.filter(c=>c.status==='ready'||c.url); }
      else if(sel.startsWith('gcal:')){ gCals=state.googleCalendars.filter(c=>'gcal:'+c.id===sel); }
      else if(sel.startsWith('ics:')){ iCals=state.icsCalendars.filter(c=>'ics:'+c.id===sel); }
      for(const g of gCals){
        const items=await fetchAllEvents(g.id);
        const res=parseGoogleItems(items,g.id);
        events.push(...res.events);
        skipped.skippedAllDay+=res.skippedAllDay;skipped.skippedOngoing+=res.skippedOngoing;skipped.skippedBad+=res.skippedBad;
      }
      await Promise.all(iCals.map(loadIcsCalendar));
      renderCalList();
      for(const c of iCals){
        if(c.status==='ready'&&c.events){
          events.push(...c.events);
          skipped.skippedAllDay+=(c.skipped&&c.skipped.skippedAllDay)||0;
          skipped.skippedBad+=(c.skipped&&c.skipped.skippedBad)||0;
        }
      }
      buildSelector(sel);
    }
    events.sort((a,b)=>a.start-b.start);
    state.events=events;state.skipped=skipped;
    const stats=computeStats(events);
    renderAll(stats,{events,...skipped});
    const stamp=new Intl.DateTimeFormat('ru-RU',{hour:'2-digit',minute:'2-digit'}).format(new Date());
    setLoading(false,`Обновлено в ${stamp} · ${stats.count} ${plural(stats.count,'событие','события','событий')}`);
    updateHeader();
  }catch(err){
    console.error(err);
    setLoading(false);
    toast('Ошибка: '+(err.message||err.error||err));
  }
}

/* ================= навигация ================= */
function enterApp(){
  state.mode='real';
  buildSelector();
  if(!calendarSelect.options.length){toast('Нет ни одного доступного календаря');return;}
  showView('app');
  updateHeader();
  loadStats();
}
function startDemo(){
  state.mode='demo';
  calendarSelect.innerHTML='<option value="demo">Демо-календарь подготовки</option>';
  showView('app');
  updateHeader();
  loadStats();
}

/* ================= Google OAuth ================= */
async function signInWithGoogle(){
  if(state.googleConnected){enterApp();return;}
  signInBtn.disabled=true;
  signInLabel.textContent='Проверяем среду…';
  try{
    const storageOk=await probeStorage();
    if(!storageOk){
      envWarn.classList.remove('hidden');
      toast(ENV_BLOCKED_MSG);
      return;
    }
    signInLabel.textContent='Подключаем…';
    try{ state.accessToken=await requestToken(false); }catch(e){ state.accessToken=await requestToken(true); }
    store.set('ege_access_token',state.accessToken);
    const info=await fetchUserInfo();
    if(info){renderUser(info);store.set('ege_user',JSON.stringify(info));}
    state.googleCalendars=await fetchCalendarList();
    if(!state.googleCalendars.length)throw new Error('В аккаунте нет доступных календарей');
    state.calendarColors=await fetchCalendarColors();
    state.googleConnected=true;
    state.lastUser=null;
    enterApp();
    toast(info&&info.given_name?`Добро пожаловать, ${info.given_name}!`:'Вход выполнен');
  }catch(err){
    console.error(err);
    const msg=mapAuthError(err);
    if(/хранилище|предпросмотр|песочница/i.test(msg))envWarn.classList.remove('hidden');
    toast(msg);
  }finally{
    signInBtn.disabled=false;
    updateHeader();
  }
}
function signOut(){
  try{ if(state.accessToken&&window.google&&google.accounts&&google.accounts.oauth2)google.accounts.oauth2.revoke(state.accessToken,()=>{}); }catch(e){}
  state.accessToken=null;state.googleConnected=false;state.googleCalendars=[];
  state.lastUser=null;
  store.del('ege_access_token');store.del('ege_access_token_exp');store.del('ege_user');
  if(state.icsCalendars.some(c=>c.status==='ready')){enterApp();}
  else{state.mode='none';showView('setup');}
  updateHeader();
  toast('Вы вышли из Google-аккаунта');
}

/* ================= настройки: обработчики ================= */
function bindSettingsEvents(){
  $('subjectsList').addEventListener('input',e=>{
    const row=e.target.closest('.subject-row'); if(!row) return;
    if(e.target.matches('.match-sel')){
      const h=matchHint(e.target.value);
      const pi=row.querySelector('[data-field="prefixes"]');
      if(pi){ pi.placeholder=h.ph; pi.title=h.tt; }
    }
    gatherSubjectsFromUI();
    saveSettings();
  });
  $('subjectsList').addEventListener('click',e=>{
    const cbtn=e.target.closest('.color-btn');
    if(cbtn){
      const pop=cbtn.parentElement.querySelector('.color-pop');
      if(pop)pop.classList.toggle('hidden');
      return;
    }
    const csw=e.target.closest('.csw');
    if(csw){
      const pop=csw.closest('.color-pop');
      if(pop){
        const native=pop.querySelector('.color-native');
        const btn=pop.closest('.cbtn').querySelector('.color-btn');
        if(native&&btn){ native.value=csw.dataset.hex; btn.style.background=csw.dataset.hex; }
        pop.classList.add('hidden');
      }
      gatherSubjectsFromUI(); saveSettings();
      return;
    }
    const cc=e.target.closest('.color-custom');
    if(cc){
      const native=cc.parentElement.querySelector('.color-native');
      if(native)native.click();
      return;
    }
    const cal=e.target.closest('.calpick');
    if(cal){ cal.classList.toggle('on'); gatherSubjectsFromUI(); saveSettings(); return; }
    const cp=e.target.closest('.cpick');
    if(cp){
      cp.classList.toggle('on');
      gatherSubjectsFromUI(); saveSettings();
      return;
    }
    const btn=e.target.closest('[data-del]'); if(!btn) return;
    const idx=parseInt(btn.dataset.del);
    if(state.SETTINGS.subjects.length<=1){ toast('Нужен хотя бы один предмет'); return; }
    state.SETTINGS.subjects.splice(idx,1);
    saveSettings(); renderSubjectsList();
  });
  $('subjectsList').addEventListener('change',e=>{
    if(e.target.matches('.color-native')){
      const btn=e.target.closest('.cbtn').querySelector('.color-btn');
      if(btn)btn.style.background=e.target.value;
      gatherSubjectsFromUI(); saveSettings();
    }
  });
  document.addEventListener('click',e=>{
    if(!e.target.closest('.cbtn')){
      document.querySelectorAll('.color-pop').forEach(p=>p.classList.add('hidden'));
    }
  });
  $('addSubjectBtn').addEventListener('click',()=>{
    gatherSubjectsFromUI();
    state.SETTINGS.subjects.push({ id:'sub'+Date.now().toString(36)+Math.random().toString(36).slice(2,5), name:'Новый предмет', prefixes:[], match:'prefix', calendarColors:[], calendarIds:[], color:'#8A5CF6', goalHoursPerWeek:5, enabled:true });
    saveSettings(); renderSubjectsList();
  });
  $('weekStartSelect').addEventListener('change',e=>{
    state.SETTINGS.weekStartsOn=parseInt(e.target.value); saveSettings();
    if(state.mode!=='none') loadStats();
  });
  $('dashboardWeeksInput').addEventListener('change',e=>{
    state.SETTINGS.dashboardWeeks=Math.max(2,Math.min(24,parseInt(e.target.value)||8)); saveSettings();
    if(state.mode!=='none') loadStats();
  });
  $('eventsLimitInput').addEventListener('change',e=>{
    state.SETTINGS.eventsLimit=Math.max(10,Math.min(1000,parseInt(e.target.value)||200)); saveSettings();
    if(state.mode!=='none'&&state.events.length){
      renderAll(computeStats(state.events),{events:state.events,...state.skipped});
    }
  });
  $('closeSettingsBtn').addEventListener('click',()=>{
    gatherSubjectsFromUI(); saveSettings();
    showView(state.mode==='none'?'setup':'app'); updateHeader();
    if(state.mode!=='none') loadStats();
  });
  $('settingsBackBtn').addEventListener('click',()=>$('closeSettingsBtn').click());
  $('resetSettingsBtn').addEventListener('click',()=>{
    if(!confirm('Сбросить все настройки к значениям по умолчанию?')) return;
    state.SETTINGS=defaultSettings(); saveSettings();
    renderSubjectsList(); fillSettingsControls();
    if(state.mode!=='none') loadStats();
  });
  $('settingsBtn').addEventListener('click',()=>{
    renderSubjectsList(); fillSettingsControls(); showView('settings');
  });
}

/* ================= обработчики ================= */
signInBtn.addEventListener('click',signInWithGoogle);
themeBtn.addEventListener('click',()=>applyTheme(state.theme==='dark'?'light':'dark'));
openIcalBtn.addEventListener('click',()=>{
  const isOpen=icalPanel.classList.toggle('hidden')===false;
  openIcalBtn.setAttribute('aria-expanded',String(isOpen));
  if(isOpen)calNameInput.focus();
});
addCalBtn.addEventListener('click',addByUrl);
calUrlInput.addEventListener('keydown',e=>{if(e.key==='Enter')addByUrl();});
fileBtn.addEventListener('click',()=>icsFileInput.click());
icsFileInput.addEventListener('change',async()=>{
  const f=icsFileInput.files&&icsFileInput.files[0];
  await addByFile(f);
  icsFileInput.value='';
});
openStatsBtn.addEventListener('click',enterApp);
demoBtn.addEventListener('click',startDemo);
manageBtn.addEventListener('click',()=>{
  renderCalList();showView('setup');updateHeader();
  icalPanel.classList.remove('hidden');
  openIcalBtn.setAttribute('aria-expanded','true');
});
refreshBtn.addEventListener('click',loadStats);
calendarSelect.addEventListener('change',loadStats);
signOutBtn.addEventListener('click',signOut);
$('periodSeg').addEventListener('click',e=>{
  const b=e.target.closest('button[data-p]'); if(!b)return;
  $('periodSeg').querySelectorAll('button').forEach(x=>{x.classList.toggle('on',x===b);x.setAttribute('aria-pressed',String(x===b));});
  state.comparePeriod=b.dataset.p;
  if(state.mode!=='none'&&state.events.length){
    renderAll(computeStats(state.events),{events:state.events,...state.skipped});
  }
});
$('exportBtn').addEventListener('click',e=>{
  e.stopPropagation();
  $('exportMenu').classList.toggle('hidden');
});
$('exportMenu').addEventListener('click',e=>{
  const b=e.target.closest('button[data-f]'); if(!b)return;
  $('exportMenu').classList.add('hidden');
  if(b.dataset.f==='csv')exportCsv(); else exportJson();
});
document.addEventListener('click',e=>{
  if(!e.target.closest('.export-wrap'))$('exportMenu').classList.add('hidden');
});
$('exportSettingsBtn').addEventListener('click',exportSettings);
$('importBtn').addEventListener('click',()=>$('importFileInput').click());
$('importFileInput').addEventListener('change',e=>{
  const f=e.target.files&&e.target.files[0];
  importSettings(f);
  e.target.value='';
});
$('shareBtn').addEventListener('click',shareSettings);

/* ================= тихое восстановление сессии ================= */
async function restoreSession(){
  const tok=store.get('ege_access_token');
  if(!tok)return false;
  const exp=parseInt(store.get('ege_access_token_exp')||'0',10);
  if(!exp||Date.now()>exp-60000)return false;
  state.accessToken=tok;
  try{
    const info=await fetchUserInfo();
    if(!info)throw new Error('токен не действителен');
    renderUser(info); store.set('ege_user',JSON.stringify(info)); state.lastUser=null;
    state.googleCalendars=await fetchCalendarList();
    if(!state.googleCalendars.length)throw new Error('нет календарей');
    state.calendarColors=await fetchCalendarColors();
    state.googleConnected=true;
    enterApp();
    return true;
  }catch(e){
    console.warn('Сессию восстановить не удалось (вход по клику):',e);
    state.accessToken=null;
    return false;
  }
}

/* ================= старт ================= */
(async function init(){
  initSettings();
  state.theme=store.get('ege_theme')||'light';
  parseShareHash();
  applyTheme(state.theme);
  restoreIcsCals();
  $('appVersion').textContent=APP_VERSION;
  let storedUser=null;
  try{ storedUser=JSON.parse(store.get('ege_user')||'null'); }catch(e){ storedUser=null; }
  if(storedUser){ state.lastUser=storedUser; renderUser(storedUser); }
  renderCalList();
  if(state.icsCalendars.length){
    await Promise.all(state.icsCalendars.map(loadIcsCalendar));
    renderCalList();
  }
  bindSettingsEvents();
  fillSettingsControls();
  const ok=await probeStorage();
  if(!ok)envWarn.classList.remove('hidden');
  updateHeader();
  showView('setup');
  await restoreSession();
  console.log('✓ ЕГЭ-Трекер готов: OAuth Google + iCal + демо + настройки');
})();