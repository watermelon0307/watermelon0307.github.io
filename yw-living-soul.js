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
  function rhythm({ state, now, label, likes, goals, goalOf, weather }) {
    const series = samplesOf(state, now);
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
      const goals = new Set(plans.filter(p => p.createdAt <= ms && ms < p.deadline).map(p => p.type));
      // The virtual weather record describes the current world, not past days.
      const sky = now - ms < HOUR ? weather : '';
      const severe = sky === 'storm' || sky === 'typhoon' || sky === 'grayfog';
      const rain = sky === 'rain' || sky === 'fog';
      return { severe, rain, bias(action, outdoor) {
        const m = Object.hasOwn(moods,mood) ? moods[mood][action] || 0 : 0;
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
      rows.set(v.at, { at:v.at, action:v.action, reason:v.reason, energy:Math.round(Math.max(0,Math.min(100,v.energy))) });
    }
    return Array.from(rows.values()).sort((a,b) => a.at-b.at).slice(-LIMIT);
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
  function snapshot({ life, mood, now, dims, base, names, status, showMood }) {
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
    out.history = trail(life.trail,life.steppedAt).filter(r=>r.at>=now-DAY)
      .map(x => ({ ...x, reason:!showMood && x.reason==='mood' ? 'need' : x.reason, label:name(x.action) }));
    const last=out.history.at(-1);
    if (last && last.action===life.doing && life.steppedAt-last.at<=HOUR)
      out.intention=intention(last.action,last.reason);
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
    const series=samplesOf(mood,now);
    const recent=series.filter(s=>s.at>=now-6*HOUR);
    out.state={
      label:Object.hasOwn(moods,mood.label) ? mood.label : null,
      now:pct(v), recent:recent.length>1 ? pct(recent.reduce((sum,s)=>sum+s.v,0)/recent.length) : null,
      baseline:valid(base?.v) ? pct(base.v) : null
    };
    out.curve=series.map(s=>({at:s.at,mood:pct(s.v)}));
    return out;
  }
  const api = Object.freeze({ rhythm, decide, trail, snapshot, samplesOf });
  if (typeof module === 'object' && module.exports) module.exports=api;
  else host.YWLivingSoul=api;
})(globalThis);
