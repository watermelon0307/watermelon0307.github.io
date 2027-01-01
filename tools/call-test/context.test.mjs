// Exercise the real direct-call prompt builder without a model, account,
// camera, microphone or external storage. Include a two-hour-sized history.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const read=name=>readFileSync(new URL("../../"+name,import.meta.url),"utf8");
const app=read("index.app.js"),a=app.indexOf("async function OJ("),b=app.indexOf("function cv(e)",a);
assert.ok(a>0&&b>a);
const none=()=>"",scope={
  navigator:{hardwareConcurrency:4},document:new EventTarget(),localStorage:{getItem:none},
  AJ:Error,zA:()=>({id:"role",data:{speech:{}}}),ywTurnUser:()=>({}),Zl:none,mr:()=>[],dc:none,
  ywCallFeedback:none,ywTone:{add:none},GtA:none,ywToneOk:none,oi:none,Lg:none,
  fAA:none,st:()=>({noRecall}),ywMainRow:none,ywRecallRows:()=>[],ywMP:()=>({}),ywRecallTop:0,
  ywResident:()=>({ids:new Set()}),SJ:[],y$:none,Gm:none,Cc:none,QJ:none,CiA:none,
  ywChCall:none,ywCallRules:none,ywNL:{code:none,alt:none},ywCallClean:x=>x,
  YWCall:{policy:()=>({compactVoice})}
};
scope.window=scope;
let noRecall=false,compactVoice=true;
for(const name of ["language","rhythm","sense"])runInNewContext(read("os/call-"+name+".js"),scope);
const R=scope.WarmthRhythm,V=scope.WarmthVoiceSense;
assert.equal(V.sanitize({}).compactVoice,true);
assert.equal(V.sanitize({}).resumeTopics,false);
assert.equal(V.sanitize({compactVoice:false}).compactVoice,false);
assert.equal(V.sanitize({resumeTopics:"yes"}).resumeTopics,false);
const dialog=runInNewContext(app.slice(a,b)+"\nOJ",scope);
const user=text=>({who:"user",text}),role=text=>({who:"char",text});
const pairs=[
  [user("先聊美術館。"),role("好，上次跟人交換的展覽圖錄帶了嗎？")],
  [user("來談談雨天。"),role("你說的是昨天午後那場雨嗎？")],
  [user("旧い写真を整理したよ。"),role("お疲れさま。")],
  [user("うちの猫はソラです。"),role("ソラ、空みたいな名前だね。")],
  [user("這次我想做的陶器是抹茶碗。"),role("上釉前先看看顏色。")],
  [user("Let's call our project Juniper."),role("That will look good on the cover.")],
  [user("還記得這張照片嗎？"),role("cat picture")],
];
pairs[6][0].shots=[{url:"data:image/never-include"}];
const rows=pairs.flat();
const locales=[
  [n=>"我把散步的路線畫在手帳裡了，第"+n+"頁。",n=>"沿著靠河那一面走，現在能看到候鳥了。記在第"+n+"頁。"],
  [n=>"次の展示は、水彩の作品集。"+n,n=>"入り口に置くポスターも作ろう。"+n],
  [n=>"The next drawing will have a landscape and a river. "+n,n=>"A wide canvas could work well for that scene. "+n],
  [n=>"오늘도 그림을 그렸어요. "+n,n=>"내일은 색연필로도 그려 볼까요? "+n],
  [n=>"不如試吓新嗰盒水彩呀。"+n,n=>"好呀，陣間試吓隻新色先。"+n]
];
for(let i=pairs.length;i<726;i++){
  const [ask,reply]=locales[i%locales.length];
  rows.push(user(ask(i)),role(reply(i)));
}
const question="What was the name of my cat?";
rows.push(user(question));
const original=JSON.stringify(rows);
const request=async(transcript,extra={})=>{
  let sent;
  const model={stream:({messages})=>{sent=messages;return "ok";}};
  const entry={id:"same-call",characterId:"role",kind:"user",transcript,...extra};
  assert.equal(await dialog({llm:{get:()=>model},now:()=>new Date()},entry,transcript.at(-1).text,{}),"ok");
  assert.equal(sent.at(-1).role,"user");
  assert.equal(sent.at(-1).content,transcript.at(-1).text);
  return sent;
};
const recent=rows.slice(-23);
assert.equal(R.callWindow(recent,question).rows,recent);
for(const mode of ["flash","natural","studio"]){
  const {rows:list,prior}=R.callWindow(rows,question,mode);
  assert.ok(prior>0&&prior<=6);
  assert.ok(list.length<=({flash:48,natural:96,studio:120})[mode]);
  assert.ok(list.includes(rows[6])&&list.includes(rows[7]));
  assert.ok(!list.includes(rows[12])&&!list.includes(rows[13]));
  assert.equal(list.at(-1),rows.at(-1));
  assert.ok(list.every((row,i)=>i===0||rows.indexOf(row)>rows.indexOf(list[i-1])));
  assert.ok(R.callWindow(rows,"專案 Juniper 的封面呢？",mode).rows.includes(rows[10]));
  assert.ok(R.callWindow(rows,"抹茶碗做得怎樣？",mode).rows.includes(rows[8]));
  assert.equal(R.callWindow(rows,"Juniper",mode,false).prior,0);
}
const trimmed=await request(rows);
assert.ok(trimmed.some(m=>m.content.includes("ソラです")));
assert.ok(!JSON.stringify(trimmed).includes("never-include"));
assert.equal(JSON.stringify(rows),original);
noRecall=true;
assert.ok(!(await request(rows)).some(m=>m.content.includes("ソラです")));
noRecall=false;
const guarded=await request(rows,{crisis:{at:Date.now()}});
compactVoice=false;
const full=await request(rows);
assert.deepEqual(full,guarded);
assert.ok(full.length>1400);
compactVoice=true;
const short=await request(recent);
compactVoice=false;
assert.deepEqual(await request(recent),short);
const bytes=m=>Buffer.byteLength(JSON.stringify(m));
assert.ok(bytes(trimmed)<bytes(full)*.12);
const one=performance.now();
for(let i=0;i<100;i++)R.callWindow(rows,question,"natural");
console.log("✓ 726 exchanges, language change, opt-out, permissions, safety and immutable history.");
console.log(JSON.stringify({original:bytes(full),compact:bytes(trimmed),messages:trimmed.length,
  meanMs:Math.round((performance.now()-one)*10)/1000}));

