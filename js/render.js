/* Весь рендер DOM */

import { $, state, esc, fmtDur, plural, dFmt, dtFmt, themeVars, PALETTE } from './state.js';
import { computeStreaks, heatmapCells, weekdayStats, computeComparison, computeAchievements } from './stats.js';

export function setLoading(isLoading,text){
  state.loading=isLoading;
  const stats=$('statsArea'), skeleton=$('statsSkeleton');
  if(isLoading && !stats.dataset.ready){ stats.classList.add('hidden'); $('emptyState').classList.add('hidden'); skeleton.classList.remove('hidden'); }
  if(!isLoading) skeleton.classList.add('hidden');
  $('appView').setAttribute('aria-busy',String(isLoading));
  $('refreshBtn').disabled=isLoading;
  $('calendarSelect').disabled=isLoading;
  $('loadStatus').innerHTML=isLoading
    ?`<span class="spinner"></span><span>${esc(text||'Загрузка…')}</span>`
    :(text?`<svg class="status-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 12.5l5 5L20 6.5"/></svg><span>${esc(text)}</span>`:'');
}

export function showView(v){
  $('connectView').classList.toggle('hidden',v!=='setup');
  $('appView').classList.toggle('hidden',v!=='app');
  $('settingsView').classList.toggle('hidden',v!=='settings');
}

export function updateHeader(){
  const hasUser = state.googleConnected || state.lastUser;
  $('userBox').classList.toggle('hidden',!hasUser);
  $('signOutBtn').classList.toggle('hidden',!hasUser);
  $('settingsBtn').classList.remove('hidden');
  const ready=state.icsCalendars.filter(c=>c.status==='ready').length;
  const chip=$('statusChip'),text=$('statusText');
  if(state.googleConnected){ chip.className='status-chip on'; text.textContent='Google подключен'; }
  else if(state.mode==='demo'){ chip.className='status-chip demo'; text.textContent='Демо-режим'; }
  else if(ready>0){ chip.className='status-chip on'; text.textContent=`${ready} ${plural(ready,'iCal-календарь','iCal-календаря','iCal-календарей')}`; }
  else{ chip.className='status-chip'; text.textContent='Не подключено'; }
  $('signInLabel').textContent=state.googleConnected?'Вы вошли — открыть статистику':(state.lastUser?`Продолжить, ${state.lastUser.given_name||state.lastUser.name||''}`:'Войти через Google');
}

export function renderUser(info){
  $('userName').textContent=info.name||info.email||'Пользователь';
  $('userEmail').textContent=info.email||'';
  const avatar=$('userAvatar');
  avatar.innerHTML='';
  if(info.picture){
    const img=new Image();
    img.alt='';img.style.cssText='width:100%;height:100%;object-fit:cover;display:block';
    img.onload=()=>{avatar.innerHTML='';avatar.appendChild(img);};
    img.onerror=()=>{avatar.textContent=(info.name||info.email||'?').charAt(0).toUpperCase();};
    img.src=info.picture;
  }else avatar.textContent=(info.name||info.email||'?').charAt(0).toUpperCase();
}

export function renderCalList(){
  const calList=$('calList');
  if(!state.icsCalendars.length){
    calList.innerHTML='<div class="warn-note">iCal-календарей пока нет. Секретный адрес: Google Календарь → Настройки → календарь → «Интеграция календаря» → «Секретный адрес в формате iCal».</div>';
  }else{
    calList.innerHTML=state.icsCalendars.map((c,i)=>{
      let st;
      if(c.status==='loading')st='<span class="spinner"></span> Загрузка…';
      else if(c.status==='ready')st=`✓ ${c.events.length} ${plural(c.events.length,'событие','события','событий')}`;
      else if(c.status==='error')st=`<span class="err">✕ ${esc(c.error||'ошибка')}</span>`;
      else st=c.url?'ожидает загрузки':'файл';
      return `<div class="cal-item">
        <span class="dot" style="background:${PALETTE[i%PALETTE.length]}"></span>
        <div class="cal-info"><b>${esc(c.name)}</b><span>${st}</span></div>
        <button class="icon-btn" data-del="${c.id}" title="Удалить" type="button">✕</button>
      </div>`;
    }).join('');
  }
  calList.querySelectorAll('.icon-btn[data-del]').forEach(btn=>{
    btn.addEventListener('click',()=>{
      state.icsCalendars=state.icsCalendars.filter(c=>c.id!==btn.dataset.del);
      persistIcsCals();
      renderCalList();
      if(!state.icsCalendars.some(c=>c.status==='ready')&&state.mode==='real'){
        state.mode='none';showView('setup');updateHeader();
      }
    });
  });
}

