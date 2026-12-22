import assert from 'node:assert/strict';
import test from 'node:test';
import vm from 'node:vm';
import {randomUUID} from 'node:crypto';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import '../../yw-voyage.js';
const app=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const lines=app.slice(app.indexOf('const ywDlKey ='),app.indexOf('const ywDreamStores ='));
const scope=o=>({line:o.line,cid:o.cid,born:o.born,created:o.created});
const change=(o,op,payload)=>({...scope(o),revision:o.revision,key:randomUUID(),op,payload});
const run=(o,k,c=0)=>change(o,'step',{path:k,stop:o.state.paths[k]||0,choice:c});
function scenario(t){
  const raw=new DatabaseSync(':memory:');
  t.after(()=>raw.close());
  raw.exec('CREATE TABLE settings(key TEXT PRIMARY KEY,value TEXT)');
  const env={ok:true,write:true,fail:false,clock:1766024100000,tickets:[],save:[],
    chars:[{id:'a',createdAt:55,name:'雫'},{id:'b',createdAt:56,name:'雫'}]};
  const db={
    all:(q,...args)=>raw.prepare(q).all(...args),
    get:(q,...args)=>raw.prepare(q).get(...args),
    run:(q,...args)=>{
      if(env.fail&&q.includes('UPDATE world_journals'))throw Error('disk full');
      return raw.prepare(q).run(...args);
    },
    tx(fn){raw.exec('BEGIN');try{const v=fn();raw.exec('COMMIT');return v}catch(e){raw.exec('ROLLBACK');throw e}},
    setSetting(k,v){db.run('INSERT OR REPLACE INTO settings(key,value) VALUES(?,?)',k,JSON.stringify(v))},
    getSetting(k,b){const r=db.get('SELECT value FROM settings WHERE key=?',k);return r?JSON.parse(r.value):b}
  };
  const store=new Map();
  const ls={getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
  const dreams=vm.runInNewContext(lines+'\nywDreamStore({db},{ls:()=>ls,now})',{db,ls,now:()=>env.clock++});
  const host={db,current:()=>env.ok,writable:()=>env.write,ready:()=>dreams.where()==='db',
    available:()=>dreams.peek()==='db',actors:()=>env.chars,actor:id=>env.chars.find(c=>c.id===id),
    permitted:ch=>!ch.disabled,now:()=>env.clock,addLine:dreams.addTrip,offer:()=>env.ticket||null,
    consume:k=>{if(env.ticket?.token===k)env.ticket=null},changed:(o,key)=>env.save.push([o.revision,key])};
  const trips=YWVoyage.open(host);
  const make=(idx=0)=>({cid:env.chars[idx].id,born:env.chars[idx].createdAt,key:randomUUID(),title:'同一個世界',confirm:true});
  return {db,env,store,ls,dreams,host,trips,make,start:(idx=0)=>trips.create(make(idx)),raw};
}
test('old lines read-only on entry, new blank line with one immutable key, dream cache refresh',t=>{
  const {env,db,ls,dreams,trips,make}=scenario(t);
  const old={id:'old',cid:'a',at:7,upd:7,world:{tpl:'old',name:'舊城'},saga:{text:'PRIVATE'},msgs:[{r:'u',t:'TOP SECRET'}]};
  const orig=JSON.stringify({v:1,dreams:[old]});
  ls.setItem(dreams.KEY,orig);
  const l=trips.listing();
  assert.equal(l.lines[0].line,old.id);
  const before=JSON.parse(dreams.storage.getItem(dreams.KEY));
  assert.deepEqual(before.dreams,[old]);
  assert.equal(db.get("SELECT 1 FROM sqlite_master WHERE name='world_journals'"),undefined);
  const req=make();
  assert.throws(()=>trips.create({...req,confirm:false}));
  const blank=trips.create(req);
  assert.deepEqual(blank,trips.create(req));
  assert.equal(trips.listing().lines.length,2);
  assert.throws(()=>trips.create({...req,title:'偷偷改名'}),/version_changed/);
  const after=JSON.parse(dreams.storage.getItem(dreams.KEY));
  assert.equal(after.dreams[0].id,blank.line);
  assert.deepEqual(after.dreams[0].msgs,[]);
  assert.deepEqual(after.dreams[1],old);
  assert.equal(ls.getItem(dreams.KEY),orig);
  const out=JSON.stringify([trips.load(l.lines[0]),trips.listing(),blank]);
  assert(!out.includes('PRIVATE')&&!out.includes('TOP SECRET'));
  assert.equal(env.save.length,0);
});
test('same names never alias. Disable, archive, restore and character reuse all recheck access',t=>{
  const {env,start,trips,db,host}=scenario(t);
  const [a,b,c]=[start(),start(),start(1)];
  const op=run(a,'peak');
  const v=trips.update(op);
  assert.equal(v.revision,1);
  assert(!trips.load(b).state.album.length&&!trips.load(c).state.album.length);
  assert.equal(trips.visible(a.cid,op.key),true);
  assert.equal(trips.visible(c.cid,op.key),false);
  for(const patch of [{cid:'b'},{born:12},{created:2},{line:b.line,cid:'b'}]){
    assert.throws(()=>trips.load({...scope(a),...patch}),/line_unavailable/);
  }
  env.chars[0].disabled=true;
  assert.equal(trips.listing().lines.length,1);
  assert.throws(()=>trips.update(op),/line_unavailable/);
  assert(!trips.visible(a.cid,op.key));
  env.chars[0].disabled=false;
  db.run('UPDATE dl_lines SET arc=? WHERE id=?',123,a.line);
  assert.equal(trips.listing().lines.length,2);
  assert.throws(()=>trips.load(a),/line_unavailable/);
  assert(!trips.visible(a.cid,op.key));
  db.run('UPDATE dl_lines SET arc=NULL WHERE id=?',a.line);
  const restored=YWVoyage.open(host).load(a);
  assert.deepEqual(restored,{...a,revision:v.revision,state:v.state});
  assert.equal('fresh' in restored,false);
  env.chars[0].createdAt++;
  assert.throws(()=>trips.load(a),/line_unavailable/);
  assert.throws(()=>trips.load({...a,born:env.chars[0].createdAt}),/line_unavailable/);
  assert(!trips.visible(a.cid,op.key));
  env.ok=false;
  assert.throws(()=>trips.listing(),/profile_changed/);
});
test('same receipt is idempotent, stale pages and failed saves preserve current notes',t=>{
  const {env,start,trips,db}=scenario(t);
  const a=start(),p=run(a,'tide'),v=trips.update(p);
  assert.deepEqual(trips.update(p),{...v,duplicate:true});
  assert.throws(()=>trips.update({...p,payload:{...p.payload,choice:1}}),/version_changed/);
  assert.throws(()=>trips.update(run(a,'tide',1)),/version_changed/);
  assert.throws(()=>trips.update(run(v,'lights')),/locked/);
  assert.throws(()=>trips.update(change(v,'step',{path:'tide',stop:3,choice:0})),/version_changed/);
  assert.equal(env.save.length,1);
  const save=change(v,'write',{code:'tide00',note:'<b>離開碼頭</b>'});
  env.write=false;
  assert.throws(()=>trips.update(save),/profile_changed/);
  env.write=true;env.fail=true;
  assert.throws(()=>trips.update(save),/disk full/);
  env.fail=false;
  assert.equal(trips.load(a).state.album[0].note,'');
  const done=trips.update(save);
  assert.throws(()=>trips.update(p),/version_changed/);
  assert.deepEqual(trips.load(v).state,done.state);
  assert.throws(()=>trips.update(change(done,'write',{code:'tide00',note:'x'.repeat(281)})));
  assert(trips.visible(a.cid,p.key));
  db.run('UPDATE world_journals SET data=? WHERE line=?','{"v":2}',a.line);
  assert.throws(()=>trips.load(a),/newer_journal/);
  assert.throws(()=>trips.update(save),/newer_journal/);
  assert.equal(db.get('SELECT data FROM world_journals').data,'{"v":2}');
});
test('all 40 original branch choices, replays and 11 external stamps, with persistent history',t=>{
  const {env,start,trips,host}=scenario(t);
  let a=start(),refs=[];
  // Both forks and each ending of every story remain reachable.
  for(const k of YWVoyage.catalog.trails)for(let i=0;i<2;i++)for(let j=0;j<2;j++){
    for(const [stop,c] of [[0,i],[i+1,j],[3,i],[4,j]]){
      assert.equal(a.state.paths[k]||0,stop);
      const cmd=run(a,k,c);
      a=trips.update(cmd);
      if(a.fresh)refs.push(cmd.key);
      assert.equal(a.code,k+stop+c);
    }
  }
  assert.equal(a.state.album.length,40);
  assert(refs.every(k=>trips.visible(a.cid,k)));
  const C=YWVoyage.catalog;
  for(const code of [...C.cities.map(k=>'city-'+k),...C.rooms.map(k=>'room-'+k)]){
    const req=change(a,'collect',{code,token:randomUUID()});
    assert.throws(()=>trips.update(req),/expired_card/);
    env.ticket={...req.payload,code:'room-christmas'};
    if(code!=='room-christmas')assert.throws(()=>trips.update(req),/expired_card/);
    env.ticket=req.payload;
    a=trips.update(req);
    assert.equal(env.ticket,null);
    assert.deepEqual(trips.update(req),{...a,duplicate:true});
    env.ticket={code,token:randomUUID()};
    assert.throws(()=>trips.update(change(a,'collect',env.ticket)),/already_collected/);
    env.ticket=null;
  }
  assert.equal(a.state.album.length,51);
  for(const card of a.state.album)a=trips.update(change(a,'write',{code:card.code,note:'花'.repeat(280)}));
  assert.deepEqual(YWVoyage.open(host).load(a).state,a.state);
  assert(refs.every(k=>trips.visible(a.cid,k)));
});
test('home grid collisions, rotation, trophy unlocks, day clock and no neglect penalties',t=>{
  const {env,start,trips}=scenario(t);
  let a=start();
  const place=layout=>change(a,'decorate',{layout,lamp:true,weather:'sunset',pet:'fox'});
  for(const item of [[['desk',5,0,0]],[['lamp',4,1,3],['desk',3,1,0]],[['stool',3,3,1],['stool',2,0,0]],
    [['constructor',0,0,0]],[['buoy',1,1,0]],[[null,1,2,0]],[['desk',1,2.2,0]],[['mat',0,-1,2]]]){
    assert.throws(()=>trips.update(place(item)),/invalid_layout/);
  }
  a=trips.update(place([['desk',5,0,1]]));
  assert.throws(()=>trips.update(change(a,'water',{})),/pot_missing/);
  for(let i=0;i<4;i++)a=trips.update(run(a,'tide',1));
  a=trips.update(place([['plant',1,1,1],['buoy',4,2,0]]));
  for(let i=0;i<6;i++){
    a=trips.update(change(a,'water',{}));
    assert.equal(a.state.home.water,i+1);
    env.clock-=86400000;
    assert.throws(()=>trips.update(change(a,'water',{})),/watered|blooming/);
    env.clock+=86400000*3;
  }
  assert.throws(()=>trips.update(change(a,'water',{})),/blooming/);
  env.clock+=400*86400000;
  assert.equal(trips.load(a).state.home.water,6);
  assert.equal(start().state.home.water,0);
});
test('storage rollback, unknown formats and arbitrary payloads cannot bypass travel rules',t=>{
  const {store,start,trips,host}=scenario(t);
  const bad=YWVoyage.open({...host,ready:()=>false});
  assert.throws(()=>bad.listing(),/dream_store/);
  const a=start();
  for(const body of [null,'',{},[],{...a,role:'op'},change(a,'collect',{code:'forged',token:randomUUID()}),
    change(a,'step',{choice:false,path:'peak',stop:0}),change(a,'step',{choice:0,path:'__proto__',stop:0}),
    change(a,'step',{choice:0,path:'peak',stop:0,tool:'send'}),change(a,'publish',{}),
    change(a,'write',{code:'tide00',note:'unearned'}),change(a,'water',{tool:'pay'})])
    assert.throws(()=>trips.update(body));
  assert.equal(store.size,0);
  assert.equal(trips.load(a).revision,0);
});
test('a kept local file is never replaced on a parse error',t=>{
  const {store,dreams,trips,make}=scenario(t);
  store.set(dreams.KEY,'{invalid');
  assert.throws(()=>trips.listing(),/dream_store/);
  assert.throws(()=>trips.create(make()),/dream_store/);
  assert.equal(store.get(dreams.KEY),'{invalid');
});

test('manual journal removal requires the tombstone, no live or archived row and a current receipt',t=>{
  const {env,start,db,trips,dreams}=scenario(t);
  const one=start(),two=start();
  const ticket=run(one,'tide',0);
  trips.update(ticket);
  trips.update(run(two,'peak'));
  const before=dreams.storage.getItem(dreams.KEY);
  assert.deepEqual(trips.retired().items,[]);
  db.setSetting('dl:gone',[one.line]);
  db.run('UPDATE dl_lines SET arc=? WHERE id=?',123,one.line);
  assert.equal(trips.listing().retired,false);
  db.run('UPDATE dl_lines SET arc=NULL WHERE id=?',one.line);
  db.setSetting('dl:gone',[]);
  db.run('DELETE FROM dl_lines WHERE id=?',one.line);
  assert.equal(trips.listing().retired,false);
  db.setSetting('dl:gone',[one.line]);
  assert.equal(trips.listing().retired,true);
  const list=trips.retired();
  assert.equal(list.items.length,1);
  const [row]=list.items;
  assert.deepEqual(Object.keys(row).sort(),['created','key','line','revision','updated']);
  assert.equal(row.key,ticket.key);
  const cmd={...row,confirm:true};
  for(const patch of [{confirm:false},{revision:2},{key:randomUUID()},{line:two.line},{cid:one.cid}])
    assert.throws(()=>trips.remove({...cmd,...patch}));
  env.write=false;
  assert.throws(()=>trips.remove(cmd),/profile_changed/);
  env.write=true;
  // A restore may finish after opening the dialog but before pressing Delete.
  db.run("UPDATE settings SET value=? WHERE key='dl:rev'",'190');
  dreams.storage.setItem(dreams.KEY,before);
  assert.throws(()=>trips.remove(cmd),/version_changed/);
  assert.equal(trips.load(one).state.album[0].code,'tide00');
  const doc=JSON.parse(before);
  doc.dreams=doc.dreams.filter(o=>o.id!==one.line);
  dreams.storage.setItem(dreams.KEY,JSON.stringify(doc));
  assert.equal(trips.remove(cmd).removed,true);
  assert.throws(()=>trips.remove(cmd),/version_changed/);
  assert.equal(trips.listing().retired,false);
  assert.equal(trips.load(two).state.album[0].code,'peak00');
  assert.equal(db.get('SELECT count(*) n FROM world_journals').n,1);
  assert.equal(db.get('SELECT count(*) n FROM dl_lines').n,1);
});

test('five complete catalogues, original routes, world offers and unlocks agree with the saved schema', async()=>{
  const root=new URL('../../os/voyage/',import.meta.url);
  const s=readFileSync(new URL('strings.mjs',root),'utf8');
  const fields=s.slice(s.indexOf('const rows=')+12,s.indexOf('`.trim().split')).trim().split('\n').map(line=>line.split('|'));
  assert(fields.length>=290);
  const labels=new Map();
  for(const row of fields){
    assert.equal(row.length,5);
    assert(!labels.has(row[0]),row[0]+' is duplicated');
    assert(row.every(x=>x.trim().length));
    labels.set(row[0],row);
  }
  for(const file of ['app','home','views','stops']){
    const body=readFileSync(new URL(file+'.mjs',root),'utf8');
    for(const [,term] of body.matchAll(/'([^'\\\n]*)'/gu)){
      if(/[\p{Script=Han}]/u.test(term))assert(labels.has(term),file+' missing '+term);
    }
  }
  const {t}=await import(new URL('strings.mjs',root));
  const {places,rooms,cities,goods,skies,entry}=await import(new URL('stops.mjs',root));
  const {catalog}=YWVoyage;
  const eq=(o,x)=>assert.deepEqual(Object.keys(o).sort(),[...x].sort());
  eq(places,catalog.trails);eq(rooms,catalog.rooms);eq(cities,catalog.cities);
  eq(skies,catalog.weather);eq(goods,Object.keys(catalog.furniture));
  try{
    for(const [i,locale] of ['zh-Hant','zh-Hans','ja','ko','en'].entries()){
      globalThis.WarmthI18n={lang:()=>locale};
      for(const [key,row] of labels)assert.equal(t(key),row[i]);
      const moves=[];
      for(const [key,region] of Object.entries(places)){
        assert.equal(region.stops.length,5);
        for(const [n,stop] of region.stops.entries()){
          assert.equal(stop.length,6);
          for(const choice of [0,1]){
            const item=entry(key+n+choice);
            assert.equal(item.action,t(stop[2+choice*2]));
            assert.equal(item.result,t(stop[3+choice*2]));
            moves.push(item);
          }
        }
      }
      moves.push(...catalog.cities.map(k=>entry('city-'+k)),...catalog.rooms.map(k=>entry('room-'+k)));
      assert.equal(moves.length,51);
      assert(moves.every(a=>a.area&&a.name&&a.action&&a.result));
    }
  }finally{delete globalThis.WarmthI18n}
});

