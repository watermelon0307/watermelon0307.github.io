// Offline turn control and voice profiles. No audio, credentials or network.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const storage=new Map(), doc=new EventTarget();
const c={
  navigator:{hardwareConcurrency:8},document:doc,localStorage:{
    getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)
  }
};
c.window=c;
runInNewContext(readFileSync(new URL('../../os/call-rhythm.js',import.meta.url),'utf8'),c);
const r=c.WarmthRhythm;
for (const [intent,examples] of Object.entries({
  stop:['嗯……我想一下','等一下！','先停一下','等等','我還沒說完','我还没说完','Wait!','let me finish','ちょっと待って'],
  resume:['繼續說','好了，你說','继续说','続けて','go on','continue'],
  thinking:['嗯……','我想想','えっと','let me think'],
  open:['然後呢……','我今天本來想說……','我有一個','それで…','I was going to'],
  question:['你覺得呢？','今天忙嗎','How do you feel?','どう思う？'],
  noise:['咳嗽','[cough]','[noise]','...',''],
  complete:['我明天要去看展覽','等下再一起去。','I never said stop.','I like to wait.','今日もありがとう']
})) for(const text of examples) assert.equal(r.classify(text),intent,text);
assert.equal(r.timing('thinking'),null);
assert.equal(r.timing('question',{quiet:500}),0);
assert.ok(r.timing('question')<r.timing('complete'));
assert.ok(r.timing('complete',{mode:'flash'})<r.timing('complete',{mode:'studio'}));
assert.equal(r.mode(),'natural');
assert.equal(r.setMode('nonsense'),false);
assert.equal(r.setMode('auto'),true);
assert.equal(r.resolve(r.mode(),'講故事'), 'studio');
assert.equal(r.resolve('auto','講故事',{rtt:560}), 'flash');
assert.equal(r.resolve('auto','早安'), 'natural');
assert.equal(r.save('A',{words:'餘溫=魚溫\nOC\nAI=人工智慧\nAI=ai\n[wait]\n<script>',pitch:240,emotion:-9,speed:10}),true);
const p=r.dna('A');
assert.equal(p.speed,1.35);assert.equal(p.pitch,100);assert.equal(p.emotion,0);
assert.equal(r.dictionary(p).length,3);
assert.equal(r.pronounce('餘溫 AI OPENAI [AI] OC',p),'魚溫 人工智慧 OPENAI [AI] OC');
assert.equal(r.dna('B').words,'');
assert.equal(r.dna('B').packTerms,false);
assert.equal(r.validate({packTerms:"true"}).packTerms,false);
assert.ok(r.save("C",{words:"星野",packTerms:true}));
assert.equal(r.profile("C").p.packTerms,true);
assert.equal(r.profile("A").p.packTerms,false);
assert.equal(r.rules(p,'natural').includes('人工智慧'),false);
assert.ok(r.rules(p,'flash').includes('真人'));
assert.equal(r.save('A',null),true);
assert.equal(r.dna('A').speed,1);
c.YWIdn={isCurrent:()=>false};
assert.equal(r.save('A',p),false);
for(let i=1;i<=300;i++)r.note('spoken',i);
r.note('spoken',-1);r.note('caption',NaN);r.note('real words',1);
assert.deepEqual(JSON.parse(JSON.stringify(r.stats())),{spoken:{n:256,p50:172,p95:288}});
{
  const t={speechEnd:100000,sttBack:100221,sent:100226,first:100422,seg1:100616,tts1Req:100619,tts1Back:100883,audio1:100909};
  const result=r.latency(t);
  assert.equal(result.total,909);
  assert.deepEqual(Array.from(result.parts,o=>o.ms),[221,5,196,194,3,264,26]);
  assert.equal(JSON.stringify(result).includes("100000"),false);
  for(const missing of [{tts1Back:undefined},{tts1Req:undefined,seg1:null},{first:NaN},{seg1:120000},{tts1Req:100111},{tts1Back:100900.9999}]){
    const {total,parts}=r.latency({...t,...missing});
    assert.ok(parts.every(o=>o.ms>=0));
    assert.equal(parts.reduce((n,p)=>n+p.ms,0),total);
  }
  assert.equal(r.latency({...t,speechEnd:undefined}),null);
  assert.equal(r.latency({...t,sttBack:100997}),null);
  assert.equal(r.latency({...t,audio1:Infinity}),null);
}
doc.dispatchEvent(new Event('yw:owner-leaving'));
assert.equal(Object.keys(r.stats()).length,0);
console.log('✓ 3-language turn control, mode resolution, profile isolation, pronunciation and bounded metrics');

