import {withAngel} from './angel-fixture.mjs';
import assert from 'node:assert/strict';
await withAngel(async page=>{
  const report=await page.evaluate(async ()=>{
    const app=YWVecMemApp,db=app.db,host='piano';
    db.setSetting('social:roster',{off:[],npc:[]});
    angelAdd(host,{age:24},'練琴','create');
    const day=db.get("SELECT date FROM daily WHERE ref=? AND kind='schedule'",host).date;
    const songs={src:'ai',playlist:[{title:'琴房測試曲',artist:'樂手',why:'PRIVATE_DETAIL'}],memos:['PRIVATE_MEMO']};
    db.run("INSERT INTO daily(date,kind,ref,data) VALUES(?,'phone',?,?)",day,host,JSON.stringify(songs));
    db.run("INSERT INTO conversations(id,type,title,members,settings,created_at) VALUES('pianoChat','direct','',?,?,?)",
      JSON.stringify([host]),JSON.stringify({listenHist:[{songs:['一起聽測試曲']}]}),sim.now);
    await api('an/tick',{sync:true,syncOnly:true});
    const {id}=await api('an/rooms',{kind:'radio',title:'鍵盤練習',host});
    const path='an/rooms/'+id+'/fm';
    await api(path+'/picks',{on:true,song:{ncm:777,title:'公開練習曲',artist:'樂手'}});
    const cfg=p=>api('an/cfg',p);
    const count=async ()=>(await api(path)).cands.by;
    const lock=async phone=>api('characters/'+host,{data:{privacyLock:{phone}}},'PUT');
    const flag=await cfg({soul:true,ai:true,freq:'normal'});
    const before=await count();
    await cfg({library:true});
    const defaultLocked=await count();
    await lock(false);
    const shared=await count();
    await lock(true);
    db.setSetting('privacy:'+host+':phone',{until:sim.now+3600000,askedAt:sim.now});
    const locked=await count();
    await lock(false);
    const play=async (revoke)=>{
      sim.now+=70000;
      let begin,finish;
      const started=new Promise(ok=>{begin=ok;});
      sim.model={name:'fixture',model:'test',stream(q){
        sim.calls++;begin(q);
        return new Promise(ok=>{finish=()=>ok(JSON.stringify({title:'音符',segs:[{text:'第一段琴聲很輕。',song:1},{text:'到了尾聲，慢慢收束。',song:0}]}));});
      }};
      const job=api(revoke==='story'?path+'/story':path,{});
      const q=await Promise.race([started,job.then(x=>{throw Error('expected air '+JSON.stringify(x));})]);
      if(revoke==='phone'){await lock(true);await lock(false);}
      if(revoke==='library'){await cfg({library:false});await cfg({library:true});}
      if(revoke==='story'){await cfg({soul:false});await cfg({soul:true});}
      const aborted=q.signal.aborted;
      finish();
      const done=await job;
      return {aborted,made:done.made,private:q.system.includes('PRIVATE_'),shared:q.system.includes('琴房測試曲')&&q.system.includes('一起聽測試曲'),
        manual:q.system.includes('公開練習曲'),category:q.system.includes('音樂練習')};
    };
    const changed=await play('phone');
    const dropped=await play('library');
    await cfg({library:false,soul:false});
    const final=await play('keep');
    await cfg({soul:true});
    const story=await play('story');
    return {before,defaultLocked,shared,locked,changed,dropped,final,story,flag:flag.library,calls:sim.calls,
      count:db.get('SELECT count(*) n FROM an_shows').n,shows:db.all("SELECT segs,basis FROM an_shows")};
  });
  const manual={pick:1,listen:0,phone:0};
  assert.equal(report.flag,false);
  assert.deepEqual(report.before,manual);
  assert.deepEqual(report.defaultLocked,manual);
  assert.deepEqual(report.locked,manual);
  assert.deepEqual(report.shared,{pick:1,listen:1,phone:1});
  for(const item of [report.changed,report.dropped])
    assert.deepEqual(item,{aborted:true,made:0,private:false,shared:true,manual:true,category:true});
  assert.deepEqual(report.final,{aborted:false,made:1,private:false,shared:false,manual:true,category:false});
  assert.deepEqual(report.story,{aborted:true,made:0,private:false,shared:false,manual:false,category:true});
  assert.equal(report.calls,4);assert.equal(report.count,1);
  assert.doesNotMatch(JSON.stringify(report.shows),/PRIVATE_|琴房測試曲|一起聽測試曲/);
  console.log('✓ ANGEL FM 預設僅手動歌單。手機臨時解鎖不授權，製作節目與深夜故事時上鎖或撤權都中止，未授權仍可用手動歌曲製作節目。');
});
