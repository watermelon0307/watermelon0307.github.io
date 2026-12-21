// Exercise every existing read path against actual role, station, permission
// and show rows. Deliberately restore an earlier role id with a new birth.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';
import {stations} from './partners-fixture.mjs';

await withAngel(async page=>{
  const fixture=await stations(page);
  const result=await page.evaluate(async({id,ids})=>{
    const [host,guest]=ids,db=YWVecMemApp.db,at=sim.now,sid='sh_rt_fixture';
    const station=db.get('SELECT * FROM an_rooms WHERE id=?',id);
    const actors=ids.slice(0,2).map(k=>[k,db.get('SELECT created_at FROM characters WHERE id=?',k).created_at,k]);
    const parts=['rain','orbit'].map((score,i)=>({caption:'海岸接力第'+(i+1)+'首的文字。',score,gen:'ai',who:''}));
    const basis={kind:'relay',v:1,stationAt:station.created_at,facts:['角色接力特輯'],cast:actors};
    const insert=(key,meta,stamp=at,title='二重奏',segments=parts)=>
      db.run("INSERT INTO an_shows(id,room,host,title,segs,basis,gen,created_at) VALUES(?,?,?,?,?,?,'ai',?)",
        key,id,host,title,JSON.stringify(segments),typeof meta==='string'?meta:JSON.stringify(meta),stamp);
    const path='an/rooms/'+id+'/fm',library=path+'/library',lineup=path+'/lineup',shelf='an/fm/shelf';
    await api(path);
    insert(sid,basis);
    insert('sh_legacy',{},at-1,'紙上城',[{text:'有一條路，通往太陽。',who:host,gen:'ai'}]);
    const ref={id:sid,at,i:0};
    const pick={...ref,room:id,roomAt:station.created_at,i:1};
    const set=async(op,values={})=>api(library,{op,...ref,...values,rev:(await api(library)).rev});
    await set('mark',{i:1});await set('later');await set('progress',{i:1,done:false});
    const list=async()=>api(lineup,{v:1,op:'preview',offset:0});
    const preview=await list();
    const body={v:1,tab:'marks',kind:'all',text:''};
    const search={v:1,tab:'search',text:'海岸接力',kind:'special'};
    const local=()=>api(path+'/search',{text:'海岸接力'});
    const response=async(url,p,method='POST')=>(await fetch('/api/'+url,p===undefined?{}:{
      method,headers:{'content-type':'application/json'},body:JSON.stringify(p)})).status;
    const view=await api(path);
    const found=await api(shelf,search);
    const clip=await api(path+'/recording/'+sid);
    const actor=db.get('SELECT * FROM characters WHERE id=?',guest);
    const hidden=[];
    async function invisible(label,full=false){
      const status=await api(path+'?limit=1');
      const episode=await response(path+'/episode/'+sid);
      const lib=await api(library);
      const playlist=await list();
      const wide=await api(shelf,search);
      const hits=await local();
      hidden.push({label,status:{count:status.count,more:status.more,ids:status.shows.map(s=>s.id)},episode,
        refs:lib.later.length+lib.history.length+lib.marks.length,playlist:playlist.total,hits:hits.items.length,
        across:wide.items.length,snippet:/二重奏|海岸接力|sh_rt_/.test(JSON.stringify([lib,hits,wide,playlist,status.shows]))});
      if(full){
        return Promise.all([response(path+'/recording/'+sid),response(shelf,{...body,pick}),
          response(lineup,{v:1,op:'episode',token:preview.token,index:0}),
          response('an/fm/shows/'+sid+'/played',{}),response('an/fm/shows/'+sid,{},'DELETE'),
          response(library,{rev:lib.rev,...ref,op:'progress',i:1,done:true})]);
      }
    }
    db.run("INSERT INTO an_blocks(target,kind,created_at) VALUES(?,'block',?)",guest,at);
    const refused=await invisible('blocked',true);
    db.run("UPDATE an_blocks SET kind='mute' WHERE target=?",guest);await invisible('muted');
    db.run('DELETE FROM an_blocks WHERE target=?',guest);
    db.run('UPDATE an_rooms SET cfg=? WHERE id=?',JSON.stringify({muted:{[guest]:at}}),id);
    await invisible('station');
    db.run('UPDATE an_rooms SET cfg=? WHERE id=?',station.cfg,id);
    db.run('UPDATE characters SET created_at=created_at+1 WHERE id=?',guest);
    await invisible('recreated');
    db.run('UPDATE characters SET created_at=? WHERE id=?',actor.created_at,guest);
    db.run('UPDATE an_accounts SET active=0 WHERE id=?',guest);
    await invisible('inactive');
    db.run('UPDATE an_accounts SET active=1 WHERE id=?',guest);
    for(const change of [{blocked:true},{blockedMe:{until:at+1000}},{blockedMe:{}}]){
      db.run('UPDATE characters SET data=? WHERE id=?',JSON.stringify({...JSON.parse(actor.data),...change}),guest);
      await invisible('private block');
    }
    db.run('UPDATE characters SET data=? WHERE id=?',actor.data,guest);
    db.setSetting('an:castDirty',true);await invisible('stale');
    db.setSetting('an:castDirty',false);
    const returned=await api(shelf,{...body,pick});
    const restored=await api(library);
    await api('an/fm/shows/'+sid,{},'DELETE');
    const deleted=await api(path+'?deleted=1');
    db.run('UPDATE an_accounts SET mine=0 WHERE id=?',guest);
    const deniedTrash=await api(path+'?deleted=1');
    const undo=await response('an/fm/shows/'+sid+'/restore',{});
    db.run('UPDATE an_accounts SET mine=1 WHERE id=?',guest);
    await api('an/fm/shows/'+sid+'/restore',{});
    for(const [n,bad] of ['{',null,{},[],{...basis,cast:[actors[0],null]},{...basis,stationAt:0}].entries())
      insert('sh_rt_bad'+n,bad,at+1);
    const ok=(await api(path)).shows.map(s=>s.id);
    return {ids:view.shows.map(x=>x.id),who:view.shows[0].segs.map(g=>g.who),found,clip,hidden,refused,undo,
      returned:returned.show.segs[1].text,restored:restored.marks.length,trash:[deleted.trash,deniedTrash.trash,deniedTrash.shows.length],ok};
  },fixture);
  const shows=['sh_rt_fixture','sh_legacy'];
  assert.deepEqual(result.ids,shows);
  assert.deepEqual(result.ok,shows);
  assert.deepEqual(result.who,fixture.ids.slice(0,2));
  assert.match(result.returned,/東川 · 海岸接力/);
  assert.equal(result.found.items.length,1);
  assert.equal(result.clip.parts.length,2);
  assert.doesNotMatch(JSON.stringify(result.clip),/東川|青穗|PRIVATE|sh_rt_/);
  assert.equal(result.hidden.length,9);
  for(const row of result.hidden){
    assert.deepEqual(row,{label:row.label,status:{count:1,more:null,ids:['sh_legacy']},episode:404,
      refs:0,playlist:0,hits:0,across:0,snippet:false},row.label);
  }
  assert.deepEqual(result.refused.slice(0,5),[404,409,409,404,404]);
  assert([400,404,409].includes(result.refused[5]));
  assert.deepEqual(result.trash,[1,0,0]);assert.equal(result.undo,404);assert.equal(result.restored,1);
  console.log('Relay privacy: all read paths, reactivation, blocks, trash, invalid/stale casts, no inferred exports.');
});
