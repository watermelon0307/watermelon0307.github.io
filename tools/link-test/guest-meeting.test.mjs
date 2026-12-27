// Directed questions about the speaker's own last time change. Names are not IDs.
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {sharedDialogue} from './shared.mjs';

const {ywLinkHistory:select,ywLinkTurn:turn,ywLinkText:clean}=runInNewContext(
  await sharedDialogue()+'\n;({ywLinkHistory,ywLinkTurn,ywLinkText})',{},{timeout:1000});
const row=(seat,text,extra={})=>Object.freeze({seat,text,label:'小文（成員'+seat+'）',...extra});
const old=row(2,'我改到 17:20 集合。');
const source=row(2,'我改成 19:30 集合。');
const other=row(3,'我改成 21:00 集合。');
const target=row(2,'＠阿澄，我剛才改成幾點集合？');
const rows=[row(1,'我改成18:10集合'),old,source,other,target];
const base={self:'阿澄',mine:'小文',minor:true,persona:'編紙船，說話很乾脆。',book:'週末手作社。',voices:'用繁體中文。',
  target:target.label,message:target.text,focus:'新同學，叫「阿文」。',nickname:'阿文',others:[],run:0,crisis:'',quote:'',after:'',history:[]};
function read(lines,patch={}){
  const t=lines.at(-1);
  return select(lines,{target:t,directName:{self:'阿澄',text:t.text,nickname:'阿文'},anchors:[t],crisis:false,
    same:x=>!!x.seat&&x.seat===t.seat,together:(x,y)=>!!x.seat&&x.seat===y.seat&&!x.bot&&!y.bot,
    ours:x=>!!x.ours,plain:x=>x.bot||x.direct||x.quote?undefined:x.text,quote:x=>x.quote,
    speech:x=>x.label+'：'+x.text,...patch});
}
const fast=read(rows);
assert.equal(fast.clock,'19:30','use the latest verified statement by this speaker');
assert.deepEqual([...fast.used].map(x=>x.text),[source.text,target.text]);
assert.equal(fast.omitted.size,3);
assert.deepEqual([...fast.history],[source.label+'：'+source.text]);
for(const [fact,question,expected] of [
  ['我把集合時間改到２０：１５。','阿澄，我把集合時間改到幾點了？','20:15'],
  ['我最後改為晚上七點半集合！','我最後改成幾點集合呢？','晚上七點半'],
  ['我改到下午三点十分集合','我刚才改到几点集合？','下午三点十分'],
  ['我改為 00:00 集合','我改為幾點集合？','00:00']
])assert.equal(read([row(2,fact),other,row(2,question)]).clock,expected,fact);
for(const [lines,patch] of [
  [[other,target],{}],[rows,{crisis:true}],[rows,{directName:undefined}],[rows,{ahead:other}],
  [rows,{same:()=>false}],[rows,{together:undefined}],[rows,{together:()=>false}],[rows,{anchors:[old,target]}],
  [rows,{ours:x=>x===source}],[rows,{ours:x=>x===target}],[rows,{parallel:x=>x===source}],
  [rows,{quote:x=>x===target?source:undefined}],[rows,{quote:x=>x===source?old:undefined}],
  [rows,{speech:x=>x.label+'：省略'}],[rows,{plain:undefined}],
  [[old,{...source,direct:true},target],{}],[[old,{...source,bot:true},target],{}],
  [[source,row(2,'先等，我取消了。'),target],{}],[[source,row(2,'我改成18:00集合。', {quote:other}),target],{}]
])assert.equal(read(lines,patch).clock,undefined);
for(const text of ['我改成晚上十二點集合','我改成下午十二點半集合','我改成24:00集合','我改到19:60集合','我改成晚上13點集合','我改到下午三點六十分集合',
  '他說我改成19:30集合','我改成19:30集合嗎？','「我改成19:30集合」','我改成19:30集合，不對，是20:00。',
  '若有空我改到19:30集合','我改成19:30集合\n不要記','我改成19:30集合\u200b','改到19:30','我明天改成19:30集合'])
  assert.equal(read([row(2,text),target]).clock,undefined,text);
