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

/* ================= сравнение периодов ================= */
export function computeComparison(events, period){
  const now=new Date(),DAY=864e5;
  let curStart,prevStart,prevEnd;
  if(period==='month'){
    curStart=new Date(now.getFullYear(),now.getMonth(),1).getTime();
    prevStart=new Date(now.getFullYear(),now.getMonth()-1,1).getTime();
    prevEnd=curStart-1;
  }else{
    const shift=(now.getDay()+7-state.SETTINGS.weekStartsOn)%7;
    const d=new Date(now);d.setHours(0,0,0,0);d.setDate(d.getDate()-shift);
    curStart=d.getTime();
    prevStart=curStart-7*DAY;
    prevEnd=curStart-1;
  }
  const curEnd=now.getTime();
  const total={cur:0,prev:0};
  const sums={};
  for(const s of state.SETTINGS.subjects.filter(x=>x.enabled))sums[s.id]={cur:0,prev:0};
  for(const ev of events){
    let tag=null;
    if(ev.start>=curStart&&ev.end<=curEnd)tag='cur';
    else if(ev.start>=prevStart&&ev.end<=prevEnd)tag='prev';
    if(!tag)continue;
    total[tag]+=ev.hours;
    if(sums[ev.subjectId])sums[ev.subjectId][tag]+=ev.hours;
  }
  const pct=(c,p)=>(p>0?Math.round((c-p)/p*100):(c>0?100:0));
  const subjects=state.SETTINGS.subjects.filter(x=>x.enabled).map(s=>({
    id:s.id,name:s.name,color:s.color,cur:sums[s.id].cur,prev:sums[s.id].prev,delta:pct(sums[s.id].cur,sums[s.id].prev)
  }));
  return {cur:total.cur,prev:total.prev,delta:pct(total.cur,total.prev),subjects};
}

