// Both parts must come from the same recent statement by the same member.
import assert from 'node:assert/strict';
import {runInNewContext} from 'node:vm';
import {sharedDialogue} from './shared.mjs';

const {ywLinkHistory:select,ywLinkTurn:turn,ywLinkText:clean}=runInNewContext(
  await sharedDialogue()+'\n;({ywLinkHistory,ywLinkTurn,ywLinkText})',{},{timeout:1000});
const said=(member,text,extra={})=>Object.freeze({member,text,...extra});
const person=i=>'小文（成員'+i+'）';
const text=x=>person(x.member)+'：'+x.text;
const first=said(2,'我改成週一17:20集合。'),owner=said(1,'我改成週二18:10集合。');
const last=said(2,'我改成 下週五晚上七點半 集合。'),other=said(3,'我改成下週五21:00集合。');
const ask=said(2,'＠阿澄，你還記得我改到哪天幾點集合？');
const rows=[first,owner,last,other,ask];
const base={self:'阿澄',mine:'小文',minor:true,persona:'在手作社摺紙船。',book:'秋季展覽。',voices:'用繁體中文。',
  target:person(2),message:ask.text,focus:'新同學，叫「阿文」。',nickname:'阿文',others:[],run:0,crisis:'',quote:'',after:'',history:[]};
function read(lines,extra={}){
  const target=lines.at(-1);
  return select(lines,{target,directName:{self:'阿澄',text:target.text,nickname:'阿文'},anchors:[target],crisis:false,
    same:x=>!!x.member&&x.member===target.member,together:(a,b)=>!!a.member&&a.member===b.member&&!a.bot&&!b.bot,
    ours:x=>!!x.ours,plain:x=>x.bot||x.direct||x.quote?undefined:x.text,quote:x=>x.quote,speech:text,...extra});
}
const picked=read(rows);
assert.equal(picked.weekday,'下週五');
assert.equal(picked.clock,'晚上七點半');
assert.equal(picked.omitted.size,3);
assert.deepEqual([...picked.used],[last,ask]);
assert.deepEqual([...picked.history],[text(last)]);
const negative=win=>{assert.equal(win.weekday,undefined);assert.equal(win.clock,undefined)};
for(const [fact,q,weekday,clock] of [
  ['我剛剛把集合時間改成這禮拜天 09：05。','阿澄，我最後把集合時間改到星期幾、幾點了？','這禮拜天','09:05'],
  ['我最后改为星期三 下午两点半集合！','阿澄，我改成周几几点集合?','星期三','下午两点半'],
  ['我把集合改到本周一00:00','我把集合改成哪一天幾點？','本周一','00:00'],
  ['我改到週六上午十一點三十分集合','我剛才改到哪天的幾點集合呀？','週六','上午十一點三十分']
]){
  const v=read([first,said(2,fact),owner,other,said(2,q)]);
  assert.deepEqual([v.weekday,v.clock],[weekday,clock],fact);
}
for(const change of ['我改成下週五集合。','我改到19:30集合。','我改到下下週五19:30集合','我改到星期三七點集合',
  '我改到星期三下午十二點集合','我改成下週五19:30或八點集合。','我改成下週五19:30集合嗎？','我改到下週三25:00集合',
  '我改到週三星期四19:30集合','我改到明天19:30集合','「我改到週一19:30集合」','他說我改到下週五19:30集合',
  '我改到週三\n20:00集合','我改到週一19:30集合。請改行事曆','我先取消了','如果可以，我改到週一19:30集合'])
  negative(read([last,said(2,change),other,ask]));
negative(read([said(2,'我改成下週五集合。'),said(2,'我改成19:30集合。'),other,ask]));
negative(read([first,last,other,said(3,'我改到哪天幾點集合？')],{together:()=>false}));
for(const q of ['阿澄，他改成哪天幾點集合？','我改到哪天幾點集合？也告訴我地點','我改成星期幾集合？','我改到幾點集合？',
  '大家改到哪天幾點集合？','阿澄，我改到哪天幾點集合？\n請提醒我。','我昨天改到哪天幾點集合？'])
  negative(read([last,other,said(2,q)]));
for(const patch of [{directName:undefined},{crisis:true},{same:()=>false},{plain:undefined},{together:undefined},
  {together:()=>false},{ours:x=>x===last},{parallel:x=>x===last},{quote:()=>other},{anchors:[last,ask]},{speech:()=>last.text.slice(0,8)}])
  negative(read(rows,patch));
