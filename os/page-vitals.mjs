// Local opt-in only. Aggregate field measurements per document/BFCache visit.
// Web Vitals here describe the top-level page. Iframe timings remain separate.
import {createVitals} from '../vendor/web-vitals/web-vitals.js';

export function nonce() {
  const bytes=crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
}

const fields=['home','LCP','INP','CLS'];
const valid=(value)=>Number.isFinite(value) && value>=0 && value<=Number.MAX_SAFE_INTEGER;
const clean=(name,value)=>valid(value) ? +value.toFixed(name==='CLS'?4:1) : null;
const revision=s=>typeof s==='string' && /^v[0-9]{3,9}$/.test(s);

// Classify only the exact same-origin main module. Revalidation, duplicate
// timings, opaque or missing counters cannot prove a cache hit. A worker
// may fetch upstream even when the document sees a zero transfer size.
const paths=['network','cache','worker','unknown'];
const phases=['scripts','lock','read','dependencies','initialize','desktop'];
export function delivery(entries,controlled=false) {
  if (entries?.length!==1) return 'unknown';
  const {workerStart,deliveryType,transferSize,encodedBodySize,responseStatus}=entries[0]||{};
  if (responseStatus && responseStatus!==200) return 'unknown';
  if (workerStart>0 || deliveryType==='cache-storage') return 'worker';
  if (controlled || (deliveryType && deliveryType!=='cache')) return 'unknown';
  if (!valid(encodedBodySize) || !encodedBodySize || !valid(transferSize)) return 'unknown';
  if (transferSize===0) return 'cache';
  return transferSize>=encodedBodySize && transferSize>300?'network':'unknown';
}

function mainDelivery() {
  try {
    const url=new URL('./index.app.js',location.href).href;
    const scripts=Array.from(document.scripts).filter(s=>s.type==='module' && s.src.split('?')[0]===url);
    if (scripts.length===1) return delivery(performance.getEntriesByName(scripts[0].src,'resource'),
      !!navigator.serviceWorker?.controller);
  } catch { /* Restricted performance APIs. */ }
  return 'unknown';
}

// Diagnostic requests only. Look up exact static URLs from this shell so
// user media, remote resources, API calls and frame histories stay outside
// the sample. Only aggregate numbers leave this function. Multiple timings
// for a single URL cannot tell us which response actually ran.
export function entryResources(home,urls,lookup,controlled) {
  if (!valid(home) || !home) return;
  const out={n:0,network:0,cache:0,worker:0,unknown:0,repeat:0,networkBytes:0};
  for (const url of new Set(urls)) {
    const entries=lookup(url).filter(e=>valid(e?.responseEnd) && e.responseEnd>0 && e.responseEnd<=home);
    if (!entries.length) continue;
    const kind=delivery(entries,controlled);
    out.n++;
    out[kind]++;
    out.repeat+=entries.length-1;
    if (kind==='network') out.networkBytes+=entries[0].transferSize;
  }
  return out.n ? out : undefined;
}

function shellResources(home) {
  try {
    const base=new URL('./',location.href).href;
    if (!/^https?:/.test(base)) return;
    const urls=[base+'yw-sqlite.wasm'];
    const nodes=document.querySelectorAll('script[defer][src],script[type="module"][src],link[rel="stylesheet"][href]');
    for (const node of nodes) {
      const name=node.src || node.href;
      if (name?.startsWith(base) && /^(?:(?:os|theme-studio)\/)?[\w.-]+\.(?:m?js|css)(?:\?v=[\w.-]+)?$/.test(name.slice(base.length))) urls.push(name);
    }
    return entryResources(home,urls,name=>performance.getEntriesByName(name,'resource'),
      !!navigator.serviceWorker?.controller);
  } catch { /* A restricted timing API must not disable the existing visit report. */ }
}

function bootData(row,via,parts) {
  if (!valid(row.home)) return;
  row.via=paths.includes(via)?via:'unknown';
  // Each phase and the total are independently rounded to 0.1 ms.
  if (parts?.length===phases.length && Array.isArray(parts) && parts.every(valid) &&
      Math.abs(parts.reduce((sum,n)=>sum+n,0)-row.home)<0.4) row.parts=parts.map(n=>clean('home',n));
}

function percentile(values) {
  const sorted=values.filter(valid).sort((a,b)=>a-b);
  return {n:sorted.length,p75:sorted[Math.ceil(.75*sorted.length)-1]??null};
}

export function collect(rows,current) {
  const versions=[current];
  const other=rows.slice().reverse().find(row=>row.version!==current);
  if (other) versions.push(other.version);
  return versions.map(version=>{
    const samples=rows.filter(row=>row.version===version);
    const stats={version,visits:samples.length};
    for (const metric of fields) stats[metric]=percentile(samples.map(row=>row[metric]));
    if (stats.home.n) {
      const boots=samples.filter(row=>valid(row.home));
      stats.boot={
        via:Object.fromEntries(paths.map(v=>[v,percentile(boots.filter(r=>(r.via||'unknown')===v).map(r=>r.home))])),
        phases:Object.fromEntries(phases.map((name,i)=>[name,percentile(boots.map(r=>r.parts?.[i]))]))
      };
    }
    return stats;
  });
}

