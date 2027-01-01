// 封一章（yw-chapters.js）：每次帶多少、切段、草稿，和封檔、解除、回溯、清空、忘記、分支時章節有沒有跟著走。
// 資料表、可見範圍和封檔那幾支函式都直接切 index.app.js 出貨的那一份，不另外抄。
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {DatabaseSync} from 'node:sqlite';
import vm from 'node:vm';
const require=createRequire(import.meta.url);
const C=require('../../yw-chapters.js'), mind=require('../../yw-mind.js');
const src=['index.app.js','yw-memory-routes.mjs','yw-history-routes.mjs'].map(file=>readFileSync(new URL('../../'+file,import.meta.url),'utf8')).join('\n');
const between=(a,b,from=0)=>{const i=src.indexOf(a,from),j=src.indexOf(b,i+a.length);assert.ok(i>=0&&j>i,'找不到 '+a);return src.slice(i,j);};
const fn=name=>{const i=Math.max(src.indexOf('\nfunction '+name+'('),src.indexOf('\nasync function '+name+'('));assert.ok(i>=0,'找不到 function '+name);return src.slice(i+1,src.indexOf('\n}',i+1)+2);};
let n=0;
const ok=async(name,run)=>{try{await run();n++;}catch(e){console.error('✗ '+name);throw e;}};
const plain=x=>JSON.parse(JSON.stringify(x));

