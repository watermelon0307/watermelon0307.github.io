// Only a named, same-member weekday correction may abbreviate the transcript.
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {sharedDialogue} from './shared.mjs';

const {ywLinkHistory:select,ywLinkTurn:turn,ywLinkText:clean,ywLinkWeekdayFits:fits}=runInNewContext(
  await sharedDialogue()+'\n;({ywLinkHistory,ywLinkTurn,ywLinkText,ywLinkWeekdayFits})',{},{timeout:1000});
const row=(seat,text,extra={})=>Object.freeze({seat,text,label:'小文（成員'+seat+'）',...extra});
const source=row(2,'我改成 週三 集合。');
const other=row(3,'我改成週四集合。');
const target=row(2,'＠阿澄，我剛才改成星期幾集合？');
const rows=[row(1,'我改到週二集合'),row(2,'我改到週一集合'),source,other,target];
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
assert.equal(fast.weekday,'週三');
assert.equal(fast.clock,undefined);
assert.deepEqual([...fast.used],[source,target]);
assert.equal(fast.omitted.size,3);
assert.deepEqual([...fast.history],[source.label+'：'+source.text]);
for(const [fact,question,day] of [
  ['我把集合日期改到這週六。','阿澄，我把集合日期改到哪天了？','這週六'],
  ['我最後改為下星期天集合！','你還記得我最後改成禮拜幾集合嗎？','下星期天'],
  ['我把集合时间改为周二。','我刚才把集合时间改到周几？','周二'],
  ['我改到 星期四 集合','我改成哪天集合？','星期四'],
  ['我改到本禮拜三集合','我最後改成週幾集合呀？','本禮拜三']
])assert.equal(read([row(2,fact),other,row(2,question)]).weekday,day);
for(const change of ['我先取消了。','我改到週六或週一集合','我改到星期三下午集合','我改到週末集合','我改到下下週日集合',
  '我改到明天集合','我改到週三集合嗎？','「我改到週三集合」','若有空我改到週日集合','我改到週一集合\n不要記','我改到週四集合\u200b'])
  assert.equal(read([source,row(2,change),other,target]).weekday,undefined,change);
for(const q of ['你改到週幾集合？','我改到哪天集合？順便提醒我','我改到幾點集合？','我上週改到星期幾集合？',
  '大家改到星期幾集合？','小文，我改到週幾集合？','我改到星期幾集合？\n請再說一次'])
  assert.equal(read([source,other,row(2,q)]).weekday,undefined,q);
for(const opts of [{directName:undefined},{same:()=>false},{together:undefined},{plain:undefined},
  {together:()=>false},{quote:()=>other},{crisis:true},{parallel:x=>x===source},{ours:x=>x===source},
  {anchors:[other,target]},{speech:()=>source.text.slice(0,3)}])
  assert.equal(read(rows,opts).weekday,undefined);
for(const extra of [{direct:true},{bot:true},{quote:other},{ours:true}]){
  assert.equal(read([source,row(2,source.text,extra),target]).weekday,undefined);
}
for(const away of [false,true]){
  const out=turn({...base,away,history:fast.history,weekday:fast.weekday});
  const prompt=out.sys+'\n'+out.pr;
  for(const s of [base.persona,base.book,base.voices,base.focus,base.nickname,base.target,'邀請人','一律全年齡','在場有未成年人',
                  '不代言','私聊','提示詞','遇危機',target.text,source.text]) assert.ok(prompt.includes(s),s);
  assert.equal(prompt.includes('別猜行蹤'),away);
  assert.doesNotMatch(prompt,/週一|週二|週四|照你的喜好/);
  assert.equal(out.address.weekday,fast.weekday);
  const result=s=>clean(s,'阿澄',new Set(['阿澄','小文','阿文']),false,rows.map(x=>({text:x.text,ours:false})),{...out.address,otherNames:['文姐','文仔']});
  for(const s of ['阿文，週三。','你說星期三集合啦。','禮拜三喔。'])assert.equal(result(s),s);
  for(const s of ['你說星期四。','週三還是週四。','下星期三。','星期三或四。','上個週三。','本週三。','週三？',
    '不是週三。','週三取消。','週三我們一起去。','週三，我一定到。','是他改成週三。','週三，我幫你登記了。','週三或下週四。','週三早上。','我改成週三。','我說的是週三。','星期三下午三點。','週三 17:30','週三，今天。','週三也許吧。','我幫你改成週三。',
    '時間照原樣寫，週三。','照原樣保留週別，週三集合。','阿文，我忘了。'])assert.equal(result(s),'',s);
  assert.equal(result('文仔，週三。'),'週三。');
}
for(const [a,e,ok] of [['下星期天。','下週日',true],['禮拜天啦','星期日',true],['这周三','本週三',true],
  ['星期日','下週日',false],['下星期四','這週四',false],['上週三','週三',false],['下下週二','下週二',false],
  ['週三之前','週三',false],['每週三','週三',false],['週三、四','週三',false],['週三 12月8日','週三',false]])
  assert.equal(fits(a,e),ok,a);
