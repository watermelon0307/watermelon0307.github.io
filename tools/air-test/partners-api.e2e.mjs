import {withAngel} from '../check/angel-fixture.mjs';
import {stations} from './partners-fixture.mjs';
import assert from 'node:assert/strict';

await withAngel(async page=>{
  const setup=await stations(page);
  const report=await page.evaluate(async({ids,id,other,path})=>{
    const db=YWVecMemApp.db,k='an:fm.partners',cast=ids.slice(0,2);
    const inspect=(body,url=path)=>fetch('/api/'+url,body===undefined?{}:{
      method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)
    });
    const code=async(...args)=>(await inspect(...args)).status;
    const start=await api(path);
    const save={v:1,op:'save',cast,rev:0};
    const invalid=[];
    for(const change of [{op:'list'},{op:'edit'},{v:2},{extra:1},{rev:-1},{rev:'1'},{cast:[ids[1]]},
      {cast:ids.slice(0,5)},{cast:[ids[1],ids[1]]},{cast:[3,4]},{remember:true},{limit:6},{prompt:'no'}])
      invalid.push(await code({...save,...change}));
    const stale=YWAngelRoom.bandPartners({db,current:()=>false},id,save).status;
    const stranger=await code({...save,cast:[ids[2],'foreign']});
    const empty=!db.getSetting(k,null);
    const one=await api(path,save);
    const duplicate=await api(path,{...save,rev:1});
    const key=one.rows[0].key;
    const use={v:1,op:'use',rev:1,key};
    const remove={v:1,op:'remove',rev:1,key};
    const conflict=await code({...save,cast:ids.slice(2,5)});
    const deniedDelete=await code(remove);
    const changedFlag=await code({...use,remember:true});
    const once=await api(path.replace(id,other),use);
    const setting=db.getSetting(k);
    // A restored branch may carry another first entry at exactly the same revision.
    db.setSetting(k,{v:1,rev:0,rows:[]});
    const restored=await api(path,{...save,cast:ids.slice(2,5)});
    const sameRev=[await code(use),await code({...remove,confirm:true}),await code({...use,key:1}),
      (await api(path)).rows[0].key===restored.rows[0].key];
    db.setSetting(k,setting);
    const member=cast[1],initial=db.get('SELECT * FROM characters WHERE id=?',member);
    const hidden=[];
    async function unavailable(){
      hidden.push({list:await api(path),use:await code(use)});
    }
    for(const reason of ['block','mute']){
      db.run('INSERT OR REPLACE INTO an_blocks(target,kind,created_at) VALUES(?,?,?)',member,reason,sim.now);
      await unavailable();
    }
    db.run('DELETE FROM an_blocks WHERE target=?',member);
    db.run('UPDATE characters SET created_at=? WHERE id=?',initial.created_at+1,member);
    await unavailable();
    db.run('UPDATE characters SET created_at=? WHERE id=?',initial.created_at,member);
    const habit=db.get('SELECT habit FROM an_accounts WHERE id=?',member).habit;
    db.run('UPDATE an_accounts SET habit=? WHERE id=?',JSON.stringify({sleep:['12:00','15:00']}),member);
    await unavailable();
    db.run('UPDATE an_accounts SET habit=? WHERE id=?',habit,member);
    const room=db.get('SELECT cfg FROM an_rooms WHERE id=?',id);
    const cfg=JSON.parse(room.cfg||'{}');
    db.run('UPDATE an_rooms SET cfg=? WHERE id=?',JSON.stringify({...cfg,muted:{[member]:true}}),id);
    await unavailable();
    db.run('UPDATE an_rooms SET cfg=? WHERE id=?',room.cfg,id);
    db.run('UPDATE an_accounts SET active=0 WHERE id=?',member);
    await unavailable();
    db.run('UPDATE an_accounts SET active=1 WHERE id=?',member);
    db.setSetting('an:castDirty',true);
    const dirty=await code(use);
    db.setSetting('an:castDirty',false);
    const fresh=await api(path,use);
    const beforeDelete=db.getSetting(k);
    db.run('UPDATE an_accounts SET active=0 WHERE id=?',member);
    const removed=await api(path,{...remove,confirm:true});
    db.run('UPDATE an_accounts SET active=1 WHERE id=?',member);
    const late=await code({...remove,confirm:true});
    const after=await code({...use,rev:2});
    let rev=2,total=0;
    const combos=[];
    for(let i=0;i<ids.length;i++)for(let j=i+1;j<ids.length;j++)combos.push([ids[i],ids[j]]);
    for(const next of combos.slice(0,12)){
      const value=await api(path,{...save,rev,cast:next});
      total=value.rows.length;rev=value.rev;
    }
    const full=await code({...save,rev,cast:combos[12]});
    const old=db.getSetting(k);
    const malformed=[];
    for(const broken of [{v:2,rows:[],rev},{v:1,rows:[{key:1,members:[]}],rev:1},
      {...old,rows:old.rows.concat(old.rows[0])},{...old,rows:[{key:1,members:[[member,1],[member,2]]}]}]){
      db.setSetting(k,broken);
      malformed.push([await code({...save,rev}),JSON.stringify(broken)===JSON.stringify(db.getSetting(k))]);
    }
    db.setSetting(k,old);
    const unchanged=!db.get('SELECT 1 AS present FROM an_shows WHERE room=?',id)
      &&!JSON.parse(db.get('SELECT cfg FROM an_rooms WHERE id=?',id).cfg).band;
    return {start,invalid,stale,stranger,empty,sameRev,one,duplicate,conflict,deniedDelete,changedFlag,once,setting,hidden,
      dirty,fresh,beforeDelete,removed,late,after,total,full,malformed,unchanged,calls:sim.calls};
  },setup);
  const cast=setup.ids.slice(0,2);
  const key=report.one.rows[0].key;
  assert.match(key,/^bp_[A-Za-z0-9_-]{8,85}$/);
  assert.deepEqual(report.sameRev,[409,409,400,true]);
  const empty={v:1,rev:0,limit:12,rows:[]},one={...empty,rev:1,rows:[{key,ok:true,names:cast}]};
  assert.deepEqual(report.start,empty);
  assert.deepEqual(report.invalid,Array(13).fill(400));
  assert.equal(report.stale,409);
  assert.equal(report.stranger,409);
  assert(report.empty);
  assert.deepEqual(report.one,one);
  assert.deepEqual(report.duplicate,{...one,duplicate:true});
  assert.equal(report.conflict,409);
  assert.equal(report.deniedDelete,400);
  assert.equal(report.changedFlag,400);
  assert.deepEqual(report.once,{...one,cast});
  assert.equal(report.setting.rows.length,1);
  assert.deepEqual(report.setting.rows[0].members.map(x=>x[0]),cast);
  assert(!/PRIVATE|remember|voice|prompt|tracks|limit|model/.test(JSON.stringify(report.setting)));
  assert.deepEqual(report.beforeDelete,report.setting);
  assert.equal(report.hidden.length,6);
  for(const item of report.hidden)assert.deepEqual(item,{list:{...one,rows:[{key,ok:false}]},use:409});
  assert.equal(report.dirty,409);
  assert.deepEqual(report.fresh,report.once);
  assert.deepEqual(report.removed,{...empty,rev:2});
  assert.equal(report.late,409);assert.equal(report.after,409);
  assert.equal(report.total,12);assert.equal(report.full,409);
  assert.deepEqual(report.malformed,Array(4).fill([409,true]));
  assert(report.unchanged);
  assert.equal(report.calls,0);
  console.log('FM partners: profile, creation times, blocks, mute, inactive, station, conflicts, deletion, malformed data, limits, no model.');
});
