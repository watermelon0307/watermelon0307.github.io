/* LIVING SOUL · V2.0
 * Web L0/L1. Pure decisions over character-local state. No storage, network,
 * prompt, timer, UI or real location here. The app adapter owns all of those.
 * A trace stores only enums, the step start time and energy in inner_state.life.
 */
(function (host) {
  'use strict';
  const HOUR = 36e5, DAY = 24 * HOUR, LIMIT = 48;
  const unit = n => Math.max(0, Math.min(1, n));
  const pct = n => Math.round(unit(n) * 100);
  const valid = n => Number.isFinite(n) && n >= 0 && n <= 1;
  const time = n => Number.isSafeInteger(n) && n > 0 && n < 864e13;
  const actions = new Set(['sleep','rest','eat','work','study','create','walk','watch_show','go_out','browse','reflect','chores']);
  const reasons = new Set(['instruction','schedule','energy','fatigue','need','weather','mood','goal','interest','event']);
  const needs = ['好奇','生產','放鬆','社交','創作','學習','反思','娛樂'];
  // Weights use the same 0–100 need scale as the existing life simulation.
  const moods = {
    '雀躍': { create:7, go_out:7, walk:4 },
    '安心': { create:5, study:5, chores:3 },
    '煩躁': { walk:7, rest:6, go_out:-5, reflect:2 },
    '低落': { rest:6, watch_show:5, walk:3, go_out:-3 },
    '鬆弛': { watch_show:5, create:4, reflect:4 },
    '緊繃': { walk:6, rest:7, chores:3, go_out:-4 },
    '倦': { rest:10, watch_show:4, study:-4, go_out:-7, create:-4 },
    '平靜': {}
  };
  const interests = [
    ['study', /閱讀|小說|讀書|看書|科學|歷史|外語|學習|程式|天文/],
    ['create', /創作|繪畫|畫畫|插畫|手作|作曲|寫作|攝影|吉他|鋼琴|剪輯/],
    ['walk', /散步|慢跑|健走|登山|運動|單車/],
    ['watch_show', /電影|影集|追劇|動畫/],
    ['go_out', /旅行|逛街|探店|展覽|交友/],
    ['chores', /烘焙|料理|收納|園藝/]
  ];
  function interestsOf(likes) {
    const found = new Set();
    if (Array.isArray(likes)) for (const value of likes.slice(0,24)) {
      if (typeof value !== 'string') continue;
      for (const [action,re] of interests) if (re.test(value.slice(0,60))) found.add(action);
    }
    return found;
  }
  // Samples in char_state are nominally 30 min apart. A time gap means
  // "unknown", never a reason to apply today's emotions to yesterday.
  function samplesOf(state, now) {
    if (!state || !time(now) || !time(state.settledAt) || state.settledAt > now) return [];
    const data = new Map();
    function add(at, v, a) {
      if (time(at) && at >= now - DAY && at <= state.settledAt && valid(v) && valid(a))
        data.set(at, { at, v, a });
    }
    if (Array.isArray(state.samples)) for (const s of state.samples.slice(-LIMIT)) if (s) add(s.at, s.v, s.a);
    add(state.settledAt, state.valence, state.arousal);
    return Array.from(data.values()).sort((a,b) => a.at - b.at).slice(-LIMIT);
  }
  // A bounded ledger of completed steps in the role's calendar. Save only
  // minutes per action and sums of *observed* mood samples. Never copy
  // schedules, names, event IDs, footprint prose or chat into the ledger.
  function dayStamp(day) {
    if (typeof day !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(day)) return NaN;
    const ms=Date.parse(day+'T00:00:00Z');
    return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10)===day ? ms : NaN;
  }
  function days(input, until, today) {
    const end=dayStamp(today), rows=new Map();
    if (!Array.isArray(input) || !time(until) || !Number.isFinite(end)) return [];
    for (const item of input.slice(-14)) {
      const stamp=dayStamp(item?.day);
      if (!Number.isFinite(stamp) || stamp>end || end-stamp>=7*DAY ||
          !time(item.through) || item.through>until || item.through<=until-8*DAY ||
          !item.minutes || typeof item.minutes!=='object' || Array.isArray(item.minutes)) continue;
      const minutes={};
      let total=0;
      for (const action of actions) {
        const n=item.minutes[action];
        if (Number.isSafeInteger(n) && n>0) { minutes[action]=n; total+=n; }
      }
      // Allow 25-hour DST days. A changed timezone cannot create unbounded days.
      if (!total || total>26*60) continue;
      const row={day:item.day,through:item.through,minutes};
      const {n,v,a}=item;
      if (Number.isSafeInteger(n) && n>0 && n<=total && Number.isSafeInteger(v) && v>=0 && v<=100*n &&
          Number.isSafeInteger(a) && a>=0 && a<=100*n) Object.assign(row,{n,v,a});
      if ((rows.get(row.day)?.through||0)<row.through) rows.set(row.day,row);
    }
    return [...rows.values()].sort((x,y)=>x.day.localeCompare(y.day));
  }
  function recordDays({previous,steps,stepMin,state,now,until,today,since}) {
    const list=days(previous,until,today);
    if (!Number.isSafeInteger(stepMin) || stepMin<1 || stepMin>60 || !Array.isArray(steps)) return list;
    const rows=new Map(list.map(r=>[r.day,r]));
    let through=Math.max(0,...list.map(r=>r.through));
    const samples=samplesOf(state,now).filter(s=>!time(since) || s.at>=since);
    const stride=stepMin*60000, end=dayStamp(today);
    let cursor=-1;
    for (const s of steps.slice(-LIMIT)) {
      if (!s || !time(s.at) || s.at<through || s.at+stride>until ||
          (time(since) && s.at<since) || !actions.has(s.action)) continue;
      const stamp=dayStamp(s.day);
      if (!Number.isFinite(stamp) || stamp>end || end-stamp>=7*DAY) continue;
      const row=rows.get(s.day) || {day:s.day,minutes:{}};
      if (Object.values(row.minutes).reduce((total,n)=>total+n,0)+stepMin>26*60) continue;
      row.minutes[s.action]=(row.minutes[s.action]||0)+stepMin;
      row.through=through=s.at+stride;
      while (cursor+1<samples.length && samples[cursor+1].at<=s.at) cursor++;
      const mood=samples[cursor];
      if (mood && s.at-mood.at<stride) {
        row.n=(row.n||0)+1;
        row.v=(row.v||0)+pct(mood.v);
        row.a=(row.a||0)+pct(mood.a);
      }
      rows.set(row.day,row);
    }
    return days([...rows.values()],until,today);
  }
  // Every observed day carries equal weight. Don't apply the current day's
  // partial result to earlier decisions when catching up after an absence.
  function temperament(rows, ms) {
    const obs=rows.filter(d=>d.n && d.through<=ms && ms-d.through<7*DAY);
    if (obs.length<2) return null;
    const avg=k=>obs.reduce((acc,d)=>acc+d[k]/d.n,0)/obs.length/100;
    return {v:avg('v'),a:avg('a'),days:obs.length};
  }
  function rhythm({ state, now, label, likes, goals, goalOf, weather, life }) {
    const since=life?.moodSince;
    const series=samplesOf(state,now).filter(s=>!time(since) || s.at>=since);
    const week=days(life?.week,life?.steppedAt,life?.day);
    const hobbies = interestsOf(likes);
    const plans = Array.isArray(goals) ? goals.slice(0,3).filter(g =>
      g && time(g.createdAt) && time(g.deadline) && g.deadline >= g.createdAt &&
      Number.isFinite(g.total) && g.total > 0 && Number.isFinite(g.progress) && g.progress < g.total) : [];
    let cursor = -1;
    return function at(ms) {
      if (!time(ms) || ms > now || ms < now - DAY) return;
      // Also works when the caller asks for times out of sequence.
      while (cursor >= 0 && series[cursor].at > ms) cursor--;
      while (cursor+1 < series.length && series[cursor+1].at <= ms) cursor++;
      const s = series[cursor];
      const mood = s && ms-s.at < 2*HOUR ? label(s.v,s.a) : '';
      const trend=temperament(week,ms);
      const usual=trend ? label(trend.v,trend.a) : '';
      const goals = new Set(plans.filter(p => p.createdAt <= ms && ms < p.deadline).map(p => p.type));
      // The virtual weather record describes the current world, not past days.
      const sky = now - ms < HOUR ? weather : '';
      const severe = sky === 'storm' || sky === 'typhoon' || sky === 'grayfog';
      const rain = sky === 'rain' || sky === 'fog';
      return { severe, rain, bias(action, outdoor) {
        // Up to three points on the same 100-point scale. Current mood,
        // explicit plans, fatigue and sleep always retain their priority.
        const habit=Object.hasOwn(moods,usual) ? Math.round((moods[usual][action]||0)*.3) : 0;
        const m=(Object.hasOwn(moods,mood) ? moods[mood][action] || 0 : 0) + habit;
        const h = hobbies.has(action) ? 5 : 0;
        const g = goals.has(goalOf?.[action]) && goalOf?.[action] ? 5 : 0;
        const w = outdoor && rain ? -10 : 0;
        const total = Math.max(-12, Math.min(12, m+h+g+w));
        const reason = m > 0 && m >= h && m >= g ? 'mood' : g ? 'goal' : h ? 'interest' : 'need';
        return { total, reason };
      } };
    };
  }
  // Called only on free time after sleep, busy, instructions, basic needs
  // and explicit schedules. A tie preserves the existing deterministic order.
  function decide(candidates, context) {
    let pick, original;
    for (const c of candidates) {
      if (!original || c.score > original.score) original = c;
      if (c.outdoor && context.severe) continue;
      const bias = context.bias(c.action, c.outdoor);
      const score = c.score + bias.total;
      if (!pick || score > pick.score) pick = { action:c.action, score, reason:bias.reason };
    }
    if (!pick) return { action:'rest', reason:original ? 'weather' : 'need' };
    const reason = original.action === pick.action ? 'need' :
      context.severe && original.outdoor ? 'weather' :
      context.bias(original.action, original.outdoor).total < 0 && original.outdoor && context.rain ? 'weather' :
      pick.reason === 'need' ? 'mood' : pick.reason;
    return { action:pick.action, reason };
  }
  function trail(input, until) {
    if (!Array.isArray(input) || !time(until)) return [];
    const rows = new Map();
    for (const v of input.slice(-LIMIT*2)) if (v && time(v.at) && v.at >= until-DAY && v.at < until &&
      actions.has(v.action) && reasons.has(v.reason) && Number.isFinite(v.energy)) {
      const step={at:v.at,action:v.action,reason:v.reason,energy:Math.round(Math.max(0,Math.min(100,v.energy)))};
      if(daySlot(v.at,v.offset,v.span) && v.at+v.span*60000<=until)Object.assign(step,{offset:v.offset,span:v.span});
      rows.set(v.at,step);
    }
    return Array.from(rows.values()).sort((a,b) => a.at-b.at).slice(-LIMIT);
  }
  // Keep the offset which was actually observed at each step. A later
  // timezone change must never move an earlier step into another day.
  // Old rows have no offset. They still count in the existing weekly
  // totals but cannot be assigned a wall time retroactively.
  function daySlot(at,offset,span) {
    if (!time(at)||!Number.isSafeInteger(offset)||offset< -720||offset>840||
        !Number.isSafeInteger(span)||span<1||span>60||!time(at+span*60000))return null;
    const epoch=at+offset*60000;
    if(!time(epoch))return null;
    const wall=new Date(epoch).toISOString();
    return {day:wall.slice(0,10),clock:wall.slice(11,16)};
  }
  function dayTotals({life,day,today,now,born,showMood=false}={}) {
    const on=dayStamp(day), current=dayStamp(today);
    if (!time(now)||!time(born)||born>now || !time(life?.steppedAt) || life.steppedAt>now ||
        !Number.isFinite(on)||!Number.isFinite(current)||current<on||current-on>=7*DAY)return null;
    const d=days(life.week,life.steppedAt,life.day).find(row=>row.day===day);
    if (!d||d.through>now||d.through<=born||now-d.through>=7*DAY)return null;
    const totals=Object.entries(d.minutes).map(([action,minutes])=>({action,minutes})).sort((a,b)=>b.minutes-a.minutes);
    const minutes=totals.reduce((n,item)=>n+item.minutes,0);
    const result={day,through:d.through,minutes,totals,blocks:[]};
    if(showMood && d.n && (!time(life.moodSince)||life.moodSince<=d.through)){
      result.average=Math.round(d.v/d.n);
      result.samples=d.n;
    }
    return {result,ledger:d};
  }
  // Compare recorded minutes only. A missing day never becomes a row
  // of zeroes. The comparison does not need a trace or the role's prose.
  function dayPair(options={}) {
    const {day,compare}=options;
    if(day===compare)return null;
    const a=dayTotals(options),b=dayTotals({...options,day:compare});
    if(!a||!b)return null;
    const changes=[];
    for(const action of actions){
      const base=a.ledger.minutes[action]||0,other=b.ledger.minutes[action]||0;
      if(base||other)changes.push({action,base,other,delta:other-base});
    }
    changes.sort((x,y)=>Math.abs(y.delta)-Math.abs(x.delta)||y.base+y.other-x.base-x.other);
    const summary=({day,minutes,average,samples})=>({
      day,minutes,...(Number.isInteger(average)?{average,samples}:{})
    });
    return {
      through:[a.result.through,b.result.through],
      base:summary(a.result),other:summary(b.result),changes
    };
  }
  function dayReview(options={}) {
    const data=dayTotals(options);
    if(!data)return null;
    const {result,ledger:d}=data;
    const {life,day,now,born,showMood=false}=options;
    // Never infer activities from the schedule or extrapolate missing
    // time. Coalesce adjacent steps with matching origin and offset only.
    let end=0;
    const used=new Map();
    for(const step of trail(life.trail,life.steppedAt)){
      const {at,action,energy,span,offset}=step;
      if(at<born||at<now-DAY||at<end||at+span*60000>d.through)continue;
      const slot=daySlot(at,offset,span);
      if(!slot||slot.day!==day)continue;
      const total=(used.get(action)||0)+span;
      if(!d.minutes[action]||total>d.minutes[action])continue;
      used.set(action,total);
      // Do not relabel a private decision as a need. Hide both groups
      // together so a missing label does not identify a mood-based step.
      const mask=!showMood||at<life.moodSince;
      const reason=mask && (step.reason==='mood'||step.reason==='need') ? null : step.reason;
      const last=result.blocks.at(-1);
      if(last && end===at && last.action===action && last.reason===reason && last.offset===offset){
        last.minutes+=span;
        last.energy=energy;
      }else{
        result.blocks.push({clock:slot.clock,offset,minutes:span,action,reason,energy});
      }
      end=at+span*60000;
    }
    return result;
  }
  // A local description of the simulated decision, never a private thought,
  // a chat quote, or a new memory. It is also safe to omit when time is stale.
  function intention(action, reason) {
    if (action==='sleep') return null;
    if (reason==='weather') return '天氣有變，先在室內找點事做。';
    if (reason==='energy' || reason==='fatigue') return '想先歇一下，等精神好些再繼續。';
    const text = {
      rest:'想留一點空白時間，讓思緒慢下來。', eat:'現在想好好吃一頓飯。',
      study:'想把剛才讀到的東西弄懂，再往下看。', work:'想先把手上的事情做完。',
      create:'有個想法，想趁現在把它記下來。', walk:'想慢慢走一段路，看看沿途的風景。',
      watch_show:'想找一段喜歡的故事，輕鬆看一會兒。', go_out:'想出門轉轉，看看今天有什麼新鮮事。',
      browse:'想找點有意思的新東西。', reflect:'想安靜一會兒，理一理剛才的思緒。',
      chores:'想把身邊的東西收拾一下。'
    };
    return text[action] || null;
  }
  // Simulated gauges. No inferences about the user's behaviour or health.
  function snapshot({ life, mood, now, dims, base, names, status, showMood }, view) {
    const out = { version:1, status, asOf:null, activity:null, intention:null, metrics:null, state:null, curve:[], history:[] };
    if (status !== 'running' || !life || !time(life.steppedAt) || !time(now) ||
        life.steppedAt > now || life.resumedAt === life.steppedAt || now-life.steppedAt >= 2*HOUR || !actions.has(life.doing) ||
        !Number.isFinite(life.energy) || !valid(life.fatigue) ||
        !needs.every(key => Number.isFinite(life.needs?.[key]))) {
      if (status === 'running') out.status = 'pending';
      return out;
    }
    const name = key => names[key]?.label || key;
    out.asOf = life.steppedAt;
    out.activity = { action:life.doing, label:name(life.doing) };
    // Optional read-side policy. Do not feed edits to the profile back
    // into the scheduler, change decisions or rewrite the stored trail.
    const hidden = view?.hidden;
    const rows = trail(life.trail,life.steppedAt).filter(r=>r.at>=now-DAY);
    out.history = rows.filter(row=>!hidden?.at(row.at))
      .map(x => ({ at:x.at,action:x.action,energy:x.energy,reason:!showMood && x.reason==='mood' ? 'need' : x.reason, label:name(x.action) }));
    const last=out.history.at(-1);
    if (rows.length!==out.history.length) out.filtered=true;
    if (hidden && rows.length && rows.at(-1).at!==last?.at) out.activity=null;
    if (out.activity && last && last.action===life.doing && life.steppedAt-last.at<=HOUR)
      out.intention=intention(last.action,last.reason);
    const recentDays=days(life.week,life.steppedAt,life.day).filter(d=>now-d.through<7*DAY);
    const week=recentDays.filter(d=>(!view?.days || view.days.has(d.day)) && !hidden?.day(d.day));
    if(hidden && recentDays.length!==week.length)out.filtered=true;
    out.days=week.map(d=>({
      day:d.day, activities:Object.entries(d.minutes).map(([key,minutes])=>({key,label:name(key),minutes}))
        .sort((a,b)=>b.minutes-a.minutes),
      ...(showMood && d.n ? {mood:Math.round(d.v/d.n),samples:d.n} : {})
    }));
    const energy = unit(life.energy/100);
    out.metrics = { energy:pct(energy) };
    if (!showMood || !mood || !valid(mood.valence) || !valid(mood.arousal) ||
        !time(mood.settledAt) || mood.settledAt>now || now-mood.settledAt>=2*HOUR) return out;
    const v=mood.valence, a=mood.arousal, fatigue=life.fatigue;
    const sociability=unit((dims?.soc ?? 50)/100), order=unit((dims?.ord ?? 50)/100);
    const met=1-needs.reduce((sum,key)=>sum+unit(life.needs[key]/100),0)/needs.length;
    const alert=1-Math.min(1,Math.abs(a-.48)*2);
    out.metrics={
      mood:pct(v), energy:pct(energy), focus:pct(.4*energy+.3*alert+.2*(1-fatigue)+.1*order),
      social:pct(.35*sociability+.25*unit(life.needs['社交']/100)+.2*energy+.2*v),
      satisfaction:pct(.5*met+.35*v+.15*energy),
      stress:pct(.4*fatigue+.35*(1-v)+.25*a*(1-v))
    };
    const samples=samplesOf(mood,now).filter(s=>!time(life.moodSince) || s.at>=life.moodSince);
    const series=samples.filter(s=>!hidden?.at(s.at));
    if(series.length!==samples.length)out.filtered=true;
    const recent=series.filter(s=>s.at>=now-6*HOUR);
    out.state={
      label:Object.hasOwn(moods,mood.label) ? mood.label : null,
      now:pct(v), recent:recent.length>1 ? pct(recent.reduce((sum,s)=>sum+s.v,0)/recent.length) : null,
      baseline:valid(base?.v) ? pct(base.v) : null
    };
    const trend=temperament(week,now);
    if (trend) out.state.trend={mood:pct(trend.v),days:trend.days};
    out.curve=series.map(s=>({at:s.at,mood:pct(s.v)}));
    return out;
  }
  // A reading belongs to a simulated activity only when a single
  // recorded [start, end) interval actually covers that instant. Samples
  // at the frontier, overlaps and old steps without offsets stay unlabelled.
  function visibleSnapshot(input, view) {
    const out=snapshot(input,view);
    if(!out.curve.length)return out;
    const {life,now}=input;
    const steps=trail(life.trail,life.steppedAt).filter(x=>x.at>=now-DAY && x.span);
    const visible=new Set(out.history.map(x=>x.at));
    out.curveThrough=now;
    for(const sample of out.curve){
      const matches=steps.filter(x=>x.at<=sample.at && sample.at<x.at+x.span*60000);
      if(matches.length!==1)continue;
      const step=matches[0];
      if(!visible.has(step.at))continue;
      const stamp=daySlot(sample.at,step.offset,1);
      if(!stamp||view?.hidden?.day(stamp.day))continue;
      sample.role={...stamp,offset:step.offset};
    }
    return out;
  }
  // A day is a civil date on the character's clock. Sunday is zero,
  // matching Date#getDay. Never convert a date through the viewer's timezone.
  const weekKinds = Object.freeze({study:'上課日', work:'工作日', rest:'休息日'});
  function weekDay(date) {
    if (typeof date!=='string' || !/^\d{4}-\d\d-\d\d$/.test(date)) return -1;
    const day=new Date(date+'T00:00:00Z');
    return Number.isFinite(day.getTime()) && day.toISOString().slice(0,10)===date ? day.getUTCDay() : -1;
  }
  function addDays(date,n) {
    if (weekDay(date)<0 || !Number.isInteger(n) || Math.abs(n)>366) return null;
    const d=new Date(date+'T00:00:00Z');
    d.setUTCDate(d.getUTCDate()+n);
    const result=d.toISOString().slice(0,10);
    return weekDay(result)<0 ? null : result;
  }
  function weekRule(input) {
    if (!input || typeof input!=='object' || Array.isArray(input) ||
        typeof input.kind!=='string' || !Object.hasOwn(weekKinds,input.kind)) return;
    const fields=input.kind==='rest' ? ['wake','lunch','sleep'] : ['wake','work','lunch','off','sleep'];
    if (Object.keys(input).length!==fields.length+1 || !Object.hasOwn(input,'kind')) return;
    const rule={kind:input.kind};
    let last=-1;
    for (const field of fields) {
      const text=input[field];
      if (!Object.hasOwn(input,field) || typeof text!=='string' || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(text)) return;
      const t=field==='sleep' && text==='00:00' ? 1440 : Number(text.slice(0,2))*60+Number(text.slice(3));
      if (t<=last || (field==='sleep' && text===rule.wake)) return;
      last=t;
      rule[field]=text;
    }
    return rule;
  }
  function weekSlots(input) {
    if (!Array.isArray(input) || input.length!==7) return;
    const plan=[];
    for (const value of input) {
      const rule=value===null ? null : weekRule(value);
      if (rule===undefined) return;
      plan.push(rule);
    }
    return plan;
  }
  // These are the user's explicit anchors. No inferred place, emotion,
  // hidden thought or implied attendance. Free time stays free to simulate.
  function weekRows(value,source) {
    const rule=weekRule(value);
    if (!rule) return [];
    const {kind,wake,work,lunch,off,sleep}=rule, study=kind==='study', rest=kind==='rest';
    const rows=[];
    const minutes=s=>Number(s.slice(0,2))*60+Number(s.slice(3));
    const stamp=m=>String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0');
    const add=(time,activity,busy=false)=>rows.push({time,activity,busy});
    add(wake,'起床、早餐');
    if (rest) {
      if (minutes(lunch)-minutes(wake)>=90) add(stamp(minutes(wake)+60),'自由活動');
    } else add(work,study?'上課':'開始工作',true);
    add(lunch,'午休、吃午餐');
    const after=(rest ? minutes(sleep)||1440 : minutes(off))-minutes(lunch);
    if (after>1) add(stamp(minutes(lunch)+Math.min(60,Math.floor(after/2))),
      rest?'自由活動':study?'下午上課':'下午工作',!rest);
    if (!rest) add(off,study?'放學、自由活動':'收工、自由活動');
    add(sleep,'睡覺');
    rows.sort((a,b)=>minutes(a.time)-minutes(b.time));
    rows[0].source=source==='once'?'once':'weekly';
    rows[0].weekKind=kind;
    return rows;
  }
  // Compare exactly the minutes touched by this edit. Input windows are
  // half-open instants. Wall time is projected by the host so a DST fold is
  // visited twice and an hour skipped by the clock is never manufactured.
  function weekEffects(items, project, forDay) {
    const result=[], days=new Map(), minute=60000;
    const parts=stamp=>new Date(stamp).toISOString().slice(0,16).split('T');
    const load=day=>{
      if (!days.has(day)) days.set(day,forDay(day));
      return days.get(day);
    };
    for (const {source,start,end} of items) {
      if (!['club','world'].includes(source) || !Number.isSafeInteger(start) ||
          !Number.isSafeInteger(end) || end<=start || end-start>180*minute) throw Error('Invalid window');
      const lo=Math.floor(start/minute)*minute, hi=Math.ceil(end/minute)*minute;
      const first=project(lo), stop=project(Math.floor(end/minute)*minute);
      // Most windows need only two timezone conversions. On offset changes
      // project each real minute rather than assuming the local clock is linear.
      const linear=stop-first===Math.floor(end/minute)*minute-lo;
      const kept=new Set();
      let changed=false, unknown=false, was=false, added=null, busy=null;
      let date, previousDay, details;
      for(let t=lo;t<hi;t+=minute) {
        const stamp=linear?first+(t-lo):project(t), day=Math.floor(stamp/86400000);
        if(day!==previousDay){
          previousDay=day;
          date=parts(stamp)[0];
          details=load(date);
        }
        if(!details)continue;
        if(details.kept){kept.add(details.kept);continue;}
        changed=true;
        const m=(stamp-day*86400000)/minute;
        if(!details.before || !details.after || !Number.isInteger(m)){unknown=true;continue;}
        if(!details.before[m])was=true;
        if(!details.after[m]){
          if(busy===null)busy=stamp;
          if(details.before[m] && added===null)added=stamp;
        }
      }
      if(!changed && !kept.size)continue;
      const status=!changed?'kept':unknown?'unknown':added!==null?'new':busy!==null?'busy':was?'cleared':'free';
      const [day,time]=parts(first), [until,endTime]=parts(stop);
      const row={source,day,time,until,endTime,status,kept:[...kept],clockChange:!linear};
      if(status==='new' || status==='busy') [row.overlapDay,row.overlap]=parts(added??busy);
      result.push(row);
    }
    return result;
  }
  const week=Object.freeze({kinds:weekKinds,day:weekDay,addDays,rule:weekRule,slots:weekSlots,rows:weekRows,effects:weekEffects});
  const api = Object.freeze({ visibleSnapshot, week, rhythm, decide, trail, snapshot, samplesOf, days, recordDays, dayReview, dayPair });
  if (typeof module === 'object' && module.exports) module.exports=api;
  else host.YWLivingSoul=api;
})(globalThis);
