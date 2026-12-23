// A run can only share its public label when the already-authorized
// speaker is exactly the same in every consecutive transcript position.
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {sharedDialogue} from './shared.mjs';
const {ywLinkHistory:pick,ywLinkTurn:turn}=runInNewContext(
  await sharedDialogue()+'\n;({ywLinkHistory,ywLinkTurn})',{},{timeout:1000});
const row=(text,key=1,tag='小文（成員2）（其他成員）',extra={})=>Object.freeze({tag,key,text,...extra});
const target=row('阿澄，你知道我剛才改去哪裡了嗎？',3,'秋秋（群主）');
const speech=r=>r.tag+'：'+r.text;
const group=(...items)=>items.map(t=>row(t));
const first=group('原本在等公車','我剛改搭電車','到學園站了','🌳️ 在第三棵樹旁');
const second=group('不是南門','走北門才對','我等你');
const settings={target,anchors:[target],crisis:false,speech,plain:x=>x.text,
  quote:x=>x.ref,same:x=>x.key===target.key,ours:x=>!!x.mine,
  together:(x,y)=>!!x.key&&x.key===y.key};
const select=(rows,opts={})=>pick([...rows,target],{...settings,...opts});
const history=(rows,opts)=>Array.from(select(rows,opts).history);
const marked=rows=>rows[0].tag+'（連發'+rows.length+'則）'+rows.map(r=>'「'+r.text+'」').join('');
const ordinary=(rows,opts)=>assert.deepEqual(history(rows,opts),rows.map(speech));
const snap=JSON.stringify(first);
assert.deepEqual(history(first),[marked(first)]);
assert.deepEqual([...select(first).used],[...first,target]);
assert.equal(select(first).omitted.size,0);
assert.equal(JSON.stringify(first),snap);
assert(marked(first).length<first.map(speech).join('\n').length);
ordinary(first.slice(0,2));
ordinary(first,{plain:undefined});
ordinary(first,{together:undefined});
ordinary(first,{together:()=>false});
ordinary(first,{anchors:[first[1],target]});
ordinary(first,{plain:x=>x===first[1]?undefined:x.text});
ordinary(first,{plain:x=>x===first[1]?x.text+' ':x.text});
ordinary(first,{quote:x=>x===first[1]?target:undefined});
ordinary(first,{ours:x=>x===first[1]});
ordinary(first.map(x=>row(x.text,0)));
assert.deepEqual(history(first,{crisis:true}),[...first,target].map(speech));
assert.deepEqual(history(first,{ahead:first[1]}),[first[0],...first.slice(2)].map(speech));
for(const raw of ['','  ','x'.repeat(301),'第一行\n第二行','a\u2028b','\u2068','【連發】','小文：我改了','a:b','「對話」','"我"']){
  ordinary([first[0],row(raw),...first.slice(2)]);
}
for(const tag of ['換過名字的群友','含「引號」','暱稱：加字','含\u0001控制字']){
  ordinary([first[0],row('第二句',1,tag),...first.slice(2)]);
}
// Same public labels can still mean different people. Do not even
// join separated rows where the intervening text was filtered out.
const different=row('第三個人',2);
ordinary([first[0],different,...first.slice(2)]);
const split=[...first.slice(0,2),different,...first.slice(2)];
const out=select(split,{parallel:x=>x===different});
assert.deepEqual([...out.history],['【略過其他角色的點名問答】',...first.map(speech)]);
assert(out.omitted.has(different));
const alternating=[...first,...second.map(r=>row(r.text,2))];
assert.deepEqual(history(alternating),[marked(first),marked(second)]);
const long=[...first,...Array.from({length:11},(_,i)=>row('情節'+i+'稿'.repeat(173),i+5)),...second];
const compact=select(long,{anchors:[first[0],target]}),baseline=select(long,{anchors:[first[0],target],together:undefined});
assert.deepEqual([...compact.used],[...baseline.used]);
assert.deepEqual([...compact.omitted],[...baseline.omitted]);
assert(compact.history.includes('【略去部分訊息】'));
assert(compact.history.includes(marked(second)));
assert.equal(compact.history.filter(x=>x==='【略去部分訊息】').length,
  baseline.history.filter(x=>x==='【略去部分訊息】').length);
const conf={self:'阿澄',mine:'小麥',persona:'熟悉電車路線的手作社社員。',minor:true,voices:'用繁體中文。',
  otherNames:[],others:[],focus:'你與秋秋是社團搭檔。',target:target.tag,message:target.text,quote:'',nickname:'秋秋',
  after:'',book:'學園站在社團旁。',run:0,history:history(first),crisis:''};
for(const away of [false,true]){
  const {sys,pr}=turn({...conf,away});
  for(const value of [conf.persona,conf.voices,conf.book,conf.focus,'在場有未成年人','不代言'])assert(sys.includes(value));
  assert.equal(sys.includes('別猜行蹤'),away);
  assert(pr.includes(marked(first)));
  assert(pr.includes(target.text));
}
console.log('Verified consecutive human lines preserve wording, timing order, identity, quotes, context gaps and turn guards.');