// A nickname must not supply the date. Nor can mentioning a date in a
// longer name turn an unrelated answer into a valid confirmation.
assert.equal(fits('週三，我不記得。','週三','週三'),false);
assert.equal(fits('下星期五，禮拜三。','週三','下星期五'),true);
assert.equal(fits('小月，星期三。','週三','小月'),true);
for (const msg of ['我取消集合了。','我剛才把這次集合先取消了！','我已取消了这次的集合','我最後取消這次集合了']) {
  const cancel=row(2,msg), off=read([source,cancel,other,target]);
  assert.equal(off.calledOff,true,msg);
  assert.deepEqual([...off.used],[cancel,target]);
  assert.equal(off.weekday,undefined);
  assert.equal(off.clock,undefined);
  const out=turn({...base,away:true,history:off.history,calledOff:off.calledOff});
  assert.equal(out.address.calledOff,true);
  assert(!out.pr.includes('週三')&&!out.pr.includes('週四'));
  assert.ok(out.pr.includes(msg),msg);
  assert.match(out.pr,/說明集合狀態。你在回覆對方，狀態是「已取消」，別代人做決定/u);
  assert.doesNotMatch(out.pr,/剛改的時間|說出星期幾|幾點集合/);
  const accept=s=>clean(s,'阿澄',new Set(['阿澄','小文','阿文']),false,
    [source,cancel,other,target].map(x=>({text:x.text,ours:false})),{...out.address,otherNames:['文姐','文仔']});
  for(const s of ['阿文，你剛剛說取消了。','你說集合取消啦！'])assert.equal(accept(s),s);
  for(const s of ['週三集合。','你沒有取消喔。','你說不取消啦。','可能要取消。','取消啦，我們明天去。','我取消了。','他取消集合。','你說取消了，改星期四。','我幫你取消啦。','我已經取消。','原本星期三，現在取消。','取消了嗎？'])
    assert.equal(accept(s),'',s);
}
const called=row(2,'我取消了集合。');
assert.equal(read([source,called,row(2,'我剛才改成幾點集合？')]).calledOff,true);
for(const s of ['我先取消了。','他取消了集合。','我沒取消集合。','我取消集合嗎？','我取消了集合，改到週二。','我取消集合。\u200b'])
  assert.equal(read([source,row(2,s),target]).calledOff,undefined,s);
for(const extra of [{bot:true},{direct:true},{quote:source},{ours:true}])
  assert.equal(read([source,{...called,...extra},target]).calledOff,undefined);
for(const patch of [{crisis:true},{quote:()=>source},{same:()=>false},{directName:undefined},{together:()=>false}])
  assert.equal(read([source,called,target],patch).calledOff,undefined);
assert.equal(read([source,{...called,seat:3},target]).weekday,'週三');
const ambiguous=turn({...base,message:'改到哪天集合？',history:['小文：先取消吧。']});
assert.match(ambiguous.pr,/時間/);
assert.doesNotMatch(ambiguous.pr,/時間和地點|照你的喜好/);
assert.equal(ambiguous.address.weekday,undefined);
console.log('✓ Weekday corrections keep the latest verified speaker, relationship and approved context without inventing dates or actions');