import * as coast from '../../os/city/engine.mjs';
import * as grid from '../../os/city/grid.mjs';

test('city opens old journals read-only, uses a nullable extension and shares stamps, notes and receipts',t=>{
  const {trips,start,db,env}=scenario(t);
  const read=o=>trips.coast(scope(o),coast);
  const act=(o,k,p)=>trips.coast(change(o,k,p),coast);
  let a=start(),b=start(1);
  assert.deepEqual(read(a).coast,coast.initial());
  assert.equal(db.get("SELECT 1 FROM sqlite_master WHERE name='world_journals'"),undefined);
  a=trips.update(run(a,'tide'));
  assert(!db.all('PRAGMA table_info(world_journals)').some(v=>v.name==='coast'));
  const before=JSON.stringify(a.state);
  const ticket=change(a,'ride',{area:1});
  a=trips.coast(ticket,coast);
  assert.equal(a.coast.at,grid.pins[8].at);
  assert.equal(JSON.stringify(a.state),before);
  assert.equal(trips.coast(ticket,coast).duplicate,true);
  assert.throws(()=>trips.coast({...ticket,payload:{area:2}},coast),/version_changed/);
  assert.throws(()=>trips.update(ticket),/version_changed/);
  assert.deepEqual(read(b).coast,coast.initial());
  b=trips.update(run(b,'peak'));
  assert.equal(db.get('SELECT coast FROM world_journals WHERE line=?',b.line).coast,null);
  assert.deepEqual(read(b).coast,coast.initial());
  for(const n of [9,10,11,8]){
    const moves=grid.routes(a.coast.at).path(grid.pins[n].at);
    a=act(a,'walk',{moves});
  }
  assert.throws(()=>act(a,'district',{area:2,confirm:true}),/platform/);
  const stamp=change(a,'district',{area:1,confirm:true});
  const prev=env.save.length;
  a=trips.coast(stamp,coast);
  assert.equal(env.save.length,prev+1);assert.equal(env.save.at(-1)[1],stamp.key);
  assert(a.fresh);assert.equal(a.code,'city-alley');
  assert.equal(trips.coast(stamp,coast).duplicate,true);
  assert.equal(env.save.length,prev+1);
  assert(trips.visible(a.cid,stamp.key));
  assert.equal(a.state.album.length,2);
  assert.equal(YWVoyage.catalog.unlocked(a.state,'city'),true);
  const copy=trips.update(change(a,'write',{code:'city-alley',note:'一張老車票'}));
  assert.throws(()=>act(a,'ride',{area:2}),/version_changed/);
  assert.throws(()=>act(copy,'district',{area:1,confirm:true}),/already_collected/);
  env.ticket={code:'city-alley',token:randomUUID()};
  assert.throws(()=>trips.update(change(copy,'collect',env.ticket)),/already_collected/);
  assert.equal(read(copy).state.album[0].note,'一張老車票');
  assert.deepEqual(read(copy).coast,a.coast);
  assert(!('coast' in trips.load(scope(a))));
  assert(!JSON.stringify(trips.listing()).includes('一張老車票'));
  assert.equal(read(b).state.album.length,1);
});
test('permission changes, newer format, event scope and interrupted city writes preserve both records',t=>{
  const {trips,start,db,env}=scenario(t);
  const a=start(),read=()=>trips.coast(scope(a),coast);
  const changeCity=change(a,'rest',{hour:17});
  env.fail=true;
  assert.throws(()=>trips.coast(changeCity,coast),/disk full/);
  assert.equal(db.get("SELECT 1 FROM sqlite_master WHERE name='world_journals'"),undefined);
  env.fail=false;
  env.write=false;assert.throws(()=>trips.coast(changeCity,coast),/profile_changed/);
  env.write=true;
  const b=trips.coast(changeCity,coast);
  env.chars[0].disabled=true;
  assert.throws(read,/line_unavailable/);
  assert.throws(()=>trips.coast(change(b,'ride',{area:2}),coast),/line_unavailable/);
  env.chars[0].disabled=false;
  for(const patch of [{cid:'b'},{created:17},{born:731}])
    assert.throws(()=>trips.coast({...scope(a),...patch},coast),/line_unavailable/);
  const save=db.get('SELECT * FROM world_journals WHERE line=?',a.line);
  env.fail=true;
  assert.throws(()=>trips.coast(change(b,'ride',{area:2}),coast),/disk full/);
  assert.deepEqual(db.get('SELECT * FROM world_journals WHERE line=?',a.line),save);
  env.fail=false;
  db.run('UPDATE world_journals SET coast=? WHERE line=?','{"v":307}',a.line);
  assert.throws(read,/newer_coast/);
  assert.throws(()=>trips.coast(change(b,'rest',{hour:7}),coast),/newer_coast/);
  assert.equal(trips.update(run(b,'tide')).revision,b.revision+1);
  assert.equal(db.get('SELECT coast FROM world_journals WHERE line=?',a.line).coast,'{"v":307}');
});

