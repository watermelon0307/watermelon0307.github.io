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
    if (!Number.isFinite(ms) || ms < 0 || !/^(frame|longtask|ttft|api|db|inbox|roles|memories|social|queue|job|search-index|chat-render|stream|navigation|warm|save|input)$/.test(metric)) return;
    let data = samples.get(metric);
    if (!data) samples.set(metric, data = []);
    data.push(ms);
    if (data.length > 240) data.shift();
  }
  function snapshot() {
    const out = {reads, merged, tasks:window.WarmthTasks?.snapshot()};
    for (const [k,v] of samples) {
      const a = v.slice().sort((x,y)=>x-y);
      const p = n => +a[Math.ceil(a.length*n)-1].toFixed(1);
      out[k] = {n:a.length,p50:p(.5),p95:p(.95),p99:p(.99),max:p(1)};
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
    preset:mode=>clean({mode}), save, note, read:countRead, sample, snapshot, software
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
  try {
    const kinds = PerformanceObserver.supportedEntryTypes;
    if (kinds.includes('longtask')) new PerformanceObserver(list=>{
      for (const e of list.getEntries()) note('longtask',e.duration);
    }).observe({type:'longtask',buffered:true});
  } catch {}
})();
