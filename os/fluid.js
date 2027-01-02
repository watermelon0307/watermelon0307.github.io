// One policy per OS window. Only opt-in visit numbers persist. Never collect text,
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
    const out = {mode, ...presets[mode], saveData:input?.saveData===true, lowMemory:input?.lowMemory===true};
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
  // A quiet frame sample can restore ordinary UI effects, but it measures
  // the desktop *without* the heavy scene. Never use it as proof that a
  // 3D wallpaper can be started again in the same document.
  let reducedApplied, pauseAutoWall=false;
  function apply() {
    reducedApplied = reduced.matches;
    const low = !!window.YWPreferences?.low();
    const critical = battery && !battery.charging && battery.level <= .15;
    const limited = low || critical || config.mode === 'eco' || config.lowMemory;
    const adaptive = config.mode === 'balanced' &&
      (softwareOnly || slow || navigator.deviceMemory <= 2 || navigator.hardwareConcurrency <= 2);
    const dataSaver = config.saveData || navigator.connection?.saveData || /(^|-)2g$/.test(navigator.connection?.effectiveType || '');
    policy = Object.freeze({
      dataSaver, lowMemory:config.lowMemory,
      motion:config.motion && !low && !reduced.matches,
      glass:config.glass && !limited && !adaptive,
      preload:config.preload && !limited && !dataSaver && !adaptive,
      hz:limited || adaptive ? 60 : config.hz,
      light:!!(limited || adaptive || config.mode === 'fast'),
      speed:config.mode === 'fast' ? .62 : 1,
      adaptive:!!adaptive, software:softwareOnly,
      pauseAutoWall:pauseAutoWall && config.mode==='balanced',
      lowQuality:!!(limited || adaptive),
      limited:!!(low || critical || adaptive || dataSaver || reduced.matches || config.lowMemory)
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
  let merged=0, reads=0, windowsChecked=0, windowsSkipped=0;
  // Counts only. Never retain the room, cursor, query, result or error.
  let searchFailures=0, searchTimeouts=0;
  let waitingSearches=0, resumedSearches=0;
  function countSearchRecovery(adopted) {
    if (typeof adopted!=='boolean' || ownerLeft) return;
    waitingSearches++;
    if (adopted) resumedSearches++;
  }
  function searchFailure(timeout) {
    if (typeof timeout!=='boolean') return;
    ++searchFailures;
    if (timeout) ++searchTimeouts;
  }
  function countSearchPage(skipped) {
    if (typeof skipped!=='boolean') return;
    ++windowsChecked;
    if (skipped) ++windowsSkipped;
  }
  function countRead(joined) { reads++; if (joined) merged++; }
  function note(metric,ms) {
    if (metric==="search-load" && ownerLeft) return;
    if (!Number.isFinite(ms) || ms < 0 || !/^(frame|longtask|ttft|api|db|inbox|roles|catalog|catalog-links|memories|social|stt|tts|callReply|messageWrite|call-spoken|call-typed|call-first|call-prepare|queue|job|search-load|search-index|search-scan|search-read|search-drawer|search-inbox|chat-render|stream|navigation|warm|app-ready|home-return|home-frame|save|input|send-visible|send-entry|reply-batch|reply-prepare|reply-recall-wait|reply-recall-read|reply-recall-rank|reply-visible|home)$/.test(metric)) return;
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
    [/^\/api\/chat\/previews$/,'chat/previews'],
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
    [/^\/api\/(?:angel|an)\/(?:home|posts|feed)$/,'angel/feed'],
    [/^\/api\/stt$/,'stt'],
    [/^\/api\/tts$/,'tts'],
    [/^\/api\/calls\/[^/]+\/answer$/,'calls/*/answer'],
    [/^\/api\/calls\/[^/]+\/say$/,'calls/*/say']
  ];
  function localCall(method,path,ms) {
    if (ms<50 || typeof path!=='string' || !['GET','HEAD','POST','PUT','DELETE','PATCH'].includes(method)) return;
    const clean=path.slice(0,512).split('?',1)[0];
    const route=routes.find(([re])=>re.test(clean));
    if (route) record('api',method+' /api/'+route[1],ms);
  }
  const tasks=new Set(['group','embedding','memory','preload','angel','persona']);
  function taskTime(phase,tag,priority,ms) {
    if (!['queue','job'].includes(phase) || !Number.isInteger(priority) || priority<0 || priority>5) return;
    record(phase,'P'+priority+(tasks.has(tag)?' · '+tag:''),ms);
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

  // One row per actual local dispatch or model attempt. No response, model
  // name, request, identity or exception survives the call. Assign an opaque
  // number to a cached adapter, never a stable cross-session fingerprint.
  const apiRows=[], modelRows=[], ordinals=new WeakMap();
  const buckets=['inbox','roles','memories','social','stt','tts','callReply','messageWrite','search-read'];
  let nextOrdinal=1;
  function addResult(rows,ms,state) {
    if (!Number.isFinite(ms) || ms<0 || !['ok','failed','cancelled'].includes(state)) return;
    const row={ms,state};
    rows.push(row);
    if (rows.length>240) rows.shift();
    return row;
  }
  function apiResult(group,ms,state) {
    const row=addResult(apiRows,ms,state);
    if (row) row.group=buckets.includes(group)?group:'other';
  }
  function modelCall(ref,ms,first,usage,state) {
    if (!ref || typeof ref!=='object') return;
    const row=addResult(modelRows,ms,state);
    if (!row) return;
    if (!ordinals.has(ref)) ordinals.set(ref,nextOrdinal++);
    row.adapter=ordinals.get(ref);
    if (Number.isFinite(first) && first>=0 && first<=ms) row.first=first;
    // Report measured usage only. Do not estimate from prompts or read any
    // billing ledgers. A failed attempt can also report usage.
    if (Number.isSafeInteger(usage?.input) && usage.input>=0 &&
        Number.isSafeInteger(usage.output) && usage.output>=0) {
      row.input=usage.input;
      row.output=usage.output;
    }
  }
  function times(numbers) {
    if (!numbers.length) return null;
    const a=numbers.sort((a,b)=>a-b);
    const p=q=>+a[Math.ceil(q*a.length)-1].toFixed(1);
    return {n:a.length,mean:+(a.reduce((s,n)=>s+n,0)/a.length).toFixed(1),p50:p(.5),p75:p(.75)};
  }
  function outcome(rows) {
    const ok=rows.filter(r=>r.state==='ok').length;
    const failed=rows.filter(r=>r.state==='failed').length;
    const n=rows.length, cancelled=n-ok-failed;
    return {n,ok,failed,cancelled,success:ok+failed ? +(100*ok/(ok+failed)).toFixed(2) : null,
      latency:times(rows.filter(r=>r.state!=='cancelled').map(r=>r.ms))};
  }
  function summarize(rows,field,describe) {
    const groups=new Map();
    for (const row of rows) {
      if (!groups.has(row[field])) groups.set(row[field],[]);
      groups.get(row[field]).push(row);
    }
    return Array.from(groups,([key,items])=>({[field]:key,...describe(items)}));
  }
  function chatStats(rows) {
    const usage=rows.filter(r=>r.input!=null);
    return {...outcome(rows),
      first:times(rows.filter(r=>r.first!=null).map(r=>r.first)),
      tokens:usage.length ? {n:usage.length,input:usage.reduce((n,r)=>n+r.input,0),
        output:usage.reduce((n,r)=>n+r.output,0)} : null};
  }
  function reportCalls(out) {
    if (apiRows.length) out.requests={...outcome(apiRows),groups:summarize(apiRows,'group',outcome)};
    if (modelRows.length) {
      const adapters=summarize(modelRows,'adapter',chatStats);
      adapters.sort((a,b)=>(a.first?.p50??Infinity)-(b.first?.p50??Infinity)||a.adapter-b.adapter);
      out.models={...chatStats(modelRows),adapters};
    }
  }

  // Only this opt-in and per-visit numbers may persist, scoped by yw-idn
  // and excluded from cloud saves. Never count a half-measured first visit.
  const vitalKey='warmth.local.web-vitals.v1';
  const visitKey=vitalKey+'.visits';
  function consent() {
    try {
      if (ownerLeft) return null;
      if (window.YWIdn?.isCurrent?.()===false) return null;
      const id=localStorage.getItem(vitalKey);
      return /^[0-9a-f]{32}$/.test(id) ? id : null;
    } catch { return null; }
  }
  let ownerLeft=false, revision=0, stopped=false;
  const startupConsent=consent();
  let recorder, loadFailed=false;
  document.addEventListener('yw:owner-leaving',()=>{
    ownerLeft=true;
    resetFrameRun();
    waitingSearches=resumedSearches=0;
    samples.delete("search-load");
    stopVitals();
  },{once:true});
  function stopVitals() {
    stopped=true;
    revision++;
    recorder?.stop();
    recorder=undefined;
  }
  function vitals() {
    const id=consent();
    if (!id || id!==startupConsent || stopped) {
      if (recorder) stopVitals();
      return {enabled:!!id,status:id?'next':'off'};
    }
    try {
      return recorder ? recorder.summary() : {enabled:true,status:loadFailed?'failed':'loading'};
    } catch { return {enabled:true,status:'failed'}; }
  }
  async function setVitals(enabled) {
    try {
      if (ownerLeft || window.YWIdn?.isCurrent?.()===false) return false;
      if (!enabled) {
        stopVitals();
        localStorage.removeItem(vitalKey);
        localStorage.removeItem(visitKey);
        return !localStorage.getItem(vitalKey) && !localStorage.getItem(visitKey);
      }
      // Cache the optional bundle before committing the preference. Refuse
      // partial recordings if the module has not been downloaded offline.
      const request=++revision;
      const {nonce}=await import('./page-vitals.mjs');
      if (ownerLeft || request!==revision || window.YWIdn?.isCurrent?.()===false) return false;
      if (consent()) return true;
      const id=nonce();
      localStorage.removeItem(visitKey);
      localStorage.setItem(vitalKey,id);
      return consent()===id;
    } catch { return false; }
  }
  if (startupConsent) {
    import('./page-vitals.mjs').then(({observeVisits})=>{
      if (!stopped && consent()===startupConsent)
        recorder=observeVisits(startupConsent,visitKey,consent,()=>samples.get('home')?.[0],startup);
    }).catch(()=>{ loadFailed=true; });
    window.addEventListener('pageshow',()=>{if (consent()!==startupConsent) stopVitals();});
  }

  // Contiguous wall-clock phases for this navigation only. Save reading,
  // catalog decoding and engine compilation can overlap. Record the wait
  // remaining after the save, not the full cost of each parallel job.
  function startup(home) {
    try {
      const marks = ['lock','save','engine','app','ready']
        .map(k=>performance.getEntriesByName('warmth:boot:'+k,'mark')[0]?.startTime);
      if (![...marks,home].every(t=>Number.isFinite(t) && t>=0)) return;
      const phases = ['scripts','lock','read','dependencies','initialize','desktop'];
      const points = [0,...marks,home], durations={};
      for (let i=0; i<phases.length; i++) {
        const gap=points[i+1]-points[i];
        if (gap<0) return;
        durations[phases[i]]=+gap.toFixed(1);
      }
      return durations;
    } catch { /* Older WebViews may not implement User Timing. */ }
  }

  // This recording is opt-in and independent of automatic short probes.
  // No-frame sessions only need the loader. Keep no reference to Settings.
  let frameRun,stopRun,runAttempt=0,runRetry=0;
  function currentRun() {
    return frameRun && (frameRun.state==='done'
      ? {...frameRun,budgets:frameRun.budgets.map(b=>({...b}))}
      : {...frameRun});
  }
  function resetFrameRun(interrupted=false) {
    runAttempt++;
    stopRun?.();
    stopRun=null;
    frameRun=interrupted?{state:'interrupted'}:null;
  }
  function beginFrameRun(code,ticket) {
    stopRun=code.recordFrames(summary=>{
      if (ticket!==runAttempt) return;
      stopRun=null;
      frameRun=summary;
    });
    frameRun={state:'running'};
  }
  async function startFrameRun(signal) {
    const stale=()=>ownerLeft || document.hidden || signal?.aborted ||
      window.YWIdn?.isCurrent?.()===false;
    if (stale() || stopRun || frameRun?.state==='loading' ||
        typeof requestAnimationFrame!=='function') return false;
    const ticket=++runAttempt;
    frameRun={state:'loading'};
    let timer;
    try {
      const path='./frame-run.mjs';
      const limit=new Promise(resolve=>{ timer=setTimeout(resolve,8000); });
      const code=await Promise.race([import(runRetry?path+'#retry-'+runRetry:path),limit]);
      if (ticket!==runAttempt || stale()) return false;
      if (!code) throw Error('Frame probe timed out');
      beginFrameRun(code,ticket);
      return true;
    } catch {
      runRetry++;
      return false;
    } finally {
      clearTimeout(timer);
      if (ticket===runAttempt && !stopRun) frameRun=null;
    }
  }
  function snapshot() {
    const out = {reads, merged, tasks:window.WarmthTasks?.snapshot()};
    if (frameRun) out.frameRun=currentRun();
    if (waitingSearches) out.searchRecovery={scans:waitingSearches,adopted:resumedSearches};
    if (searchFailures) out.searchWorker={failures:searchFailures,timeouts:searchTimeouts};
    if (windowsChecked) out.searchPages={checked:windowsChecked,skipped:windowsSkipped};
    reportCalls(out);
    const visit=vitals();
    if (visit.enabled) out.vitals=visit;
    const phases=startup(samples.get('home')?.[0]);
    if (phases) out.startup=phases;
    const delay=window.WarmthOS?.startupStatus?.delayed;
    if (['scripts','styles','lock','save','engine','library','app','recall','account','desktop'].includes(delay))
      out.startupDelay=delay;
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
  let raf=null, start=null, prev=null, last=-Infinity, requested=0;
  let count=0, missed=0, stalls=0, opening=false, homeDue=false;
  function stop() {
    // A frame request can have ID zero, including after a counter wrap.
    if (raf!==null) cancelAnimationFrame(raf);
    raf=start=prev=null;
    requested=count=missed=stalls=0;
    opening=false;
  }
  function frame(now) {
    raf=null;
    if (document.hidden) return suspend();
    if (opening && config.mode!=='balanced') return stop();
    if (start===null) start=now;
    // A visible home can be too slow to reach eight frames at all. The
    // first paint can corroborate another stall, but it is not a frame
    // interval and by itself can never switch the policy.
    if (now-(prev??requested)>=250) stalls++;
    if (prev!==null && now>prev) {
      note('frame',now-prev);
      count++;
      if (now-prev>26) missed++;
    }
    prev=now;
    const sparse=count<8 && stalls>=2 && now-requested>=1800;
    if (!sparse && (now-start<1800 || count<2)) {
      raf=requestAnimationFrame(frame);
      return;
    }
    const was=slow;
    if (sparse) {
      slow=true;
      slowSamples=2;
    } else if (count>=8 && !opening) {
      if (missed/count > .25) {
        if (++slowSamples >= 2) slow=true;
      } else {
        slowSamples=0;
        if (missed/count < .08) slow=false;
      }
    }
    stop();
    if (slow!==was && config.mode==='balanced') {
      if (slow) pauseAutoWall=true;
      apply();
    }
    checkHome();
  }
  function beginSample(force,home) {
    // A navigation can arrive in the frame before the media-query change event.
    if (reducedApplied !== reduced.matches) apply();
    if (raf!==null || document.hidden || typeof requestAnimationFrame!=='function') return;
    const now=performance.now();
    if (!force && now-last<15000) return;
    requested=now;
    opening=home;
    // An opening sample must not consume the first navigation's slot.
    if (!home) last=now;
    samples.delete('frame');
    raf=requestAnimationFrame(frame);
  }
  function sample(force=false) { beginSample(force,false); }
  // A hidden tab or early deep link must not consume the only opening
  // check. Queue just that one probe behind navigation. Discard partial
  // intervals on suspension so offscreen time can never count as jank.
  function suspend() {
    if (stopRun || frameRun?.state==='loading') resetFrameRun(true);
    if (opening) homeDue=true;
    stop();
  }
  function checkHome() {
    if (!homeDue || document.hidden || raf!==null) return;
    homeDue=false;
    if (config.mode==='balanced' && !policy.limited) beginSample(true,true);
  }
  document.addEventListener('wos:home-ready',()=>{
    homeDue=true;
    checkHome();
  },{once:true});
  window.WarmthFluid=Object.freeze({
    get tasks(){return window.WarmthTasks;},
    get checkingHome(){return opening || (homeDue && raf!==null);},
    get config(){return config;}, get policy(){return policy;},
    // Animation presets never opt a user back into downloads or a larger cache.
    preset:mode=>clean({mode, saveData:config.saveData, lowMemory:config.lowMemory}), save, note, read:countRead, countSearchPage, countSearchRecovery, searchFailure, sample, snapshot, software,
    currentRun, startFrameRun, clearFrameRun:()=>resetFrameRun(),
    localCall, taskTime, observeInput, apiResult, modelCall, vitals, setVitals
  });
  apply();
  reduced.addEventListener?.('change',apply);
  navigator.connection?.addEventListener?.('change',apply);
  window.addEventListener('storage',e=>{
    // Another tab can grant, then revoke, while this one downloads the bundle.
    if (!e.key || e.key.endsWith(vitalKey) && (e.newValue==null || startupConsent && consent()!==startupConsent))
      stopVitals();
    if (!e.key || e.key.endsWith(key) || e.key.endsWith('warmth.lowpower')) { config=read(); apply(); }
  });
  document.addEventListener('visibilitychange',()=>{ if (document.hidden) suspend(); else checkHome(); });
  window.addEventListener('pagehide',suspend);
  window.addEventListener('pageshow',checkHome);
  document.addEventListener('wos:home-ready',()=>note('home',performance.now()),{once:true});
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
