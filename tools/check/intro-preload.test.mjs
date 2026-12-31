// Execute the real login-page scheduler without opening a session. Hold
// registration and media readiness independently to exercise both races.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const html=await readFile(new URL('../../intro/index.html',import.meta.url),'utf8');
const code=html.slice(html.lastIndexOf('<script>')+8,html.lastIndexOf('</script>'));
assert.ok(code.includes("'yw-warm'") && !code.includes('</script>'));
function tab({stored={},silent=true,held=false,legacy=false,restricted=false,native=false}={}){
  const events=new Map(), jobs=new Map(), calls=[];
  let now=5000000, seq=0, scans=0, resource, installs=0, removed=0;
  const listen=(n,fn)=>events.set(n,fn);
  const send=(n,event={})=>events.get(n)?.(event);
  const clock=class extends Date {static now(){return now}};
  const setTimeout=(fn,ms)=>{jobs.set(++seq,{at:now+ms,fn});return seq;};
  const clearTimeout=id=>jobs.delete(id);
  const tick=async ms=>{
    const end=now+ms;
    while(jobs.size){
      const [id,{at,fn}]=[...jobs.entries()].sort((x,y)=>x[1].at-y[1].at)[0];
      if(at>end)break;
      now=at;jobs.delete(id);fn();await new Promise(setImmediate);
    }
    now=end;await new Promise(setImmediate);
  };
  const active={postMessage:data=>calls.push([now,data.type])};
  let release;
  const workers={
    register:async url=>{assert.equal(url,'../sw.js');installs++;return {active};},
    ready:new Promise(resolve=>{release=()=>resolve({active});}),
    getRegistrations:async()=>[{unregister:()=>removed++}]
  };
  if(!held)release();
  const navigator={onLine:true,connection:{addEventListener:(n,fn)=>listen('network',fn)},
    get serviceWorker(){if(restricted)throw Error('unavailable');return workers;}};
  const performance={getEntriesByType(){scans++;return [];}};
  const document={hidden:false,readyState:'complete',addEventListener:listen};
  const window={document,navigator,performance,__ywOpeningSilent:silent,addEventListener:listen,
    removeEventListener:(n,f)=>{if(events.get(n)===f)events.delete(n);},
    localStorage:{getItem:k=>stored[k]??null},Capacitor:{isNativePlatform:()=>native}};
  if(!legacy)window.PerformanceObserver=class {
    constructor(fn){this.fn=fn;}
    observe(){resource=this.fn;}
    disconnect(){resource=null;}
  };
  vm.runInNewContext(code,{window,navigator,document,performance,Date:clock,setTimeout,clearTimeout,
    location:{protocol:'https:'}});
  return {send,tick,release,calls,navigator,window,stored,resource:name=>resource?.({getEntries:()=>[{name,responseEnd:2}]}),
    hide:value=>{document.hidden=value;send('visibilitychange');},
    stats:()=>({installs,scans,removed,watching:!!resource,timers:jobs.size})};
}
const key='warmth.fluid.v1';
for (const option of [{saveData:true},{mode:'eco'},{lowMemory:true},{preload:false},{low:true}]) {
  const t=tab({stored:option.low?{'warmth.lowpower':'1'}:{[key]:JSON.stringify(option)}});
  await t.tick(60000);
  assert.equal(t.stats().installs,0,JSON.stringify(option));
  delete t.stored[key];delete t.stored['warmth.lowpower'];
  t.send('storage',{key:null});t.send('online');t.send('pageshow');
  await t.tick(1499);assert.equal(t.stats().installs,0);
  await t.tick(1);assert.deepEqual(t.calls,[[5061500,'yw-warm']]);
  t.stored[key]='{"preload":false}';t.send('storage',{key});t.hide(true);
  assert.equal(t.calls.at(-1)[1],'yw-warm-pause');
  assert.equal(t.stats().timers,0);
}
{
  const t=tab({held:true});
  await t.tick(1600);assert.equal(t.stats().installs,1);
  t.hide(true);t.send('pagehide');t.release();await t.tick(50000);
  t.hide(false);await t.tick(50000);assert.deepEqual(t.calls,[]);
  t.send('pageshow');await t.tick(1500);
  assert.deepEqual(t.calls,[[5103100,'yw-warm']]);
  t.send('pagehide');t.send('pageshow');t.send('online');
  await t.tick(29999);assert.equal(t.calls.length,2);
  await t.tick(1);assert.equal(t.calls.length,3);
  t.send('yw:owner-leaving');t.send('pageshow');await t.tick(40000);
  assert.equal(t.calls.length,4);
  assert.equal(t.calls.at(-1)[1],'yw-warm-pause');
}
{
  const t=tab({silent:false});
  t.resource('file.txt');await t.tick(20000);
  assert.equal(t.stats().scans,1);assert.ok(t.stats().watching);
  t.hide(true);await t.tick(500);
  assert.equal(t.stats().timers,0);assert.ok(!t.stats().watching);
  t.hide(false);t.resource('/audio.mp3?v=1');
  await t.tick(1500);assert.equal(t.calls.length,1);
  assert.deepEqual(t.stats(),{installs:1,scans:2,removed:0,watching:false,timers:0});
}
for(const slow of ['saveData','2g','slow-2g','offline']){
  const t=tab();
  if(slow==='saveData')t.navigator.connection.saveData=true;
  else if(slow==='offline')t.navigator.onLine=false;
  else t.navigator.connection.effectiveType=slow;
  await t.tick(30000);assert.equal(t.stats().installs,0);
  t.navigator.onLine=true;t.navigator.connection.saveData=false;t.navigator.connection.effectiveType='4g';
  t.send('online');t.send('network');await t.tick(1500);
  assert.equal(t.calls.length,1,slow);
}
{
  const t=tab({silent:false,legacy:true});
  await t.tick(41499);assert.equal(t.stats().installs,0);assert.equal(t.stats().scans,1);
  await t.tick(1);assert.equal(t.calls.length,1);
}
{
  const t=tab({silent:false});
  t.send('warmth:opening-silent');await t.tick(1500);
  assert.equal(t.stats().watching,false);assert.equal(t.calls.length,1);
}
{
  const t=tab({held:true});
  await t.tick(22000);
  t.release();await t.tick(0);
  assert.equal(t.calls.length,0);
  t.send('online');await t.tick(1500);
  assert.equal(t.calls.length,1);
}
for(const options of [{native:true},{restricted:true}]){
  const t=tab(options);
  await t.tick(80000);
  assert.deepEqual(t.calls,[]);
  assert.equal(t.stats().removed,Number(!!options.native));
}
console.log('Login preload follows device policy, visibility, media readiness, navigation, ownership and bounded retries.');