function persistIcsCals(){
  try{ localStorage.setItem('ege_cals_v2',JSON.stringify(state.icsCalendars.filter(c=>c.url).map(c=>({id:c.id,name:c.name,url:c.url})))); }catch(e){}
}

export function buildSelector(prefer){
  const prev=prefer||$('calendarSelect').value;
  const opts=[];
  if(state.googleConnected)state.googleCalendars.forEach(c=>opts.push({value:'gcal:'+c.id,label:c.summary+(c.primary?' (основной)':'')}));
  state.icsCalendars.filter(c=>c.status==='ready').forEach(c=>opts.push({value:'ics:'+c.id,label:c.name}));
  let html='';
  if(opts.length>1)html+='<option value="__all__">Все календари</option>';
  html+=opts.map(o=>`<option value="${esc(o.value)}">${esc(o.label)}</option>`).join('');
  $('calendarSelect').innerHTML=html;
  if([...$('calendarSelect').options].some(o=>o.value===prev))$('calendarSelect').value=prev;
}

const PRESET_COLORS=['#F0534F','#2D6CDF','#17B26A','#E5A50A','#8A5CF6','#12B5CB','#F97316','#EC4899','#14B8A6','#6366F1','#A855F7','#84CC16'];
const CAL_COLOR_NAMES={1:'Лаванда',2:'Шалфей',3:'Виноград',4:'Фламинго',5:'Банан',6:'Мандарин',7:'Павлин',8:'Графит',9:'Голубика',10:'Василёк',11:'Томат'};
export function matchHint(m){
  if(m==='contains')return {ph:'слово1:, слово2:',tt:'Слова/фразы через запятую'};
  if(m==='regex')return {ph:'regex1, regex2',tt:'Регулярные выражения через запятую'};
  return {ph:'префикс1:, префикс2:',tt:'Префиксы через запятую'};
}

export function renderSubjectsList(){
  const list=$('subjectsList');
  const colors=state.calendarColors;
  const cals=[...(state.googleCalendars||[]).map(g=>({id:g.id,name:g.summary+(g.primary?' (основной)':'')})),
              ...(state.icsCalendars||[]).map(c=>({id:c.id,name:c.name}))];
  list.innerHTML=state.SETTINGS.subjects.map((s,i)=>{
    const modeOpt=['prefix','contains','regex'].map(m=>`<option value="${m}" ${s.match===m?'selected':''}>${m==='prefix'?'префикс':m==='contains'?'содержит':'regex'}</option>`).join('');
    const hint=matchHint(s.match);
    const swatches=colors?Object.entries(colors).map(([id,c])=>{
      const picked=(s.calendarColors||[]).includes(id);
      const nm=CAL_COLOR_NAMES[id]||('цвет '+id);
      return `<button type="button" class="cpick ${picked?'on':''}" data-cid="${id}" title="${esc(nm)} (${esc(c.background)})" style="background:${esc(c.background)}">${picked?'✓':''}</button>`;
    }).join(''):'<span class="cpick-note">Цвета календаря появятся после входа через Google</span>';
    const calChips=cals.length?cals.map(c=>{
      const picked=(s.calendarIds||[]).includes(c.id);
      return `<button type="button" class="calpick ${picked?'on':''}" data-cal="${esc(c.id)}" title="${esc(c.name)}">${esc(c.name)}</button>`;
    }).join(''):'<span class="calpick-note">Календари появятся после подключения</span>';
    const extraColors=colors?Object.values(colors).map(c=>c.background):[];
    const allPresets=[...new Set([...PRESET_COLORS,...extraColors])];
    const presets=allPresets.map(c=>`<button type="button" class="csw" data-hex="${c}" style="background:${c}" title="${c}"></button>`).join('');
    return `
      <div class="subject-row" data-idx="${i}">
        <div class="subject-row-heading"><span class="subject-number">${String(i+1).padStart(2,'0')}</span><span>Предмет</span></div>
        <label class="subject-field subject-name"><span>Предмет</span><input type="text" data-field="name" value="${esc(s.name)}" placeholder="Название" title="Название предмета"></label>
        <label class="subject-field subject-prefix"><span>Текст события</span><input type="text" data-field="prefixes" value="${esc(s.prefixes.join(', '))}" placeholder="${hint.ph}" title="${hint.tt}"></label>
        <label class="subject-field subject-match"><span>Способ поиска</span><select class="match-sel" data-field="match" title="Как сопоставлять префиксы">${modeOpt}</select></label>
        <div class="cbtn"><span class="subject-field-label">Цвет</span>
          <button type="button" class="color-btn" style="background:${esc(s.color)}" title="Цвет предмета"></button>
          <div class="color-pop hidden">
            <div class="color-presets">${presets}</div>
            <button type="button" class="color-custom">Свой цвет…</button>
            <input type="color" class="color-native" data-field="color" value="${esc(s.color)}">
          </div>
        </div>
        <label class="subject-field subject-goal"><span>Цель, ч / нед</span><input type="number" data-field="goal" value="${s.goalHoursPerWeek}" min="0" step="0.5" title="Цель часов в неделю"></label>
        <label class="subject-enabled"><input type="checkbox" data-field="enabled" ${s.enabled?'checked':''}> Вкл.</label>
        <button class="del-btn" data-del="${i}" type="button" title="Удалить">✕</button>
        <details class="subject-filters"><summary>Календари и цвета событий</summary><div class="color-pick">${swatches}</div>
        <div class="cal-pick">${calChips}</div></details>
      </div>`;
  }).join('');
}