test('an explicit deleted-world cleanup checks the private city version before deleting anything',t=>{
  const {start,db,trips}=scenario(t);
  const one=start();
  const state=trips.coast(change(one,'ride',{area:5}),coast);
  db.run('DELETE FROM dl_lines WHERE id=?',one.line);
  db.setSetting('dl:gone',[one.line]);
  const request={...trips.retired().items[0],confirm:true};
  assert.throws(()=>trips.remove(request),/newer_coast/);
  db.run('UPDATE world_journals SET coast=? WHERE line=?','{"v":77}',one.line);
  assert.throws(()=>trips.remove(request,coast),/newer_coast/);
  db.run('UPDATE world_journals SET coast=? WHERE line=?',JSON.stringify(state.coast),one.line);
  assert.equal(trips.remove(request,coast).removed,true);
  assert.equal(trips.retired().items.length,0);
});

test('a ferry uses one existing character line, revision and clock, and stays private from other lines',t=>{
  const {trips,start,db,env}=scenario(t);
  let a=start(),b=start(1);
  const read=o=>trips.coast(scope(o),coast);
  const act=(op,payload)=>a=trips.coast(change(a,op,payload),coast);
  a=read(a);
  act('ride',{area:3});
  act('accept',{id:1});
  const city=a.coast,initial=structuredClone(a.state),earlier=env.save.length;
  assert(!db.all('PRAGMA table_info(world_journals)').some(r=>r.name==='tide'));
  const startSailing=change(a,'tide-embark',{confirm:true});
  a=trips.coast(startSailing,coast);
  assert.equal(a.coast.clock,city.clock+90);
  assert.equal(a.coast.at,city.at);
  assert.equal(trips.coast(startSailing,coast).duplicate,true);
  assert.equal(env.save.length,earlier+1);
  assert.equal(trips.load(scope(a)).tide,undefined);
  assert.deepEqual(a.state,initial);
  assert.equal(read(b).tide,undefined);
  assert.throws(()=>trips.coast({...startSailing,key:randomUUID()},coast),/version_changed/);
  assert.throws(()=>act('walk',{moves:'N'}),/version_changed/);
  assert.throws(()=>act('tide-ride',{area:2,clock:0}),/invalid_coast/);
  act('tide-ride',{area:2});
  act('tide-accept',{id:8});
  act('rest',{hour:17});
  act('style',{face:a.coast.face.map(()=>0)});
  assert.deepEqual(read(a),a);
  const tide=a.tide;
  const trail=run(a,'tide');
  a=trips.update(trail);
  assert.deepEqual(read(a).tide,tide);
  assert.throws(()=>trips.coast({...scope(a),cid:b.cid,born:b.born},coast),/line_unavailable/);
  env.chars[0].disabled=true;
  assert.throws(()=>read(a),/line_unavailable/);
  assert.throws(()=>act('tide-return',{confirm:true}),/line_unavailable/);
  env.chars[0].disabled=false;
  act('tide-return',{confirm:true});
  assert.equal(a.tide.away,false);
  assert.deepEqual(a.coast.task,city.task);
  assert.deepEqual(a.coast.face,Array(13).fill(0));
  assert.equal(a.coast.at,city.at);
  act('ride',{area:2});
  act('tide-embark',{confirm:true});
  assert.deepEqual(a.tide,tide);
  assert.equal(a.coast.at,grid.pins[16].at);
  assert.equal(read(b).tide,undefined);
  assert.deepEqual(env.save.map(([,key])=>key).filter(Boolean),[trail.key]);
});
test('a failed island write rolls back its new column, ticket and city clock together',t=>{
  const {trips,start,db,env}=scenario(t);
  const read=o=>trips.coast(scope(o),coast);
  const a=trips.coast(change(start(),'ride',{area:4}),coast);
  const before=db.get('SELECT * FROM world_journals'),n=env.save.length;
  const move=change(a,'tide-embark',{confirm:true});
  const saved=db.run;
  db.run=(q,...args)=>{
    const result=saved(q,...args);
    if(q.includes('UPDATE world_journals SET tide='))throw Error('interrupted');
    return result;
  };
  assert.throws(()=>trips.coast(move,coast),/interrupted/);
  db.run=saved;
  assert.equal(read(a).tide,undefined);
  assert.deepEqual(db.get('SELECT * FROM world_journals'),before);
  assert.equal(env.save.length,n);
  const next=trips.coast(move,coast);
  assert.equal(next.revision,a.revision+1);
  assert.equal(read(a).tide.away,true);
  db.run('UPDATE world_journals SET tide=?','{"v":99}');
  assert.throws(()=>read(a),/newer_coast/);
  assert.throws(()=>trips.coast(change(next,'style',{face:next.coast.face}),coast),/newer_coast/);
  assert.equal(db.get('SELECT tide FROM world_journals').tide,'{"v":99}');
});