// Prosody is calculated per phrase. Keep the voice preset, text and
// user settings intact, including explicit zeroes and interpreted turns.
{
  const plain=r.profile("A");
  const say=(s,prev="",preset=plain,marked=false)=>r.delivery(s,prev,preset,marked);
  const first=say("要不要走走？");
  const final=say("就去海邊吧。","想好了，");
  assert.ok(first.lift>1&&final.lift<1);
  assert.ok(say("太好了！").rate>say("嗯……").rate);
  assert.ok(say("是 13:20。").rate<say("是明天。").rate);
  assert.notEqual(say("出門吧。").rate,say("出門吧。","想好了，").rate);
  assert.equal(say("Really?","",plain,true).guide,"");
  assert.equal(say("Really?").guide.includes("Really?"),false);
  const quiet={...plain,p:{...plain.p,pitch:0,emotion:0}};
  assert.deepEqual({...say("你好！","",quiet)},{rate:1,lift:1,guide:""});
  for(const style of Object.keys(r.styles)){
    const profile={...plain,p:{...plain.p,style,pitch:100,emotion:100}};
    for(const text of ["所以呢？","呀！","嗯……","有 500 個。","About that,","I think","「為甚麼？」"]){
      const d=say(text,"",profile);
      assert.ok(d.rate>=.9&&d.rate<=1.1&&d.lift>=.95&&d.lift<=1.06);
      assert.deepEqual(d,say(text,"",profile));
    }
  }
  // Existing voice settings should sound like their in-call equivalents.
  const shape=style=>({...plain,p:{...plain.p,style}});
  const preset=line=>["light","natural","soft"].map(key=>say(line,"",shape(key)));
  const [lively,usual,soft]=preset("明天要不要出去走走？");
  assert.ok(lively.lift>usual.lift&&usual.lift>soft.lift);
  assert.ok(lively.rate>usual.rate&&usual.rate>soft.rate);
  assert.ok(lively.space<0&&soft.space>0);
  assert.match(lively.guide,/bright/);
  assert.match(soft.guide,/gentle/);
  assert.ok(preset("明天 18:30 見。").every(d=>!d.space));
  assert.ok(!say("明天見。","",shape("light"),true).space);
  assert.ok(!say("明天見。","",{...shape("light"),task:"interpret"}).space);
  assert.ok(!say("明天見。","",{...shape("light"),act:"share"}).space);
  // Give open questions room to settle. Don't lift every question
  // the same way, or send its words as voice instructions.
  for(const t of ["你想去哪裡？","你想說什麼？","Where should we go?","どこがいい？","어디 가요?"]){
    const wh=say(t);
    assert.ok(wh.lift<first.lift&&wh.lift>.97,t);
    assert.match(wh.guide,/settle/i);
    assert.ok(!wh.guide.includes(t));
    assert.equal(say(t,"",quiet).lift,1);
  }
  for(const t of ["你知道那是什麼嗎？","Do you know where to go?","行ける？"])
    assert.equal(say(t).lift,first.lift,t);
  for(const t of ["我今天有點累。","今天真的好累，連晚餐都不想煮。","下課回來累翻了","I'm a bit tired."])
    assert.equal(r.profile("A",t).act,"share",t);
  for(const t of ["我沒有很累。","我不是很累。","I am not tired.","他說「今天好累」。"])
    assert.equal(r.profile("A",t).act,"",t);
  assert.equal(r.profile("A","我終於考上了！").act,"cheer");
  const same=(s,prev="",marked=false)=>say("真的喔。",prev,r.profile("A",s),marked);
  const bright=same("我好開心！"),low=same("今天好累。"),neutral=same("");
  assert.ok(bright.rate>neutral.rate&&neutral.rate>low.rate);
  assert.ok(bright.lift>neutral.lift&&neutral.lift>low.lift);
  assert.match(low.guide,/gentle/);
  assert.match(bright.guide,/bright/);
  for (const s of ["今天好累","我好開心！"]){
    const profile=r.profile("A",s);
    assert.deepEqual(same(s,"真的嗎？"),same("","真的嗎？"));
    assert.deepEqual(same(s,"",true),same("","",true));
    assert.deepEqual(say("真的喔。","",{...quiet,act:profile.act}),say("真的喔。","",quiet));
    assert.deepEqual(say("9:30。","",profile),say("9:30。"));
  }
  for(const s of ["終於。","「我好開心！」","我不太覺得好開心","I'm not so happy.","Translate: we did it!"])
    assert.deepEqual(same(s),neutral,s);
  // Let an upbeat agreement run into its explanation. Give a brief
  // reassurance more space. Do not infer a listener's mood or edit words.
  for (const [quick,soft]of [
    ["可以啊。","不急。"],["沒問題。","慢慢來。"],["Sure.","No rush."],
    ["いいね。","大丈夫だよ。"],["좋아.","천천히 해."]
  ]) {
    const light=say(quick),gentle=say(soft);
    const space=(t,v,ms=0,p=plain.p)=>r.gap(t,ms,p,"natural",v.space);
    assert.ok(light.rate>gentle.rate&&light.lift>gentle.lift,quick);
    assert.match(light.guide,/bright/);
    assert.match(gentle.guide,/gentle/);
    assert.ok(space(quick,light)<space(quick,{}));
    assert.ok(space(soft,gentle)>space(soft,{}));
    assert.equal(space(soft,gentle,1000),0);
    assert.equal(space(soft,gentle,0,{...plain.p,pause:0}),0);
    for(const t of [quick,soft]){
      assert.equal(say(t,"",plain,true).space,undefined);
      assert.equal(say(t,"",quiet).space,undefined);
      assert.equal(say(t,"",r.profile("A","任一段。","interpret")).space,undefined);
      assert.equal(say(t,"",r.profile("A","任一段。","pronunciation")).space,undefined);
      assert.equal(say(t,"",{...plain,p:{...plain.p,style:"calm"}}).space,undefined);
      assert.deepEqual(say(t),say(t));
    }
  }
  for(const text of ["不急嗎？","沒有說可以啊。","「不急。」","She said no rush.","是 20:00。","可以啊，但是……"])
    assert.equal(say(text).space,undefined);
  // A related sentence can pick up the pace or make space for a
  // turn in a story. No raw speech should enter instructions.
  for(const [prev,next,pivot]of [
    ["天氣剛剛好。","接著沿著木棧道散步。","不過要先看看天色。"],
    ["那裡有張長椅。","還有一棵桂花樹。","沒想到樹上有隻貓。"],
    ["天氣很好。","仲有一間麵包舖。","點知佢哋放假。"],
    ["清早出門。","再把書放進背包。","可是今天下雨。"],
    ["花が咲いた。","それから、水をあげた。","でも、まだ寒かった。"],
    ["날씨가 좋아.","그리고 같이 걸었어.","하지만 비가 왔어."],
    ["We can walk there.","Then turn left.","But watch out for bikes."],
  ]){
    const add=say(next,prev),turn=say(pivot,prev);
    assert.ok(add.rate>1&&turn.rate<1&&turn.lift>add.lift,prev);
    assert.ok(add.before<0&&turn.before>0);
    const space=(d,ms=0,p=plain.p)=>r.gap(prev,ms,p,"natural",d.before);
    assert.ok(space(add)<space({})&&space({})<space(turn));
    assert.equal(space(turn,1000),0);
    assert.equal(space(turn,0,{...plain.p,pause:0}),0);
    assert.ok(!add.guide.includes(next)&&!turn.guide.includes(pivot));
    assert.match(add.guide,/moving/);
    assert.match(turn.guide,/change/);
    for(const cfg of [{...plain,act:"casual"},{...plain,call:{casual:true,pace:"slower"}}]){
      const a=say(next,prev,cfg),b=say(pivot,prev,cfg);
      assert.ok(a.before<0&&b.before>0&&a.rate>b.rate);
      if(cfg.call)assert.ok(a.rate<1&&b.rate<1);
    }
    for(const t of [next,pivot]){
      for(const prefix of ["","好嗎？","夠了！","好啊，","再想想…","I see...","12:00.","「有嗎。」"])
        assert.equal(say(t,prefix).before,undefined,prefix);
      for(const cfg of [quiet,shape("light"),shape("soft"),{...plain,task:"interpret"},
          {...plain,task:"pronunciation"},{...plain,act:"share"},{...plain,act:"slower"},
          {...plain,call:{casual:true,shade:"soft"}}])
        assert.deepEqual(say(t,prev,cfg),say(t,"真的嗎？",cfg),t);
      assert.deepEqual(say(t,prev,plain,true),say(t,"真的嗎？",plain,true));
    }
  }
  for(const t of ["Butler.","Android sounds different.","還有嗎？","接著說，","還有 3 分鐘。",
      "「接著去河邊。」","不過是場誤會。","再把「那個」加進去。","接著"+"走".repeat(90)+"。"])
    assert.equal(say(t,"太陽出來了。").before,undefined,t);
  const rest=(s,ms=0,p=plain.p,m="natural")=>r.gap(s,ms,p,m);
  assert.equal(rest("好長的一句話被拆成"),0);
  assert.equal(rest("Really?",2000),0);
  assert.equal(rest("Really?",0,{...plain.p,pause:0}),0);
  assert.ok(rest("我想，")<rest("我想。")&&rest("我想。")<rest("我想……"));
  assert.equal(rest("「是嗎？」"),rest("是嗎？"));
  assert.ok(rest("可以嗎？",0,plain.p,"flash")<rest("可以嗎？"));
  assert.equal(rest("I get it.",60),rest("I get it.")-60);
  for(const [act,s] of [["slower","講慢一點，拜託。"],["faster","講快一點。"],["repair","欸，我講錯了。"],
    ["share","今日好攰。"],["share","我今天真的超累。"],["answer","這個怎麼用？"],["story","講個故事。"]]){
    const result=r.profile("A",s);
    assert.equal(result.act,act);
    assert.ok(result.prompt.includes("AI")&&!result.prompt.includes(s));
    assert.equal(r.profile("A",s,"interpret").act,"");
  }
  for(const s of ["不要說得那麼快。","你说的太快了，我有点跟不上。","不要讲得这么快。","慢一點。","可以慢點嗎？","你說得太快了","你講話太快了","可以不要說那麼快嗎","你說話可不可以慢一些","語速放慢一些","Slow down, please.","Speak more slowly!","你可不可以講稍微慢一點？","Talk more slowly.","ゆっくりと話して","천천히 말해 주세요."])
    assert.equal(r.profile("A",s).act,"slower",s);
  for(const s of ["下次能不能快一點講完？","你说的太慢了。","語速太慢了","講再快一些。","Talk faster, please.","Speak a bit faster","もう少し早く話して","빨리 말해 줘."])
    assert.equal(r.profile("A",s).act,"faster",s);
  for(const s of ["我會開慢一點。","你不要說慢一點","他跑得太快了","不用慢慢講","Don’t speak slowly.","我講話太快了。","他說的太慢了。"])
    assert.equal(r.profile("A",s).act,"",s);
  // Delivery descriptions and requests are different, even if a substring
  // contains a complete command. Keep one-turn shaping consistent with the
  // stored preference and with the native renderer.
  for(const text of ["接下來我自己會說快一點。","你覺得我應該講快一點嗎？",
    "她問我接下來可以說慢一點嗎？","我朋友的語速太快了。","你知道老師為什麼講快一點嗎？",
    "接下來我希望你提醒我說慢一點。","你想知道慢慢說是什麼意思嗎？",
    "講快一點是什麼意思？","我想走慢一點。","這句話『請你講慢一點』該怎麼改？",
    "Please speak faster is how she put it.","Can you talk faster than your teacher?",
    "これからはゆっくり話してくれるよう頼みます。","今度ゆっくり話そうね。",
    "지금부터 천천히 말해 달라고 선생님께 부탁해 줘.","지금부터 친구가 빨리 말해."])
    assert.ok(!["slower","faster"].includes(r.profile("A",text).act),text);
  for(const ask of [
    "你可以用輕鬆一點的語氣嗎？","语气可不可以自然一点？","聲音方面不要太僵硬。",
    "你聲音聽起來有點僵硬。","Can you sound a little less formal?", "Talk more casually.",
    "語氣自然一點。","你聲音太僵硬了。","不要像在唸稿。","你可以講話自然一點嗎？",
    "可以說得自然一點嗎？","你说话好机械。","你的声音听起来有点生硬。","不用那麼正式。",
    "Can you talk more naturally?", "You sound robotic.", "もっと自然に話して。","좀 더 자연스럽게 말해 줘."
  ]){
    const relaxed=r.profile("A",ask);
    assert.equal(relaxed.act,"casual",ask);
    assert.ok(!relaxed.prompt.includes(ask));
    assert.equal(r.profile("A",ask,"interpret").act,"");
    assert.match(say("那就去海邊吧。","",relaxed).guide,/relaxed/);
    assert.ok(say("那就去海邊吧。","",relaxed).rate>say("那就去海邊吧。","要不要去走走？",relaxed).rate);
    assert.deepEqual(say("是 13:20。","",relaxed),say("是 13:20。"));
    assert.deepEqual(say("你好！","",relaxed,true),say("你好！","",plain,true));
    assert.deepEqual(say("好喔。","",{...quiet,act:"casual"}),say("好喔。","",quiet));
  }
  for(const text of ["你覺得她說得太快了嗎","她說話有點生硬。","這段文章太正式。","不要講得太自然。","我想寫得自然一點。",
    "自然一點這句話怎麼翻譯？","他說「你講話好機械」","Is it true you sound robotic?","もっと自然に話しての意味は？"])
    assert.notEqual(r.profile("A",text).act,"casual",text);
  assert.equal(r.profile("A","翻譯「我好累」").act,"");
  assert.equal(r.profile("A","「講慢一點」是什麼意思？").act,"answer");
  assert.ok(say("好。","",r.profile("A","講慢一點。")).rate<say("好。","",r.profile("A","講快一點。")).rate);
}
console.log("✓ Phrase contours, linked pauses, casual dialogue and spoken pace controls");