// Exercise the same optional conversational hints as the Realtime grant.
// Neither recent content nor literal quoted speed controls become rules.
{
  runInNewContext(read("yw-call-turn.js"),scope);
  // Concise instructions still reserve controls for actual call events.
  const fixed=scope.YWTurn.callRules({voice:{provider:"browser"}});
  for(const token of ["[[stay]]","[[hangup]]","[[sing]]"])assert.ok(fixed.includes(token));
  assert.match(fixed,/原創/);
  assert.doesNotMatch(scope.YWTurn.callRules({sing:false}),/\[\[sing\]\]/);
  const v3=scope.YWTurn.callRules({voice:{provider:"elevenlabs",model:"eleven_v3"}});
  assert.match(v3,/\[softly\]/);
  assert.doesNotMatch(fixed,/\[softly\]/);
  assert.match(v3,/原創/);
  const hints=app.indexOf("function ywCallRules(");
  const end=app.indexOf("function ywCallClean(",hints);
  assert.ok(hints>0&&end>hints);
  let mode="auto",safety=false,delivery;
  Object.assign(scope,{ywCrOn:()=>safety,ywCrCall:()=>"safety",ywSnapMay:()=>false,
    YWCall:{policy:()=>({mode,locale:"zh-TW",prompt:"",delivery})}});
  const rules=runInNewContext(app.slice(hints,end)+"\nywCallRules",scope);
  const transcript=[role("我懂，星期二？"),user("沒錯。"),role("我懂，要去動物園嗎？")];
  const build=t=>rules({now:()=>new Date()},{id:"role",data:{}},{night:false},{id:"call",transcript},t);
  assert.match(build("明天。"),/相同開場/);
  assert.match(build("明天。"),/連著問/);
  assert.doesNotMatch(build("明天。"),/星期二|沒錯|動物園/);
  assert.doesNotMatch(build(""),/連著問/);
  assert.match(build("慢一點。"),/放慢一點/);
  assert.doesNotMatch(build("「慢一點」怎麼說？"),/放慢一點/);
  delivery=scope.YWTurn.voiceRequest("接下來慢一點。");
  assert.match(build("去看雨。"),/放慢一點/);
  mode="interpret";
  assert.doesNotMatch(build("慢一點。"),/放慢一點|相同開場|連著問/);
  mode="auto";safety=true;
  assert.doesNotMatch(build("慢一點。"),/放慢一點|相同開場|連著問/);
}