function readVisits(key,epoch) {
  // Validate every value when reading, including old or manually edited data.
  const data=localStorage.getItem(key);
  if (!data || data.length>24000) return [];
  let saved;
  try { saved=JSON.parse(data); } catch { return []; }
  if (saved?.epoch!==epoch || !Array.isArray(saved.visits)) return [];
  const result=new Map();
  for (const row of saved.visits.slice(-30)) {
    if (!revision(row?.version) || typeof row.id!=='string' || !/^[0-9a-f]{32}$/.test(row.id)) continue;
    const out={version:row.version,id:row.id};
    for (const name of fields) out[name]=clean(name,row[name]);
    bootData(out,row.via,row.parts);
    if (fields.some(k=>out[k]!==null)) result.set(row.id,out);
  }
  return Array.from(result.values());
}

export function observeVisits(epoch,key,consent,home,startup) {
  const version=document.querySelector('meta[name="yw-build"]')?.content?.match(/^\d{4}-\d{2}-\d{2}-(v\d{3,9})(?:-|$)/)?.[1];
  if (!version) throw Error('Missing build number');
  let active=true, current={id:nonce(),version}, restored=false, failed=false;
  // INP installs a one-shot visibility handler per batch of interactions.
  // Release its closures on either idle cleanup or native dispatch. Leaving
  // them in the opt-out registry retains input entries until the next load.
  const listeners=new Set(), observers=[];
  const capture=options=>options===true || !!options?.capture;
  function listen(type,callback,options) {
    if (!active) return;
    const entry={type,callback,capture:capture(options)};
    entry.handler=options?.once ? function(event) {
      listeners.delete(entry);
      if (active) callback.call(this,event);
    } : callback;
    window.addEventListener(type,entry.handler,options);
    listeners.add(entry);
  }
  function unlisten(type,callback,options) {
    for (const entry of listeners) {
      if (entry.type!==type || entry.callback!==callback || entry.capture!==capture(options)) continue;
      window.removeEventListener(type,entry.handler,entry.capture);
      listeners.delete(entry);
    }
  }
  // Scope the library to this opt-in. No window/observer prototype patches.
  function ScopedObserver(callback) {
    if (!active) throw Error('Stopped');
    const observer=new PerformanceObserver((...args)=>{ if (active) callback(...args); });
    observers.push(observer);
    return observer;
  }
  ScopedObserver.supportedEntryTypes=window.PerformanceObserver?.supportedEntryTypes??[];
  function stop() {
    if (!active) return;
    active=false;
    for (const observer of observers) observer.disconnect();
    for (const entry of listeners) window.removeEventListener(entry.type,entry.handler,entry.capture);
    listeners.clear();
    observers.length=0;
    current=null;
  }
  function allowed() {
    if (active && consent()!==epoch) stop();
    return active;
  }
  function visits() {
    const rows=readVisits(key,epoch).filter(row=>row.id!==current.id);
    if (!restored && !valid(current.home)) {
      current.home=clean('home',home());
      if (valid(current.home)) {
        const details=startup?.(current.home);
        bootData(current,mainDelivery(),details && phases.map(k=>details[k]));
      }
    }
    if (fields.some(k=>valid(current[k]))) rows.push({...current});
    return rows.slice(-30);
  }
  function flush() {
    if (!allowed()) return;
    try {
      const data=JSON.stringify({epoch,visits:visits()});
      if (!allowed()) return;
      localStorage.setItem(key,data);
      failed=localStorage.getItem(key)!==data;
    } catch { failed=true; }
  }
  // Lazily sample once for the open diagnostics report. Unlike the visit
  // percentiles, this breakdown is never persisted or reused on BFCache restore.
  let resources;
  function summary() {
    if (!allowed()) return {enabled:false,status:'off'};
    const out={enabled:true,status:failed?'failed':'active',versions:collect(visits(),version)};
    if (!restored && valid(current.home)) {
      resources??=shellResources(current.home) || false;
      if (resources) out.resources={...resources};
    }
    return out;
  }
  function onMetric({name,value}) {
    if (!active || !fields.includes(name) || !valid(value)) return;
    current[name]=clean(name,value);
    // The library may finalize LCP/INP after visibilitychange.
    if (document.hidden) schedule();
  }
  let pending=false;
  function schedule() {
    if (pending) return;
    pending=true;
    queueMicrotask(()=>{pending=false;flush();});
  }
  try {
    listen('pageshow',event=>{
      if (event.persisted && allowed()) {
        restored=true;
        current={id:nonce(),version};
      }
    },true);
    const {onLCP,onCLS,onINP}=createVitals(ScopedObserver,listen,unlisten);
    for (const observe of [onLCP,onINP,onCLS]) observe(onMetric,{reportAllChanges:true});
    listen('visibilitychange',()=>{ if (document.hidden) schedule(); },true);
    listen('pagehide',flush);
    return {summary,stop};
  } catch (e) {
    stop();
    throw e;
  }
}
