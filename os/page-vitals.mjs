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

export function collect(rows,current) {
  const versions=[current];
  const other=rows.slice().reverse().find(row=>row.version!==current);
  if (other) versions.push(other.version);
  return versions.map(version=>{
    const samples=rows.filter(row=>row.version===version);
    const stats={version,visits:samples.length};
    for (const metric of fields) {
      const sorted=samples.map(row=>row[metric]).filter(valid).sort((a,b)=>a-b);
      stats[metric]={n:sorted.length,p75:sorted[Math.ceil(.75*sorted.length)-1]??null};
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
    if (fields.some(k=>out[k]!==null)) result.set(row.id,out);
  }
  return Array.from(result.values());
}

export function observeVisits(epoch,key,consent,home) {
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
    if (!restored) current.home=clean('home',home());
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
  function summary() {
    if (!allowed()) return {enabled:false,status:'off'};
    return {enabled:true,status:failed?'failed':'active',versions:collect(visits(),version)};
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
