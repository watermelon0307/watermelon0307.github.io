// Local APIs, the app's IndexedDB-backed SQLite and a delayed synthetic provider.
// In particular the provider still resolves after cancellation.
import {withAngel} from './angel-fixture.mjs';
import assert from 'node:assert/strict';

await withAngel(async page=>{
  const data=await page.evaluate(async()=>{
    const e=YWVecMemApp,{db}=e, base=id=>'characters/'+id, call=(id,cmd,body)=>api(base(id)+cmd,body);
    const status=async(id,cmd,body)=>{
      const r=await fetch('/api/'+base(id)+cmd,body?{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)}:{});
      return {status:r.status,data:await r.json()};
    };
    const set=(id,privacyLock)=>api(base(id),{data:{privacyLock}},'PUT');
    const revoke=(id,target='phone')=>call(id,'/privacy/revoke',{target});
    const grant=(id,hours=1,target='phone')=>db.setSetting('privacy:'+id+':'+target,{askedAt:sim.now,until:sim.now+hours*3600000});
    const counts=id=>({
      entries:db.all("SELECT kind FROM daily WHERE ref=? AND kind IN ('phone','phone_extra')",id),
      messages:db.get('SELECT count(*) n FROM messages WHERE conversation_id=?','room_'+id).n,
      memories:db.get('SELECT count(*) n FROM memories WHERE character_id=?',id).n,
      grant:db.getSetting('privacy:'+id+':phone',null)
    });
    function add(id,extras={}){
      angelAdd(id,extras);
      db.run("INSERT INTO conversations(id,type,title,members,settings,created_at) VALUES(?,'direct','',?,'{}',?)",
        'room_'+id,JSON.stringify([id]),sim.now);
    }
    const defaults=[];
    for(const [i,privacyLock] of [undefined,null,{},{phone:0},{phone:''},{phone:'false'},{phone:true}].entries()){
      const id='unset'+i;
      add(id,{privacyLock});
      db.run('DELETE FROM daily WHERE ref=?',id);
      const p=await call(id,'/phone');
      defaults.push({locked:p.privacy.locked,apps:p.apps,day:p.day,schedule:p.schedule,
        rows:db.get('SELECT count(*) n FROM daily WHERE ref=?',id).n});
    }
    const blocks=[];
    for(const cmd of ['extras','calendar','album','music','feed']){
      const r=await call('unset0','/phone/'+cmd);
      blocks.push([cmd,r.locked,!!JSON.stringify(r).match(/PRIVATE_|chats|wallet|playlist|posts|items|retry/)]);
    }
    for(const [cmd,params] of [['mutual',{on:true}],['retry',{block:'day'}],['retry',{block:'diary',date:'2026-01-01'}]]){
      const r=await status('unset0','/phone/'+cmd,params);
      blocks.push([cmd,r.status,!!r.data.retry]);
    }
    const before=sim.calls,invalid=await status('unset0','/privacy/revoke',{target:'account'});
    add('owned',{privacyLock:{phone:false,diary:true}});
    add('other',{privacyLock:{phone:true,diary:false}});
    const explicit=!(await call('owned','/phone')).privacy.locked;
    grant('other');
    const granted=(await call('other','/phone')).privacy;
    grant('owned',1,'diary');
    const closed=(await revoke('owned')).state;
    const kept=db.getSetting('privacy:owned:diary',null);
    const other=(await call('other','/phone')).privacy;
    await set('other',{phone:false});
    await set('other',{phone:true});
    const reset=(await call('other','/phone')).privacy;
    await set('owned',{phone:false});
    const independent=(await api(base('owned'))).data.privacyLock;
    await revoke('owned','diary');
    const diaryRevoked=db.getSetting('privacy:owned:diary',null);
    const races=[];
    const model=sim.model;
    for(const kind of ['day','music','extras','retry','expiry','ask','owner']){
      const id='late'+kind;
      const startLocked=kind==='ask'||kind==='owner'||kind==='expiry';
      add(id,{privacyLock:{phone:startLocked,diary:true}});
      if(kind==='expiry')grant(id);
      const ask=kind==='ask'||kind==='owner';
      const cmd=ask?'/privacy/request':kind==='music'?'/phone/music':kind==='extras'?'/phone/extras':kind==='retry'?'/phone/retry':'/phone';
      const body=ask?{target:'phone'}:kind==='retry'?{block:'day'}:undefined;
      const owner=localStorage.getItem('yowen_session');
      let began,finish,calls=0;
      const fired=new Promise(ok=>{began=ok;});
      sim.model={name:'fixture',model:'local',stream(q){
        if(!['phone','privacy'].includes(q.tag))return Promise.resolve('{}');
        calls++;
        began(q);
        return new Promise(ok=>{finish=()=>ok(ask?'{"reply":"PRIVATE_LATE","hours":1}':'{}');});
      }};
      const result=status(id,cmd,body);
      const q=await Promise.race([fired,result.then(r=>{throw Error(kind+' returned early '+JSON.stringify(r).slice(0,130));})]);
      let duplicate;
      if(ask)duplicate=(await status(id,cmd,body)).status;
      if(kind==='owner')localStorage.setItem('yowen_session',JSON.stringify({id:'different',login:'local'}));
      else if(kind==='expiry')sim.now+=3600001;
      else if(kind==='music'){
        await set(id,{phone:true});
        await set(id,{phone:false});
      }else await revoke(id);
      const aborted=q.signal?.aborted;
      finish();
      const response=await result;
      if(kind==='owner')localStorage.setItem('yowen_session',owner);
      sim.model=model;
      races.push({kind,aborted,calls,duplicate,status:response.status,private:JSON.stringify(response.data).includes('PRIVATE_'),
        locked:response.data.locked||response.data.privacy?.locked, ...counts(id)});
    }
    add('shared',{privacyLock:{phone:false}});
    let began,release,attempts=0;
    const ready=new Promise(ok=>{began=ok;});
    const hold=new Promise(ok=>{release=ok;});
    sim.model={name:'fixture',model:'local',async stream(q){
      if (q.tag!=='phone') return '{}';
      attempts++;began();await hold;
      const list=Array.from({length:12},(_,i)=>'練習'+i);
      return JSON.stringify({memos:list.map(title=>({title,body:'讀書筆記'})),searches:list,
        playlist:list.map(title=>({title,artist:'測試'}))});
    }};
    const first=call('shared','/phone/music');
    await Promise.race([ready,first.then(()=>{throw Error('expected a day request');})]);
    const retry=status('shared','/phone/retry',{block:'day'});
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    release();
    const [music,joined]=await Promise.all([first,retry]);
    sim.model=model;
    const shared={attempts,source:music.today?.src,already:joined.data.already,left:joined.data.retry?.left,
      rows:counts('shared').entries.length,receipt:db.getSetting('taphone:retry:shared',null)};
    db.setSetting('privacy:unset0:phone',{askedAt:sim.now,until:null});
    await revoke('unset0');
    const cooling=(await status('unset0','/privacy/request',{target:'phone'})).status;
    return {shared,cooling,defaults,blocks,invalid:invalid.status,before,explicit,granted,closed,kept,other,reset,independent,diaryRevoked,races};
  });
  for(const row of data.defaults)assert.deepEqual(row,{locked:true,apps:[],day:null,schedule:null,rows:0});
  assert.equal(data.before,0);
  assert.equal(data.cooling,429);
  assert.deepEqual(data.shared,{attempts:1,source:'ai',already:true,left:3,rows:1,receipt:null});
  assert.equal(data.invalid,400);
  for(const [i,entry] of data.blocks.entries())assert.deepEqual(entry.slice(1),[i<5?true:403,false],entry[0]);
  assert.equal(data.explicit,true);
  assert.equal(data.granted.locked,false);
  assert.equal(data.closed.locked,true);
  assert.ok(data.kept.until>0);
  assert.deepEqual(data.other,data.granted);
  assert.equal(data.reset.locked,true);
  assert.deepEqual(data.independent,{phone:false,diary:true});
  assert.equal(data.diaryRevoked,null);
  for(const row of data.races){
    assert.equal(row.calls,1,row.kind);
    if(!['expiry','owner'].includes(row.kind))assert.equal(row.aborted,true,row.kind);
    assert.deepEqual(row.entries,[],row.kind);
    assert.equal(row.private,false,row.kind);
    assert.equal(row.memories,0,row.kind);
    assert.equal(row.messages,0,row.kind);
    if(row.kind!=='expiry')assert.equal(row.grant,null,row.kind);
    if(['ask','owner'].includes(row.kind)){
      assert.equal(row.duplicate,429,row.kind);
      assert.equal(row.status,409,row.kind);
    }else if(row.kind==='retry')assert.equal(row.status,403);
    else assert.equal(row.locked,true,row.kind);
  }
  console.log('✓',data.defaults.length,'lock defaults,',data.blocks.length,'secondary routes, two independent roles and targets,',
    data.races.length,'late responses discarded without private writes');
});
