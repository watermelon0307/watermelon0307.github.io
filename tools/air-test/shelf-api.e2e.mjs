// Real SQLite, settings and local HTTP routes. No model or provider calls.
import {withAngel} from '../check/angel-fixture.mjs';
import {station} from './library-data.mjs';
import assert from 'node:assert/strict';

await withAngel(async page=>{
  const st=await station(page);
  const result=await page.evaluate(async({id,other,episodes,otherEp,path})=>{
    const db=YWVecMemApp.db;
    const shelf=(tab,text='',kind='all',cursor=null)=>({v:1,tab,text,kind,cursor});
    const query=p=>api('an/fm/shelf',p);
    const status=async p=>(await fetch('/api/an/fm/shelf',{method:'POST',body:JSON.stringify(p)})).status;
    const set=async (ref,op,values={},room=id)=>{
      const url='an/rooms/'+room+'/fm/library';
      const {rev}=await api(url);
      return api(url,{rev,...ref,op,...values});
    };
    const marks=shelf('marks'),later=shelf('later'),resume=shelf('continue');
    const entry=episodes[29],earlier=episodes[23],done=episodes[7];
    await set(entry,'mark',{i:1});await set(entry,'mark',{i:2});await set(earlier,'later');
    await set(earlier,'progress',{i:1,done:false});await set(done,'progress',{i:2,done:true});
    await set(otherEp,'later',{},other);
    await set(otherEp,'progress',{i:2,done:false},other);
    const selection=item=>({room:item.room,roomAt:item.roomAt,id:item.id,at:item.at,i:item.i});
    const started=await query(resume);
    const marked=await query(marks);
    const saved=await query(later);
    const story=await query(shelf('search','燈 塔 亮 起','story'));
    const song=await query(shelf('search','木棉-樂團','radio'));
    const presenter=await query(shelf('search','Pi-anO'));
    const schedule=await query(shelf('search','PRIVATE_ACTIVITY'));
    const byStation=await query(shelf('search','十點散步'));
    const secret=await query(shelf('search','private-attribution'));
    const pick={...marks,pick:selection(marked.items[0])};
    const resolved=await query(pick);
    const invalid=await Promise.all([
      status({v:2}),status({...marks,cursor:{id:'no space',stamp:8}}),
      status({...pick,pick:{...pick.pick,i:-1}}),status(shelf('search','  ')),
      status({...pick,pick:{...pick.pick,room:other}}),
      status({...pick,pick:{...pick.pick,roomAt:1}}),
      status({...pick,pick:{...pick.pick,at:1}}),
      status({...marks,id:'foreign'}),status({...resume,text:'x'})
    ]);
    const stale=YWAngelRoom.fmShelf({db,current:()=>false},marks).status;
    const snapshot=()=>db.all("SELECT * FROM settings WHERE key LIKE 'an:fm.listen.%' ORDER BY key");
    const before=snapshot();
    const old=await query({...resume,pick:selection(started.items.find(x=>x.room===other))});
    const after=snapshot();
    await set(entry,'unmark',{i:pick.pick.i});
    const removed=await status(pick);
    await set(entry,'remember',{on:false});
    const paused=(await query(resume)).items;
    const hidden=(await query(marks)).items;
    await set(entry,'remember',{on:true});
    db.run("UPDATE an_rooms SET state='closed' WHERE id=?",other);
    const replay=(await query(later)).items;
    db.run("UPDATE an_shows SET deleted_at=? WHERE id=?",sim.now,otherEp.id);
    const noDeletedShow=(await query(later)).items;
    db.run("UPDATE an_shows SET deleted_at=NULL WHERE id=?",otherEp.id);
    db.run("UPDATE an_rooms SET deleted_at=? WHERE id=?",sim.now,other);
    const noDeletedRoom=(await query(later)).items;
    db.run("UPDATE an_rooms SET deleted_at=NULL WHERE id=?",other);
    db.run("INSERT OR REPLACE INTO an_blocks(target,kind,created_at) VALUES('piano','block',?)",sim.now);
    const banned=(await query(later)).items;
    const denied=await status({...later,pick:selection(saved.items[0])});
    db.run("DELETE FROM an_blocks WHERE target='piano'");
    const key='an:fm.listen.'+id;
    const original=db.getSetting(key,null);
    db.setSetting(key,{v:400,preserve:true});
    const corrupt=await query(later);
    const safe=!!db.getSetting(key,null).preserve;
    db.setSetting(key,original);
    db.tx(()=>{
      for(let n=0;n<160;n++){
        const line={text:'穿過山海 '+n,gen:'ai',who:'piano',basis:{facts:['not-for-index']}};
        db.run("INSERT INTO an_shows (id,room,host,title,segs,basis,gen,created_at) VALUES(?,?,?,?,?,?,?,?)",
          'pass_'+n,id,'piano','寫給海岸',JSON.stringify([line]),'{}','ai',sim.now);
      }
    });
    const track=shelf('search','寫給海岸');
    const all=[],times=[],sizes=[];
    let cursor=null;
    do{
      const t=performance.now();
      const batch=await query({...track,cursor});
      times.push(performance.now()-t);
      all.push(...batch.items.map(x=>x.id));sizes.push(batch.items.length);
      cursor=batch.next;
      if(times.length>10)throw Error('invalid cursor');
    }while(cursor);
    const data=Object.create(db);
    YWAngel.migrate(data);
    let calls=0;
    for(const key of ['get','all'])data[key]=(...args)=>{calls++;return db[key](...args);};
    const counted=YWAngelRoom.fmShelf({db:data,current:()=>true},later);
    return {marked,started,saved,story,song,presenter:presenter.items.length,byStation,secret,schedule,
      chosen:resolved.show.id,second:old.show.room,same:JSON.stringify(before)===JSON.stringify(after),
      invalid,stale,removed,paused,hidden,replay,noDeletedShow,noDeletedRoom,banned,denied,corrupt,safe,
      total:all.length,distinct:new Set(all).size,times,sizes,calls,counted:counted.items?.length,models:sim.calls};
  },st);
  const r=result;
  assert.equal(r.started.items.length,2);assert.equal(r.saved.items.length,2);
  assert.deepEqual(r.marked.items.map(x=>x.i),[2,1]);
  assert.equal(r.story.items.length,1);assert.equal(r.story.items[0].i,2);
  assert.equal(r.song.items.length,1);assert.equal(r.song.items[0].i,1);
  assert.equal(r.presenter,32);assert.equal(r.byStation.items.length,1);assert.equal(r.secret.items.length,0);assert.equal(r.schedule.items.length,0);
  assert.doesNotMatch(JSON.stringify([r.started,r.marked,r.story,r.song]),/private-attribution|角色設定|basis|route|ncm|played_at/);
  assert.equal(r.chosen,st.episodes[29].id);assert.equal(r.second,st.other);
  assert.deepEqual(r.invalid,[400,400,400,400,409,409,409,400,400]);
  assert.equal(r.stale,409);assert.equal(r.removed,409);assert(r.same);
  assert.equal(r.paused.length,1);assert.equal(r.paused[0].room,st.other);
  assert.equal(r.hidden.length,1);assert.equal(r.replay.length,2);
  assert.equal(r.noDeletedShow.length,1);assert.equal(r.noDeletedRoom.length,1);assert.equal(r.banned.length,0);
  assert.equal(r.denied,409);assert(r.corrupt.skipped&&r.safe);assert.equal(r.corrupt.items.length,1);
  assert.equal(r.total,160);assert.equal(r.distinct,160);
  assert(r.sizes.every(x=>x<=48));assert(r.calls<=4);assert.equal(r.models,0);
  console.log('Shelf',r.total,'matches',r.sizes,'ms per batch',r.times.map(Math.round),'local reads',r.calls);
});
