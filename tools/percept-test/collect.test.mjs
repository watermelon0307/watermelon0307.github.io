// No network or real location. Deliberately deliver stale callbacks after cancellation.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {setImmediate} from 'node:timers/promises';

const scripts=['yw-device','yw-percept','yw-percept-collect'].map(name=>[name,readFileSync(new URL('../../'+name+'.js',import.meta.url),'utf8')]);
function fixture(native=false) {
  const store=new Map(),requests=[],watchers=new Map(),config=[],positions=[];
  let watchId=0;
  const W={
    navigator:{geolocation:{
      watchPosition(fn){watchers.set(++watchId,fn);return watchId;},
      clearWatch(id){assert.ok(watchers.delete(id));},
      getCurrentPosition(fn){positions.push(fn);}
    }},
    localStorage:{
      getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)
    },
    fetch(url,opts) {
      const job=Promise.withResolvers();
      requests.push({url,signal:opts.signal,finish:()=>job.resolve({json:async()=>({current:{temperature_2m:21,weather_code:62}})})});
      return job.promise;
    },
    document:{visibilityState:'visible',addEventListener(){}},
    addEventListener(){},setInterval(){},setTimeout(){},clearTimeout(){},clearInterval(){},
    Date,console,AbortController
  };
  if (native) W.Capacitor={isNativePlatform:()=>true,Plugins:{WarmthPercept:{
    async configure(data){config.push(JSON.parse(JSON.stringify(data)));},
    addListener(){}, async drain(){return {items:[]};}
  }}};
  W.window=W;
  const ctx=vm.createContext(W);
  for (const [name,js] of scripts) vm.runInContext(js,ctx,{filename:name+'.js'});
  return {store,requests,watchers,config,positions,W,P:W.YWPercept,D:W.YWDevice,C:W.YWPerceptCollect};
}
const pos={coords:{latitude:25.03455555,longitude:121.56944444}};
const permitted={weather:{on:true},place:{on:true},city:{on:true},return:{on:true}};

for (const kind of ['master','source','device','wipe']) {
  const {store,P,D,C,requests,positions,watchers}=fixture();
  assert.equal(watchers.size,0);
  assert.equal(store.has('yw.percept.seen'),false);
  P.configure({src:permitted});
  assert.equal(watchers.size,0);
  P.configure({on:true});
  assert.equal(watchers.size,1);
  const previous=[...watchers.values()][0];
  previous(pos);
  const old=requests[0];
  assert.ok(old.url.includes('latitude=25&longitude=121.6&'));
  assert.equal(old.url.includes('25.034'),false);
  const pin=C.markPlace('家');
  if(kind==='master')P.configure({on:false});
  if(kind==='source')P.configure({src:{weather:{on:false},city:{on:false},place:{on:false}}});
  if(kind==='device')D.privacy.pauseAll(true);
  if(kind==='wipe')P.wipe();
  assert.equal(old.signal.aborted,true);
  assert.equal(watchers.size,0);
  assert.equal(P.enabled('weather'),false);
  assert.equal(P.report({source:'weather',value:{cond:'sun'}}).code,'off');
  assert.equal(P.note(), '');
  assert.equal(P.take(),null);
  assert.equal(Object.keys(P.glance()).includes('weather'),false);
  if (kind==='device') {
    assert.equal(P.status().paused,true);
    assert.equal(P.settings().on,true);
    assert.equal((await C.markPlace('家')).ok,false);
    D.privacy.pauseAll(false);
  } else P.configure({on:true,src:permitted});
  assert.equal(watchers.size,1);
  previous(pos);
  assert.equal(requests.length,1);
  positions[0](pos);
  assert.equal((await pin).ok,false);
  assert.equal(P.places().length,0);
  old.finish();
  await setImmediate();
  assert.equal(P.note(),'');
  [...watchers.values()][0](pos);
  requests[1].finish();
  await setImmediate();
  assert.match(P.note(),/下雨/);
  P.configure({src:{city:{on:false}}});
  [...watchers.values()][0](pos);
  assert.equal(JSON.parse(store.get('yw.percept.v1')).cityAnchor,undefined);
  console.log('✓ stop, re-enable and discard stale data',kind);
}
{
  const {P,D,config,watchers}=fixture(true);
  assert.ok(P.setPlace('家',{lat:1.2,lon:2.3}));
  P.configure({on:true,src:permitted});
  assert.equal(config.at(-1).places.length,1);
  assert.equal(watchers.size,1);
  P.configure({src:{weather:{on:false}}});
  assert.equal(watchers.size,0);
  assert.equal(config.at(-1).places.length,1);
  P.configure({src:{place:{on:false}}});
  assert.equal(config.at(-1).places.length,0);
  D.privacy.pauseAll(true);
  assert.deepEqual(config.at(-1),{sources:[],places:[]});
  assert.equal(P.look(['city']).code,'off');
  assert.equal(P.settings().on,true);
  console.log('✓ mock device receives no coordinates while place sharing is disabled');
}
{
  const {W,P,D,C}=fixture();
  const battery=[], devices=[], report=[];
  function pending(queue){
    const job=Promise.withResolvers();
    queue.push(job);
    return job.promise;
  }
  W.navigator.getBattery=()=>pending(battery);
  W.navigator.mediaDevices={enumerateDevices:()=>pending(devices)};
  const device=Object.assign(new EventTarget(),{level:.1,charging:false});
  const old=P.report;
  P.report=input=>{report.push(input.source);return old(input);};
  P.configure({on:true,src:{battery:{on:true},headphones:{on:true}}});
  D.privacy.pauseAll(true);
  D.privacy.pauseAll(false);
  C.sync();
  assert.equal(battery.length,2);
  assert.equal(devices.length,3);
  battery[0].resolve(device);
  devices[0].resolve([{kind:'audiooutput',label:'Old Headphones'}]);
  devices[1].resolve([{kind:'audiooutput',label:'Old Bluetooth'}]);
  devices[2].resolve([]);
  await setImmediate();
  assert.deepEqual(report,[]);
  battery[1].resolve(device);
  await setImmediate();
  assert.deepEqual(report,['battery']);
  C.sync();
  devices[3].resolve([{kind:'audiooutput',label:'New Headphones'}]);
  await setImmediate();
  assert.deepEqual(report,['battery','headphones']);
  P.configure({on:false});
  device.dispatchEvent(new Event('levelchange'));
  P.configure({on:true});
  device.dispatchEvent(new Event('chargingchange'));
  assert.deepEqual(report,['battery','headphones']);
  battery[2].resolve(device);
  await setImmediate();
  device.dispatchEvent(new Event('levelchange'));
  assert.deepEqual(report,['battery','headphones','battery','battery']);
  console.log('✓ battery and headset callbacks discarded across pause and resume, one active listener');
}
