// 控制時間與視窗可見狀態，不開真實網路、不中斷主機計時器。
import assert from 'node:assert/strict';
import { test } from 'node:test';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../../os/todo-core.js',import.meta.url),'utf8');
function suite(){
  const timers=new Map(), listeners=new Map(), routes=[], storage=new Map();
  let time=new Date(2026,11,18,14,0).getTime(),serial=0,load=0,invalid=0,user='u1',writes=true;
  const context={window:{},Date:class extends Date { static now(){return time;} },
    sessionStorage:{setItem(k,v){if(!writes)throw Error('quota');storage.set(k,v);}},
    clearTimeout(id){timers.delete(id);},setTimeout(f,ms){timers.set(++serial,{f,at:time+ms});return serial;}};
  vm.runInNewContext(source,context);
  const register=name=>fn=>{listeners.set(name,fn);return ()=>listeners.delete(name);};
  const W={live:true,draftOwner:()=>user,isCurrentProfile:()=>!!user,on:register('bus'),onVisibility:register('vis'),onOwnerChange:register('owner'),go:p=>routes.push(p)};
  const api=context.window.YWTodoCore;
  const observer=api.agenda(W,()=>{load++;},()=>{invalid++;});
  function step(ms) {
    const end=time+ms;
    for(let i=0;i<100;i++){
      const next=[...timers].sort((a,b)=>a[1].at-b[1].at)[0];
      if(!next || next[1].at>end){time=end;return;}
      const [id,{f,at}]=next;
      timers.delete(id);time=at;f();
    }
    throw Error('unexpected loop');
  }
  return {W,api,observer,timers,storage,routes,listeners,step,T:time,counts:()=>[load,invalid,timers.size],
    emit:(name,data)=>listeners.get(name)?.(data),setOwner:x=>user=x,allowStorage:b=>writes=b};
}
const changed={type:'refresh',scope:'life:calendar'};
test('首屏外的活動只用一個鬧鐘，忽略過期時間並優先更新畫面上較早的活動',()=>{
  const s=suite(),o=s.observer,t=s.T-864e5;
  const trigger=()=>[...s.timers.values()][0].at;
  o.update([],t,t+3500);
  assert.equal(trigger(),s.T+3500);
  o.update([{src:'event',at:t+1100}],t,t+3500);
  assert.equal(trigger(),s.T+1100);
  o.update([{src:'event',at:t+1100}],t,t-1);
  assert.equal(trigger(),s.T+1100);
  o.update([],t,t+1000);
  s.step(1070);assert.deepEqual(s.counts(),[1,0,0]);
});
test('只有一個計時器，忽略無關事件，合併連續寫入，拒絕舊的計時回覆',()=>{
  const s=suite(), o=s.observer;
  o.update([{src:'event',at:s.T+2000,end:s.T+4000}],s.T);
  s.emit('bus',{type:'refresh',scope:'an:room'});
  s.emit('bus',{type:'message',scope:'life:calendar'});
  assert.deepEqual(s.counts(),[0,0,1]);
  for(let i=0;i<100;i++)s.emit('bus',changed);
  assert.deepEqual(s.counts(),[0,1,1]);
  o.update([{src:'event',at:s.T+2}],s.T);
  s.step(69);assert.equal(s.counts()[0],0);
  s.step(2);assert.deepEqual(s.counts(),[1,1,0]);
  s.step(40000);assert.deepEqual(s.counts(),[1,1,0]);
});
test('按資料庫時間找開始、結束和隔天，不每秒掃描',()=>{
  const s=suite(),o=s.observer;
  const t=s.T-864e5, rows=[{src:'reminder',at:t+4},{src:'event',at:t+1000,end:t+2000},{src:'event',at:t+8000}];
  o.update(rows,t);s.step(999);assert.deepEqual(s.counts(),[0,0,1]);
  s.step(71);assert.deepEqual(s.counts(),[1,0,0]);
  o.update(rows,t+1070);
  s.step(1000);assert.deepEqual(s.counts(),[2,0,0]);
  o.update([],t+2070);
  s.step(10*36e5-2071);assert.deepEqual(s.counts(),[2,0,1]);
  s.step(71);assert.deepEqual(s.counts(),[3,0,0]);
});
test('跨日延續沿用實際開始，隱藏時停，下次可見只重讀一次',()=>{
  const s=suite();
  s.observer.update([{src:'event',at:s.T+6000,end:s.T+8000,event:{continued:true,startsAt:s.T+2000}}],s.T);
  assert.equal([...s.timers.values()][0].at,s.T+2000);
  s.emit('vis',false);s.step(20000);assert.deepEqual(s.counts(),[0,0,0]);
  s.emit('vis',true);s.step(71);assert.deepEqual(s.counts(),[1,0,0]);
  s.emit('vis',false);s.emit('bus',changed);s.emit('bus',changed);s.step(300000);assert.deepEqual(s.counts(),[1,1,0]);
  s.emit('vis',true);s.step(71);assert.deepEqual(s.counts(),[2,1,0]);
});
test('已有新讀取時撤銷舊喚醒，帳號切換/卸載停止計時與訂閱',()=>{
  const s=suite();
  s.emit('bus',changed);s.observer.begin();s.step(99);
  assert.deepEqual(s.counts(),[0,1,0]);
  s.observer.update([],s.T);s.setOwner('u2');s.emit('bus',changed);s.emit('owner');
  assert.equal(s.listeners.size,0);s.observer.stop();s.step(2*864e5);
  assert.deepEqual(s.counts(),[0,1,0]);
});
test('深連結只帶目標代號、身分與時間，不含活動內容和個人回覆',()=>{
  const s=suite(), event={src:'event',title:'私人標題',note:'不可外流',event:{answer:'maybe'},ref:{community:'c1',event:'e1'}};
  s.api.openEvent(s.W,event);
  assert.deepEqual(JSON.parse(s.storage.get('an:open')),{community:'c1',event:'e1',owner:'u1',t:s.T});
  assert.deepEqual(s.routes,['Angel.html']);
  s.storage.clear();s.allowStorage(false);
  s.api.openEvent(s.W,event);s.allowStorage(true);s.setOwner('');
  s.api.openEvent(s.W,event);
  assert.equal(s.storage.size,0);assert.equal(s.routes.length,1);
  assert.equal(s.api.eventLink({src:'event',ref:{conv:'conv',activity:'group'}}),null);
  assert.equal(s.api.eventLink({src:'plan',ref:{community:'c1',event:'x'}}),null);
});
test('顯示實際來源及跨日，保留時間點和讀書會狀態',()=>{
  const {api,T}=suite();
  const txt=it=>api.eventText(it);
  assert.match(txt({ref:{conv:'c'},event:{phase:'started'}}),/^群聊 · 已開始/);
  assert.match(txt({ref:{book:'b'},done:true,event:{phase:'finished'}}),/^讀書會$/);
  assert.match(txt({ref:{community:'c'},event:{phase:'running'},at:T,end:T+11*36e5,note:'已報到'}),/進行中 · 至 隔日 01:00 · 已報到/);
});
