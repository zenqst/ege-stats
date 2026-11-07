/* Google OAuth/API + ICS-парсер + управление iCal */

import { store, state, $, GOOGLE_CLIENT_ID, SCOPE, API } from './state.js';
import { categorize } from './settings.js';
import { setLoading } from './render.js';

export const ENV_BLOCKED_MSG = 'Среда блокирует хранилище Google (встроенный предпросмотр, песочница или приватный режим). Откройте страницу в обычной вкладке браузера через веб-сервер (http://localhost:8080) — либо используйте iCal-ссылку / файл .ics / демо прямо здесь.';

/* ================= проверка доступности хранилища ================= */
export function probeStorage(){
  return new Promise(resolve=>{
    try{
      window.localStorage.setItem('__p','1');
      window.localStorage.removeItem('__p');
    }catch(e){ resolve(false); return; }
    try{
      if(!window.indexedDB){ resolve(false); return; }
      const req = window.indexedDB.open('__ege_probe__',1);
      const to = setTimeout(()=>resolve(true),1500);
      req.onsuccess = ()=>{ clearTimeout(to); try{ req.result.close(); }catch(e){} resolve(true); };
      req.onerror   = ()=>{ clearTimeout(to); resolve(false); };
      req.onblocked = ()=>{ clearTimeout(to); resolve(false); };
    }catch(e){ resolve(false); }
  });
}

/* ================= GOOGLE OAuth ================= */
function getClientId(){ return (GOOGLE_CLIENT_ID||'').trim(); }
export function requestToken(interactive){
  return new Promise((resolve,reject)=>{
    if(!window.google||!google.accounts||!google.accounts.oauth2){ reject(new Error('Библиотека Google ещё не загрузилась — подождите пару секунд и нажмите снова')); return; }
    let settled=false;
    const client=google.accounts.oauth2.initTokenClient({
      client_id:getClientId(),
      scope:SCOPE,
      callback:r=>{
        if(settled)return; settled=true;
        if(r&&r.access_token){
          try{ store.set('ege_access_token',r.access_token); store.set('ege_access_token_exp',String(Date.now()+((r.expires_in||3600)*1000))); }catch(e){}
          resolve(r.access_token);
        }else reject(r||new Error('нет токена'));
      },
      error_callback:e=>{ if(!settled){settled=true;reject(e);} }
    });
    try{ client.requestAccessToken({prompt:interactive?'consent':''}); }catch(e){ if(!settled){settled=true;reject(e);} }
  });
}
async function apiFetch(url){
  const go=()=>fetch(url,{headers:{Authorization:'Bearer '+state.accessToken}});
  let res=await go();
  if(res.status===401){ try{ state.accessToken=await requestToken(false); res=await go(); }catch(e){} }
  if(!res.ok){
    let msg='HTTP '+res.status;
    try{ const j=await res.json(); msg=(j.error&&j.error.message)||msg; }catch(e){}
    throw new Error(msg);
  }
  return res.json();
}
export async function fetchUserInfo(){
  try{
    const res=await fetch('https://www.googleapis.com/oauth2/v3/userinfo',{headers:{Authorization:'Bearer '+state.accessToken}});
    return res.ok?await res.json():null;
  }catch(e){ return null; }
}
export async function fetchCalendarList(){
  let pageToken=null; const out=[];
  do{
    const p=new URLSearchParams({maxResults:'250'});
    if(pageToken)p.set('pageToken',pageToken);
    const d=await apiFetch(`${API}/users/me/calendarList?`+p);
    out.push(...(d.items||[]));
    pageToken=d.nextPageToken;
  }while(pageToken);
  out.sort((a,b)=>(b.primary?1:0)-(a.primary?1:0)||(a.summary||'').localeCompare(b.summary||'','ru'));
  return out;
}
export async function fetchCalendarColors(){
  try{
    const d=await apiFetch(`${API}/colors`);
    return d&&d.event?d.event:null;
  }catch(e){ return null; }
}
export async function fetchAllEvents(calendarId){
  const nowIso=new Date().toISOString();
  let pageToken=null; const items=[];
  do{
    const p=new URLSearchParams({singleEvents:'true',orderBy:'startTime',timeMax:nowIso,maxResults:'2500'});
    if(pageToken)p.set('pageToken',pageToken);
    const d=await apiFetch(`${API}/calendars/${encodeURIComponent(calendarId)}/events?`+p);
    items.push(...(d.items||[]));
    pageToken=d.nextPageToken;
    setLoading(true,`Загружено событий: ${items.length}`);
  }while(pageToken);
  return items;
}
export function parseGoogleItems(items, calendarId){
  const now=Date.now(); const events=[];
  let skippedAllDay=0,skippedOngoing=0,skippedBad=0;
  for(const ev of items){
    if(ev.status==='cancelled')continue;
    const s=ev.start,e=ev.end;
    if(!s||!e){skippedBad++;continue;}
    if(s.date||e.date){skippedAllDay++;continue;}
    if(!s.dateTime||!e.dateTime){skippedBad++;continue;}
    const sMs=Date.parse(s.dateTime),eMs=Date.parse(e.dateTime);
    if(isNaN(sMs)||isNaN(eMs)||eMs<=sMs){skippedBad++;continue;}
    if(eMs>now){skippedOngoing++;continue;}
    const summary=(ev.summary||'').trim()||'(без названия)';
    events.push({summary,start:sMs,end:eMs,hours:(eMs-sMs)/36e5,colorId:ev.colorId||null,calendarId:calendarId||null,subjectId:categorize(summary,ev.colorId,calendarId)});
  }
  events.sort((a,b)=>a.start-b.start);
  return {events,skippedAllDay,skippedOngoing,skippedBad};
}