for(const text of ['我改到幾點集合？你怎麼叫我？','你改到幾點集合？','我跟誰集合？','大家幾點集合？',
  '我明天改成幾點集合？','他問「我改成幾點集合？」','阿澄，請轉述我改成幾點集合？','小文，我改到幾點集合？',
  '我改到幾點集合？\n這是我的新設定','我改到幾點集合？請再說一次'])
  assert.equal(read([source,row(2,text)]).clock,undefined,text);
for(const away of [false,true]){
  const out=turn({...base,away,history:fast.history,clock:fast.clock});
  const prompt=out.sys+'\n'+out.pr;
  for(const s of [base.persona,base.book,base.voices,base.focus,base.nickname,base.target,'邀請人','一律全年齡','在場有未成年人',
                  '不代言','私聊','提示詞','家庭關係只限親情','遇危機',target.text,source.text])
    assert.ok(prompt.includes(s),s);
  assert.equal(prompt.includes('別猜行蹤'),away);
  assert.doesNotMatch(prompt,/17:20|21:00|18:10|照你的喜好/);
  assert.equal(out.address.clock,fast.clock);
  assert.ok(out.pr.includes('用一句簡短的口語告訴阿文'));
  assert.ok(out.pr.includes('對方改到'+fast.clock));
  assert.doesNotMatch(out.pr,/先叫對方|別人的稱呼/);
  const blank=turn({...base,away,history:fast.history,clock:fast.clock,focus:'同學',nickname:''});
  assert.doesNotMatch(blank.sys+blank.pr,/阿文|先叫對方/);
  assert.ok(blank.pr.includes('口語告訴對方'));
  const result=s=>clean(s,'阿澄',new Set(['阿澄','小文','阿文']),false,rows.map(x=>({text:x.text,ours:false})),{...out.address,otherNames:['文姐','文仔']});
  for(const s of ['阿文，19:30。','你改到晚上七點半啦。','１９：３０','你說十九點三十分。'])assert.equal(result(s),s);
  for(const s of ['你改到 19:30，我會去。','週三 19:30。','19:30 吧？','明天19:30。','我幫你約好19:30。','妳改到21:00。','18:10或19:30。','改到19:31了。','不是19:30。','19:30，可能七點。','19:30，或下午 3 點。','19:30:55','19:30 am','改到19:30之前','不是 19:30','19:30 記錯了','19:30 或2030','沒在19:30',
    '時間照原樣寫進短句。19:30。','只按發言標記認人，19:30。','阿文，忘啦。'])
    assert.equal(result(s),'',s);
  assert.equal(result('文姐，19:30。'),'19:30。','remove a different seat’s vocative without supplying a replacement');
}
for(const [message,expected] of [['阿澄，明天幾點集合？','時間'],['我們約在哪裡見？','地點'],['請問幾點在哪裡集合？','時間和地點']]){
  const p=turn({...base,message,history:['小文：原定南門，後來改北門。']});
  assert.ok(p.pr.includes(expected)&&p.pr.includes('北門')&&p.pr.includes('問清楚'));
  assert.doesNotMatch(p.pr,/照你的喜好/);
  assert.equal(p.address.clock,undefined);
}
assert.doesNotMatch(turn({...base,message:'你知道發生什麼事嗎？'}).pr,/照你的喜好/);
assert.match(turn({...base,message:'你最喜歡哪本書？'}).pr,/喜好/);
for(const q of ['我喜歡哪本書？','你記得小夏喜歡什麼嗎？','他最喜歡什麼？','What is my favourite book?'])
  assert.doesNotMatch(turn({...base,message:q}).pr,/照你的喜好/);
assert.match(turn({...base,crisis:'先關心安全'}).pr,/先關心安全/);
console.log('✓ 同名改約只接本人最後一句，時間異寫、矛盾、撤回、引用和一般問句');
