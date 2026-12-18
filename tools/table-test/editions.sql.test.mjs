// One physical PostgreSQL, real market triggers, distinct authenticated sessions.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {unpack,unchanged} from '../../os/modules/library.mjs';
import {launch,modules,uuid} from './db.mjs';

function story(n=1,position=0) {
  const {source,...m}=modules.clean(modules.LIST[position]).mod;
  return {...m,title:'湖畔郵差 '+n,id:'post-'+n,author:'紙上無名',license:'自創 · 僅供個人跑團',
    translator:'',truth:'GM_ONLY_INBOX_'+n};
}
const note='玩家們在山麓尋找信箱。';
const submit=(a,doc,previous=null,op=uuid(),summary=note)=>a.rpc('publish',op,doc,summary,'original',previous,true);
const browse=(a,mine=false,q='',before=null,series=null)=>a.rpc('editions',q,before,mine,series);
const install=(a,e)=>a.rpc('install',e.id,e.sha,true);
const action=(a,e,key,reason='',text='')=>a.rpc('edition_action',e.id,e.sha,key,reason,text);

await launch(async({pg,login,friend})=>{
  const migrate=name=>pg.query(readFileSync(new URL('../../supabase/migrations/'+name+'.sql',import.meta.url),'utf8'));
  await migrate('20261230_warmth_market');
  await migrate('20270106_warmth_market_submissions');
  const writer=await login('author'), reader=await login('reader'), reviewer=await login('reviewer');
  const editor=await login('author'), guest=await login('reader');
  const sql=async(q,...params)=>(await pg.query('select '+q+' as val',params)).rows[0].val;
  const approve=(id,op='approve')=>sql("public.warmth_admin_market_review($1,$2,'確認')",id,op);
  const v1=story(),v2=story(2);
  const nonce=uuid();
  const bar={schema:'warmth.statusbar',schemaVersion:1,name:'雲',style:{layout:'split',time:'24',battery:'heart'}};
  const legacy=await sql("public.warmth_market_submit($1,$2,'original',null,'島','statusbar','天空','藍天','{}','1',$3::jsonb,null)",reviewer.uid,'a'.repeat(32),bar);
  assert.equal(legacy.status,'pending');
  await approve(legacy.id);
  const legacyGet=()=>sql('public.warmth_market_get(null,$1)',legacy.id);
  const old=await legacyGet();
  const upgrade=()=>migrate('20270121_warmth_table_market');
  await upgrade();
  assert.deepEqual(await legacyGet(),old);
  await pg.query("insert into public.warmth_config(key,value) values ('market_review','false') on conflict (key) do update set value='false'");
  for(const pos of [0,1,2])await sql('warmth_table_private.validate_edition($1)',story(10+pos,pos));
  const mutations=[
    m=>{m.script='extra';},
    m=>{m.id='w-bell';},
    m=>{m.id='edition-333';},
    m=>{delete m.warn;},
    m=>{delete m.scenes[0].exits;},
    m=>{m.license='保留\u0007權利';},
    m=>{m.scenes[0].control={};},
    m=>{m.scenes[0].spots[0].extras={};},
    m=>{m.cover.hue=360;},
    m=>{m.players=[2,1];},
    m=>{m.author=' ';},
    m=>{m.license='';},
    m=>{m.license='https://example.invalid';},
    m=>{m.blurb='<b>不要標記</b>';},
    m=>{m.truth='GM user@example.invalid';},
    m=>{m.npcs[0].secret='<script>';},
    m=>{m.clues[0].text=' ';},
    m=>{m.map=['missing'];},
    m=>{m.rating='custom';},
    m=>{m.scenes.push({...m.scenes.at(-1),id:'unused'});},
    m=>{m.scenes[1].exits=[{label:'留在原處',to:m.scenes[1].id,need:[]}];delete m.scenes[1].finale;m.scenes[1].end=false;},
    m=>{m.scenes[0].end=!m.scenes[0].end;},
    m=>{m.scenes[0].spots=Array.from({length:9},(_,i)=>({id:'x'+i,text:'clue',label:'x'}));},
    m=>{m.npcs[0].hue={};},
    m=>{m.npcs[0].name=123;},
    m=>{m.scenes[0].gm='x'.repeat(196609);}
  ];
  for(const change of mutations) {
    const doc=story();change(doc);
    await assert.rejects(submit(writer,doc),/LINK_(TABLE|SAFETY|FIELD|NUMBER|INPUT)/,String(change));
  }
  assert.deepEqual((await browse(writer,true)).items,[]);
  console.log(mutations.length+' invalid manuscripts rejected before publication.');
  await assert.rejects(submit(writer,v1,null,uuid(),'郵局\u0007回信'),/LINK_SAFETY/);
  const first=await submit(writer,v1,null,nonce);
  assert.equal(first.status,'pending');
  assert.deepEqual(await submit(editor,v1,null,nonce),{...first,duplicate:true});
  await upgrade();
  assert.deepEqual(await submit(writer,v1,null,nonce),{...first,duplicate:true});
  const item=(await browse(writer,true)).items[0];
  assert.equal(item.id,first.id);
  assert.deepEqual((await browse(reader)).items,[]);
  await assert.rejects(install(reader,item),/LINK_EDITION_STALE/);
  assert.equal(await sql('public.warmth_market_get($1,$2)',writer.uid,first.id),null);
  assert.equal((await sql('public.warmth_admin_market_get($1)',first.id)).content.module.truth,v1.truth);
  await approve(first.id);
  const page=await browse(reader);
  assert.equal(page.next,null);
  assert.equal(page.items.length,1);
  const [info]=page.items;
  assert.equal(info.id,first.id);
  const file=await install(reader,info);
  assert.equal(file.downloads,1);
  const loaded=await unpack(info,file,modules);
  assert.equal(loaded.title,v1.title);
  assert.ok(await unchanged(loaded));
  assert.deepEqual(JSON.parse(file.raw),v1);
  // Create the host's campaign from exactly what the workshop reads off
  // the installed shelf. Sales status and host permissions are independent.
  const player=await login('adventurer');
  await friend(reader,player);
  await pg.query('update public.warmth_link_friends set invites_on=true where user_id in ($1,$2)',[reader.pid,player.pid]);
  const gameDoc=modules.clean(loaded,loaded.source).mod;
  const game=(await reader.rpc('create',uuid(),'郵局的鐘聲','warmth',gameDoc)).game;
  let rev=1;
  async function advance(actor,act,body={}){
    const done=await actor.rpc('change',game,rev,uuid(),act,body);
    assert.equal(done.rev,++rev);
  }
  await advance(reader,'invite',{pid:player.pid});
  await advance(player,'join');
  const card={title:'記錄員',attrs:{body:1,heart:2,grace:0,wit:0}};
  await advance(player,'card',{...card,name:'晨光',ai:true});
  await advance(reader,'card',{...card,name:'星河',ai:false});
  await advance(reader,'start');
  await advance(reader,'consent',{on:true});
  await advance(player,'consent',{on:true});
  const verifyGame=async()=>{
    const view=await player.rpc('context',game,rev,1);
    assert.equal(view.perspective,'player');
    assert(!JSON.stringify(view).includes(v1.truth));
    assert(!JSON.stringify(await player.rpc('state',game,null)).includes(v1.truth));
    assert.equal((await reader.rpc('director',game)).story.truth,v1.truth);
    await assert.rejects(player.rpc('director',game),/LINK_TABLE_ACCESS/);
    await assert.rejects(writer.rpc('director',game),/LINK_TABLE_ACCESS/);
  };
  await verifyGame();
  assert.equal(file.source.sha,createHash('sha256').update(file.raw).digest('hex'));
  console.log('Retained existing item, replayed release receipt, required manual approval, verified download.');

  const content=JSON.stringify(page);
  for(const term of [v1.truth,v1.hook,v1.scenes[0].read,v1.npcs[0].secret,writer.uid,writer.pid,reader.uid,nonce,nonce.replaceAll('-','')]){
    assert(term && !content.includes(term),'private field in listing');
  }
  assert.equal((await browse(reader,false,v1.truth)).items.length,0);
  assert.equal((await browse(reader,false,'紙上無名')).items.length,1);
  assert.equal((await browse(reader,false,'',null,info.series)).items.length,1);
  assert.equal(await sql('public.warmth_market_get(null,$1)',first.id),null);
  const ordinary=()=>sql("public.warmth_market_list(null,null,'new','',false,0,50)");
  assert.deepEqual((await ordinary()).map(e=>e.id),[old.id]);
  const parallelInstalls=await Promise.all([install(reader,info),install(guest,info)]);
  assert(parallelInstalls.every(r=>r.downloads===1));
  assert.equal((await install(reviewer,info)).downloads,2);
  await assert.rejects(reader.rpc('install',info.id,info.sha,false),/LINK_EDITION_CONSENT/);
  await assert.rejects(install(reader,{...info,sha:'0'.repeat(64)}),/LINK_EDITION_STALE/);
  await assert.rejects(install(reader,{...info,id:legacy.id}),/LINK_EDITION_STALE/);
  await assert.rejects(action(reader,info,'withdraw'),/LINK_EDITION_STALE/);
  await assert.rejects(action(writer,info,'report','other'),/LINK_EDITION_SELF/);
  await assert.rejects(reader.c.query('select * from warmth_table_private.editions'),/permission denied/);
  await assert.rejects(reader.c.query('select public.warmth_admin_market_get($1)',[info.id]),/permission denied/);
  for(const role of ['authenticated','anon']){
    const tasks=await pg.query("select proname, has_function_privilege($1,p.oid,'EXECUTE') ok from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and proname=any($2::text[])",[role,['warmth_link_table_publish','warmth_link_table_editions','warmth_link_table_install','warmth_link_table_edition_action']]);
    assert.equal(tasks.rowCount,4);
    assert.ok(tasks.rows.every(f=>f.ok===(role==='authenticated')));
    assert.equal(await sql("has_table_privilege($1,'warmth_table_private.editions','SELECT')",role),false);
  }
  await pg.query('insert into public.warmth_link_blocks(user_id,blocked_id) values ($1,$2)',[reader.pid,writer.pid]);
  assert.equal((await browse(reader)).items.length,0);
  await assert.rejects(install(reader,info),/LINK_EDITION_STALE/);
  await assert.rejects(action(reader,info,'like'),/LINK_EDITION_STALE/);
  await pg.query('delete from public.warmth_link_blocks where user_id=$1',[reader.pid]);
  for(const key of ['like','like','unlike','like'])assert.equal((await action(reader,info,key)).likes,key==='like'?1:0);
  assert.equal((await action(reader,info,'report','copyright','請核對授權')).ok,true);
  await assert.rejects(action(guest,info,'report','other'),/LINK_EDITION_REPORTED/);
  assert.equal((await sql('public.warmth_admin_market_counts()')).reported,1);
  await approve(info.id);
  assert.equal((await sql('public.warmth_admin_market_counts()')).reported,0);
  console.log('No manuscript, identity or token leakage in indexes. Verified consent, blocks, per-user downloads, reports and moderation.');

  await assert.rejects(submit(writer,v1),/LINK_EDITION_DUP/);
  await assert.rejects(submit(writer,v2,null,nonce),/LINK_EDITION_STALE/);
  await assert.rejects(submit(reader,v2,first.id),/LINK_EDITION_STALE/);
  await assert.rejects(writer.rpc('publish',uuid(),v2,note,'unknown',first.id,true),/LINK_TABLE_INPUT/);
  await assert.rejects(writer.rpc('publish',uuid(),v2,note,'original',first.id,false),/LINK_TABLE_INPUT/);
  await assert.rejects(submit(writer,v2,first.id),/LINK_EDITION_RATE/);
  // Age only fixtures in the disposable database, keeping the actual one-minute
  // and daily limits enabled during every RPC and checking their results.
  const age=()=>pg.query("begin; alter table public.warmth_market_items disable trigger warmth_market_items_guard; update public.warmth_market_items set created_at=now()-interval '5 minutes'; alter table public.warmth_market_items enable trigger warmth_market_items_guard; commit;");
  await age();
  const nextNonce=uuid();
  const race=await Promise.all([submit(writer,v2,first.id,nextNonce),submit(editor,v2,first.id,nextNonce)]);
  assert.equal(race[0].id,race[1].id);
  assert.deepEqual(race.map(x=>x.duplicate).sort(),[false,true]);
  const second=race[0];
  await assert.rejects(submit(writer,story(3),first.id),/LINK_EDITION_STALE/);
  await assert.rejects(submit(editor,story(3),second.id),/LINK_EDITION_STALE/);
  assert.deepEqual((await browse(reader)).items.map(e=>e.id),[first.id]);
  assert.deepEqual((await browse(writer,true)).items.map(e=>[e.latest,e.available]),[[true,false],[false,true]]);
  await approve(second.id,'reject');
  assert.equal((await browse(writer,true)).items[0].review,'確認');
  assert.equal((await browse(reader)).items[0].review,null);
  assert.equal((await browse(reader)).items[0].id,first.id);
  await age();
  const seal3=uuid();
  const third=await submit(writer,story(3),second.id,seal3);
  await approve(third.id);
  const [revision]= (await browse(reader)).items;
  assert.equal(revision.series,info.series);
  assert.equal(revision.revision,3);
  assert.equal(revision.available,true);
  assert.deepEqual((await browse(writer,true)).items.map(e=>e.available),[true,false,false]);
  await assert.rejects(install(reader,info),/LINK_EDITION_STALE/);
  assert.equal(JSON.parse((await install(reader,revision)).raw).truth,story(3).truth);
  assert.deepEqual(await action(editor,revision,'withdraw'),{withdrawn:true});
  assert.deepEqual(await action(writer,revision,'withdraw'),{withdrawn:true});
  assert.deepEqual(await submit(writer,story(3),second.id,seal3),{...third,duplicate:true,withdrawn:true,status:'hidden'});
  await assert.rejects(approve(third.id),/MARKET_NONE/);
  await assert.rejects(install(reader,revision),/LINK_EDITION_STALE/);
  assert.equal((await browse(reader)).items[0].id,first.id);
  assert.equal((await browse(writer,true)).items[0].withdrawn,true);
  assert.deepEqual((await browse(writer,true)).items.map(e=>e.available),[false,false,true]);
  await approve(first.id,'hide');
  await assert.rejects(action(writer,info,'withdraw'),/LINK_EDITION_STALE/);
  assert.equal((await browse(reader)).items.length,0);
  assert.equal((await browse(reader,true)).items.length,0);
  console.log('Concurrent resend, rejected and superseding versions, immutable snapshots, enforced withdrawal and operator hiding verified.');
  await age();
  const publishFirst=async i=>{
    const a=await login('creator'+i);
    const res=await submit(a,story(100+i));
    await approve(res.id);
    return res.id;
  };
  const expected=[];
  for(let i=0;i<22;i++)expected.unshift(await publishFirst(i));
  const head=await browse(reader);
  assert.equal(head.items.length,20);
  assert.ok(head.next);
  await publishFirst(23);
  const tail=await browse(reader,false,'',head.next);
  assert.equal(tail.next,null);
  assert.deepEqual([...head.items,...tail.items].map(i=>i.id),expected);
  assert.deepEqual((await ordinary()).map(v=>v.id),[old.id]);
  const rejected=await submit(writer,story(4),third.id);
  await approve(rejected.id,'reject');
  await age();
  const fifth=await submit(writer,story(5),rejected.id);
  await approve(fifth.id,'reject');
  await age();
  await assert.rejects(submit(writer,story(6),fifth.id),/LINK_EDITION_RATE/);
  const beforeDelete=await browse(writer,true);
  assert.equal(beforeDelete.items.length,5);
  await approve(fifth.id,'delete');
  assert.equal((await browse(writer,true)).items.length,4);
  assert.equal(await sql('exists(select from warmth_table_private.editions where item_id=$1)',fifth.id),false);
  await upgrade();
  assert.equal((await browse(reader)).items.length,20);
  assert.equal((await legacyGet()).title,old.title);
  await verifyGame();
  console.log('Host snapshot preserved after newer editions and removal. Author cannot open the game. Player and AI did not receive the solution.');
  console.log('Cursor pagination, catalog isolation, daily rate, cascaded removal and replay on populated DB verified.');
});
