// 傳話遊戲聯機（supabase/migrations/20270117_warmth_link_party.sql）在真的 PostgreSQL 上跑一遍。
// 只用拋棄式的本機資料庫：不連遠端、不用真的帳號、不叫模型。
// 用法：PGHOST=<本機 socket 目錄> node tools/link-test/party.sql.test.mjs
import assert from 'node:assert/strict';
import {execFile,spawn} from 'node:child_process';
import {promisify} from 'node:util';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import {createRequire} from 'node:module';
import {readdirSync} from 'node:fs';
const run=promisify(execFile);
const require=createRequire(import.meta.url);
if(!process.env.PGHOST?.startsWith('/')||process.env.PGHOSTADDR||process.env.PGSERVICE){
  console.error('請把 PGHOST 指到測試用的本機 PostgreSQL socket 目錄。');
  process.exit(2);
}
const E=require('../../os/dp-engine.js');
const db='warmth_party_'+randomUUID().replaceAll('-','');
const sql=async(query,database=db,file)=>{
  if(file||query.length<60000){
    const {stdout}=await run('psql',['-X','-v','ON_ERROR_STOP=1','-qAt','-d',database,
      ...(file?['-f',file]:['-c',query])],{timeout:30000,maxBuffer:2**26});
    return stdout.trim();
  }
  // 太長的指令放不進命令列：改從標準輸入送
  return new Promise((resolve,reject)=>{
    const p=spawn('psql',['-X','-v','ON_ERROR_STOP=1','-qAt','-d',database]);
    let out='',err='';
    p.stdout.on('data',d=>out+=d); p.stderr.on('data',d=>err+=d);
    p.on('close',code=>code?reject(new Error(err)):resolve(out.trim()));
    p.stdin.end(query.replace(/;?\s*$/,';\n'));
  });
};
const val=s=>s==null?'null':"'"+String(s).replaceAll("'","''")+"'";
const js=o=>o==null?'null':val(JSON.stringify(o))+'::jsonb';
const users=['a','b','c','d','e','m','x'];
const uid=Object.fromEntries(users.map(k=>[k,randomUUID()]));
async function rpc(user,query){
  const result=await sql(`set request.jwt.claim.sub=${val(uid[user])};set role authenticated;select public.warmth_link_party_${query}`);
  return result===''?null:JSON.parse(result);
}
const call=(user,name,args)=>rpc(user,`${name}(${Object.entries(args).map(([k,v])=>`${k}=>${typeof v==='object'&&v!==null&&!Array.isArray(v)?js(v):Array.isArray(v)?js(v):typeof v==='number'||typeof v==='boolean'?v:val(v)}`).join(',')})`);
const state=(user,room,o={})=>call(user,'state',{p_room:room,...o});
const ok=(name)=>console.log('✓ '+name);
const draw=(n=3,tag='x')=>({v:1,bg:'cream',layers:[{id:1,name:'圖層 1',vis:true,op:1}],ops:Array.from({length:n},(_,i)=>({t:'s',c:'#2B2B33',s:6,pts:tag+i}))});
const pick=async(user,n,list,want,seat,room=R)=>{
  const args={p_room:room,p_n:n,p_choices:list}; if(seat!=null)args.p_seat=seat;
  const c=await call(user,'choices',args);
  const i=c.choices.findIndex(x=>x.w===want); assert.ok(i>=0,want);
  return call(user,'choose',{p_room:room,p_n:n,p_i:i,...(seat!=null?{p_seat:seat}:{})});
};
let R;
const expire=room=>sql(`update public.warmth_link_party_rooms set deadline=now()-interval '3 seconds' where id=${val(room)}`);