/* ================= достижения ================= */
export function computeAchievements(events){
  const totalH=events.reduce((s,e)=>s+e.hours,0);
  const count=events.length;
  const st=computeStreaks(events);
  const byDay={};
  for(const ev of events){
    const d=new Date(ev.start);d.setHours(0,0,0,0);
    const k=Math.floor(d.getTime()/DAY);
    (byDay[k]=byDay[k]||new Set()).add(ev.subjectId);
  }
  const enabled=new Set(state.SETTINGS.subjects.filter(s=>s.enabled).map(s=>s.id));
  const allDay=Object.values(byDay).some(set=>enabled.size>0&&[...enabled].every(id=>set.has(id)));
  const morning=events.some(ev=>new Date(ev.start).getHours()<9);
  const weeklyHours=new Map(),dailyHours=new Map(),months=new Set(),subjectHours=new Map();
  for(const ev of events){
    const date=new Date(ev.start);date.setHours(0,0,0,0);
    months.add(`${date.getFullYear()}-${date.getMonth()}`);
    subjectHours.set(ev.subjectId,(subjectHours.get(ev.subjectId)||0)+ev.hours);
    const dayKey=`${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
    dailyHours.set(dayKey,(dailyHours.get(dayKey)||0)+ev.hours);
    const shift=(date.getDay()+7-state.SETTINGS.weekStartsOn)%7;
    date.setDate(date.getDate()-shift);
    const weekKey=`${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
    weeklyHours.set(weekKey,(weeklyHours.get(weekKey)||0)+ev.hours);
  }
  const maxWeekH=Math.max(0,...weeklyHours.values());
  const maxDayH=Math.max(0,...dailyHours.values());
  const activeDays=dailyHours.size;
  const activeWeeks=weeklyHours.size;
  const focusedDays=[...dailyHours.values()].filter(hours=>hours>=2).length;
  const subjects50=[...subjectHours.values()].filter(hours=>hours>=50).length;
  const evening=events.some(ev=>new Date(ev.start).getHours()>=20);
  const achievements = [
    {id:'first',title:'Первый шаг',desc:'Провести первое занятие',unlocked:count>=1},
    {id:'h10',title:'Первые 10 часов',desc:'Суммарно 10 часов занятий',unlocked:totalH>=10},
    {id:'h25',title:'25 часов',desc:'Суммарно 25 часов занятий',unlocked:totalH>=25},
    {id:'h50',title:'50 часов',desc:'Суммарно 50 часов занятий',unlocked:totalH>=50},
    {id:'h100',title:'100 часов',desc:'Суммарно 100 часов занятий',unlocked:totalH>=100},
    {id:'h250',title:'250 часов',desc:'Суммарно 250 часов занятий',unlocked:totalH>=250},
    {id:'h500',title:'500 часов',desc:'Суммарно 500 часов занятий',unlocked:totalH>=500},
    {id:'h1000',title:'1000 часов',desc:'Набрать 1000 часов занятий',unlocked:totalH>=1000},
    {id:'h2000',title:'2000 часов',desc:'Набрать 2000 часов занятий',unlocked:totalH>=2000},
    {id:'s10',title:'10 занятий',desc:'Провести 10 занятий',unlocked:count>=10},
    {id:'s25',title:'25 занятий',desc:'Провести 25 занятий',unlocked:count>=25},
    {id:'s50',title:'50 занятий',desc:'Провести 50 занятий',unlocked:count>=50},
    {id:'s100',title:'100 занятий',desc:'Провести 100 занятий',unlocked:count>=100},
    {id:'s200',title:'200 занятий',desc:'Провести 200 занятий',unlocked:count>=200},
    {id:'s500',title:'500 занятий',desc:'Провести 500 занятий',unlocked:count>=500},
    {id:'s1000',title:'1000 занятий',desc:'Провести 1000 занятий',unlocked:count>=1000},
    {id:'st3',title:'Серия: 3 дня',desc:'Заниматься 3 дня подряд',unlocked:st.longest>=3},
    {id:'st7',title:'Серия: 7 дней',desc:'Заниматься 7 дней подряд',unlocked:st.longest>=7},
    {id:'st14',title:'Серия: 14 дней',desc:'Заниматься 14 дней подряд',unlocked:st.longest>=14},
    {id:'st30',title:'Серия: 30 дней',desc:'Заниматься 30 дней подряд',unlocked:st.longest>=30},
    {id:'days10',title:'10 дней занятий',desc:'Заниматься в 10 разных днях',unlocked:activeDays>=10},
    {id:'days50',title:'50 дней занятий',desc:'Заниматься в 50 разных днях',unlocked:activeDays>=50},
    {id:'days100',title:'100 дней занятий',desc:'Заниматься в 100 разных днях',unlocked:activeDays>=100},
    {id:'st60',title:'Серия: 60 дней',desc:'Заниматься 60 дней подряд',unlocked:st.longest>=60},
    {id:'st100',title:'Серия: 100 дней',desc:'Заниматься 100 дней подряд',unlocked:st.longest>=100},
    {id:'days250',title:'250 дней занятий',desc:'Заниматься в 250 разные дни',unlocked:activeDays>=250},
    {id:'days365',title:'365 дней занятий',desc:'Заниматься в 365 разных дней',unlocked:activeDays>=365},
    {id:'weeks50',title:'50 недель с занятиями',desc:'Заниматься в 50 разные недели',unlocked:activeWeeks>=50},
    {id:'months12',title:'12 месяцев с занятиями',desc:'Заниматься в 12 разных месяцах',unlocked:months.size>=12},
    {id:'focused50',title:'50 дней по 2 часа',desc:'Заниматься не меньше 2 часов в 50 разные дни',unlocked:focusedDays>=50},
    {id:'subjects50',title:'Три предмета по 50 часов',desc:'Набрать по 50 часов в трёх предметах',unlocked:subjects50>=3},
    {id:'all',title:'Все предметы за день',desc:'Позаниматься по всем предметам в один день',unlocked:allDay},
    {id:'morning',title:'Ранняя пташка',desc:'Занятие до 9:00',unlocked:morning},
    {id:'evening',title:'Вечернее занятие',desc:'Начать занятие после 20:00',unlocked:evening},
    {id:'day3',title:'Три часа за день',desc:'Набрать 3 часа занятий за один день',unlocked:maxDayH>=3},
    {id:'week10',title:'10 часов за неделю',desc:'Набрать 10 часов за одну неделю',unlocked:maxWeekH>=10},
    {id:'week30',title:'30 часов за неделю',desc:'Набрать 30 часов за одну неделю',unlocked:maxWeekH>=30},
    {id:'week20',title:'Неделя-марафон',desc:'20+ часов за одну неделю',unlocked:maxWeekH>=20}
  ];
  const metrics={
    first:[count,1], h10:[totalH,10], h25:[totalH,25], h50:[totalH,50], h100:[totalH,100], h250:[totalH,250], h500:[totalH,500], h1000:[totalH,1000], h2000:[totalH,2000],
    s10:[count,10], s25:[count,25], s50:[count,50], s100:[count,100], s200:[count,200], s500:[count,500], s1000:[count,1000],
    st3:[st.longest,3], st7:[st.longest,7], st14:[st.longest,14], st30:[st.longest,30], st60:[st.longest,60], st100:[st.longest,100],
    days10:[activeDays,10], days50:[activeDays,50], days100:[activeDays,100], days250:[activeDays,250], days365:[activeDays,365],
    weeks50:[activeWeeks,50], months12:[months.size,12], focused50:[focusedDays,50], subjects50:[subjects50,3],
    all:[enabled.size?Math.max(0,...Object.values(byDay).map(set=>[...enabled].filter(id=>set.has(id)).length)):0,Math.max(1,enabled.size)],
    morning:[Number(morning),1], evening:[Number(evening),1], day3:[maxDayH,3], week10:[maxWeekH,10], week20:[maxWeekH,20], week30:[maxWeekH,30]
  };
  const rare=new Set(['h1000','h2000','s1000','st60','st100','days365','weeks50','months12','focused50']);
  const advanced=new Set(['h250','h500','s200','s500','st14','st30','days100','days250','subjects50','all','week20','week30']);
  return achievements.map(a=>{
    const [current,target]=metrics[a.id];
    return {...a,current:Math.min(current,target),target,tier:rare.has(a.id)?'rare':advanced.has(a.id)?'advanced':'standard'};
  });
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