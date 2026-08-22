/* Статистика, недели, демо-данные */

import { state, dFmt } from './state.js';
import { categorize } from './settings.js';

function isoWeekNumber(d){
  const date=new Date(d.getTime());
  date.setHours(0,0,0,0);
  const day=(date.getDay()+6)%7;
  date.setDate(date.getDate()-day+3);
  const firstThursday=date.getTime();
  date.setMonth(0,1);
  if(date.getDay()!==4){ date.setMonth(0,1+((4-date.getDay())+7)%7); }
  return 1+Math.round((firstThursday-date.getTime())/604800000);
}

export function buildWeeks(){
  const now=new Date();
  const shift=(now.getDay()+7-state.SETTINGS.weekStartsOn)%7;
  const monday=new Date(now);monday.setHours(0,0,0,0);monday.setDate(monday.getDate()-shift);
  const hours={};state.SETTINGS.subjects.forEach(s=>hours[s.id]=0);
  const weeks=[];
  for(let i=state.SETTINGS.dashboardWeeks-1;i>=0;i--){
    const ws=new Date(monday);ws.setDate(monday.getDate()-i*7);
    const w={start:ws.getTime(),end:ws.getTime()+7*864e5,hours:{...hours}};
    w.label='W'+isoWeekNumber(ws);
    w.fullLabel='неделя '+isoWeekNumber(ws)+', '+dFmt.format(new Date(w.start))+' – '+dFmt.format(new Date(w.end-864e5));
    weeks.push(w);
  }
  return weeks;
}

export function computeStats(events){
  const totals={};
  state.SETTINGS.subjects.forEach(s=>totals[s.id]={h:0,n:0});
  let totalH=0,last=null;
  const weeks=buildWeeks(),weekMs=7*864e5;
  for(const ev of events){
    const sid=ev.subjectId||'other';
    totals[sid]=(totals[sid]||{h:0,n:0}); totals[sid].h+=ev.hours;totals[sid].n++;
    totalH+=ev.hours;
    if(!last||ev.end>last.end)last=ev;
    const idx=Math.floor((ev.start-weeks[0].start)/weekMs);
    if(idx>=0&&idx<weeks.length){
      weeks[idx].hours[sid]=(weeks[idx].hours[sid]||0)+ev.hours;
    }
  }
  return {totals,totalH,count:events.length,last,weeks,first:events.length?events[0]:null,avg:events.length?totalH/events.length:0};
}

/* ================= стрики и дни недели ================= */
const DAY=864e5;
function dayIndex(ms){ const d=new Date(ms); d.setHours(0,0,0,0); return Math.floor(d.getTime()/DAY); }

export function computeStreaks(events){
  const days=new Set();
  for(const ev of events) days.add(dayIndex(ev.start));
  const now=dayIndex(Date.now());
  let current=0;
  if(days.has(now)||days.has(now-1)){
    let d=days.has(now)?now:now-1;
    while(days.has(d)){ current++; d--; }
  }
  const sorted=[...days].sort((a,b)=>a-b);
  let longest=0,run=0,prev=null;
  for(const d of sorted){
    run=(prev!==null&&d===prev+1)?run+1:1;
    if(run>longest)longest=run;
    prev=d;
  }
  return {current,longest,activeDays:days.size};
}

export function heatmapCells(events,weeks){
  const n=weeks||17;
  const now=dayIndex(Date.now());
  const first=now-(n*7-1);
  const hours={};
  for(const ev of events){ const d=dayIndex(ev.start); hours[d]=(hours[d]||0)+ev.hours; }
  const cells=[];
  for(let d=first;d<=now;d++) cells.push({dayIndex:d,hours:hours[d]||0});
  return cells;
}

export function weekdayStats(events){
  const totals=Array(7).fill(0).map(()=>({h:0,n:0}));
  for(const ev of events){
    const dow=new Date(ev.start).getDay();
    totals[dow].h+=ev.hours; totals[dow].n++;
  }
  const names={0:'вс',1:'пн',2:'вт',3:'ср',4:'чт',5:'пт',6:'сб'};
  const order=[1,2,3,4,5,6,0];
  const start=state.SETTINGS.weekStartsOn;
  const idx=order.indexOf(start);
  const seq=idx>=0?order.slice(idx).concat(order.slice(0,idx)):order;
  const totalH=events.reduce((s,e)=>s+e.hours,0)||1;
  return seq.map(dow=>({dow,label:names[dow],h:totals[dow].h,n:totals[dow].n,pct:Math.round(totals[dow].h/totalH*100)}));
}

/* ================= демо ================= */
function mulberry32(a){return function(){a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}

export function makeDemoEvents(){
  const rnd=mulberry32(20260822),now=Date.now(),dayMs=864e5,start=now-70*dayMs;
  const topics={
    rus:['сочинение','тесты часть 2','ударения и нормы','пунктуация','анализ текста'],
    mat:['стереометрия','производная','уравнения','планиметрия','вероятность','параметры'],
    inf:['графы','динамическое программирование','алгоритмы','базы данных','логика','задача 24'],
    other:['Пробник полный','Орг. собрание','Школьная консультация','Разбор апелляции']
  };
  const events=[];
  for(let d=0;d<70;d++){
    const n=Math.floor(rnd()*3);
    for(let i=0;i<n;i++){
      const r=rnd();
      const cat=r<0.34?'rus':r<0.66?'mat':r<0.92?'inf':'other';
      const hour=14+Math.floor(rnd()*6);
      const durMin=[60,90,90,120,150][Math.floor(rnd()*5)];
      const dt=new Date(start+d*dayMs);dt.setHours(hour,0,0,0);
      const s=dt.getTime();
      if(s>=now)continue;
      const e=Math.min(s+durMin*6e4,now-6e4);
      if(e<=s)continue;
      const topic=topics[cat][Math.floor(rnd()*topics[cat].length)];
      const prefix=cat==='rus'?'Русский':cat==='mat'?'Профмат':cat==='inf'?(rnd()<0.5?'Инфа':'Информатика'):'';
      const summary=prefix?`${prefix}: ${topic}`:topic;
      events.push({summary,start:s,end:e,hours:(e-s)/36e5,subjectId:categorize(summary)});
    }
  }
  events.sort((a,b)=>a.start-b.start);
  return events;
}