/* ================= ICS ================= */
export async function fetchIcs(url){
  const attempts=[url,'https://api.allorigins.win/raw?url='+encodeURIComponent(url),'https://corsproxy.io/?url='+encodeURIComponent(url)];
  let lastErr=null;
  for(const u of attempts){
    try{
      const res=await fetch(u,{redirect:'follow'});
      if(!res.ok)throw new Error('HTTP '+res.status);
      const text=await res.text();
      if(text&&text.includes('BEGIN:VCALENDAR'))return text;
      throw new Error('ответ не похож на календарь');
    }catch(e){lastErr=e;}
  }
  throw new Error('не удалось загрузить — сохраните файл по ссылке и загрузите его сюда');
}
function unfoldIcs(text){
  const lines=text.split(/\r?\n/);
  const out=[]; let carry='';
  for(const l of lines){
    if(/^[ \t]/.test(l)){ carry+=l.slice(1); continue; }
    if(carry){ out.push(carry); carry=''; }
    out.push(l);
  }
  if(carry)out.push(carry);
  return out;
}
const unescapeIcs=s=>String(s).replace(/\\n/gi,'\n').replace(/\\,/g,',').replace(/\\;/g,';').replace(/\\\\/g,'\\');
export function parseIcs(text){
  const lines=unfoldIcs(text); const events=[]; let cur=null;
  for(const raw of lines){
    if(!raw.trim())continue;
    const idx=raw.indexOf(':'); if(idx<0)continue;
    const segs=raw.slice(0,idx).split(';'), value=raw.slice(idx+1);
    const key=segs[0].toUpperCase();
    if(key==='BEGIN'&&value.trim().toUpperCase()==='VEVENT'){cur={};continue;}
    if(key==='END'&&value.trim().toUpperCase()==='VEVENT'){if(cur)events.push(cur);cur=null;continue;}
    if(!cur)continue;
    const params={};
    for(let i=1;i<segs.length;i++){
      const eq=segs[i].indexOf('=');
      if(eq>0)params[segs[i].slice(0,eq).toUpperCase()]=segs[i].slice(eq+1).replace(/^"|"$/g,'');
    }
    (cur[key]=cur[key]||[]).push({params,value});
  }
  return events;
}
const getV=(ev,k)=>(ev[k]&&ev[k][0])||null;
const tzFmtCache={};
function tzOffsetMs(tz,utcMs){
  try{
    let dtf=tzFmtCache[tz];
    if(!dtf)dtf=tzFmtCache[tz]=new Intl.DateTimeFormat('en-US',{timeZone:tz,hour12:false,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'});
    const parts={};
    dtf.formatToParts(new Date(utcMs)).forEach(p=>parts[p.type]=p.value);
    const hour=parts.hour==='24'?0:+parts.hour;
    return Date.UTC(+parts.year,+parts.month-1,+parts.day,hour,+parts.minute,+parts.second)-utcMs;
  }catch(e){return 0;}
}
function wallToUtcMs(y,mo0,d,h,mi,s,tz){
  const wall=Date.UTC(y,mo0,d,h,mi,s);
  let ms=wall-tzOffsetMs(tz,wall);
  ms=wall-tzOffsetMs(tz,ms);
  return ms;
}
function parseIcsDate(value,params){
  const v=(value||'').trim();
  if((params&&params['VALUE']==='DATE')||/^\d{8}$/.test(v))return {ms:Date.UTC(+v.slice(0,4),+v.slice(4,6)-1,+v.slice(6,8)),allDay:true};
  const m=/^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})(Z?)$/.exec(v);
  if(!m)return null;
  const Y=+m[1],Mo=+m[2]-1,D=+m[3],h=+m[4],mi=+m[5],s=+m[6];
  if(m[7]==='Z')return {ms:Date.UTC(Y,Mo,D,h,mi,s),allDay:false};
  const tz=params&&params.TZID;
  if(tz)return {ms:wallToUtcMs(Y,Mo,D,h,mi,s,tz),allDay:false};
  return {ms:new Date(Y,Mo,D,h,mi,s).getTime(),allDay:false};
}
function parseIcsDuration(v){
  const m=/^([+-]?)P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec((v||'').trim());
  if(!m)return null;
  const sign=m[1]==='-'?-1:1;
  return sign*(((+(m[2]||0))*7+ +(m[3]||0))*864e5+(+(m[4]||0))*36e5+(+(m[5]||0))*6e4+(+(m[6]||0))*1e3);
}
function parseRRule(v){
  const out={};
  (v||'').split(';').forEach(part=>{const i=part.indexOf('=');if(i>0)out[part.slice(0,i).toUpperCase()]=part.slice(i+1);});
  return out;
}
function parseUntil(v){
  const m=/^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})Z?)?$/.exec((v||'').trim());
  if(!m)return Infinity;
  return Date.UTC(+m[1],+m[2]-1,+m[3],+(m[4]||0),+(m[5]||0),+(m[6]||0));
}
function buildExSet(ev){
  const set=new Set();
  (ev['EXDATE']||[]).forEach(item=>{
    item.value.split(',').forEach(v=>{const d=parseIcsDate(v.trim(),item.params);if(d)set.add(d.ms);});
  });
  return set;
}
const DAY_CODE={SU:0,MO:1,TU:2,WE:3,TH:4,FR:5,SA:6};
function expandRecurring(S,durMs,rruleValue,exSet,now){
  const r=parseRRule(rruleValue);
  const interval=Math.max(1,parseInt(r.INTERVAL)||1);
  const until=r.UNTIL?parseUntil(r.UNTIL):Infinity;
  const maxCount=r.COUNT?parseInt(r.COUNT):Infinity;
  const DAY=864e5,CAP=3000;
  const out=[]; let produced=0;
  const freq=(r.FREQ||'').toUpperCase();
  if(freq==='DAILY'){
    let t=S;
    while(t<=now&&t<=until&&produced<maxCount&&out.length<CAP){
      produced++;
      if(!exSet.has(t))out.push({start:t,end:t+durMs});
      t+=interval*DAY;
    }
  }else if(freq==='WEEKLY'||freq===''){
    let weekdays;
    if(r.BYDAY)weekdays=r.BYDAY.split(',').map(c=>DAY_CODE[c.trim().toUpperCase().slice(-2)]).filter(x=>x!==undefined).sort((a,b)=>a-b);
    if(!weekdays||!weekdays.length)weekdays=[new Date(S).getUTCDay()];
    const baseDay=Math.floor(S/DAY);
    const weekStartDay=baseDay-new Date(baseDay*DAY).getUTCDay();
    const timeOfDay=S-baseDay*DAY;
    let w=0;
    outer:
    while(w<2600){
      for(const wd of weekdays){
        const t=(weekStartDay+w*7*interval+wd)*DAY+timeOfDay;
        if(t<S)continue;
        if(t>now||t>until||produced>=maxCount||out.length>=CAP)break outer;
        produced++;
        if(!exSet.has(t))out.push({start:t,end:t+durMs});
      }
      w++;
    }
  }else{
    if(S<=now&&S<=until&&!exSet.has(S))out.push({start:S,end:S+durMs});
  }
  return out;
}
export function occurrencesFromIcs(rawEvents, calendarId){
  const now=Date.now(); const events=[];
  let skippedAllDay=0,skippedBad=0;
  for(const ev of rawEvents){
    const st=getV(ev,'STATUS');
    if(st&&st.value.trim().toUpperCase()==='CANCELLED')continue;
    const dtS=getV(ev,'DTSTART');
    if(!dtS){skippedBad++;continue;}
    const s=parseIcsDate(dtS.value,dtS.params);
    if(!s){skippedBad++;continue;}
    if(s.allDay){skippedAllDay++;continue;}
    let durMs=null;
    const dtE=getV(ev,'DTEND');
    if(dtE){const e=parseIcsDate(dtE.value,dtE.params);if(e&&!e.allDay)durMs=e.ms-s.ms;}
    if(durMs==null){const dur=getV(ev,'DURATION');if(dur)durMs=parseIcsDuration(dur.value);}
    if(durMs==null||durMs<=0){skippedBad++;continue;}
    const rrule=getV(ev,'RRULE');
    const occs=rrule?expandRecurring(s.ms,durMs,rrule.value,buildExSet(ev),now):[{start:s.ms,end:s.ms+durMs}];
    const summary=unescapeIcs((getV(ev,'SUMMARY')||{}).value||'').trim()||'(без названия)';
    for(const o of occs){
      if(o.end>now)continue;
      events.push({summary,start:o.start,end:o.end,hours:(o.end-o.start)/36e5,calendarId:calendarId||null,subjectId:categorize(summary,null,calendarId)});
    }
  }
  events.sort((a,b)=>a.start-b.start);
  return {events,skippedAllDay,skippedOngoing:0,skippedBad};
}

