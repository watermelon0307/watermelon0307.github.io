// Real local router, throwaway SQLite, no network media or speech.
import {withAngel} from '../check/angel-fixture.mjs';
import {station} from './library-data.mjs';
import assert from 'node:assert/strict';
await withAngel(async page=>{
  const data=await station(page);
  const result=await page.evaluate(async({path,id,other,episodes,otherEp})=>{
    const db=YWVecMemApp.db;
    const library=path+'/library',lineup=path+'/lineup',studio=path+'/studio';
    const read=()=>api(library);
    const preview=(offset=0)=>api(lineup,{v:1,op:'preview',offset});
    const item=(plan,index=0)=>({v:1,op:'episode',token:plan.token,index});
    const denied={};
    const fail=async(name,args,p=lineup)=>{
      const r=await fetch('/api/'+p,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(args)});
      denied[name]=r.status;
    };
    const queue=async(ref,op='later')=>api(library,{...ref,op,rev:(await read()).rev});
    const generate=async(n)=>{
      const state=await api(studio),draft={title:'晨間節目 '+n,parts:[{text:'海風吹向遠方。',score:''},{text:'',score:'garden'}]};
      const base={v:1,stationAt:state.stationAt};
      const saved=await api(studio,{...base,op:'save',rev:state.rev,draft});
      const finished=await api(studio,{...base,op:'finish',rev:saved.rev});
      const row=await api(path+'/episode/'+finished.episode);
      return {at:row.at,id:row.id,i:0};
    };
    for(const n of [23,29,0])await queue(episodes[n]);
    const empty=await preview();
    const first=await generate(1);
    await queue(first);
    const plan=await preview();
    await fail('source',{...item(plan),id:otherEp.id});
    await fail('op',{...item(plan),op:'play'});
    await fail('index',item(plan,-1));
    await fail('outside',item(plan,1));
    await fail('unavailable',item(plan),'an/rooms/'+other+'/fm/lineup');
    await fail('offset',{v:1,op:'preview',offset:1});
    await fail('missing',{v:1,op:'preview',offset:12});
    denied.profile=YWAngelRoom.fmLineup({db,current:()=>false},id,item(plan)).status;
    const state=await queue({...first,done:false},'progress');
    const played=await api(lineup,item(plan));
    const untouched=JSON.stringify(state)===JSON.stringify(await read());
    const column=()=>db.get('SELECT title,segs,played_at FROM an_shows WHERE id=?',first.id);
    const orig=column();
    db.run('UPDATE an_shows SET title=? WHERE id=?','更改後的節目',first.id);
    await fail('replaced',item(plan));
    db.run('UPDATE an_shows SET title=? WHERE id=?',orig.title,first.id);
    const change=await preview();
    db.run('UPDATE an_shows SET deleted_at=1 WHERE id=?',first.id);
    await fail('removed',item(change));
    db.run('UPDATE an_shows SET deleted_at=NULL WHERE id=?',first.id);
    const altered=JSON.parse(orig.segs);
    altered[0].song={from:'pick',ncm:89};
    db.run('UPDATE an_shows SET segs=? WHERE id=?',JSON.stringify(altered),first.id);
    const external=await preview();
    db.run('UPDATE an_shows SET segs=? WHERE id=?',orig.segs,first.id);
    const same=await preview();
    const refs=[first];
    for(let i=2;i<=13;i++){const r=await generate(i);refs.push(r);await queue(r);}
    await fail('changed',item(same));
    const group=await preview(),last=await preview(12);
    const current=await api(lineup,item(last));
    await queue({...first,neighbour:refs[1].id},'down');
    await fail('moved',item(group));
    const final=await preview();
    const prior=Date.now;
    try{
      const now=prior();
      Date.now=()=>now+4*3600000+10;
      denied.expired=YWAngelRoom.fmLineup({db,current:()=>true},id,item(final)).status;
    }finally{Date.now=prior;}
    return {denied,empty,external,refs,group,last,current:current.show.id,played:played.show.id,untouched,
      ids:final.items.map(i=>i.id),calls:sim.calls};
  },data);
  assert.deepEqual(result.denied,{source:400,op:400,index:400,outside:400,unavailable:409,offset:400,
    missing:409,profile:409,replaced:409,removed:409,changed:409,moved:409,expired:409});
  assert.equal(result.empty.total,0);
  assert.equal(result.empty.skipped,3);
  assert.equal(result.external.total,0);
  assert.equal(result.external.skipped,4);
  assert(result.untouched);
  assert.equal(result.played,result.refs[0].id);
  assert.equal(result.current,result.refs[12].id);
  assert.equal(result.group.total,13);
  assert.equal(result.group.items.length,12);
  assert.equal(result.last.items.length,1);
  assert.equal(result.last.items[0].ms,51500);
  assert.doesNotMatch(JSON.stringify(result.group),/海風吹向|private-attribution|ncm|artist/);
  assert.deepEqual(result.ids.slice(0,2),[result.refs[1].id,result.refs[0].id]);
  assert.equal(result.calls,0);
  console.log('Lineup · bounded 12+1, skipped unknown/external/story, unchanged references, isolation, reorder, expiry and progress');
},{width:390,height:844});