await sql('create database '+db+" encoding 'UTF8' lc_collate 'C' lc_ctype 'C' template template0",'postgres');
try{
  // 整套聯機遷移照編號套用（正式環境也是這個順序），最後再套一次傳話遊戲的遷移，確認可以重複執行
  const root=new URL('../../supabase/migrations/',import.meta.url);
  const chain=readdirSync(root).filter(f=>/^\d+_warmth_(link|friends)(_[a-z_]+)?\.sql$/.test(f)).sort();
  assert.ok(chain.includes('20270117_warmth_link_party.sql'),'找不到傳話遊戲的遷移');
  for(const file of [new URL('stub-auth.sql',import.meta.url),...chain.map(f=>new URL(f,root)),new URL('20270117_warmth_link_party.sql',root)]){
    await sql('',db,fileURLToPath(file));
  }
  for(const role of ['anon','service_role','authenticated']){
    assert.equal(await sql(`select has_function_privilege('${role}','public.warmth_link_party_state(uuid,bigint,integer,bigint,bigint,bigint)','execute')`),role==='authenticated'?'t':'f');
    assert.equal(await sql(`select has_function_privilege('${role}','public.warmth_link__party_tick(uuid)','execute')`),'f');
    assert.equal(await sql(`select has_table_privilege('${role}','public.warmth_link_party_turns','select')`),'f');
  }
  ok('重複套用遷移；只有已登入的人能叫 warmth_link_party_*，內部函式和資料表誰都碰不到');

  // ── 規則和 os/dp-engine.js 一樣 ──
  for(const m of Object.values(E.MODES)){
    const s=JSON.parse(await sql(`select public.warmth_link__party_mode(${val(m.id)})`));
    assert.deepEqual([s.fam,s.min,s.max,s.zh,s.secs],[m.fam,m.min,m.max,m.zh,m.secs],m.id);
    if(m.fam==='chain'){
      assert.equal(s.flow,m.flow,m.id); assert.equal(!!s.endless,!!m.endless,m.id);
      assert.equal(!!s.interleave,!!(m.rule&&m.rule.interleave),m.id); assert.equal(!!s.needAI,!!m.needAI,m.id);
      for(let st=0;st<6;st++)assert.equal(await sql(`select public.warmth_link__party_kind(${val(m.id)},${st})`),E.kindAt(m.id,st),m.id+st);
    }else{
      assert.equal(!!s.pair,!!(m.rule&&m.rule.pair),m.id); assert.equal(s.relay??null,(m.rule&&m.rule.relay)??null,m.id); assert.equal(!!s.solo,!!(m.rule&&m.rule.solo),m.id);
    }
  }
  assert.equal(Number(await sql("select count(*) from jsonb_object_keys(public.warmth_link__party_mode('classic')||'{}') x")),Object.keys(JSON.parse(await sql("select public.warmth_link__party_mode('classic')"))).length);
  const cfgCases=[[{mode:'classic'}],[{mode:'guess',rounds:99,secs:{choose:1,draw:9999,reveal:7.6},lv:2,cats:['animal','BAD','food'],custom:false}],
    [{mode:'anim',steps:30,fps:1,secs:{frame:45}}],[{mode:'copy',peek:2,secs:{draw:61}}],[{mode:'aiguess'}],[{mode:'palette',limit:{brushes:['pen','round'],colors:20,layers:false}}],
    [{mode:'quick',words:[' 貓 ','\u0001長長長長長長長長長長長長長長','',3,'貓']}]];
  for(const [c] of cfgCases){
    const want=E.cleanCfg(c),got=JSON.parse(await sql(`select public.warmth_link__party_cfg(${val(c.mode)},${js(c)})`));
    want.words=[...new Set(want.words)];
    assert.deepEqual(got,want,JSON.stringify(c));
  }
  for(const k of ['write','draw','guess','copy','frame','story','panel'])
    assert.equal(Number(await sql(`select public.warmth_link__party_secs(${js(E.defaults('story'))},${val(k)})`)),E.secsFor(E.defaults('story'),k));
  const judgeCases=[['企鵝','企鵝'],['一隻企鵝','企鵝'],['企','企鵝'],['貓頭鷹','貓'],['貓','貓'],['penguin','Penguin'],['pengiun','penguin'],['pengui','penguin'],
    ['ｐｅｎｇｕｉｎ！','penguin'],['企 鵝。','企鵝'],['摩天輪','摩天論'],['摩天','摩天輪'],['冰淇淋','冰淇林'],['冰淇','冰淇淋'],['小狗狗狗狗','小狗'],['elephants','elephant'],
    ['hamburgr','hamburger'],['hambrgr','hamburger'],['天燈','天燈'],['天','天燈'],['燈','天燈'],['abc','xyz'],['','貓'],['貓咪','貓'],['火鍋','火鍋料理'],['腳踏車','脚踏车']];
  for(const [g,a] of judgeCases){
    const want=E.match.judge(g,[a]);
    const got=await sql(`select public.warmth_link__party_judge(public.warmth_link__party_norm(${val(g)}),array[public.warmth_link__party_norm(${val(a)})])`);
    assert.equal(got,want,g+' / '+a);
    assert.equal(await sql(`select public.warmth_link__party_norm(${val(g)})`),E.match.norm(g),g);
    assert.equal(Number(await sql(`select public.warmth_link__party_dist(${val(E.match.norm(g))},${val(E.match.norm(a))})`)),E.match.dist(E.match.norm(g),E.match.norm(a)),g);
  }
  for(let N=2;N<=6;N++)for(let st=0;st<8;st++){
    const ord=Array.from({length:N},(_,i)=>(i*3+1)%N===i?i:i);
    const g={order:ord,N};
    for(let seat=0;seat<N;seat++)assert.equal(Number(await sql(`select public.warmth_link__party_book(${val('{'+ord.join(',')+'}')}::integer[],${seat},${st})`)),E.chain.bookAt(g,seat,st));
  }
  ok('玩法、設定整理、步驟種類、秒數、判答（同義、錯字、很接近）、正規化、畫冊輪轉都和 dp-engine.js 一樣');

  // ── 帳號 ──
  await sql('insert into auth.users(id,email) values '+users.map(k=>`('${uid[k]}','${k}@example.invalid')`).join(','));
  const P={};
  for(const k of users)P[k]=await sql(`set request.jwt.claim.sub=${val(uid[k])};set role authenticated;select public.warmth_link_hello(${val('玩家'+k)})`).then(JSON.parse);
  await sql(`create table public.warmth_caps(user_id uuid primary key, caps jsonb not null default '{}')`);
  await sql(`insert into public.warmth_caps(user_id,caps) values (${val(uid.m)},'{"minor":true}')`);
  await assert.rejects(rpc('a',"state('00000000-0000-4000-8000-000000000000')"),/LINK_NOT_FOUND/);

  // ── 大廳：密碼、加入、觀戰、準備、全年齡、封鎖、請離 ──
  await assert.rejects(call('a','create',{p_mode:'nope'}),/LINK_BAD/);
  const made=await call('a','create',{p_mode:'classic',p_cfg:{mode:'classic',secs:{text:30,draw:60}},p_pass:'貓貓'});
  assert.match(made.code,/^[2-9A-HJ-NP-Z]{6}$/); assert.equal(made.seat,0);
  R=made.room;
  assert.deepEqual(await call('b','join',{p_code:made.code.toLowerCase()}),{state:'password'});
  assert.deepEqual(await call('b','join',{p_code:made.code,p_pass:'狗狗'}),{state:'password',wrong:true});
  assert.equal((await call('b','join',{p_code:made.code.slice(0,3)+'-'+made.code.slice(3),p_pass:'貓貓'})).seat,1);
  await assert.rejects(call('b','join',{p_code:'0O1I'}),/LINK_BAD/);
  assert.deepEqual(await call('b','join',{p_code:'ZZZZZZ'}),{state:'not_found'});
  assert.equal((await call('c','join',{p_code:made.code,p_pass:'貓貓'})).seat,2);
  assert.equal((await call('d','join',{p_code:made.code,p_pass:'貓貓'})).seat,3);
  const watch=await call('e','join',{p_code:made.code,p_pass:'貓貓',p_watch:true});
  assert.equal(watch.seat,100); assert.equal(watch.watch,true);
  await assert.rejects(call('m','join',{p_code:made.code,p_pass:'貓貓'}),/LINK_MINOR/);
  await sql(`insert into public.warmth_link_blocks(user_id,blocked_id) values (${val(P.b.id)},${val(P.x.id)})`);
  await assert.rejects(call('x','join',{p_code:made.code,p_pass:'貓貓'}),/LINK_FORBIDDEN/);
  let S=await state('b',R);
  assert.equal(S.room.phase,'lobby'); assert.equal(S.room.locked,true); assert.equal(S.me.seat,1); assert.equal(S.seats.length,5);
  assert.equal(S.room.host,0); assert.ok(!JSON.stringify(S).includes('pass_hash'));
  await assert.rejects(call('b','start',{p_room:R}),/LINK_FORBIDDEN/);
  await assert.rejects(call('b','set',{p_room:R,p_mode:'rush'}),/LINK_FORBIDDEN/);
  await assert.rejects(call('a','start',{p_room:R}),/LINK_BAD: 還有 3 位沒按準備/);
  for(const k of ['b','c','d'])await call(k,'ready',{p_room:R,p_ready:true});
  await assert.rejects(call('e','ready',{p_room:R}),/LINK_BAD/);
  await call('a','kick',{p_room:R,p_seat:100});
  await assert.rejects(call('e','join',{p_code:made.code,p_pass:'貓貓'}),/LINK_FORBIDDEN/);
  await assert.rejects(call('a','set',{p_room:R,p_minor:false,p_pass:''}).then(()=>call('a','set',{p_room:R,p_mode:'comic'})).then(()=>call('a','set',{p_room:R,p_mode:'classic'})).then(()=>{throw new Error('LINK_OK');}),/LINK_OK/);
  S=await state('a',R);
  assert.equal(S.room.locked,false); assert.equal(S.room.cfg.secs.text,40);
  await call('a','set',{p_room:R,p_cfg:{mode:'classic',secs:{text:30,draw:60}}});
  const minorRoom=await call('m','create',{p_mode:'guess'});
  S=await state('m',minorRoom.room); assert.equal(S.room.minor,true);
  await assert.rejects(call('m','set',{p_room:minorRoom.room,p_minor:false}),/LINK_MINOR/);
  assert.equal((await call('a','join',{p_code:minorRoom.code})).state,'ok');
  ok('房間碼、密碼（錯了只記次數）、觀戰席、準備、房主才能改設定與開始、全年齡房、封鎖、請離後不能回來');

  // ── 傳話：每個人只看得到上一頁，時間到用草稿補交 ──
  await call('a','start',{p_room:R});
  S=await state('a',R);
  assert.equal(S.room.phase,'play'); assert.equal(S.room.steps,4); assert.deepEqual(S.room.ord,[0,1,2,3]); assert.equal(S.task.kind,'write'); assert.equal(S.task.prev,null);
  assert.equal(S.task.secs,30); assert.ok(S.room.deadline-S.now>28000&&S.room.deadline-S.now<=31000);
  await assert.rejects(call('a','set',{p_room:R,p_mode:'rush'}),/LINK_TOO_LATE/);
  const topics={a:'會飛的鯨魚',b:'在月亮上烤棉花糖',c:'貓咪開公車',d:'下雨天的企鵝'};
  for(const k of ['a','b','c'])assert.equal((await call(k,'submit',{p_room:R,p_step:0,p_txt:'  '+topics[k]+'  '})).ok,true);
  S=await state('d',R); assert.deepEqual(S.waiting,[3]); assert.equal(S.done,false);
  assert.deepEqual(await call('a','submit',{p_room:R,p_step:0,p_txt:'再交一次'}),{ok:false,state:'done'});
  await assert.rejects(call('e','submit',{p_room:R,p_step:0,p_txt:'觀眾'}),/LINK_FORBIDDEN/);
  await call('d','submit',{p_room:R,p_step:0,p_txt:topics.d});
  const seatOf={a:0,b:1,c:2,d:3},bySeat=['a','b','c','d'];
  for(const k of bySeat){
    S=await state(k,R,{p_have:0});
    assert.equal(S.room.step,1); assert.equal(S.task.kind,'draw');
    const from=bySeat[(seatOf[k]+3)%4];
    assert.equal(S.task.prev.text,topics[from],k);
    for(const other of bySeat)if(other!==from)assert.ok(!JSON.stringify(S).includes(topics[other]),k+' 看到了 '+other+' 的題目');
  }
  S=await state('a',R,{p_have:1}); assert.equal(S.task,undefined);
  assert.equal((await call('a','submit',{p_room:R,p_step:1,p_draw:draw(4,'a')})).ok,true);
  assert.equal((await call('b','submit',{p_room:R,p_step:1,p_draw:draw(2,'b')})).ok,true);
  assert.equal((await call('c','draft',{p_room:R,p_step:1,p_draw:draw(5,'c')})).ok,true);
  assert.equal((await call('c','draft',{p_room:R,p_step:1,p_draw:draw(6,'c')})).state,'fast');
  S=await state('c',R); assert.equal(S.draft.draw.ops.length,5);
  await assert.rejects(call('d','submit',{p_room:R,p_step:1,p_draw:{v:1,ops:[{t:'s',pts:'x'.repeat(520000)}]}}),/LINK_TOO_BIG/);
  await assert.rejects(call('d','submit',{p_room:R,p_step:1,p_draw:{v:1,ops:'nope'}}),/LINK_BAD/);
  await expire(R);
  S=await state('b',R,{p_have:1});
  assert.equal(S.room.step,2); assert.equal(S.task.kind,'guess');
  const auto=JSON.parse(await sql(`select jsonb_agg(jsonb_build_object('seat',seat,'auto',auto,'ops',jsonb_array_length(coalesce(draw->'ops','[]'::jsonb))) order by seat) from public.warmth_link_party_pages where room=${val(R)} and step=1`));
  assert.deepEqual(auto,[{seat:0,auto:false,ops:4},{seat:1,auto:false,ops:2},{seat:2,auto:true,ops:5},{seat:3,auto:true,ops:0}]);
  assert.deepEqual(await call('a','submit',{p_room:R,p_step:1,p_draw:draw()}),{ok:false,state:'stale',step:2,phase:'play'});
  // 同時交最後一個人以外的人，再同時交最後一位和逾時結算：只會往前一頁
  await Promise.all(bySeat.map(k=>call(k,'submit',{p_room:R,p_step:2,p_txt:'我猜是'+k})));
  S=await state('a',R,{p_have:2}); assert.equal(S.room.step,3); assert.equal(S.task.kind,'draw'); assert.match(S.task.prev.text,/^我猜是/);
  await call('b','leave',{p_room:R});
  S=await state('a',R); assert.equal(S.seats[1].left,true); assert.equal(S.seats[1].online,false);
  await assert.rejects(call('b','submit',{p_room:R,p_step:3,p_draw:draw()}),/LINK_FORBIDDEN/);
  const back=await call('b','join',{p_code:made.code});
  assert.equal(back.seat,1); assert.equal(back.back,true);
  S=await state('b',R,{p_have:-1}); assert.equal(S.task.step,3); assert.equal(S.me.left,false);
  await Promise.all([...bySeat.map(k=>call(k,'submit',{p_room:R,p_step:3,p_draw:draw(1,k)})),state('c',R),state('d',R)]);
  S=await state('c',R);
  assert.equal(S.room.phase,'reveal'); assert.deepEqual(S.room.pos,{b:0,p:0}); assert.equal(S.task,undefined);
  const meta=await call('c','album',{p_room:R});
  assert.equal(meta.books,4);
  for(let b=0;b<4;b++){
    const book=await call('c','album',{p_room:R,p_book:b});
    assert.equal(book.pages.length,4); assert.equal(book.owner,b); assert.equal(book.title,topics[bySeat[b]]);
    assert.deepEqual(book.pages.map(p=>p.kind),['write','draw','guess','draw']);
    assert.deepEqual(book.pages.map(p=>p.seat),[b,(b+1)%4,(b+2)%4,(b+3)%4]);
  }
  await assert.rejects(call('b','reveal',{p_room:R,p_b:1,p_p:0}),/LINK_FORBIDDEN/);
  await call('a','reveal',{p_room:R,p_b:1,p_p:2});
  S=await state('d',R); assert.deepEqual(S.room.pos,{b:1,p:2});
  await call('a','reveal',{p_room:R,p_b:1,p_p:4});
  S=await state('d',R); assert.deepEqual(S.room.pos,{b:1,p:4});
  await assert.rejects(call('a','reveal',{p_room:R,p_b:1,p_p:5}),/LINK_BAD/);
  await assert.rejects(call('a','reveal',{p_room:R,p_b:4,p_p:0}),/LINK_BAD/);
  await call('b','fx_add',{p_room:R,p_kind:'react',p_k:'1.2',p_v:'😂'});
  await call('c','fx_add',{p_room:R,p_kind:'comment',p_k:'1.2',p_v:' 笑死 '});
  await call('d','fx_add',{p_room:R,p_kind:'vote',p_k:'best',p_v:'2.1'});
  await call('b','fx_add',{p_room:R,p_kind:'unreact',p_k:'1.2',p_v:'😂'});
  await assert.rejects(call('b','fx_add',{p_room:R,p_kind:'react',p_k:'1.2',p_v:'💩'}),/LINK_BAD/);
  await assert.rejects(call('b','fx_add',{p_room:R,p_kind:'vote',p_k:'fun',p_v:'1.1'}),/LINK_BAD/);
  S=await state('a',R);
  assert.deepEqual(S.fx.map(f=>[f.seat,f.kind,f.k,f.v]),[[1,'react','1.2','😂'],[2,'comment','1.2','笑死'],[3,'vote','best','2.1'],[1,'unreact','1.2','😂']]);
  S=await state('a',R,{p_fx:S.fx[2].id}); assert.equal(S.fx.length,1);
  await call('a','reveal',{p_room:R});
  S=await state('b',R); assert.equal(S.room.pos,null);
  ok('傳話：同時拿畫冊、只看得到上一頁、草稿補交、空白補交、重交與過期的頁、離開再回來、畫冊、翻頁、表情留言投票');

  await assert.rejects(call('b','again',{p_room:R}),/LINK_FORBIDDEN/);
  await call('a','again',{p_room:R});
  S=await state('a',R);
  assert.equal(S.room.phase,'lobby'); assert.equal(S.seats.filter(s=>s.seat<100).length,4);
  assert.equal(Number(await sql(`select count(*) from public.warmth_link_party_pages where room=${val(R)}`)),0);
  assert.equal(S.seats.find(s=>s.seat===1).ready,false);
  ok('再來一局：清掉上一局、座位留著、大家要重新準備');

  // ── 你畫我猜：猜的人拿不到答案；判答、計分、提示、全員猜中、檢舉、AI 畫家 ──
  await assert.rejects(call('b','ai_add',{p_room:R,p_ai:{id:'lin',name:'林創'}}),/LINK_FORBIDDEN/);
  await call('a','kick',{p_room:R,p_seat:3});
  const ai=await call('a','ai_add',{p_room:R,p_ai:{id:'char-lin',name:'林創',persona:'tsun'}});
  assert.equal(ai.seat,3);
  await assert.rejects(call('a','ai_add',{p_room:R,p_ai:{id:'char-lin',name:'又是林創'}}),/LINK_ALREADY/);
  await call('a','set',{p_room:R,p_mode:'guess',p_cfg:{mode:'guess',rounds:1,secs:{choose:10,draw:60,reveal:5},custom:true,words:['祕密自訂詞']}});
  for(const k of ['b','c'])await call(k,'ready',{p_room:R});
  S=await state('b',R);
  assert.equal(S.room.cfg.words.length,0); assert.equal(S.room.cfg.words_n,1); assert.ok(!JSON.stringify(S).includes('祕密自訂詞'));
  await call('a','start',{p_room:R});
  S=await state('a',R);
  assert.equal(S.room.sub,'choose'); assert.equal(S.room.total,4); assert.deepEqual(S.turn.drawers,[0]); assert.equal(S.turn.helper,null);
  const custom=S.turn.custom;
  const picks=[{w:'電腦',cat:'thing',lv:1,alts:['計算機'],ans:['电脑','计算机']},{w:'企鵝',cat:'animal',lv:1,alts:[],ans:['企鹅']},{w:'摩天輪',cat:'place',lv:2,alts:[],ans:['摩天轮']},{w:'貓',cat:'animal',lv:1}];
  await assert.rejects(call('b','choices',{p_room:R,p_n:0,p_choices:picks}),/LINK_FORBIDDEN/);
  let ch=await call('a','choices',{p_room:R,p_n:0,p_choices:custom?[{w:custom,ans:[custom]},...picks]:picks});
  assert.equal(ch.choices.length,3);
  if(custom)assert.equal(ch.choices[0].w,custom);
  const W=ch.choices.findIndex(c=>c.w==='電腦');
  assert.ok(W>=0);
  S=await state('b',R);
  assert.equal(S.turn.choices,null); assert.equal(S.turn.word,null);
  for(const c of ch.choices)assert.ok(!JSON.stringify(S).includes(c.w),'猜的人看到了候選詞 '+c.w);
  S=await state('a',R); assert.deepEqual(S.turn.choices.map(c=>c.w),ch.choices.map(c=>c.w));
  assert.deepEqual((await call('a','choices',{p_room:R,p_n:0,p_choices:picks})).choices,ch.choices);
  await assert.rejects(call('b','choose',{p_room:R,p_n:0,p_i:W}),/LINK_FORBIDDEN/);
  assert.equal((await call('a','choose',{p_room:R,p_n:0,p_i:W})).word,'電腦');
  S=await state('b',R);
  assert.equal(S.room.sub,'draw'); assert.equal(S.turn.word,null); assert.deepEqual(S.turn.mask,[null,null]); assert.equal(S.turn.len,2); assert.equal(S.turn.cat,'thing');
  assert.ok(!JSON.stringify(S).includes('電腦')&&!JSON.stringify(S).includes('电脑'));
  assert.equal((await state('a',R)).turn.word,'電腦');
  assert.equal((await call('b','say',{p_room:R,p_text:'鍵盤'})).kind,'guess');
  assert.equal((await call('b','say',{p_room:R,p_text:'電'})).kind,'close');
  assert.equal((await call('c','say',{p_room:R,p_text:'計算機！'})).kind,'correct');
  assert.equal((await call('c','say',{p_room:R,p_text:'答案就是電腦啦'})).kind,'known');
  assert.equal((await call('a','say',{p_room:R,p_text:'畫家說話'})).kind,'known');
  S=await state('b',R);
  assert.ok(S.chat.some(c=>c.kind==='guess'&&c.text==='鍵盤'));
  assert.ok(S.chat.some(c=>c.kind==='correct'&&c.seat===2&&c.pts===300&&c.text===''));
  assert.ok(!S.chat.some(c=>c.kind==='known'),'還沒猜中的人看到了 known 訊息');
  assert.ok(!JSON.stringify(S).includes('電腦'));
  const chat0=S.turn.chat0;
  S=await state('c',R); assert.equal(S.chat.filter(c=>c.kind==='known').length,2); assert.equal(S.turn.word,'電腦');
  await sql(`update public.warmth_link_party_turns set draw_at=now()-interval '30 seconds',end_at=now()+interval '30 seconds' where room=${val(R)} and n=0`);
  S=await state('b',R); assert.equal(S.turn.mask.filter(Boolean).length,1); assert.deepEqual(S.turn.mask,S.turn.pub);
  assert.equal((await call('b','say',{p_room:R,p_text:'电脑',p_norm:'电脑'})).kind,'correct');
  assert.equal((await call('a','say',{p_room:R,p_text:'電腦',p_seat:3})).kind,'correct');
  S=await state('b',R);
  assert.equal(S.room.sub,'reveal'); assert.equal(S.turn.all,true); assert.equal(S.turn.word,'電腦');
  assert.deepEqual(S.turn.guessed.map(g=>[g.seat,g.order,g.pts]),[[2,1,300],[1,2,250],[3,3,200]]);
  assert.deepEqual(S.seats.filter(s=>s.seat<4).map(s=>s.score),[50*3+200,250,300,200]);
  S=await state('b',R,{p_chat:chat0}); assert.ok(S.chat.some(c=>c.kind==='known'&&c.text==='答案就是電腦啦'));
  ok('你畫我猜：候選詞和答案只給畫家、提示照時間開、同義說法、簡體、很接近、猜中後的話只給知道答案的人、全員猜中加分');

  // 第二輪：b 畫，即時筆畫、undo、時間到收成一張畫
  await expire(R);
  S=await state('a',R);
  assert.equal(S.turn.n,1); assert.deepEqual(S.turn.drawers,[1]); assert.equal(S.room.sub,'choose');
  const cust1=(await state('b',R)).turn.custom;
  await call('b','choices',{p_room:R,p_n:1,p_choices:[{w:'企鵝',cat:'animal',ans:['企鹅']},{w:'電腦'},{w:'火鍋'}]});
  S=await state('b',R); assert.deepEqual(S.turn.choices.map(c=>c.w),[...(cust1?[cust1]:[]),'企鵝','火鍋'],'用過的詞不會再出');
  await call('b','choose',{p_room:R,p_n:1,p_i:cust1?1:0});
  const st=(i)=>({t:'s',c:'#2B2B33',s:6,pts:'p'+i});
  await call('b','ink',{p_room:R,p_n:1,p_body:[{k:'add',op:st(1)},{k:'add',op:st(2)},{k:'partial',op:st(3)}]});
  await call('b','ink',{p_room:R,p_n:1,p_body:[{k:'undo'},{k:'add',op:st(4)},{k:'redo',op:st(5)}]});
  await assert.rejects(call('a','ink',{p_room:R,p_n:1,p_body:[{k:'add',op:st(9)}]}),/LINK_FORBIDDEN/);
  await assert.rejects(call('b','ink',{p_room:R,p_n:1,p_body:[]}),/LINK_BAD/);
  assert.equal((await call('b','ink',{p_room:R,p_n:0,p_body:[{k:'add',op:st(9)}]})).state,'stale');
  S=await state('c',R);
  assert.equal(S.ops.length,2); assert.equal(S.ops[0].seat,1);
  S=await state('c',R,{p_ops:S.ops[0].id}); assert.equal(S.ops.length,1);
  await expire(R);
  S=await state('c',R);
  assert.equal(S.room.sub,'reveal'); assert.equal(S.turn.word,'企鵝'); assert.equal(S.turn.all,false);
  const g1=await call('c','gallery',{p_room:R});
  assert.deepEqual(g1.turns.map(t=>t.word),['電腦','企鵝']);
  assert.deepEqual(g1.turns[1].draw.ops.map(o=>o.pts),['p1','p4','p5']);
  assert.equal(S.seats.find(s=>s.seat===2).streak,0); assert.equal(S.seats.find(s=>s.seat===3).streak,0);
  ok('即時筆畫：只有畫家能送、照順序重播 undo／redo、畫到一半的不算、時間到收起來，沒猜中的人連續猜中歸零');

  // 第三輪：c 畫、被檢舉（猜題的真人過半）→ 提前結束、畫家不計分
  await expire(R);
  await pick('c',2,[{w:'摩天輪',ans:['摩天轮']}],'摩天輪');
  assert.equal((await call('b','say',{p_room:R,p_text:'摩天輪'})).kind,'correct');
  const before=(await state('c',R)).seats.find(s=>s.seat===2).score;
  await assert.rejects(call('c','report',{p_room:R,p_reason:'畫面上寫了答案',p_n:2}),/LINK_FORBIDDEN/);
  await assert.rejects(call('a','report',{p_room:R,p_reason:'隨便',p_n:2}),/LINK_BAD/);
  let rep=await call('a','report',{p_room:R,p_reason:'畫面上寫了答案',p_n:2});
  assert.equal(rep.state,'counted'); assert.equal(rep.need,2);
  assert.equal((await call('a','report',{p_room:R,p_reason:'畫面上寫了答案',p_n:2})).state,'already');
  rep=await call('b','report',{p_room:R,p_reason:'故意亂畫',p_n:2});
  assert.equal(rep.state,'ended');
  S=await state('a',R);
  assert.equal(S.room.sub,'reveal'); assert.equal(S.turn.reported,'故意亂畫'); assert.equal(S.seats.find(s=>s.seat===2).score,before-50);
  ok('檢舉：猜題的真人過半就提前結束這一輪，畫家這一輪的分數扣回來');

  // 第四輪：AI 畫家（房主替它拿畫筆，看得到答案，所以那一輪不能猜）
  await expire(R);
  S=await state('a',R);
  assert.deepEqual(S.turn.drawers,[3]); assert.equal(S.turn.helper,0);
  assert.equal((await state('b',R)).turn.helper,0);
  await assert.rejects(call('b','choices',{p_room:R,p_n:3,p_choices:[{w:'貓'}],p_seat:3}),/LINK_FORBIDDEN/);
  await pick('a',3,[{w:'彩虹',ans:['彩虹']},{w:'雨傘',ans:['雨伞']}],'雨傘',3);
  S=await state('a',R); assert.equal(S.turn.word,'雨傘'); assert.equal(S.turn.open,true); assert.deepEqual(S.turn.pub,[null,null]);
  assert.equal((await state('b',R)).turn.word,null);
  assert.equal((await call('a','say',{p_room:R,p_text:'雨傘'})).kind,'known');
  await call('a','ink',{p_room:R,p_n:3,p_seat:3,p_body:[{k:'add',op:st(7)}]});
  assert.equal((await call('b','say',{p_room:R,p_text:'雨伞',p_norm:'雨伞'})).kind,'correct');
  S=await state('a',R); assert.equal(S.room.sub,'draw','房主是幫手，不算在猜題的人裡，但 c 還沒猜到');
  assert.equal((await call('c','say',{p_room:R,p_text:'傘'})).kind,'close');
  assert.equal((await call('c','say',{p_room:R,p_text:'一把雨傘'})).kind,'correct');
  S=await state('a',R);
  assert.equal(S.room.sub,'reveal',S.room.sub); assert.equal(S.turn.all,true);
  assert.deepEqual(S.turn.guessed.map(g=>g.seat),[1,2]);
  await expire(R);
  S=await state('b',R);
  assert.equal(S.room.phase,'done'); assert.equal(S.room.sub,'');
  const final=Object.fromEntries(S.seats.filter(s=>s.seat<4).map(s=>[s.seat,s.score]));
  assert.deepEqual(final,{0:350,1:950,2:550,3:500},'第一個猜中 300、第二 250、第三 200、連續猜中第三次加 100、畫家每人 50、全員猜中 200、被檢舉扣回');
  ok('AI 畫家：房主代選、代畫、看得到答案但不能猜；其他人照常猜；連續猜中加分，結算');

  // ── 斷線：畫家不在就跳過、房主不在就交棒 ──
  await call('a','again',{p_room:R});
  for(const k of ['b','c'])await call(k,'ready',{p_room:R});
  await call('a','set',{p_room:R,p_mode:'quick',p_cfg:{mode:'quick',rounds:1,custom:false}});
  await call('a','start',{p_room:R});
  await expire(R);
  S=await state('a',R);
  assert.equal(S.turn.n,1); assert.ok(S.chat.some(c=>c.kind==='sys'&&/沒有出題/.test(c.text)));
  await sql(`update public.warmth_link_party_seats set seen_at=now()-interval '2 minutes' where room=${val(R)} and seat=2`);
  await sql(`update public.warmth_link_party_turns set choices='[{"w":"貓","cat":"","lv":1,"alts":[],"ans":[]}]' where room=${val(R)} and n=1`);
  for(const want of ['draw','reveal']){await expire(R); S=await state('a',R); assert.equal(S.room.sub,want); assert.equal(S.turn.n,1);}
  assert.equal(S.turn.by,'auto'); assert.equal(S.turn.word,'貓');
  await expire(R);
  S=await state('a',R);
  assert.equal(S.turn.n,3,'畫家不在的那一輪沒有跳過'); assert.ok(S.chat.some(c=>c.kind==='sys'&&/不在，跳過這一輪/.test(c.text)));
  await sql(`update public.warmth_link_party_seats set seen_at=now()-interval '2 minutes' where room=${val(R)} and pid=${val(P.a.id)}`);
  S=await state('b',R);
  S=await state('b',R);
  assert.equal(S.me.host,true); assert.equal(S.room.host,1); assert.ok(S.chat.some(c=>c.kind==='sys'&&/接手當房主/.test(c.text)));
  ok('斷線：畫家不在的回合自動跳過，房主 40 秒沒回應就交給還在線上的人');

  // ── 聯機的 AI 異想世界：真人和 AI 交錯排 ──
  const aw=await call('c','create',{p_mode:'aiworld'});
  await call('d','join',{p_code:aw.code});
  for(const [i,id] of ['ai1','ai2'].entries())await call('c','ai_add',{p_room:aw.room,p_ai:{id,name:'角色'+i}});
  await call('b','join',{p_code:aw.code});
  for(const k of ['d','b'])await call(k,'ready',{p_room:aw.room});
  await call('c','start',{p_room:aw.room});
  S=await state('c',aw.room);
  const seatsAI=S.seats.filter(s=>s.seat<S.room.size).map(s=>({ai:!!s.ai}));
  assert.deepEqual(S.room.ord,E.chain.passOrder(seatsAI,E.mode('aiworld')));
  assert.equal(S.ai_tasks.length,2);
  await assert.rejects(call('d','submit',{p_room:aw.room,p_step:0,p_txt:'替 AI 交',p_seat:S.ai_tasks[0].seat}),/LINK_FORBIDDEN/);
  assert.equal((await call('c','submit',{p_room:aw.room,p_step:0,p_txt:'AI 寫的題目',p_seat:S.ai_tasks[0].seat})).ok,true);
  ok('AI 異想世界：傳遞順序和 dp-engine.js 一樣，AI 的頁只有房主能代交');

  // ── 無限接龍：房主收尾；動畫接龍的畫冊標題 ──
  const en=await call('d','create',{p_mode:'endless'});
  for(const k of ['a','b'])await call(k,'join',{p_code:en.code});
  for(const k of ['a','b'])await call(k,'ready',{p_room:en.room});
  await call('d','start',{p_room:en.room});
  assert.equal((await state('d',en.room)).room.steps,99);
  await assert.rejects(call('d','end',{p_room:en.room}),/LINK_BAD/);
  for(const k of ['d','a','b'])await call(k,'submit',{p_room:en.room,p_step:0,p_txt:'題目'+k});
  await call('d','submit',{p_room:en.room,p_step:1,p_draw:draw()});
  await assert.rejects(call('a','end',{p_room:en.room}),/LINK_FORBIDDEN/);
  assert.equal((await call('d','end',{p_room:en.room})).steps,1);
  S=await state('a',en.room); assert.equal(S.room.phase,'reveal');
  assert.equal((await call('a','album',{p_room:en.room,p_book:0})).pages.length,1);
  const an=await call('b','create',{p_mode:'anim'});
  await call('a','join',{p_code:an.code}); await call('a','ready',{p_room:an.room});
  await call('b','start',{p_room:an.room});
  await call('b','submit',{p_room:an.room,p_step:0,p_draw:draw(),p_title:'一顆球彈起來又落下'});
  await call('a','submit',{p_room:an.room,p_step:0,p_draw:draw(),p_title:'小貓跳上紙箱'});
  await call('b','submit',{p_room:an.room,p_step:1,p_draw:draw()}); await call('a','submit',{p_room:an.room,p_step:1,p_draw:draw()});
  assert.deepEqual([(await call('a','album',{p_room:an.room,p_book:0})).title,(await call('a','album',{p_room:an.room,p_book:1})).title],['一顆球彈起來又落下','小貓跳上紙箱']);
  ok('無限接龍收尾只算交齊的頁；動畫接龍的秘密題目變成畫冊標題');

  // ── 雙人共畫：兩位畫家誰先選都算、都能畫，分數兩個人都拿 ──
  const co=await call('d','create',{p_mode:'coop',p_cfg:{mode:'coop',rounds:1,custom:false}});
  for(const k of ['a','e'])await call(k,'join',{p_code:co.code});
  for(const k of ['a','e'])await call(k,'ready',{p_room:co.room});
  await call('d','start',{p_room:co.room});
  S=await state('e',co.room);
  assert.deepEqual(S.turn.drawers,[0,1]); assert.equal(S.room.total,3);
  await pick('a',0,[{w:'燈塔',ans:['灯塔']},{w:'蝸牛'}],'燈塔',null,co.room);
  assert.equal((await state('d',co.room)).turn.word,'燈塔');
  assert.equal((await state('e',co.room)).turn.word,null);
  assert.equal((await call('d','ink',{p_room:co.room,p_n:0,p_body:[{k:'add',op:{t:'s',pts:'d1'}}]})).ok,true);
  assert.equal((await call('a','ink',{p_room:co.room,p_n:0,p_body:[{k:'add',op:{t:'s',pts:'a1'}}]})).ok,true);
  await assert.rejects(call('e','ink',{p_room:co.room,p_n:0,p_body:[{k:'add',op:{t:'s',pts:'e1'}}]}),/LINK_FORBIDDEN/);
  S=await state('e',co.room); assert.deepEqual(S.ops.map(o=>o.seat),[0,1]);
  assert.equal((await call('d','say',{p_room:co.room,p_text:'燈塔'})).kind,'known');
  assert.equal((await call('e','say',{p_room:co.room,p_text:'灯塔',p_norm:'灯塔'})).kind,'correct');
  S=await state('e',co.room);
  assert.equal(S.room.sub,'reveal'); assert.deepEqual(S.seats.filter(s=>s.seat<3).map(s=>s.score),[250,250,300]);
  ok('雙人共畫：兩位畫家都能選詞、都能畫、都看得到答案，猜中的分數兩個人都拿');

  // ── 接力繪畫：每 15 秒換手，換手前後 2 秒兩個人都能畫 ──
  const rl=await call('d','create',{p_mode:'relay',p_cfg:{mode:'relay',rounds:1,custom:false}});
  for(const k of ['a','e'])await call(k,'join',{p_code:rl.code});
  for(const k of ['a','e'])await call(k,'ready',{p_room:rl.room});
  await call('d','start',{p_room:rl.room});
  await pick('d',0,[{w:'風箏'}],'風箏',null,rl.room);
  const relayAt=sec=>sql(`update public.warmth_link_party_turns set draw_at=now()-interval '${sec} seconds' where room=${val(rl.room)} and n=0`);
  const relayInk=k=>call(k,'ink',{p_room:rl.room,p_n:0,p_body:[{k:'add',op:{t:'s',pts:k}}]}).then(r=>r.ok?'ok':r.state);
  await relayAt(5);  assert.deepEqual([await relayInk('d'),await relayInk('a')],['ok','wait']);
  await relayAt(20); assert.deepEqual([await relayInk('d'),await relayInk('a')],['wait','ok']);
  await relayAt(16); assert.deepEqual([await relayInk('d'),await relayInk('a')],['ok','ok']);
  ok('接力繪畫：只有輪到的那位能畫，換手時多給 2 秒');

  // ── AI 猜題：房主每一輪都畫，AI 角色猜（由房主的裝置代答） ──
  const ag=await call('e','create',{p_mode:'aiguess',p_cfg:{mode:'aiguess',rounds:2,custom:false}});
  await call('e','ai_add',{p_room:ag.room,p_ai:{id:'char-zuo',name:'左見'}});
  await call('e','ai_add',{p_room:ag.room,p_ai:{id:'char-load',name:'Load'}});
  await call('e','start',{p_room:ag.room});
  S=await state('e',ag.room);
  assert.equal(S.room.total,2); assert.deepEqual(S.turn.drawers,[0]); assert.equal(S.turn.helper,null);
  await pick('e',0,[{w:'鯨魚'}],'鯨魚',null,ag.room);
  assert.equal((await call('e','say',{p_room:ag.room,p_text:'是魚嗎',p_seat:1})).kind,'guess');
  assert.equal((await call('e','say',{p_room:ag.room,p_text:'鯨魚',p_seat:2})).kind,'correct');
  assert.equal((await call('e','say',{p_room:ag.room,p_text:'鯨魚！',p_seat:1})).kind,'correct');
  S=await state('e',ag.room); assert.equal(S.room.sub,'reveal'); assert.equal(S.turn.all,true);
  await expire(ag.room); S=await state('e',ag.room);
  assert.equal(S.turn.n,1); assert.deepEqual(S.turn.drawers,[0]);
  ok('AI 猜題：房主每一輪都畫，AI 角色的回答由房主的裝置送出');

  // ── 雜項：速率、大小、非成員、關房間、清理 ──
  await assert.rejects(state('x',R),/LINK_FORBIDDEN/);
  await assert.rejects(call('x','album',{p_room:en.room}),/LINK_FORBIDDEN/);
  const many=await Promise.allSettled(Array.from({length:130},(_,i)=>call('a','say',{p_room:en.room,p_text:'聊天'+i})));
  assert.ok(many.some(r=>r.status==='rejected'&&/LINK_RATE/.test(r.reason.message)));
  await call('d','close',{p_room:en.room});
  assert.equal((await state('a',en.room)).closed,true);
  assert.equal(Number(await sql(`select count(*) from public.warmth_link_party_pages where room=${val(en.room)}`)),0);
  await assert.rejects(call('a','join',{p_code:en.code}).then(r=>{if(r.state==='not_found')throw new Error('LINK_GONE');}),/LINK_GONE/);
  const mine=await call('a','mine',{});
  assert.ok(mine.every(r=>r.room!==en.room)); assert.ok(mine.some(r=>r.room===R));
  await sql(`update public.warmth_link_party_rooms set active_at=now()-interval '4 days' where id=${val(aw.room)}`);
  assert.ok(Number(await sql('select public.warmth_link__party_gc()'))>=1);
  assert.equal(await sql(`select count(*) from public.warmth_link_party_rooms where id=${val(aw.room)}`),'0');
  ok('非成員拿不到、聊天速率、關掉的房間、我的房間列表、清掉放太久的房間');
  console.log('全部通過');
}finally{
  await sql('drop database if exists '+db,'postgres').catch(()=>{});
}
