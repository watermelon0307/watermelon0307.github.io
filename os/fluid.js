// One policy per OS window. Keep measurements in memory, never collect text,
// request URLs, account identifiers, SQL or provider names.
(() => {
  'use strict';
  if (window.WarmthFluid) return;
  const key = 'warmth.fluid.v1';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const presets = Object.freeze({
    eco:      { motion:false, glass:false, preload:false, hz:60 },
    balanced: { motion:true,  glass:true,  preload:true,  hz:0 },
    fast:     { motion:true,  glass:false, preload:true,  hz:0 },
    ultra:    { motion:true,  glass:true,  preload:true,  hz:0 }
  });
  function clean(input) {
    const mode = Object.hasOwn(presets, input?.mode) ? input.mode : 'balanced';
    const out = {mode, ...presets[mode]};
    for (const k of ['motion','glass','preload']) if (typeof input?.[k] === 'boolean') out[k] = input[k];
    if ([0,60,90,120].includes(input?.hz)) out.hz = input.hz;
    return Object.freeze(out);
  }
  function read() {
    try { return clean(JSON.parse(localStorage.getItem(key))); }
    catch { return clean(); }
  }
  let config = read(), battery, policy, slow = false, slowSamples = 0, softwareOnly=false;
  function software(value) {
    if (softwareOnly===!!value) return;
    softwareOnly=!!value;
    apply();
  }
  let reducedApplied;
  function apply() {
    reducedApplied = reduced.matches;
    const low = !!window.YWPreferences?.low();
    const critical = battery && !battery.charging && battery.level <= .15;
    const limited = low || critical || config.mode === 'eco';
    const adaptive = config.mode === 'balanced' &&
      (softwareOnly || slow || navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2);
    const dataSaver = navigator.connection?.saveData || /(^|-)2g$/.test(navigator.connection?.effectiveType || '');
    policy = Object.freeze({
      motion:config.motion && !low && !reduced.matches,
      glass:config.glass && !limited && !adaptive,
      preload:config.preload && !limited && !dataSaver && !adaptive,
      hz:limited || adaptive ? 60 : config.hz,
      light:!!(limited || adaptive || config.mode === 'fast'),
      speed:config.mode === 'fast' ? .62 : 1,
      adaptive:!!adaptive, software:softwareOnly,
      lowQuality:!!(limited || adaptive),
      limited:!!(low || critical || adaptive || dataSaver || reduced.matches)
    });
    const html = document.documentElement;
    html.toggleAttribute('data-fluid-still',!policy.motion);
    html.toggleAttribute('data-fluid-clear',!policy.glass);
    // Retain the geometry of one frequent window only. Power saving and
    // unknown or low-memory devices keep the regular display:none policy.
    html.toggleAttribute('data-fluid-keep-chat',!limited && navigator.deviceMemory >= 4);
    window.dispatchEvent(new CustomEvent('warmth:fluid'));
  }
  function save(next) {
    const value = clean(next);
    try {
      const raw = JSON.stringify(value);
      localStorage.setItem(key,raw);
      if (localStorage.getItem(key) !== raw) return false;
    } catch { return false; }
    config = value;
    apply();
    return true;
  }
  // Time-bound frame probes. No permanent rAF loop or per-frame storage reads.
  const samples = new Map();
  let merged=0, reads=0;
  function countRead(joined) { reads++; if (joined) merged++; }
  function note(metric,ms) {
    if (!Number.isFinite(ms) || ms < 0 || !/^(frame|longtask|ttft|api|db|inbox|roles|catalog|catalog-links|memories|social|queue|job|search-index|chat-render|stream|navigation|warm|save|input|send-visible)$/.test(metric)) return;
    // The monitoring centre keeps the long-term distribution (os/monitor-core.js).
    const monitor = window.WarmthMonitor;
    if (monitor) {
      monitor.observe(metric,ms);
      if (metric === 'search-index') monitor.trace('search.index',ms);
    }
    let data = samples.get(metric);
    if (!data) samples.set(metric, data = []);
    data.push(ms);
    if (data.length > 240) data.shift();
  }
  // Diagnostic summaries are local to this session. Keep neither DOM nodes
  // nor PerformanceEntry objects (they can retain a detached frame).
  const recent=[], interactions=[];
  const modules = new Set([
    'index.app.js','warmth-os.js','yw-idn.js','yw-official.js','yw-chat-sync.js',
    'bridge.js','dc-runtime.js','adapters.js','chat-scroll.js','chat-ops.js','chat-search.js',
    'group.js','group-turns.mjs','world-engine.js','world-studio.js','vecmem.js','memory.js',
    'an-main.js','an-feed.js','an-core.js','fluid.js','fluid-panel.js','tasks.js','settings-hub.js',
    'create.js','create-edit.js','create-more.js','Main.dc.html','Settings.dc.html','Home.dc.html'
  ]);
  const views = new Set([
    'Main','Settings','Home','Create','Group','Memory','Angel','Album','Voice','Notes',
    'WorldBook','Study','Diary','Themes','Notifications','Moments','ThemeStudio','Call','Characters'
  ]);
  function sourceOf(script) {
    if (!script?.sourceURL) return '';
    try {
      const url=new URL(script.sourceURL);
      const file=url.pathname.split('/').pop();
      if (url.origin!==location.origin || !modules.has(file)) return '';
      const offset=script.sourceCharPosition;
      return file+(Number.isSafeInteger(offset)&&offset>=0 ? ' @'+offset : '');
    } catch { return ''; }
  }
  function record(kind,label,ms,extra) {
    if (!Number.isFinite(ms) || ms<50) return;
    const item={kind,label,ms:Math.round(ms),at:Math.round(performance.now())};
    if (extra!==undefined) item.extra=extra;
    recent.push(item);
    if (recent.length>48) recent.shift();
    return item;
  }
  // The matchers substitute complete literal route templates. Never include
  // a captured string, dynamic id, search text, query, or request body.
  const routes=[
    [/^\/api\/conversations$/,'conversations'],
    [/^\/api\/conversations\/[^/]+\/messages$/,'conversations/*/messages'],
    [/^\/api\/conversations\/[^/]+\/read$/,'conversations/*/read'],
    [/^\/api\/conversations\/[^/]+\/send$/,'conversations/*/send'],
    [/^\/api\/conversations\/[^/]+\/history$/,'conversations/*/history'],
    [/^\/api\/conversations\/[^/]+\/search$/,'conversations/*/search'],
    [/^\/api\/conversations\/[^/]+$/,'conversations/*'],
    [/^\/api\/characters$/,'characters'],
    [/^\/api\/characters\/[^/]+\/memories$/,'characters/*/memories'],
    [/^\/api\/characters\/[^/]+$/,'characters/*'],
    [/^\/api\/messages\/[^/]+$/,'messages/*'],
    [/^\/api\/(?:angel|an)\/(?:home|posts|feed)$/,'angel/feed']
  ];
  function localCall(method,path,ms) {
    if (ms<50 || typeof path!=='string' || !['GET','HEAD','POST','PUT','DELETE','PATCH'].includes(method)) return;
    const clean=path.slice(0,512).split('?',1)[0];
    const route=routes.find(([re])=>re.test(clean));
    if (!route) return;
    record('api',method+' /api/'+route[1],ms);
    window.WarmthMonitor?.trace('api.local',ms,{route:method+' /api/'+route[1]});
  }
  const tasks=new Set(['group','embedding','memory','preload','angel','persona']);
  function taskTime(phase,tag,priority,ms) {
    if (!['queue','job'].includes(phase) || !Number.isInteger(priority) || priority<0 || priority>5) return;
    record(phase,'P'+priority+(tasks.has(tag)?' · '+tag:''),ms);
    if (phase === 'job') window.WarmthMonitor?.trace('task.run',ms,{priority,tag:tasks.has(tag)?tag:'other'});
  }
  function observeInput(target) {
    let observer;
    try {
      if (!target.PerformanceObserver?.supportedEntryTypes?.includes('event')) return;
      const view=target===window ? 'OS' : target.frameElement?.dataset?.page ||
        target.location.pathname.split('/').pop().split('.')[0];
      const name=views.has(view)||view==='OS' ? view : 'App';
      // Interaction ids are local to the document. Share only plain numbers.
      const seen = new Map();
      observer=new target.PerformanceObserver(list=>{
        if (document.hidden || target.document.hidden) return;
        for (const e of list.getEntries()) {
          if (!e.interactionId || !Number.isFinite(e.duration) || e.duration<40) continue;
          let row=seen.get(e.interactionId);
          if (!row) {
            row={value:e.duration};
            seen.set(e.interactionId,row);
            if (seen.size>32) seen.delete(seen.keys().next().value);
            interactions.push(row);
            if (interactions.length>240) interactions.shift();
          } else if (e.duration<=row.value) continue;
          else row.value=e.duration;
          const type=/^(click|pointerdown|pointerup|keydown|keyup|input)$/.test(e.name) ? e.name : 'event';
          // Only the slowest event of one interaction contributes to both
          // the distribution and the trace (often pointerdown, not click).
          if (row.trace) {
            row.trace.ms=Math.round(e.duration);
            row.trace.label=name+' · '+type;
          } else row.trace=record('interaction',name+' · '+type,e.duration);
        }
      });
      observer.observe({type:'event',durationThreshold:40});
      return ()=>{ observer.disconnect(); seen.clear(); };
    } catch { observer?.disconnect(); }
  }
  function observeFrames() {
    try {
      if (!PerformanceObserver.supportedEntryTypes.includes('long-animation-frame')) return;
      const observer=new PerformanceObserver(list=>{
        if (document.hidden) return;
        for (const frame of list.getEntries()) {
          let longest;
          for (const s of frame.scripts || []) {
            if (Number.isFinite(s.duration) && (!longest || s.duration>longest.duration)) longest=s;
          }
          const file=sourceOf(longest);
          const duration=file ? Math.round(longest.duration) : undefined;
          record('slow-frame',file,frame.duration,duration);
        }
      });
      observer.observe({type:'long-animation-frame'});
      return ()=>observer.disconnect();
    } catch {}
  }
  let disposers=[];
  function startDiagnostics() {
    if (disposers.length) return;
    disposers=[observeInput(window),observeFrames()];
    try {
      if (!PerformanceObserver.supportedEntryTypes.includes('longtask')) return;
      const observer=new PerformanceObserver(list=>{
        for (const e of list.getEntries()) note('longtask',e.duration);
      });
      observer.observe({type:'longtask',buffered:!resumed});
      disposers.push(()=>observer.disconnect());
    } catch {}
  }
  let resumed=false;
  function stopDiagnostics() {
    for (const stop of disposers) stop?.();
    disposers=[];
    resumed=true;
  }

  function snapshot() {
    const out = {reads, merged, tasks:window.WarmthTasks?.snapshot()};
    const values=new Map(samples);
    if (interactions.length) values.set('interaction',interactions.map(row=>row.value));
    out.recent=recent.map(row=>({...row})).reverse();
    for (const [k,v] of values) {
      const a = v.slice().sort((x,y)=>x-y);
      const p = n => +a[Math.ceil(a.length*n)-1].toFixed(1);
      out[k] = {n:a.length,p50:p(.5),p95:p(.95),p99:p(.99),max:p(1)};
      if (k === 'send-visible') out[k].over100 = a.filter(x=>x>100).length;
      if (k === 'frame') {
        out.fps = Math.round(a.length * 1000 / a.reduce((s,x)=>s+x,0));
        out.over50 = a.filter(x=>x>50).length;
      }
    }
    if (performance.memory?.usedJSHeapSize) out.heapMiB = Math.round(performance.memory.usedJSHeapSize/1048576);
    return out;
  }
  let raf = 0, start = 0, prev = 0, last = -Infinity, count = 0, missed = 0;
  function stop() {
    if (raf) cancelAnimationFrame(raf);
    raf = start = prev = count = missed = 0;
  }
  function frame(now) {
    if (document.hidden) return stop();
    if (!start) start = now;
    if (prev && now > prev) {
      note('frame',now-prev);
      count++;
      if (now-prev>26) missed++;
    }
    prev=now;
    if (now-start < 1800) { raf=requestAnimationFrame(frame); return; }
    const was=slow;
    if (count >= 8) {
      if (missed/count > .25) {
        if (++slowSamples >= 2) slow=true;
      } else {
        slowSamples=0;
        if (missed/count < .08) slow=false;
      }
    }
    stop();
    if (slow!==was && config.mode==='balanced') apply();
  }
  function sample(force=false) {
    // A navigation can arrive in the frame before the media-query change event.
    if (reducedApplied !== reduced.matches) apply();
    if (raf || document.hidden || (!force && performance.now()-last<15000)) return;
    last=performance.now();
    samples.delete('frame');
    raf=requestAnimationFrame(frame);
  }
  window.WarmthFluid=Object.freeze({
    get tasks(){return window.WarmthTasks;},
    get config(){return config;}, get policy(){return policy;},
    preset:mode=>clean({mode}), save, note, read:countRead, sample, snapshot, software,
    localCall, taskTime, observeInput
  });
  apply();
  reduced.addEventListener?.('change',apply);
  navigator.connection?.addEventListener?.('change',apply);
  window.addEventListener('storage',e=>{
    if (!e.key || e.key.endsWith(key) || e.key.endsWith('warmth.lowpower')) { config=read(); apply(); }
  });
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) stop(); });
  window.addEventListener('pagehide',stop);
  try {
    navigator.getBattery?.().then(b=>{
      battery=b;
      b.addEventListener('chargingchange',apply);
      b.addEventListener('levelchange',apply);
      apply();
    }).catch(()=>{});
  } catch {}
  startDiagnostics();
  window.addEventListener('pagehide',stopDiagnostics);
  window.addEventListener('pageshow',startDiagnostics);
})();
