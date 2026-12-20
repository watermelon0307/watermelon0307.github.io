// Loopback-only profile with the full SQLite router. No media, model, or cloud.
import assert from 'node:assert/strict';
import {withAngel} from '../check/angel-fixture.mjs';

import {station} from './library-data.mjs';

export async function checkLibrary(page){
  const params=await station(page);
  const result=await page.evaluate(async({path,episodes:eps,id,other,otherEp})=>{
    const db=YWVecMemApp.db,lib=path+'/library',first=await api(lib),cases=[];
    const raw=async(name,url,b)=>{
      const r=await fetch('/api/'+url,b===undefined?{}:{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(b)});
      cases.push([name,r.status]);
      return r.json();
    };
    let s=first;
    const change=async(op,p)=>s=await api(lib,{rev:s.rev,...p,op});
    const query=async text=>(await api(path+'/search',{text})).items.map(h=>[h.id,h.i]);
    const found=await Promise.all(['燈 塔','木棉','第一班','明信片','沒寫過'].map(query));
    await raw('other',path+'/episode/'+otherEp.id);
    await raw('other-write',lib,{rev:0,op:'later',...otherEp});
    await raw('bad part',lib,{rev:0,op:'mark',...eps[0],i:99});
    await raw('bad type',lib,{rev:0,op:'mark',...eps[0],i:'1'});
    await raw('mark premature',lib,{rev:0,op:'progress',...eps[0],done:true});
    await raw('bad timestamp',lib,{rev:0,op:'mark',...eps[0],at:eps[1].at});
    await raw('empty search',path+'/search',{text:'  '});
    await change('progress',{...eps[0],i:1,done:false});
    const progress=await api(lib);
    await raw('stale',lib,{rev:0,op:'progress',...eps[0],i:2,done:true});
    await change('mark',{...eps[0],i:1});
    await change('mark',{...eps[0],i:1});
    await change('mark',{...eps[0],i:2});
    for(const n of [1,1,0,29])await change('later',eps[n]);
    const before=await api(lib);
    await change('down',{...eps[1],neighbour:eps[0].id});
    await change('up',{...eps[29],neighbour:eps[1].id});
    const order=s.later.map(i=>i.id);
    await api('an/fm/shows/'+eps[0].id,{},'DELETE');
    const gone=await api(lib);
    await raw('deleted read',path+'/episode/'+eps[0].id);
    await raw('deleted write',lib,{op:'later',...eps[0],rev:s.rev});
    await raw('neighbour changed',lib,{op:'up',...eps[29],neighbour:eps[0].id,rev:s.rev});
    await api('an/fm/shows/'+eps[0].id+'/restore',{});
    const restored=await api(lib);
    await change('remove',eps[1]);
    await change('unmark',{...eps[0],i:2});
    await change('progress',{...eps[0],i:2,done:true});
    const done=s.history[0].done;
    await change('remember',{on:false});
    await raw('off',lib,{op:'progress',...eps[0],rev:s.rev,i:0,done:false});
    await raw('no confirmation',lib,{op:'clear',rev:s.rev});
    await change('clear',{confirm:true});
    const legacy=await api('an/fm/shows/'+eps[0].id+'/played',{});
    const old=db.get('SELECT played_at FROM an_shows WHERE id=?',eps[0].id).played_at;
    const otherLibrary=await api('an/rooms/'+other+'/fm/library');
    const key='an:fm.listen.'+id,data=db.getSetting(key,null);
    db.setSetting(key,{v:99});
    await raw('future',lib,{op:'clear',confirm:true,rev:0});
    const untouched=db.getSetting(key,null);
    db.setSetting(key,data);
    const blocked=YWAngelRoom.fmLibrary({db,current:()=>false},id,{op:'clear',rev:s.rev,confirm:true});
    const libraryRefs=[];
    db.tx(()=>{
      for(let n=0;n<306;n++){
        const ep='long_'+n,at=sim.now-360000-n;
        const text='看海。'.repeat(44)+'🌊遠 道、而來的訪客。'+'讀書。'.repeat(78);
        db.run('INSERT INTO an_shows (id,room,host,title,segs,basis,gen,created_at) VALUES (?,?,?,?,?,?,?,?)',
          ep,id,'piano','長節目 '+n,JSON.stringify([{who:'piano',text}]),'{}','ai',at);
        libraryRefs.push({id:ep,at,i:0});
      }
    });
    const match=await api(path+'/search',{text:'遠道而來'});
    db.setSetting(key,{...data,history:libraryRefs,marks:libraryRefs.slice().reverse(),later:libraryRefs});
    let batches=0,individual=0;
    const counted=new Proxy(db,{get(target,k) {
      if(k==='all'||k==='get')return (sql,...args)=>{
        if(/FROM an_shows/.test(sql)){
          if(/id IN/.test(sql))batches++;
          if(/id = \?/.test(sql))individual++;
        }
        return target[k](sql,...args);
      };
      return Reflect.get(target,k,target);
    }});
    const big=YWAngelRoom.fmLibrary({db:counted,current:()=>true},id);
    const load={batches,individual,match:match.items.length,excerpt:match.items[0]?.preview,
      counts:[big.history?.length,big.later?.length,big.marks?.length],
      order:[big.history?.[0]?.id,big.later?.[150]?.id,big.marks?.[0]?.id]};
    db.setSetting(key,data);
    db.run("UPDATE an_rooms SET deleted_at=5 WHERE id=?",id);
    await raw('station gone',lib);await raw('station search',path+'/search',{text:'燈塔'});
    const left=db.getSetting(key,null);
    YWAngel.rollbackStep(db,'fm');
    return {load,first,found,before,progress,order,gone,restored,cases,done,legacy,old,s,otherLibrary,untouched,
      blocked:blocked.status,stored:left,cleaned:db.getSetting(key,null),calls:sim.calls};
  },params);
  const r=result,empty={v:1,rev:0,remember:true,history:[],later:[],marks:[]};
  assert.match(r.load.excerpt,/^….*🌊遠 道、而來.*…$/);
  assert.equal(r.load.match,306);
  assert.deepEqual(r.load.counts,[306,306,306]);
  assert.deepEqual(r.load.order,['long_0','long_150','long_305']);
  assert.equal(r.load.individual,0);
  assert.equal(r.load.batches,3);
  console.log('306 episodes, 918 references, 3 batched reads. Excerpts matched beyond character 132.');
  assert.deepEqual(r.first,empty);assert.deepEqual(r.otherLibrary,empty);
  assert.deepEqual(r.found,[[['show_29',2]],[['show_23',1]],[['show_23',1]],[['show_25',0]],[]]);
  assert.deepEqual(r.cases,[['other',404],['other-write',404],['bad part',400],['bad type',400],
    ['mark premature',400],['bad timestamp',404],['empty search',400],['stale',409],
    ['deleted read',404],['deleted write',404],['neighbour changed',409],['off',409],
    ['no confirmation',400],['future',409],['station gone',404],['station search',404]]);
  assert.equal(r.progress.history[0].i,1);assert.equal(r.progress.history[0].done,false);
  assert.equal(r.before.marks.length,2);
  assert.deepEqual(r.before.later.map(x=>x.id),['show_1','show_0','show_29']);
  assert.deepEqual(r.order,['show_0','show_29','show_1']);
  assert.deepEqual(r.gone.marks,[]);assert.deepEqual(r.gone.history,[]);
  assert.deepEqual(r.gone.later.map(x=>x.id),['show_29','show_1']);
  assert.deepEqual(r.restored.marks,r.before.marks);assert.equal(r.done,true);
  assert.equal(r.legacy.recorded,false);assert.equal(r.old,null);assert.deepEqual(r.s.history,[]);
  assert.equal(r.s.marks.length,1);assert.equal(r.s.later.length,2);
  assert.deepEqual(r.untouched,{v:99});assert.equal(r.blocked,409);
  assert.doesNotMatch(JSON.stringify(r.stored),/燈塔|琴|木棉|書店|private|http|preview/);
  assert.equal(r.cleaned,null);assert.equal(r.calls,0);
  console.log('Personal FM. Real local routes, station boundaries, soft deletion, stale order, late progress, opt-out, private queries and migration rollback passed.');
}

await withAngel(checkLibrary);