export function fillSettingsControls(){
  $('weekStartSelect').value=state.SETTINGS.weekStartsOn;
  $('dashboardWeeksInput').value=state.SETTINGS.dashboardWeeks;
  $('eventsLimitInput').value=state.SETTINGS.eventsLimit;
}

function bestCols(n,width){
  const maxCols=Math.max(1,Math.min(4,Math.floor((width+10)/210)));
  if(n<=maxCols)return n||1;
  let best=2,bestEmpty=Infinity;
  for(let c=maxCols;c>=2;c--){
    const rem=n%c;
    const empty=rem===0?0:c-rem;
    if(empty<bestEmpty){ bestEmpty=empty; best=c; }
  }
  return best;
}

const studyPhrases=['Каждое занятие имеет значение','Шаг за шагом к цели','Подготовка складывается из дней','Время, которое вы вложили','Ваш путь к экзамену в цифрах','Знания растут с каждым занятием'];
const phraseDay=Math.floor(Date.now()/86400000);

export function renderAll(stats,parsed){
  $('statsArea').dataset.ready='true';
  const empty=stats.count===0;
  $('statsArea').classList.toggle('hidden',empty);
  $('emptyState').classList.toggle('hidden',!empty);
  if(empty)return;
  const weeklyTotals=stats.weeks.map(w=>Object.values(w.hours).reduce((sum,h)=>sum+h,0));
  const weeklyMax=Math.max(1,...weeklyTotals);
  $('studyHeroTitle').textContent=studyPhrases[phraseDay%studyPhrases.length];
  $('heroTotal').textContent=fmtDur(stats.totalH);
  $('heroWeeksLabel').textContent=`${stats.weeks.length} ${plural(stats.weeks.length,'\u043d\u0435\u0434\u0435\u043b\u044f','\u043d\u0435\u0434\u0435\u043b\u0438','\u043d\u0435\u0434\u0435\u043b\u044c')}`;
  $('heroWeeks').innerHTML=stats.weeks.map((w,i)=>{
    const total=weeklyTotals[i];
    const pieces=state.SETTINGS.subjects.filter(subject=>w.hours[subject.id]>0).map(subject=>`<span style="height:${w.hours[subject.id]/weeklyMax*100}%;background:${esc(subject.color)}"></span>`).join('');
    return `<div class="study-week" title="${esc(w.fullLabel)}: ${fmtDur(total)}" aria-label="${esc(w.fullLabel)}: ${fmtDur(total)}"><div class="study-week-track">${pieces}</div><span class="study-week-label">${esc(w.label)}</span></div>`;
  }).join('');
  const lastSubj=stats.last?(state.SETTINGS.subjects.find(s=>s.id===stats.last.subjectId)||state.SETTINGS.subjects[state.SETTINGS.subjects.length-1]):null;
  $('summaryGrid').innerHTML=`
    <div class="sum-card"><div class="sum-label">Событий прошло</div><div class="sum-value">${stats.count}</div><div class="sum-sub">${plural(stats.count,'событие','события','событий')}</div></div>
    <div class="sum-card"><div class="sum-label">Средняя сессия</div><div class="sum-value">${fmtDur(stats.avg)}</div><div class="sum-sub">на одно занятие</div></div>
    <div class="sum-card"><div class="sum-label">Последнее занятие</div><div class="sum-value" style="font-size:20px">${stats.last ? dtFmt.format(new Date(stats.last.end)) : '—'}</div><div class="sum-sub">${lastSubj ? esc(lastSubj.name) : ''}</div></div>`;
  const enabledSubjects = state.SETTINGS.subjects.filter(s=>s.enabled);
  const curWeek=stats.weeks[stats.weeks.length-1];
  $('catGrid').innerHTML=enabledSubjects.map(s=>{
    const t=stats.totals[s.id]||{h:0,n:0};
    const share=stats.totalH>0?Math.round(t.h/stats.totalH*100):0;
    const goal=Number(s.goalHoursPerWeek)||0;
    const curH=curWeek?(curWeek.hours[s.id]||0):0;
    const goalPct=goal>0?Math.min(100,Math.round(curH/goal*100)):0;
    return `<div class="cat-card">
      <div class="cat-top"><span class="dot" style="background:${esc(s.color)}"></span><span class="cat-name">${esc(s.name)}</span><span class="cat-count">${t.n} соб.</span></div>
      <div class="cat-hours">${fmtDur(t.h)}</div>
      <div class="cat-bar"><i style="width:${share}%;background:${esc(s.color)}"></i></div>
      <div class="cat-share">${share}% от общего времени</div>
      ${goal>0?`<div class="cat-goal">
        <div class="goal-bar"><i style="width:${goalPct}%;background:${esc(s.color)}"></i></div>
        <div class="goal-txt">${goalPct>=100?'✓ ':''}${fmtDur(curH)} / ${fmtDur(goal)} за неделю</div>
      </div>`:''}
    </div>`;
  }).join('');
  $('catGrid').style.gridTemplateColumns='';
  const leader=(enabledSubjects.length?enabledSubjects:state.SETTINGS.subjects).reduce((a,b)=>(stats.totals[b.id]||{h:0}).h>(stats.totals[a.id]||{h:0}).h?b:a,state.SETTINGS.subjects[0]);
  const period=stats.first?`${dFmt.format(new Date(stats.first.start))} — ${dFmt.format(new Date())}`:'—';
  const last8=stats.weeks.reduce((s,w)=>s+state.SETTINGS.subjects.filter(s=>s.enabled).reduce((x,k)=>x+(w.hours[k.id]||0),0),0);
  const leaderLabel = leader ? esc(leader.name) : '—';
  const leaderColor = leader ? esc(leader.color) : 'var(--muted)';
  $('highlights').innerHTML=`
    <div class="hi-row"><span class="hi-lbl">Период</span><b>${period}</b></div>
    <div class="hi-row"><span class="hi-lbl">Лидирует</span><b style="color:${leaderColor}">${leaderLabel} · ${fmtDur((stats.totals[leader.id]||{h:0}).h)}</b></div>
    <div class="hi-row"><span class="hi-lbl">За последние ${state.SETTINGS.dashboardWeeks} недель</span><b>${fmtDur(last8)}</b></div>`+
    enabledSubjects.map(s=>{
      const t=stats.totals[s.id]||{h:0,n:0};
      return `<div class="hi-row"><span class="hi-lbl"><span class="dot" style="background:${esc(s.color)};width:8px;height:8px"></span>${esc(s.name)}</span><b>${t.n} ${plural(t.n,'занятие','занятия','занятий')}</b></div>`;
    }).join('');
  const sorted=[...parsed.events].sort((a,b)=>b.start-a.start);
  const LIMIT=state.SETTINGS.eventsLimit;
  $('eventsList').innerHTML=sorted.slice(0,LIMIT).map(ev=>{
    const subj=state.SETTINGS.subjects.find(s=>s.id===ev.subjectId)||state.SETTINGS.subjects[state.SETTINGS.subjects.length-1];
    return `<div class="ev-row">
      <span class="ev-dot" style="background:${esc(subj.color)}"></span>
      <div class="ev-main">
        <div class="ev-title">${esc(ev.summary)}</div>
        <div class="ev-meta">${dtFmt.format(new Date(ev.start))} · ${esc(subj.name)}</div>
      </div>
      <div class="ev-dur">${fmtDur(ev.hours)}</div>
    </div>`;
  }).join('')+
    (sorted.length>LIMIT?`<div class="more-note">…и ещё ${sorted.length-LIMIT} ${plural(sorted.length-LIMIT,'событие','события','событий')}</div>`:'');
  const parts=[];
  if(parsed.skippedAllDay)parts.push(`<b>${parsed.skippedAllDay}</b> целодн. пропущено`);
  if(parsed.skippedOngoing)parts.push(`<b>${parsed.skippedOngoing}</b> ещё идёт / впереди`);
  if(parsed.skippedBad)parts.push(`<b>${parsed.skippedBad}</b> без времени`);
  $('skippedNote').innerHTML=parts.length
    ?'<svg width="13" height="13" viewBox="0 0 24 24" fill="none"><circle cx="12" cy="12" r="10" stroke="var(--muted)" stroke-width="2"/><path d="M12 8v5M12 16h.01" stroke="var(--muted)" stroke-width="2" stroke-linecap="round"/></svg> Не учтено: '+parts.join(' · ')
    :'Учитываются только полностью завершившиеся события.';
  $('chartPeriodLabel').textContent=`(${state.SETTINGS.dashboardWeeks} ${plural(state.SETTINGS.dashboardWeeks,'\u043d\u0435\u0434\u0435\u043b\u044f','\u043d\u0435\u0434\u0435\u043b\u0438','\u043d\u0435\u0434\u0435\u043b\u044c')})`;
  renderChart(stats);
  renderStreak(parsed.events);
  renderWeekdays(parsed.events);
  renderCompare(parsed.events);
  renderAchievements(parsed.events);
}