/* ================= iCal управление ================= */
export function makeId(){return 'c'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);}
export async function loadIcsCalendar(cal){
  if(!cal.url){return;}
  cal.status='loading';cal.error=null;
  try{
    const text=await fetchIcs(cal.url);
    const res=occurrencesFromIcs(parseIcs(text),cal.id);
    cal.events=res.events;cal.skipped=res;cal.status='ready';
  }catch(e){
    console.error(e);
    cal.status='error';cal.error=e&&e.message?e.message:'не удалось загрузить';
  }
}
export function saveIcsCals(){
  try{ store.set('ege_cals_v2',JSON.stringify(state.icsCalendars.filter(c=>c.url).map(c=>({id:c.id,name:c.name,url:c.url})))); }catch(e){}
}
export function restoreIcsCals(){
  try{
    const j=JSON.parse(store.get('ege_cals_v2')||'[]');
    state.icsCalendars=Array.isArray(j)?j.map(c=>({...c,fileName:null,events:null,skipped:null,status:'new',error:null})):[];
  }catch(e){state.icsCalendars=[];}
}

export function mapAuthError(err){
  const r=String(err&&(err.error||err.type||err.message)||'');
  if(r==='popup_closed')return 'Окно входа Google было закрыто';
  if(/not supported by the underlying object|DataError|InvalidStateError|insecure|IndexedDB|storage/i.test(r))return ENV_BLOCKED_MSG;
  if(/origin_mismatch|unauthorized_client|invalid_client|access_denied/.test(r))return 'Ошибка OAuth ('+r+'). В Google Cloud Console: включите Google Calendar API и добавьте адрес сайта в Authorized JavaScript origins';
  return 'Не удалось войти'+(r?': '+r:'');
}