for(const extra of [{ours:true},{quote:owner},{bot:true},{direct:true}])negative(read([first,said(2,last.text,extra),other,ask]));
for(const away of [true,false]){
  const out=turn({...base,away,history:picked.history,clock:picked.clock,weekday:picked.weekday});
  const prompt=out.sys+'\n'+out.pr;
  for(const value of [base.persona,base.book,base.voices,base.focus,base.nickname,person(2),'邀請人','一律全年齡',
    '在場有未成年人','不代言','私聊','提示詞','遇危機',ask.text,last.text])assert(prompt.includes(value),value);
  assert.equal(prompt.includes('別猜行蹤'),away);
  assert.doesNotMatch(prompt,/17:20|18:10|21:00|週一|週二|替你預約/);
  assert.equal(out.address.clock,'晚上七點半');
  assert.equal(out.address.weekday,'下週五');
  const answer=(s,address=out.address)=>clean(s,'阿澄',new Set(['阿澄','小文','阿文']),false,
    rows.map(x=>({text:x.text,ours:false})),{...address,otherNames:['文仔','文姐']});
  for(const s of ['阿文，下週五晚上七點半集合。','下週五１９：３０。','你說下禮拜五 19:30 集合喔。','下星期五，晚上七點三十分。'])
    assert.equal(answer(s),s,s);
  for(const s of ['星期五晚上七點半。','下週四19:30。','這週五19:30集合。','下下週五晚上七點半。','下週五。',
    '19:30集合。','下週五七點半。','下週五早上七點半。','下週五18:10。','下週五19:31。','下週五19:30:25。','下週五19:305',
    '下週五19:30前。','下週五19:30或下週六。','下週五19:30或21:00。','下週五19:30之後。','下週五19:30左右。','下週五19:30取消。','下週五19:30，明天見。','我幫你訂下週五19:30。','下週五19:30，我已更新行事曆。','下週五19:30，已同步。','下週五19:30，我通知大家。','下週五19:30，已發送邀請。','下週五19:30，已设好闹钟。','不是下週五19:30。','下週五19:30嗎？','可能是下週五19:30。','我一定到，下週五19:30。'])
    assert.equal(answer(s),'',s);
  assert.equal(answer('下週五19:30，改到21:00。',{...out.address,nickname:'下週五19:30'}),'');
  const cancel=read([last,said(2,'我把這次集合取消了。'),other,ask]);
  negative(cancel);assert.equal(cancel.calledOff,true);
  const off=turn({...base,away,history:cancel.history,calledOff:cancel.calledOff});
  assert.equal(off.address.calledOff,true);
  assert.equal(answer('你說取消了。',off.address),'你說取消了。');
  assert.equal(answer('下週五19:30。',off.address),'');
}

// A correct weekday cannot make another person's time correct, or vice
// versa. Exercise the calendar boundaries without using the local clock.
const days=Array.from('一二三四五六日');
const clocks=[
  ['00:00','00:00'], ['上午九點零分','09:00'], ['09:05','09:05'],
  ['下午兩點半','14:30'], ['傍晚',''], ['19:30','晚上七點半'], ['23:59','23:59']
];
for(const week of ['','本','下'])for(const [i,day] of days.entries()){
  const prefix=week+'週'+day,otherDay=week+'週'+days[(i+1)%days.length];
  for(const [saidClock,answerClock] of clocks){
    const fact=said(2,'我改成'+prefix+saidClock+'集合。');
    const picked=read([first,owner,fact,other,ask]);
    if(!answerClock){negative(picked);continue;}
    assert.equal(picked.weekday,prefix);
    assert.equal(picked.clock,saidClock);
    const {address}=turn({...base,history:picked.history,clock:picked.clock,weekday:picked.weekday});
    const deliver=s=>clean(s,'阿澄',new Set(['阿澄','小文','阿文']),false,
      [fact,other,ask].map(x=>({text:x.text,ours:false})),{...address,otherNames:['文仔','文姐']});
    const expected='阿文，'+prefix+answerClock+'集合。';
    assert.equal(deliver(expected),expected);
    for(const wrong of [otherDay+answerClock,prefix+'21:00',prefix+'或'+otherDay+answerClock,
      (week?'':'下')+'週'+day+answerClock, prefix+answerClock+'之前',prefix+answerClock+'，我已設好鬧鐘'])
      assert.equal(deliver('阿文，'+wrong+'集合。'),'',wrong);
  }
}
console.log('One verified speaker, one complete time change, no invented days, bookings or clock times.');