const DAY=864e5;
function heatColor(h){
  if(h<=0)return 'var(--soft)';
  if(h<1)return 'var(--heat1)';
  if(h<2)return 'var(--heat2)';
  if(h<4)return 'var(--heat3)';
  return 'var(--heat4)';
}
function heatTitle(dayIndex,hours){
  const date=dFmt.format(new Date(dayIndex*DAY));
  return hours>0?`${date}: ${fmtDur(hours)}`:`${date}: нет занятий`;
}
export function renderStreak(events){
  const s=computeStreaks(events);
  const cells=heatmapCells(events,17);
  const cellHtml=cells.map(c=>`<i class="heat" style="background:${heatColor(c.hours)}" data-tip="${esc(heatTitle(c.dayIndex,c.hours))}"></i>`).join('');
  $('streakCard').innerHTML=`
    <div class="dynamics-panel-heading"><div><h2>Регулярность</h2><p>Дни занятий за 17 недель</p></div></div>
    <div class="streak-stats">
      <div class="streak-stat"><b>${s.current}</b><span>дней подряд</span></div>
      <div class="streak-stat"><b>${s.longest}</b><span>максимум</span></div>
      <div class="streak-stat"><b>${s.activeDays}</b><span>дней занятий</span></div>
    </div>
    <div class="heatmap" id="heatmap">${cellHtml}</div>
    <div class="heat-legend"><small>Меньше</small><span></span><span></span><span></span><span></span><span></span><small>Больше</small></div>
    <div class="hm-tip hidden" id="hmTip"></div>`;
  const hm=$('heatmap'),tip=$('hmTip');
  const show=e=>{
    const cell=e.target.closest('.heat');
    if(cell){ tip.textContent=cell.dataset.tip; tip.classList.remove('hidden'); }
  };
  hm.addEventListener('mouseover',show);
  hm.addEventListener('mousemove',e=>{
    tip.style.left=(e.clientX+12)+'px';
    tip.style.top=(e.clientY+14)+'px';
  });
  hm.addEventListener('mouseout',e=>{ if(!e.relatedTarget||!e.relatedTarget.closest('.heat'))tip.classList.add('hidden'); });
  hm.addEventListener('touchstart',show);
  hm.addEventListener('touchend',()=>setTimeout(()=>tip.classList.add('hidden'),1500));
}
export function renderWeekdays(events){
  const rows=weekdayStats(events);
  const totalN=rows.reduce((s,r)=>s+r.n,0);
  $('weekdaysCard').innerHTML=`
    <div class="dynamics-panel-heading"><div><h2>По дням недели</h2><p>Когда вы занимаетесь чаще</p></div></div>
    <div class="wd-list">
      ${rows.map(r=>`
        <div class="wd-row">
          <span class="wd-label">${r.label}</span>
          <div class="wd-bar"><i style="width:${r.pct}%;background:var(--mat)"></i></div>
          <span class="wd-val">${r.n?fmtDur(r.h):'—'}</span>
        </div>`).join('')}
    </div>
    <div class="wd-note">${totalN} ${plural(totalN,'занятие','занятия','занятий')}</div>`;
}

