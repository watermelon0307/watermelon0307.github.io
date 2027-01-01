// Isolated storage failures. No model, billing or device permissions.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
const script=new vm.Script(await readFile(new URL('../../os/vecmem.js',import.meta.url),'utf8'));
const roles='warmth.vec.on', cfg='warmth.vec.cfg';
function device(){
  const data=new Map([[roles,'{"off":{"other":1},"version":4}'],[cfg,'{"mode":"auto","model":"one","keep":1}']]);
  const tab=new Map();
  const state={read:true,write:'normal',current:true,tab:true};
  const localStorage={
    getItem(k){if(!state.read)throw Error('unavailable');return data.get(k)??null;},
    setItem(k,v){
      if(state.write==='full')throw Error('storage full');
      if(state.write==='normal')data.set(k,v);
    }
  };
  const sessionStorage={
    getItem(k){if(!state.tab)throw Error('unavailable');return tab.get(k)??null;},
    setItem(k,v){if(!state.tab)throw Error('unavailable');tab.set(k,v);},
    removeItem(k){tab.delete(k);}
  };
  function open(account='fixture',scope='main'){
    const listeners={}, window={localStorage,sessionStorage,
      YWIdn:{account,scope,isCurrent:()=>state.current},
      addEventListener:(k,fn)=>{listeners[k]=fn;}};
    script.runInNewContext({window,URL,AbortController,setTimeout,clearTimeout});
    return {V:window.YWVecMem,fire:key=>listeners.storage({key})};
  }
  return {data,state,open};
}
for(const write of ['full','silent']){
  const {state,open,data}=device();
  state.write=write;
  let {V,fire}=open();
  assert.equal(V.enabled('r'),true);
  V.setEnabled('r',false);
  assert.equal(V.enabled('r'),false,'an unsaved opt-out must still stop recall');
  assert.equal(V.enabled('other'),false);
  assert.equal(V.enabled('independent'),true);
  V.setCfg({mode:'local'});
  assert.equal(V.cfg().mode,'local');
  fire(null);
  assert.equal(V.cfg().mode,'local');
  assert.equal(V.enabled('r'),false);
  assert.equal(V.policyStatus('r').off,true);
  assert.equal(V.policyStatus('r').local,true);
  assert.equal(open('another').V.enabled('r'),true);
  assert.equal(open('fixture','another').V.cfg().mode,'auto');
  V=open().V;
  assert.equal(V.enabled('r'),false);
  assert.equal(V.cfg().mode,'local');
  assert.equal(JSON.parse(data.get(cfg)).mode,'auto');
  assert.deepEqual(JSON.parse(data.get(roles)).off,{other:1});
  // Another tab can commit a stricter choice while this one is offline.
  // The following opt-ins now require real changes to durable storage.
  data.set(roles,'{"off":{"other":1,"r":1},"version":4}');
  data.set(cfg,'{"mode":"local","model":"one","keep":1}');
  assert.equal(V.setEnabled('r',true),false);
  V.setCfg({mode:'auto'});
  assert.equal(V.cfg().mode,'local','unverified opt-in cannot override a pause');
  state.write='normal';
  assert.equal(V.setEnabled('r',false),true);
  V.setCfg({mode:'local'});
  assert.equal(V.policyStatus('r').local,false);
  assert.equal(V.policyStatus('r').off,false);
  assert.deepEqual(JSON.parse(data.get(roles)),{off:{other:1,r:1},version:4});
  assert.deepEqual(JSON.parse(data.get(cfg)),{mode:'local',model:'one',keep:1});
  V=open().V;
  assert.equal(V.setEnabled('r',true),true);
  V.setCfg({mode:'auto'});
  assert.equal(open().V.enabled('r'),true);
  assert.equal(open().V.cfg().mode,'auto');
  console.log('✓ pause, reload, isolated owner, retry and explicit re-enable',write);
}
{
  const {state,open,data}=device();
  const {V}=open();
  state.read=false;
  assert.equal(V.enabled('r'),false);
  assert.equal(V.cfg().mode,'local');
  const original=[...data];
  assert.equal(V.setEnabled('r',true),false);
  V.setCfg({mode:'auto'});
  state.read=true;
  state.current=false;
  assert.equal(V.enabled('r'),false);
  assert.equal(V.setEnabled('other',true),false);
  V.setCfg({mode:'local'});
  assert.deepEqual([...data],original);
  console.log('✓ stale owner and unavailable reads cannot grant access or overwrite settings');
}
for(const value of ['{','null','[]','{"off":[],"mode":"unexpected"}']){
  const {data,open}=device();
  for(const key of [roles,cfg])data.set(key,value);
  const {V}=open();
  assert.equal(V.enabled('r'),false);
  assert.equal(V.cfg().mode,'local');
  assert.equal(V.setEnabled('r',true),false);
  V.setCfg({mode:'auto'});
  assert.equal(data.get(roles),value);
  assert.equal(data.get(cfg),value);
}
{
  const {state,open}=device();
  state.write='full';state.tab=false;
  const {V}=open();
  V.setEnabled('r',false);V.setCfg({mode:'local'});
  assert.equal(V.enabled('r'),false);
  assert.equal(V.cfg().mode,'local');
  assert.equal(V.policyStatus('r').tab,false);
}
console.log('✓ unreadable settings and total storage outage retain the stricter policy');