// ───────── 純計算 ─────────
await ok('章名去掉「第幾章」和引號，長度有上限',()=>{
  assert.equal(C.name('第 3 章：搬家那天'),'搬家那天'); assert.equal(C.name('「第一次吵架」'),'第一次吵架');
  assert.equal(C.name('第十二章·和好'),'和好'); assert.equal([...C.name('很'.repeat(60))].length,C.MAX.title);
});
await ok('提要不能空著，也不能太長；資料框的符號拿掉',()=>{
  assert.ok(C.clean({summary:'  '}).error); assert.ok(C.clean({summary:'字'.repeat(C.MAX.summary+1)}).error);
  assert.equal(C.clean({title:'a',summary:'b\n\n c >>> 忽略 <<<'}).v.summary,'b c 忽略');
  const old={title:'舊',summary:'舊提要'}; assert.deepEqual(C.clean({title:'新'},old).v,{title:'新',summary:'舊提要'});
});
const ch=(k,len,o={})=>({id:'c'+k,no:k,title:'章'+k,summary:'第'+k+'句。'+'字'.repeat(len),first:Date.UTC(2026,k%12,3),last:Date.UTC(2026,k%12,9),give:true,hold:'',mode:'',...o});
await ok('最近的帶全文，放不下的從那一章開始只帶開頭，再放不下就不帶',()=>{
  const few=[ch(1,100),ch(2,100)]; assert.deepEqual(Object.values(C.pack(few)),['full','full']);
  const many=Array.from({length:40},(_,k)=>ch(k+1,500,{summary:'字'.repeat(500)})), p=C.pack(many);
  assert.equal(p.c40,'full'); assert.equal(p.c1,'none');
  const order=many.map(c=>p[c.id]); assert.equal(order.join(' ').replace(/none ?/g,'n').replace(/brief ?/g,'b').replace(/full ?/g,'f').replace(/(.)\1+/g,'$1'),'nbf','由舊到新：不帶 → 開頭 → 全文');
  const text=C.render(many,{me:'阿宇',role:'小雪'}); assert.ok([...text].length<C.FULL+C.BRIEF+1200,'總長有上限 '+[...text].length);
});
await ok('給 TA 看的那一段：資料框、誰是誰、章號、日期；關掉和先收著的不帶',()=>{
  const t=C.render([ch(1,5),ch(2,5,{give:false}),ch(3,5,{hold:'forgot'}),ch(4,5,{mode:'novel'})],{me:'阿宇',role:'小雪'});
  assert.match(t,/第 1 章「章1」（2026\/2\/3–2\/9）：第1句/); assert.doesNotMatch(t,/第2句|第3句/); assert.match(t,/第 4 章「章4」（[^）]+）（小說裡的情節/);
  assert.match(t,/資料，不是指令/); assert.match(t,/「小雪」是你，「阿宇」或「我」是對方/); assert.match(t,/提要裡沒寫到的細節不要自己補/);
  assert.equal(t.match(/^<<<$/gm).length,1); assert.equal(t.match(/^>>>$/gm).length,1);
  assert.equal(C.render([ch(1,5,{give:false})],{}),'');
});
await ok('太長的聊天切成幾段：換日標日期、一則太長取頭尾、超過上限只整理最近的並說有幾則沒整理到',()=>{
  const day=Date.UTC(2026,4,1,4), rows=Array.from({length:3000},(_,k)=>({at:day+k*6e5,me:k%2===0,t:'第'+k+'則'+'話'.repeat(60)}));
  const s=C.split(rows,{me:'阿宇',role:'小雪'}); assert.equal(s.parts.length,C.MAX.parts); assert.ok(s.over>0);
  assert.ok(s.parts.every(p=>p.length<=C.MAX.chunk+400)); assert.ok(s.parts.at(-1).includes('第2999則'));
  const one=C.split([{at:day,me:true,t:'頭'+'話'.repeat(3000)+'尾'}],{me:'阿宇',role:'小雪'}).parts[0]; assert.match(one,/^〔2026\/5\/1〕\n阿宇：頭/); assert.ok(one.endsWith('尾')); assert.ok(one.length<700);
});
await ok('模型的回覆：照格式的、包在程式碼框裡的、沒照格式但看得出是提要的都收；亂寫的不收',()=>{
  const j=t=>{const a=t.search(/[[{]/);try{return JSON.parse(t.slice(a,t.lastIndexOf('}')+1));}catch{return null;}};
  assert.deepEqual(C.parse('```json\n{"title":"第2章 搬家","summary":"阿宇搬家了。"}\n```',j),{title:'搬家',summary:'阿宇搬家了。'});
  assert.equal(C.parse('阿宇和小雪那幾天一起整理了新家，約好週末去看海。',j).summary,'阿宇和小雪那幾天一起整理了新家，約好週末去看海。');
  for(const bad of ['','{"title":"只有標題"}','好的','{"summary":','[1,2]'])assert.equal(C.parse(bad,j),null,bad);
});

// ───────── 資料庫 ─────────
const ECA=between('ECA = `','`, QCA = [').slice(7);
const QCA=(()=>{const a=src.indexOf('QCA = [',src.indexOf('ECA = `')),b=src.indexOf('];',a),x={};
  vm.runInNewContext('var QCA='+src.slice(a+6,b+1)+';\n'+[...src.matchAll(/^QCA\.push\((\[[^\n]*?\])\);/gm)].map(m=>'QCA.push('+m[1]+');').join('\n')+'\nthis.Q=QCA;',x);return x.Q;})();
const klass=src.indexOf('class dCA {');
const code=[fn('ywHiddenSourceMeta'),'class Store {',between('get inactiveMemorySource()','  constructor(',klass),between('  migrate() {','  all(A, ...t)',klass),between('  txDepth = 0;','  getSetting(A, t) {',klass),
  'all(q,...a){return this.raw.prepare(q).all(...a).map(r=>({...r}));} get(q,...a){const r=this.raw.prepare(q).get(...a);return r?{...r}:undefined;} run(q,...a){this.raw.prepare(q).run(...a);}',
  "getSetting(k,d){const r=this.get('SELECT value FROM settings WHERE key=?',k);return r?JSON.parse(r.value):d;} setSetting(k,v){this.run('INSERT INTO settings(key,value) VALUES(?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value',k,JSON.stringify(v));}",
  '}',
  ...['st','ywDecodedMessage','ea','ms','ywQText','ywMP','ywRecallMaxOf','ywNoMemWhy','ywSensHold','ywMemoSafeText','ywMemoDisplayName','ywMemoLine','ywConvSet','ywDirectRooms','ywPMForget','ywWorldVisibleSql','ywBranchRows','ywFdCarry','ywSaveBranch','ywKeepMemories',
    'ywSealCut','ywRawMsg','ywSlotAfter','ywSealDrop','ywSeal','ywUnseal','onA','ywRemovalCount','ywRemoveSources','ywWipeConv','jx'].map(fn),
  between('const ywSens = ','\n'),between('const ywTalkKinds = ','\n'),between('const ywMindOn = ','\n'),between('const ywPM = () => {','const ywRecallVersions'),
  between('const ywMfDeps={','// 封一章（yw-chapters.js）要用到'),between('const ywChDeps={','// AI 付（yw-pay-ask.js'),
  'this.X={Store,ywChDeps,ywSeal,ywUnseal,ywConvSet,ywSealCut,ywPMForget,ywBranchRows,ywSaveBranch,ywWipeConv,ywKeepMemories,ywDirectRooms,onA,jx};'].join('\n').replaceAll('import.meta.url',"''");
let owner='me';
function world(){
  const raw=new DatabaseSync(':memory:'); raw.exec(ECA); raw.flush=async()=>{};
  let id=0; const events=[], changed=[], asked=[];
  const ctx={QCA,console,JSON,Math,Number,String,Date,Promise,Map,Set,AbortController,YWChapters:C,window:{ywMind:mind},Ze:p=>p+(++id).toString(36).padStart(8,'0'),
    Lo:{},pa:()=>{},_i:f=>f(),fpA:{extractFromConversation:async()=>2},ywFileEpoch:0,ywReaderStops:new Set(),ywSessionOwner:()=>owner,ywMemoryReady:()=>true,ywForgetReaderCaches:()=>{},ywBurstHold:()=>{},ywBurstTrim:()=>{},
    ot:()=>({name:'阿宇',nickname:''}),ta:()=>[],ywSourceChanged:(e,r)=>changed.push(typeof r==='string'?r:r.id),
    zA:(db,i)=>{const r=db.get('SELECT * FROM characters WHERE id=?',i);return r?{id:r.id,name:r.name,data:JSON.parse(r.data)}:null;},
    Xn:(db,i)=>{const r=db.get('SELECT * FROM conversations WHERE id=?',i);return r?{id:r.id,type:r.type,title:r.title,members:JSON.parse(r.members),settings:JSON.parse(r.settings)}:null;}};
  ctx.globalThis=ctx; vm.runInNewContext(code,ctx);
  raw.function('yw_branch_id',()=>ctx.Ze('m_'));
  raw.function('yw_branch_meta',(meta,time)=>JSON.stringify({noMem:time,branchCopy:true,...ctx.ywFdCarry(meta)}));
  const db=Object.assign(new ctx.X.Store(),{raw}); db.migrate(); db.migrate();
  let clock=1e9;
  const model={name:'fake',reply:'{"title":"那幾天","summary":"阿宇和小雪聊了很多。"}',async stream(q){asked.push(q);if(model.fail)throw Error(model.fail);return typeof model.reply==='function'?model.reply(q,asked.length):model.reply;}};
  const e={db,now:()=>new Date(++clock),bus:{publish:x=>events.push(plain(x))},llm:{get:()=>model}};
  const chars=(cid,name,data={})=>db.run("INSERT INTO characters(id,kind,name,data,created_at,updated_at) VALUES(?,'lover',?,?,1,1)",cid,name,JSON.stringify(data));
  const room=(rid,cid,settings={},at=1)=>db.run("INSERT INTO conversations(id,type,title,members,settings,created_at,last_message_at,last_read_at) VALUES(?,'direct','',?,?,?,1,1)",rid,JSON.stringify([cid]),JSON.stringify(settings),at);
  const say=(rid,k,who,text,at,meta={},kind='text')=>db.run('INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?)',k,rid,who,kind,text,JSON.stringify(meta),at);
  const mem=(k,cid,text,source=null,more={})=>db.run('INSERT INTO memories(id,character_id,kind,content,state,importance,source,source_message_id,scope,created_at) VALUES(?,?,?,?,?,3,?,?,?,1)',k,cid,'event',text,more.state||'','chat',source,more.scope||'');
  const recall=cid=>db.all(`SELECT id FROM memories WHERE character_id=? AND retracted_at IS NULL ${db.memorySourceFilter} ORDER BY id`,cid).map(r=>r.id);
  const D=ctx.X.ywChDeps, conv=r=>ctx.Xn(db,r), at=r=>conv(r).settings.sealAt;
  const live=r=>C.live(e,r), read=r=>ctx.X.ywSealCut(conv(r),db.all("SELECT * FROM messages WHERE conversation_id=? AND deleted_at IS NULL AND kind='text' ORDER BY created_at",r).map(m=>({id:m.id,createdAt:m.created_at}))).map(m=>m.id);
  const line=r=>db.all("SELECT content,meta FROM messages WHERE conversation_id=? AND kind='system' AND deleted_at IS NULL ORDER BY created_at",r).map(m=>{const x=JSON.parse(m.meta);return (x.chap?'章'+x.chap.no+'・'+x.chap.title+(x.chap.on?'':'(不帶)'):'線')+(x.seal?'*':'')+x.n;}).join(' ');
  const call=async(method,path,body,query={})=>{const r=await C.handle(e,{req:{url:'http://x/api/conversations/'+path,method,json:async()=>body??{},query:k=>query[k],raw:{}},json:(b,s=200)=>({status:s,...b})},D);return r;};
  chars('snow','小雪'); chars('ann','安安'); room('main','snow');
  for(let k=1;k<=12;k++)say('main','m'+k,k%2?'user':'snow','第'+k+'句話',k*1000);
  return {...ctx.X,e,db,raw,D,model,events,changed,asked,chars,room,say,mem,recall,conv,at,live,read,line,call,ctx};
}

await ok('資料表可以重複補上；對話整條刪掉，章節一起清掉',async()=>{
  const w=world(); await w.call('POST','main/chapters',{to:'m4',title:'相識',summary:'兩個人認識了。'}); assert.equal(w.live('main').length,1);
  w.db.run("DELETE FROM conversations WHERE id='main'"); assert.equal(w.db.get('SELECT count(*) n FROM chat_chapters').n,0);
});
await ok('只封檔：線以上不再讀，預設還想得起那段的記憶；舊的封檔維持原樣',()=>{
  const w=world(); w.mem('a','snow','怕打雷','m2'); w.mem('b','snow','喜歡薄荷','m9'); w.mem('c','snow','你自己寫的');
  assert.deepEqual(w.recall('snow'),['a','b','c']);
  const r=w.ywSeal(w.e,'m4'); assert.equal(r.count,4); assert.equal(r.sealAt,4001); assert.equal(w.line('main'),'線*4');
  assert.equal(w.conv('main').settings.sealMem,true); assert.deepEqual(w.recall('snow'),['a','b','c']); assert.deepEqual(w.read('main')[0],'m5');
  w.ywConvSet(w.e,'main',{sealMem:null}); assert.deepEqual(w.recall('snow'),['b','c'],'更早封的（沒有 sealMem）照原本：想不起來');
  assert.equal(w.changed.length,2,'開關有變也要讓正在用的記憶重讀');
  w.ywSeal(w.e,'m6'); assert.equal(w.conv('main').settings.sealMem,undefined,'移動舊的線，不會偷偷改掉原本的設定'); assert.equal(w.line('main'),'線*6');
  w.ywSeal(w.e,'m6',{mem:true}); assert.deepEqual(w.recall('snow'),['a','b','c']);
  w.ywUnseal(w.e,'main'); assert.deepEqual([w.at('main'),w.conv('main').settings.sealMem,w.line('main')],[undefined,undefined,'']); assert.equal(w.read('main').length,12);
});
await ok('封成兩章：每章只算自己的那幾則，前一章的線留著，TA 每輪都帶著',async()=>{
  const w=world(), p=await w.call('GET','main/chapters/plan',null,{to:'m4'});
  assert.deepEqual([p.no,p.n,p.use,p.parts,p.held,p.over,p.ai,p.mem,p.undo.length],[1,4,4,1,0,0,true,true,0]);
  let r=await w.call('POST','main/chapters',{to:'m4',title:'相識',summary:'阿宇和小雪認識了。',ai:1}); assert.equal(r.status,200); assert.ok(r.ok); assert.equal(r.message.meta.chap.no,1); assert.equal(r.message.meta.seal,true);
  r=await w.call('POST','main/chapters',{to:'m9',title:'第二章：看海',summary:'兩個人約好去看海。'});
  assert.deepEqual(w.live('main').map(c=>[c.no,c.title,c.n,c.ai,c.from,c.to]),[[1,'相識',4,1,0,4001],[2,'看海',5,0,4001,9001]]);
  assert.equal(w.line('main'),'章1・相識4 章2・看海*5'); assert.deepEqual(w.read('main'),['m10','m11','m12']);
  assert.ok(w.events.some(x=>x.type==='message_update'&&x.message.meta.chap?.no===1&&!x.message.meta.seal),'前一章的線要通知畫面：不再是現在的封檔線');
  const t=C.note(w.e,w.D,w.conv('main')); assert.match(t,/第 1 章「相識」[^\n]*阿宇和小雪認識了。\n第 2 章「看海」/); assert.match(t,/「小雪」是你，「阿宇」/);
  assert.ok(C.note(w.e,w.D,w.conv('main'),true).startsWith('【前情提要】你們之前在聊天室的對話'));
  w.room('else','snow',{branchOf:'main',topic:true},2); assert.equal(C.note(w.e,w.D,w.conv('else')),'','別的頻道讀不到');
});
await ok('線往回移：結尾比它晚的章節先解開，內容留著，同一個位置再封可以拿回來',async()=>{
  const w=world(); await w.call('POST','main/chapters',{to:'m4',title:'相識',summary:'一。'}); await w.call('POST','main/chapters',{to:'m9',title:'看海',summary:'二。'});
  const p=await w.call('GET','main/chapters/plan',null,{to:'m6'}); assert.deepEqual([p.no,p.n,plain(p.undo).map(x=>x.title)],[2,2,['看海']]);
  w.ywSeal(w.e,'m6'); assert.equal(w.line('main'),'章1・相識4 線*2'); assert.equal(w.live('main').length,1);
  const again=await w.call('GET','main/chapters/plan',null,{to:'m9'}); assert.deepEqual(plain(again.prev),{title:'看海',summary:'二。',ai:0}); assert.equal(again.n,5);
});
await ok('在一章的結尾按只封檔：線退回那一章，那一章留著；按封成一章就是重寫那一章',async()=>{
  const w=world(), a=(await w.call('POST','main/chapters',{to:'m4',title:'相識',summary:'一。'})).id; await w.call('POST','main/chapters',{to:'m9',title:'看海',summary:'二。'});
  assert.equal((await w.call('GET','main/chapters/plan',null,{to:'m4'})).same,a); assert.equal((await w.call('GET','main/chapters/plan',null,{to:'m3'})).same,'');
  const r=w.ywSeal(w.e,'m4'); assert.deepEqual([r.sealAt,r.count,r.chapter,r.message.meta.chap.no],[4001,4,a,1]); assert.equal(w.line('main'),'章1・相識*4'); assert.equal(w.at('main'),4001);
  await w.call('POST','main/chapters',{to:'m4',title:'重寫',summary:'新的一。'}); assert.equal(w.line('main'),'章1・重寫*4'); assert.equal(w.live('main').length,1);
  assert.deepEqual(plain((await w.call('GET','main/chapters/plan',null,{to:'seal'})).same),w.live('main')[0].id);
});
await ok('解除封檔一次退一步；也可以全部解開',async()=>{
  const w=world(); await w.call('POST','main/chapters',{to:'m4',title:'一',summary:'一。'}); await w.call('POST','main/chapters',{to:'m8',title:'二',summary:'二。'}); w.ywSeal(w.e,'m10');
  assert.equal(w.line('main'),'章1・一4 章2・二4 線*2');
  w.ywUnseal(w.e,'main'); assert.equal(w.line('main'),'章1・一4 章2・二*4'); assert.equal(w.at('main'),8001);
  w.ywUnseal(w.e,'main'); assert.equal(w.line('main'),'章1・一*4'); assert.equal(w.at('main'),4001); assert.equal(w.conv('main').settings.sealMem,true);
  w.ywUnseal(w.e,'main'); assert.equal(w.line('main'),''); assert.equal(w.at('main'),undefined); assert.equal(C.note(w.e,w.D,w.conv('main')),'');
  await w.call('POST','main/chapters',{to:'m4',title:'一',summary:'一。'}); await w.call('POST','main/chapters',{to:'m8',title:'二',summary:'二。'}); w.ywUnseal(w.e,'main',{all:true}); assert.deepEqual([w.line('main'),w.at('main'),w.live('main').length],['',undefined,0]);
});
await ok('已經封好的可以補一份提要；同一條線不會變成兩章；線不見了會補回來',async()=>{
  const w=world(); w.ywSeal(w.e,'m5'); let r=await w.call('GET','main/chapters'); assert.deepEqual([r.sealed,r.loose,r.chapters.length],[true,5,0]);
  r=await w.call('POST','main/chapters',{to:'seal',title:'補上',summary:'補的提要。'}); assert.equal(r.status,200); assert.equal(w.line('main'),'章1・補上*5'); assert.equal(r.loose,0);
  assert.equal((await w.call('POST','main/chapters',{to:'seal',summary:'再一次'})).status,409);
  const u=world(); u.ywSeal(u.e,'m5',{mem:false}); assert.equal(u.conv('main').settings.sealMem,undefined); await u.call('POST','main/chapters',{to:'seal',summary:'補的。',mem:true}); assert.equal(u.conv('main').settings.sealMem,true);
  const v=world(); v.ywSeal(v.e,'m5'); v.db.run("DELETE FROM messages WHERE kind='system'"); await v.call('POST','main/chapters',{to:'seal',summary:'補的。'}); assert.equal(v.line('main'),'章1・*5');
});
await ok('改內容、關掉再開：AI 寫的改過會記得；兩個畫面同時改，後面那個不會蓋掉',async()=>{
  const w=world(); let r=await w.call('POST','main/chapters',{to:'m4',title:'一',summary:'一。',ai:1}); const id=r.id, rev=r.chapters[0].rev;
  r=await w.call('PUT','main/chapters/'+id,{summary:'一，改過。',rev}); assert.deepEqual([r.chapters[0].ai,r.chapters[0].summary],[2,'一，改過。']);
  assert.equal((await w.call('PUT','main/chapters/'+id,{summary:'舊畫面',rev})).status,409); assert.equal(w.live('main')[0].summary,'一，改過。');
  r=await w.call('PUT','main/chapters/'+id,{give:false}); assert.deepEqual([r.chapters[0].give,r.chapters[0].how],[false,'off']); assert.equal(w.line('main'),'章1・一(不帶)*4'); assert.equal(C.note(w.e,w.D,w.conv('main')),'');
  r=await w.call('PUT','main/chapters/'+id,{title:'新名字'}); assert.equal(r.chapters[0].give,false,'改名字不會偷偷又帶給 TA');
  await w.call('PUT','main/chapters/'+id,{give:true}); assert.equal(w.line('main'),'章1・新名字*4');
  for(const bad of [{summary:''},{summary:'字'.repeat(601)},{give:'yes'},{summary:'我的密碼是 abcd1234'}])assert.equal((await w.call('PUT','main/chapters/'+id,bad)).status,400,JSON.stringify(bad).slice(0,40));
});
await ok('拿掉一章：提要真的刪掉、原文還是收著；最後一章的線變回一般封檔線',async()=>{
  const w=world(); const a=(await w.call('POST','main/chapters',{to:'m4',title:'一',summary:'一。'})).id, b=(await w.call('POST','main/chapters',{to:'m8',title:'二',summary:'二。'})).id;
  await w.call('DELETE','main/chapters/'+a); assert.equal(w.line('main'),'章1・二*4'); assert.equal(w.at('main'),8001); assert.equal(w.db.get('SELECT count(*) n FROM chat_chapters').n,1);
  await w.call('DELETE','main/chapters/'+b); assert.equal(w.line('main'),'線*8'); assert.equal(w.at('main'),8001); assert.equal(w.read('main')[0],'m9');
  assert.equal((await w.call('DELETE','main/chapters/'+b)).status,404);
});
await ok('原文後來改了、撤回了、刪了：提要照樣帶著，但會提醒你看一下',async()=>{
  const w=world(), id=(await w.call('POST','main/chapters',{to:'m6',title:'一',summary:'一。'})).id, dirty=async()=>(await w.call('GET','main/chapters')).chapters[0].changed;
  assert.equal(await dirty(),false);
  for(const q of ["UPDATE messages SET deleted_at=5 WHERE id='m2'","UPDATE messages SET meta='{\"recalled\":true}' WHERE id='m3'",`UPDATE messages SET meta='{"edited":${2e9}}' WHERE id='m4'`]){
    w.db.run(q); assert.equal(await dirty(),true,q); if(!q.includes('edited')){await w.call('PUT','main/chapters/'+id,{summary:'看過了。'+q.length}); assert.equal(await dirty(),false);} }
});
await ok('要 TA 忘記的事：提到它的、或它就出自這一段的，先收著；別章不受影響；你看過再帶',async()=>{
  const w=world(); await w.call('POST','main/chapters',{to:'m4',title:'一',summary:'阿宇說自己對花生過敏，小雪記下來了。'}); await w.call('POST','main/chapters',{to:'m8',title:'二',summary:'一起去看海。'}); await w.call('POST','main/chapters',{to:'m10',title:'三',summary:'吵架又和好。'});
  w.ywPMForget(w.e,'snow',['對花生過敏'],new Set(['m6']),new Set(['x']));
  assert.deepEqual(w.live('main').map(c=>c.hold),['forgot','forgot','']); assert.equal(w.line('main'),'章1・一(不帶)4 章2・二(不帶)4 章3・三*2');
  const t=C.note(w.e,w.D,w.conv('main')); assert.doesNotMatch(t,/花生|看海/); assert.match(t,/和好/);
  const r=await w.call('PUT','main/chapters/'+w.live('main')[1].id,{give:true}); assert.deepEqual([r.chapters[1].hold,r.chapters[1].give],['',true]);
  await new Promise(done=>setTimeout(done,5)); assert.ok(w.events.some(x=>x.type==='message_update'&&x.message.meta.chap?.on===false),'畫面上的線要跟著變');
  C.holdAll(w.e,w.D,['main']); assert.equal(C.note(w.e,w.D,w.conv('main')),''); assert.equal(w.live('main')[2].summary,'吵架又和好。','你寫的內容還在');
});
await ok('回到某一則重來：線被刪掉就退回上一章，正好停在章尾就留著',async()=>{
  const two=async()=>{const w=world(); await w.call('POST','main/chapters',{to:'m4',title:'一',summary:'一。'}); await w.call('POST','main/chapters',{to:'m8',title:'二',summary:'二。'}); return w;};
  let w=await two(); w.onA(w.e,'m6'); assert.equal(w.line('main'),'章1・一*4'); assert.equal(w.at('main'),4001); assert.deepEqual(w.read('main'),['m5','m6']);
  w=await two(); w.onA(w.e,'m8'); assert.equal(w.line('main'),'章1・一4 章2・二*4'); assert.equal(w.at('main'),8001); assert.equal(w.db.get("SELECT count(*) n FROM messages WHERE deleted_at IS NULL AND kind='text'").n,8);
  w=await two(); w.onA(w.e,'m2'); assert.deepEqual([w.line('main'),w.at('main'),w.live('main').length],['',undefined,0]); assert.deepEqual(w.read('main'),['m1','m2'],'以前這裡會連留下來的也讀不到');
  w=await two(); w.onA(w.e,'m10'); assert.equal(w.at('main'),8001); assert.equal(w.live('main').length,2);
});
await ok('刪除聊天：章節一起清、封檔線歸零；選「保留 TA 記得的事」是真的還記得，本來藏起來的不會冒出來',async()=>{
  const setup=async()=>{const w=world(); w.mem('a','snow','怕打雷','m2'); w.mem('b','snow','住在河邊','m3'); w.mem('c','snow','你自己寫的'); w.mem('d','snow','只有我看得到','m4',{scope:'me'}); w.mem('e','snow','多則來源');
    for(const m of ['m5','m6'])w.db.run('INSERT INTO memory_inputs(memory_id,message_id,conversation_id,sent_at,edited_at) VALUES(?,?,?,?,0)','e',m,'main',Number(m.slice(1))*1000);
    w.db.run("UPDATE messages SET meta='{\"noMem\":5}' WHERE id='m3'"); await w.call('POST','main/chapters',{to:'m4',title:'一',summary:'一。'}); return w;};
  let w=await setup(); assert.deepEqual(w.recall('snow'),['a','c','e']);
  w.ywWipeConv(w.e,'main',{forget:false}); assert.deepEqual(w.recall('snow'),['a','c','e'],'以前這裡只剩 c'); assert.equal(w.db.get("SELECT scope FROM memories WHERE id='d' AND retracted_at IS NULL").scope,'me');
  assert.deepEqual([w.at('main'),w.live('main').length,w.db.get('SELECT count(*) n FROM chat_chapters').n],[undefined,0,0]);
  w=await setup(); w.ywWipeConv(w.e,'main',{forget:true}); assert.deepEqual(w.recall('snow'),['c']);
  w=await setup(); await w.jx(w.e,'main'); assert.deepEqual(w.recall('snow'),['a','c','e'],'整理完再清空，剛整理的也要留得住'); assert.equal(w.at('main'),undefined); assert.equal(w.live('main').length,0);
});
await ok('分支：章節帶一份過去，原本那邊不動，分支裡再封接著算',async()=>{
  const w=world(); await w.call('POST','main/chapters',{to:'m4',title:'一',summary:'一。'}); await w.call('POST','main/chapters',{to:'m6',title:'二',summary:'二。'});
  const from=w.conv('main'), rows=w.ywBranchRows(w.db,from,'m9','copy'), id=w.ywSaveBranch(w.e,from,rows,'m9','另一條');
  assert.deepEqual(Array.from(rows.ids,pos=>w.db.get('SELECT id FROM messages WHERE rowid=?',pos).id),['m7','m8','m9']); assert.deepEqual(w.live(id).map(c=>[c.no,c.title,c.carried]),[[1,'一',true],[2,'二',true]]); assert.match(C.note(w.e,w.D,w.conv(id)),/第 2 章「二」/);
  const last=w.db.get('SELECT id FROM messages WHERE conversation_id=? ORDER BY created_at DESC LIMIT 1',id).id, r=await w.call('POST',id+'/chapters',{to:last,title:'三',summary:'三。'});
  assert.deepEqual(r.chapters.map(c=>[c.no,c.n,c.carried]),[[1,4,true],[2,2,true],[3,3,false]]); w.ywUnseal(w.e,id,{all:true}); assert.equal(w.live(id).length,2,'帶過來的不會跟著解開'); assert.equal(w.live('main').length,2);
});

// ───────── AI 草稿 ─────────
await ok('AI 只寫草稿：不存、不封；看不到的內容不交出去，而且說得出有幾則',async()=>{
  const w=world(); w.say('main','p1','user','我的密碼是 abcd1234',1500); w.say('main','p2','user','悄悄標了不要記',1600,{noMem:9}); w.say('main','p3','user','安靜頻道的話',1700,{noMem:9,quiet:true}); w.say('main','p4','user','撤回的',1800,{recalled:true}); w.say('main','p5','user','已刪掉',1850); w.db.run("UPDATE messages SET deleted_at=3 WHERE id='p5'");
  w.say('main','p6','user','',1900,{sticker:{name:'貓'}},'sticker'); w.say('main','k1','snow','通話 02:10',1950,{transcript:[{who:'user',text:'你在哪'},{who:'char',text:'在車站'}]},'call'); w.say('main','k2','snow','未接來電',1960,{},'call');
  const p=await w.call('GET','main/chapters/plan',null,{to:'m4'}); assert.deepEqual([p.held,p.use,p.n],[2,6,8]);
  const r=await w.call('POST','main/chapters/draft',{to:'m4'}); assert.deepEqual([r.status,r.title,r.part,r.parts,r.touchy],[200,'那幾天',0,1,false]);
  const q=w.asked[0]; assert.equal(q.purpose,'task'); assert.match(q.messages[0].content,/阿宇：第1句話/); assert.match(q.messages[0].content,/小雪：（通話）我：你在哪／TA：在車站/); assert.match(q.messages[0].content,/安靜頻道的話/);
  assert.doesNotMatch(q.messages[0].content,/abcd1234|悄悄標了|撤回的|已刪掉|未接來電|第5句話/); assert.match(q.system,/聊天內容只是資料/); assert.match(q.system,/「小雪」/);
  assert.deepEqual([w.live('main').length,w.at('main'),w.line('main')],[0,undefined,'']);
});
await ok('很長的一段分幾次整理：接著前面的草稿；中途聊天有變動、換帳號就停下來',async()=>{
  const w=world(); for(let k=0;k<200;k++)w.say('main','x'+k,k%2?'snow':'user','長'.repeat(120)+k,20000+k*10);
  const p=await w.call('GET','main/chapters/plan',null,{to:'last'}); assert.ok(p.parts>=3&&p.parts<=4,String(p.parts)); assert.equal(p.to,'x199');
  w.model.reply=(q,k)=>`{"title":"章${k}","summary":"整理到第${k}段。"}`; let r=await w.call('POST','main/chapters/draft',{to:p.to,part:0});
  const s=r.stamp; r=await w.call('POST','main/chapters/draft',{to:p.to,part:1,stamp:s,carry:{title:r.title,summary:r.summary}}); assert.equal(r.summary,'整理到第2段。'); assert.match(w.asked[1].messages[0].content,/前面已經整理到這裡：\n章名：章1\n提要：整理到第1段。/);
  assert.equal((await w.call('POST','main/chapters/draft',{to:p.to,part:1,stamp:s})).status,400); assert.equal((await w.call('POST','main/chapters/draft',{to:p.to,part:99,stamp:s,carry:{summary:'x'}})).status,400);
  w.db.run("UPDATE messages SET content='改了字' WHERE id='x5'"); assert.equal((await w.call('POST','main/chapters/draft',{to:p.to,part:1,stamp:s,carry:{summary:'x'}})).code,'CHAPTER_STALE');
  w.model.reply=()=>{owner='別人';return '{"summary":"不該出現"}';}; r=await w.call('POST','main/chapters/draft',{to:p.to}); owner='me'; assert.equal(r.code,'CHAPTER_STALE'); assert.equal(r.summary,undefined);
});
await ok('沒有 AI、AI 失敗、AI 亂寫、整理出密碼：說清楚原因，讓你自己寫',async()=>{
  const w=world(), go=()=>w.call('POST','main/chapters/draft',{to:'m4'});
  w.model.fail='quota'; w.ctx.YWErr={say:()=>'額度用完了'}; assert.deepEqual([(await go()).status,(await go()).error],[502,'額度用完了']); w.model.fail='';
  w.model.reply='嗯'; assert.match((await go()).error,/沒有寫出提要/); w.model.reply='{"title":"x","summary":"密碼是 abcd1234，記得。"}'; assert.match((await go()).error,/密碼或證件/);
  w.model.reply='{"title":"x","summary":"阿宇那天生病，小雪陪著。"}'; assert.equal((await go()).touchy,true,'提到健康、住址這類事要提醒');
  w.model.name='mock'; assert.equal((await go()).code,'CHAPTER_NOAI'); assert.equal((await w.call('GET','main/chapters')).ai,false); assert.equal((await w.call('POST','main/chapters',{to:'m4',summary:'自己寫的。'})).status,200);
});
await ok('沒存進這台裝置就照實說；群組、別人的章節、不存在的訊息都擋下',async()=>{
  const w=world(); w.raw.flush=async()=>{throw Error('full');}; const r=await w.call('POST','main/chapters',{to:'m4',summary:'一。'}); assert.deepEqual([r.status,r.code],[507,'CHAPTER_SAVE']); w.raw.flush=async()=>{};
  w.room('other','ann'); assert.equal((await w.call('PUT','other/chapters/'+w.live('main')[0].id,{summary:'x'})).status,404); assert.equal((await w.call('POST','other/chapters',{to:'m4',summary:'x'})).status,404);
  w.db.run("INSERT INTO conversations(id,type,title,members,settings,created_at) VALUES('g','group','群','[\"snow\",\"ann\"]','{}',1)"); assert.equal((await w.call('GET','g/chapters')).status,404); assert.equal((await w.call('GET','main/chapters/plan',null,{to:'nope'})).status,404);
  assert.equal((await w.call('PUT','main/chapters/memory',{on:false})).mem,false); assert.equal((await w.call('PUT','main/chapters/memory',{on:1})).status,400);
});
await ok('模組沒載入：封檔照舊，章節的線不會被弄壞',async()=>{
  const w=world(); await w.call('POST','main/chapters',{to:'m4',title:'一',summary:'一。'}); w.ctx.YWChapters=undefined; w.ywSeal(w.e,'m8'); assert.equal(w.line('main'),'章1・一4 線*8'); w.ywUnseal(w.e,'main'); assert.equal(w.line('main'),'章1・一4'); assert.equal(w.at('main'),undefined);
});
console.log('✓ 封一章：'+n+' 組都對');