export function renderCompare(events){
  const c=computeComparison(events,state.comparePeriod||'week');
  const sign=v=>v>0?'+'+v+'%':v+'%';
  const rows=c.subjects.map(s=>{
    const cls=s.delta>0?'up':(s.delta<0?'down':'flat');
    const val=s.cur>0?fmtDur(s.cur):'—';
    const d=s.prev>0?sign(s.delta):(s.cur>0?'новое':'—');
    return `<div class="cmp-row">
      <span class="cmp-name"><span class="dot" style="background:${esc(s.color)}"></span>${esc(s.name)}</span>
      <b>${val}</b>
      <span class="cmp-delta ${cls}">${d}</span>
    </div>`;
  }).join('');
  $('compareBody').innerHTML=`
    <div class="cmp-total">
      <span>Сейчас: <b>${fmtDur(c.cur)}</b></span>
      <span class="cmp-delta ${c.delta>0?'up':(c.delta<0?'down':'flat')}">${c.prev>0?sign(c.delta):(c.cur>0?'новое':'—')}</span>
      <span class="cmp-prev">Было: ${fmtDur(c.prev)}</span>
    </div>
    ${rows}`;
}

export function renderAchievements(events){
  const list=computeAchievements(events);
  const n=list.filter(a=>a.unlocked).length;
  const tierNames={standard:'\u0411\u0430\u0437\u043e\u0432\u043e\u0435',advanced:'\u0421\u043b\u043e\u0436\u043d\u043e\u0435',rare:'\u0420\u0435\u0434\u043a\u043e\u0435'};
  const item=a=>{
    const percent=a.unlocked?100:Math.floor(Math.max(0,Math.min(1,a.current/a.target))*100);
    const amount=Number.isInteger(a.current)?String(a.current):String(Math.floor(a.current*10)/10).replace('.',',');
    return `<div class="ach tier-${a.tier} ${a.unlocked?'on':''}">
      <div class="ach-top"><span class="ach-tier">${tierNames[a.tier]}</span><span class="ach-symbol" aria-hidden="true">${a.tier==='rare'?'III':a.tier==='advanced'?'II':'I'}</span></div>
      <div class="ach-title">${esc(a.title)}</div><div class="ach-desc">${esc(a.desc)}</div>
      <div class="ach-progress"><div class="ach-progress-meta"><span>${a.unlocked?'\u041f\u043e\u043b\u0443\u0447\u0435\u043d\u043e':percent+'%'}</span><span>${amount} / ${a.target}</span></div><div class="ach-progress-track" role="progressbar" aria-label="${esc(a.title)}" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${percent}"><i style="width:${percent}%"></i></div></div>
    </div>`;
  };
  const shown=[...list].sort((a,b)=>Number(a.unlocked)-Number(b.unlocked)||(a.unlocked?0:b.current/b.target-a.current/a.target));
  $('achievementsCard').innerHTML=`
    <h2>Достижения <span class="ach-count">${n} / ${list.length}</span></h2>
    <p class="ach-sort-note">Сначала ближайшие к получению</p>
    <div class="ach-grid">${shown.slice(0,8).map(item).join('')}</div>
    ${shown.length>8?`<details class="ach-more"><summary>Все достижения (${shown.length})</summary><div class="ach-grid">${shown.slice(8).map(item).join('')}</div></details>`:''}`;
}

export function renderChart(stats){
  if(!window.Chart){
    const canvas=$('weekChart'), ctx=canvas.getContext('2d');
    const rect=canvas.parentElement.getBoundingClientRect();
    const width=Math.max(300,Math.round(rect.width)), height=Math.max(180,Math.round(rect.height));
    const scale=window.devicePixelRatio||1;
    canvas.width=width*scale;canvas.height=height*scale;ctx.scale(scale,scale);
    const tv=themeVars(), subjects=state.SETTINGS.subjects.filter(subject=>subject.enabled);
    const totals=stats.weeks.map(week=>subjects.reduce((sum,subject)=>sum+(week.hours[subject.id]||0),0));
    const max=Math.max(1,...totals), top=12, bottom=height-36, plotHeight=bottom-top;
    ctx.strokeStyle=tv.line;ctx.lineWidth=1;
    for(let i=0;i<=4;i++){const y=top+plotHeight*i/4;ctx.beginPath();ctx.moveTo(36,y);ctx.lineTo(width,y);ctx.stroke();ctx.fillStyle=tv.muted;ctx.font='11px sans-serif';ctx.textAlign='right';ctx.fillText(String(Math.round(max*(1-i/4))),28,y+4);}
    const step=(width-36)/Math.max(1,stats.weeks.length), barWidth=Math.max(2,step*.6);
    stats.weeks.forEach((week,i)=>{let y=bottom;subjects.forEach(subject=>{const h=(week.hours[subject.id]||0)/max*plotHeight;ctx.fillStyle=subject.color;ctx.fillRect(36+i*step+(step-barWidth)/2,y-h,barWidth,h);y-=h;});ctx.fillStyle=tv.muted;ctx.font='10px sans-serif';ctx.textAlign='center';ctx.fillText(week.label,36+(i+.5)*step,height-14);});
    canvas.setAttribute('aria-label','\u0427\u0430\u0441\u044b \u043f\u043e \u043d\u0435\u0434\u0435\u043b\u044f\u043c');
    canvas.setAttribute('role','img');
    return;
  }
  $('weekChart').parentElement.removeAttribute('data-unavailable');
  try{
    if(state.chartInstance)state.chartInstance.destroy();
    const tv=themeVars();
    const enabledSubjects=state.SETTINGS.subjects.filter(s=>s.enabled);
    state.chartInstance=new Chart($('weekChart').getContext('2d'),{
      type:'bar',
      data:{
        labels:stats.weeks.map(w=>w.label),
        datasets:enabledSubjects.map(s=>({
          label:esc(s.name),
          data:stats.weeks.map(w=>+(w.hours[s.id]||0).toFixed(2)),
          backgroundColor:esc(s.color),borderRadius:0,categoryPercentage:0.62,barPercentage:0.9
        }))
      },
      options:{
        responsive:true,maintainAspectRatio:false,
        plugins:{
          legend:{position:'bottom',labels:{usePointStyle:true,pointStyle:'circle',boxHeight:6,padding:16,color:tv.muted,font:{family:'Inter',size:12,weight:'600'}}},
          tooltip:{backgroundColor:tv.card,cornerRadius:2,padding:12,titleColor:tv.ink,bodyColor:tv.ink,titleFont:{family:'Inter'},bodyFont:{family:'Inter'},
            callbacks:{title:c=>{const it=c&&c[0];const w=it?stats.weeks[it.dataIndex]:null;return w?w.fullLabel:'';},label:cv=>` ${cv.dataset.label}: ${fmtDur(cv.parsed.y)}`}}
        },
        scales:{
          x:{stacked:true,grid:{display:false},ticks:{color:tv.muted,font:{family:'Inter',size:10},maxRotation:0,autoSkip:false}},
          y:{stacked:true,beginAtZero:true,border:{display:false},grid:{color:tv.line},ticks:{color:tv.muted,font:{family:'Inter',size:11},callback:v=>v+' ч'}}
        }
      }
    });
  }catch(e){console.error('Chart error:',e);}
}