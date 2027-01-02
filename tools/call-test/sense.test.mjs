// Pure policy and scalar signal tests. No microphone, user recording or API.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const storage=new Map(), events=[],doc=new EventTarget();
doc.addEventListener("yw:voice-detection",e=>events.push(e.detail));
const c={navigator:{},document:doc,CustomEvent:class extends Event{constructor(name,args){super(name);this.detail=args.detail}},localStorage:{
  getItem:k=>storage.get(k),setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)
}};
c.window=c;
for(const module of ['call-language','call-rhythm','call-sense']) {
  runInNewContext(readFileSync(new URL('../../os/'+module+'.js',import.meta.url),'utf8'),c);
}
const V=c.WarmthVoiceSense;
const prefs=V.settings();
assert.equal(Object.keys(V.controls).filter(k=>prefs[k]).length,10);
assert.equal(prefs.learn,false);
assert.equal(new V.Session({},{prefs}).policy().conversational,false);
assert.equal(prefs.previewAudio,false);
// A tentative acoustic cue may update the UI once. It is not a reply,
// a language change, a transcript, a measured probability, or a memory.
{
  const trial=new V.Session({},{prefs:{...prefs,previewAudio:true}});
  const first=trial.policy().locale;
  trial.start();
  trial.acousticPreview('not-a-locale');
  assert.equal(trial.state.language_source,'setting');
  trial.acousticPreview('ja-JP');
  assert.equal(events.at(-1).type,'language.detecting');
  assert.equal(trial.state.language_source,'acoustic-preview');
  assert.equal(trial.state.primary_language,'ja-JP');
  assert.equal(trial.state.language_confidence,null);
  assert.equal(trial.state.language_switch,false);
  assert.equal(trial.policy().locale,first);
  trial.acousticPreview('ko-KR');
  assert.equal(trial.state.primary_language,'ja-JP');
  trial.partial('Where are the keys?');
  assert.equal(trial.state.primary_language,'en-US');
  trial.acousticPreview('ja-JP');
  assert.equal(trial.state.primary_language,'en-US');
  trial.pause();
  trial.acousticPreview('ja-JP');
  assert.equal(trial.policy().locale,first);
  trial.commit('Where are the keys?');
  assert.equal(trial.policy().locale,'en-US');
  for(const change of [{listen:'en-US'},{nonverbal:false},{previewAudio:false},{detect:false},{dialect:false}]) {
    trial.configure({...prefs,previewAudio:true,...change});
    trial.start();trial.acousticPreview('yue-HK');
    assert.notEqual(trial.state.language_source,'acoustic-preview');
    trial.pause();
  }
  trial.close();
  assert.equal(storage.size,0);
  events.length=0;
}
runInNewContext(readFileSync(new URL('../../yw-call-turn.js',import.meta.url),'utf8'),c);
{
  for(const [config,want] of [
    [{},true],[{mode:"casual"},true],[{mode:"fixed"},true],[{natural:false},false],
    [{mode:"interpret"},false],[{mode:"travel"},false],[{mode:"beginner"},false],
    [{mode:"business"},false],[{mode:"access"},false],[{mode:"polite"},false],
    [{mode:"bilingual"},false],[{mode:"tri"},false],[{coach:true},false],[{captions:"both"},false]
  ]){
    const session=new V.Session({},{prefs:{...prefs,...config}});
    assert.equal(session.policy().conversational,want,JSON.stringify(config));
    session.close();
  }
}
// Only explicit instructions last beyond one committed utterance.
{
  runInNewContext(readFileSync(new URL('../../os/call-webrtc.js',import.meta.url),'utf8'),c);
  const rhythm=c.WarmthRhythm;
  const read=(s,mode="auto")=>rhythm.profile("demo",s,mode,trial.policy().delivery);
  const say=profile=>rhythm.delivery("那去看看吧。","",profile);
  const ch={id:"demo"},trial=new V.Session(ch,{prefs});
  const normal=say(read("平常。"));
  for(const text of ["講得自然一點。","他說「接下來講慢一點」","接下來講慢一點怎麼翻譯？",
      "接下來我會慢一點說。","這通不需要講快一點。","From now on, please say something else.",
      "接下來講自然一點，再問我一次。","接下來不要慢一點。"]) {
    trial.commit(text);
    assert.equal(trial.policy().delivery,undefined,text);
  }
  const request=(text,prior=null)=>c.YWTurn.voiceRequest(text,prior,"auto",true);
  for(const text of ["這痛都講自然一點。","这痛都讲自然1点。","你可以這通都講自然一點嗎？"])
    assert.equal(request(text).casual,true,text);
  for(const text of ["這痛有一點難受","這痛都講自然一點怎麼翻譯？","這通他說慢一點。",
      "「接下來都講自然一點」","今天有點慢。","降快一點。"])
    assert.equal(request(text),null,text);
  trial.commit("这痛都讲自然一点。",{localModel:true},true);
  assert.equal(trial.policy().delivery,undefined);
  const slower=request("從現在開始都說慢1點");
  const override=request("降快一点。",slower);
  assert.equal(slower.pace,"slower");
  assert.equal(request("接下來，慢一點說。")?.pace,"slower");
  assert.equal(request("接下來快點講吧。")?.pace,"faster");
  assert.equal(request("這通都語氣柔和一點語速慢一點")?.shade,"soft");
  assert.equal(request("接下來講慢點並且語氣輕快一些。")?.shade,"bright");
  // Local ASR can keep every word but alternate between inserting a
  // boundary and connecting two spoken directions. Scope stays explicit.
  for(const [line,pace,shade] of [
    ["慢一点自然一点。","slower"],["講慢一點更自然些。","slower"],
    ["快些輕快一些。","faster","bright"],["請說慢點溫柔一點。","slower","soft"],
    ["自然些慢一些。","slower"],["講快啲自然啲。","faster"],
    ["慢一點不要像在念稿。","slower"]
  ]) {
    const now=rhythm.profile("demo",line,"auto").call;
    assert.equal(now?.pace,pace,line);
    assert.equal(now?.casual,true,line);
    assert.equal(now?.shade,shade,line);
    assert.equal(request(line),null,line);
    const saved=request("這通都"+line);
    assert.equal(saved?.pace,pace,line);
    assert.equal(saved?.casual,true,line);
    assert.equal(saved?.shade,shade,line);
    assert.equal(rhythm.profile("demo",line,"interpret").call,undefined,line);
  }
  for(const line of ["他說慢一點自然一點。","慢一點自然一點怎麼翻譯？","慢一點自然一點有差嗎？",
      "我今天走慢一點自然一點。","慢一點就好了。","快些慢一些。","自然些溫柔一些。",
      "慢點講什麼是自然一點？","慢一點自然一點順便說故事。","「慢一點自然一點」",
      "慢點自然點語氣再輕快些。","下一句歌詞是慢一點自然一點。"]) {
    assert.equal(request("這通都"+line),null,line);
    assert.equal(rhythm.profile("demo",line,"auto").call,undefined,line);
  }
  // A device recognizer can drop the comma and choose a homophone.
  for(const msg of ["這通都講自然一點與速慢一點。","接下来语气自然一点，与速放慢一点。"]) {
    const fix=request(msg);
    assert.equal(fix?.casual,true,msg);
    assert.equal(fix?.pace,"slower",msg);
    assert.equal(c.YWTurn.voiceRequest(msg,null,"auto"),null);
  }
  assert.equal(request("这痛就像平常一样聊天。")?.casual,true);
  for(const msg of ["這痛就像針扎。","這痛還會持續嗎？","接下來討論時間與速度。",
    "聽說他的配音像念稿講慢一點就好。","她說話的語氣和語速慢一點。","他說不要像在念稿講慢一點。"])
    assert.equal(request(msg),null,msg);
  // Keep the action verb mandatory in other languages. A modifier
  // can apply to a pace or to a tone and never identifies the speaker.
  for(const [msg,speed,color]of [
    ["接下來我希望你講慢一些，語氣自然一些。","slower"],
    ["之後都不要再像機器人一樣說話，語速慢一點。","slower"],
    ["Can you speak more slowly and naturally for the rest of this call?","slower"],
    ["For the rest of our call, please speak a little faster and more cheerfully.","faster","bright"],
    ["この通話では、もう少しゆっくり優しく話してね。","slower","soft"],
    ["これから柔らかく、少しゆっくり話してください。","slower","soft"],
    ["これからは少し速く自然に話して。","faster"],
    ["지금부터 조금 더 천천히 부드럽게 말해 줘.","slower","soft"],
    ["이번 통화에선 밝게, 조금 더 빨리 말해 주세요.","faster","bright"],
    ["지금부터 더 자연스럽게 천천히 말해 줘.","slower"]
  ]) {
    const change=request(msg);
    assert.equal(change?.pace,speed,msg);
    assert.equal(change?.casual,true,msg);
    assert.equal(change?.shade,color,msg);
    assert.equal(change,request("那接下來呢？",change));
    assert.equal(request("恢復原本的說話方式。",change),null);
    assert.equal(c.YWTurn.voiceRequest(msg,null,"interpret"),null);
    const p=rhythm.profile(ch.id,msg,"auto",change);
    assert.ok(speed==="slower"?p.speed<1:p.speed>1,msg);
  }
  for(const line of [
    "之後我希望他講慢一點。","我想問之後是不是可以走慢一點？","之後他可以說快一些嗎？",
    "接下來我希望你提醒我說慢一點。","She will speak faster for the rest of this call.",
    "Please speak less during this call.","Can I speak faster for this call?",
    "これからはもっとゆっくり歩いてね。","これからは優しく話してと言われた。",
    "これからはゆっくり速く話して。","これからは明るく自然に話して。","今度ゆっくり話そうね。",
    "지금부터 더 천천히 걸어 줘.","지금부터 친구가 빨리 말해.","이번 통화에선 빨리 천천히 말해 줘.",
    "지금부터 부드럽게 말해 달라는 뜻이야."
  ])assert.equal(request(line),null,line);
  for(const [line,speed]of [["今回は少しゆっくり、自然に話してね。","slower"],
      ["이번에는 좀 더 빨리 자연스럽게 말해 줘.","faster"]]) {
    assert.equal(request(line),null,line);
    assert.equal(rhythm.profile(ch.id,line,"auto").call?.pace,speed,line);
  }
  for(const [msg,pace,shade]of [
    ["由而家開始講慢啲，語氣自然啲。","slower"],
    ["之後可唔可以講快啲，語氣輕鬆啲呀？","faster"],
    ["呢次通話，你講嘢溫柔啲，語速慢啲。","slower","soft"],
    ["由而家開始，唔好咁似機械人，講慢啲。","slower"]
  ]) {
    const pack=request(msg);
    assert.equal(pack?.pace,pace,msg);
    assert.equal(pack?.casual,true,msg);
    assert.equal(pack?.shade,shade,msg);
  }
  const single="今次你可唔可以講慢啲呀？";
  assert.equal(request(single),null);
  assert.equal(rhythm.profile(ch.id,single,"auto").call?.pace,"slower");
  for(const q of ["由而家開始我會講慢啲。","之後佢想你講快啲。","佢話我講嘢有啲生硬。",
      "佢要我講慢啲。","由而家開始，慢啲揸車。","之後可唔可以幫我寫得自然啲？"]) {
    assert.equal(request(q),null,q);
    assert.equal(c.YWTurn.adjustment(q,"auto"),undefined,q);
  }
  const reply=(q,pref)=>rhythm.profile(ch.id,q,"auto",pref);
  for(const line of ["你說得太快了。","可不可以不要講得那麼快？","說慢一點，拜託。",
    "Slow down, please.","Could you please speak slowly?","你講話太快了，我有點跟不上。"]) {
    const one=reply(line);
    assert.equal(one.call?.pace,"slower",line);
    assert.ok(one.speed<1,line);
    assert.equal(request(line),null,line);
  }
  const fast=request("接下來都講快一點。");
  for(const line of ["我朋友的語速太快了。","你覺得我該講慢一些嗎？","你覺得她說得太快了嗎？",
    "有人建議我可以說慢點。","I wonder if you can talk slowly.","지금부터 천천히 말해 달라고 선생님께 부탁해 줘."]) {
    assert.equal(reply(line).speed,1,line);
    assert.equal(reply(line,fast).call?.pace,"faster",line);
    assert.equal(reply(line,fast).speed,reply("好。",fast).speed,line);
    assert.equal(request(line,fast),fast,line);
  }
  assert.equal(override.pace,"slower");
  assert.equal(override.once,"faster");
  assert.equal(c.YWTurn.voiceRequest("降快一点。",slower,"auto"),slower);
  assert.match(rhythm.profile("demo","降快一点。","auto",override).prompt,/快/);
  assert.deepEqual(request("下一句呢？",override),slower);
  trial.plan("接下來慢一點。");
  assert.equal(trial.policy().delivery,undefined);
  trial.commit("這通都講自然一點。");
  trial.commit("接下來，請你慢一點。");
  trial.commit("What do you think?");
  const delivery=trial.policy().delivery;
  assert.equal(JSON.stringify(delivery),'{"casual":true,"pace":"slower"}');
  assert.ok(Object.isFrozen(delivery));
  const rtc=(safety="",mode="auto")=>c.WarmthRTC.config(ch,safety,prefs,"webrtc","一起吃飯。",mode,delivery).instructions;
  assert.match(rtc(),/放慢一點/);
  assert.match(rtc(),/平常聊天/);
  assert.doesNotMatch(rtc("優先處理安全"),/平常聊天|放慢一點/);
  assert.doesNotMatch(rtc("","interpret"),/平常聊天|放慢一點/);
  // An explicit request for a natural voice must also work across a
  // sentence boundary. Keep the requested pace and the actual voice.
  const transition=(profile,next)=>rhythm.delivery(next,"門口有張小板凳。",profile);
  const toneTurn=rhythm.profile(ch.id,"聲音方面不要太僵硬。","auto");
  const tonePrompt=c.WarmthRTC.config(ch,"",prefs,"webrtc","聲音方面不要太僵硬。","auto").instructions;
  assert.match(tonePrompt,/補充時連著說，轉折留一拍/);
  assert.equal(toneTurn.act,"casual");
  for (const profile of [toneTurn,rhythm.profile(ch.id,"那接下來呢？","auto",delivery)]){
    const add=transition(profile,"還有一隻黑貓。");
    const change=transition(profile,"可是貓不見了。");
    assert.ok(add.before<0&&change.before>0&&add.rate>change.rate);
    if(profile.call?.pace==="slower")assert.ok(add.rate<1);
    assert.ok(!change.guide.includes("貓"));
  }
  assert.ok(!transition(rhythm.profile(ch.id,"先口譯。","interpret",delivery),"還有一隻黑貓。").before);
  const carried=read("說說看。");
  assert.match(say(carried).guide,/relaxed/);
  assert.ok(say(carried).rate<normal.rate);
  assert.match(say(read("今天好累。")).guide,/gentle/);
  assert.deepEqual(say(read("換個話題。","interpret")),normal);
  trial.commit("請講快一點。");
  assert.ok(say(read("請講快一點。")).rate>normal.rate);
  assert.ok(say(read("下一句。")).rate<normal.rate);
  trial.commit("恢復原本的語速");
  assert.equal(trial.policy().delivery.casual,true);
  assert.equal(trial.policy().delivery.pace,undefined);
  trial.commit("From now on, speak faster.");
  trial.commit("恢復原本的語氣");
  assert.equal(trial.policy().delivery.casual,undefined);
  assert.equal(trial.policy().delivery.pace,"faster");
  trial.commit("恢復原本的說話方式");
  assert.equal(trial.policy().delivery,undefined);
  trial.commit("これからゆっくり話してください。");
  assert.equal(trial.policy().delivery.pace,"slower");
  trial.commit("지금부터 자연스럽게 말해 줘.");
  assert.equal(trial.policy().delivery.casual,true);
  trial.close();
  assert.equal(trial.delivery,null);
  const second=new V.Session(ch,{prefs});
  assert.equal(second.policy().delivery,undefined);
  second.close();
  for(const mode of ["interpret","travel","immersion","polite","pronunciation","beginner","advanced","business","local"]) {
    assert.equal(c.YWTurn.voiceRequest("接下來慢一點。",null,mode),null);
    for(const msg of ["請你說慢一點。","你說話太快了。","Talk more naturally."]) {
      const neutral=rhythm.profile(ch.id,msg,mode,fast);
      assert.equal(neutral.act,"",mode);
      assert.equal(neutral.speed,1,mode);
      assert.equal(neutral.call,undefined,mode);
    }
  }
  assert.equal(storage.size,0);
  assert.ok(!JSON.stringify(events).includes("接下來"));
  // A single request may contain both tempo and delivery. Keep the two
  // together on the current reply. Only explicit scope survives the turn.
  for(const [text,pace,keep]of [
    ["這通都說慢一點，語氣自然一點。","slower",true],
    ["這通都說慢一點語氣自然一點","slower",true],
    ["接下來你都講慢一點，還有聲音方面不要太僵硬。","slower",true],
    ["从现在开始你的语速慢一点，语气别像背稿。","slower",true],
    ["接下來語氣不要太僵硬說慢一點。","slower",true],
    ["接下來都說得慢一點、口語一點，好嗎？","slower",true],
    ["可以說快一點聲音也自然一點嗎？","faster",false],
    ["你能像平常聊天一樣說話，然後稍微講慢一點嗎？","slower",false],
    ["Could you please talk a bit faster and sound more natural?","faster",false],
    ["接下來可以講慢一些，聲音也不要太僵硬嗎？","slower",true],
    ["这通都语气自然一点、语速快一点。","faster",true],
    ["從現在開始不要像在唸稿，講慢一點。","slower",true],
    ["From now on, speak more slowly and naturally.","slower",true],
    ["For this call, talk naturally and a bit faster.","faster",true],
    ["這通電話，請你說得自然一點。慢一點。","slower",true],
    ["接下来可以说快一些，声音也自然一些嘛？","faster",true],
    ["說得自然點慢一點嘛。","slower",false],
    ["说话别像机器人语速快一些。","faster",false],
    ["不要像在念稿講慢一點。","slower",false],
    ["你能用自然一點的語氣講慢一點嗎？","slower",false],
    ["這次別太官方語速慢一點吧。","slower",false],
    ["不要像在唸稿，講慢一點。","slower",false],
    ["慢一點、自然一點。","slower",false],
    ["你可以說快一點，語氣也輕鬆一點嗎？","faster",false],
    ["Can you speak a little slower and more naturally?","slower",false],
    ["語氣自然一點，說快一點。","faster",false]
  ]){
    const session=new V.Session(ch,{prefs});
    session.commit("問你喔。");
    session.commit(text);
    const pack=session.policy().delivery;
    if(keep) {
      assert.ok(Object.isFrozen(pack));
      assert.equal(pack?.casual,true,text);
      assert.equal(pack?.pace,pace,text);
      assert.deepEqual(Object.keys(pack).sort(),["casual","pace"]);
    }else assert.equal(pack,undefined,text);
    const current=rhythm.profile(ch.id,text,"auto",pack);
    const d=say(current);
    assert.match(d.guide,/relaxed/,text);
    assert.match(current.prompt,pace==="slower"?/放慢一點/:/語速輕快/,text);
    assert.ok(!current.prompt.includes(text));
    assert.ok(pace==="slower"?d.rate<normal.rate:d.rate>normal.rate,text);
    assert.match(c.WarmthRTC.config(ch,"",prefs,"webrtc",text,"auto",pack).instructions,/平常聊天/,text);
    session.commit("去哪裡玩？");
    const next=session.policy().delivery;
    assert.equal(!!next,keep);
    if(keep)assert.equal(next,pack);
    session.close();
  }
  for(const text of ["這通都講慢一點，說快一點。","接下來講慢一點，她的聲音自然一點。",
      "「接下來語氣自然一點、說快一點」","接下來自然一點，說慢一點怎麼翻？",
      "接下來自然一點，我盡量講慢一點。","這通先說慢一點，然後問我一次。",
      "From now on, she should speak more slowly and naturally.",
      "For this call, speak naturally and faster, and send me the text.",
      "接下來，慢一點、自然一點、快一點。"])assert.equal(request(text),null,text);
  for(const text of ["他跟你說慢一點，語氣自然一點。","他說「講慢一點、自然一點。」",
      "我希望她講慢一點，聲音自然一點。","你覺得她講得自然一點比較好嗎？",
      "接下來我會慢一點說。","他們會快一點講完。","我打算說慢一些。",
      "How do I get her to speak slower?", "He should talk faster.", "I speak more slowly in class.",
      "The text says: speak a bit faster.", "這通我自己講慢一點就好了。","她要我慢一點講。",
      "我的老師說慢一點比較好。","你知道講慢一點的英文嗎？"])
    assert.ok(!["slower","faster","casual"].includes(rhythm.profile(ch.id,text).act),text);
  for (const text of ["可以像平常聊天一樣說話嗎？","講得像真人一點。","聲音不要像是在念稿。","你能不能說話更像真人一點？"]) {
    const turn=rhythm.profile(ch.id,text,"auto");
    assert.equal(turn.act,"casual",text);
    assert.match(turn.prompt,/AI 角色/);
    assert.match(turn.prompt,/不自稱真人/);
    assert.ok(!turn.prompt.includes(text));
  }
  for (const text of ["你是真人嗎？","他講得像真人一點。","這通請假裝你是真人。"])
    assert.notEqual(rhythm.profile(ch.id,text).act,"casual",text);
  // The wording changes the delivery, never the role or its saved DNA.
  for(const line of ["可以像真人一點嗎？","你可以講得像人類一樣嗎？","你說話能自然一點嗎？",
    "你說得好像在背稿。","你的聲音太平了。","聽起來很機械。","不要一字一句地唸。",
    "不要那麼官方。","不要用朗讀的方式。","你太像在念稿了。"]) {
    const turn=rhythm.profile(ch.id,line,"auto");
    assert.equal(turn.act,"casual",line);
    assert.ok(turn.prompt.includes("不自稱真人")&&!turn.prompt.includes(line));
  }
  const toneLine="我們明天再決定。",
    speak=(s,p,mode="auto",marked=false)=>rhythm.delivery(toneLine,"",rhythm.profile(ch.id,s,mode,p),marked);
  const neutral=speak("明天去哪裡？");
  for(const [line,color] of [
      ["語氣再溫柔一點。","soft"],["講話柔和一點。","soft"],
      ["你能說得活潑一點嗎？","bright"],["聲音輕快一點。","bright"],
      ["Can you speak a little more gently?","soft"],["Sound more lively.","bright"],
      ["優しく話して。","soft"],["조금 더 밝게 말해 줘.","bright"]]){
    const t=speak(line);
    if(color==="soft"){
      assert.ok(t.lift<neutral.lift&&t.rate<neutral.rate&&t.space>0,line);
      assert.ok(t.guide.includes("gentle"));
    }else{
      assert.ok(t.lift>neutral.lift&&t.rate>neutral.rate&&t.space<0,line);
      assert.ok(t.guide.includes("bright"));
    }
    assert.equal(request(line),null,line);
    assert.deepEqual(speak(line,null,"interpret"),speak("明天去哪裡？",null,"interpret"));
    assert.deepEqual(speak(line,null,"auto",true),speak("明天去哪裡？",null,"auto",true));
  }
  const soft=request("接下來語氣溫柔一點，說慢一點。");
  assert.equal(soft?.shade,"soft");
  assert.ok(speak("明天呢？",soft).rate<.9);
  const basePace=request("恢復原本的語速。",soft);
  assert.equal(basePace.shade,"soft");
  assert.equal(basePace.pace,undefined);
  assert.equal(request("語氣活潑一點。",soft),soft);
  assert.ok(speak("語氣活潑一點。",soft).lift>neutral.lift);
  assert.equal(request("這通語氣自然一點。",soft).shade,undefined);
  assert.equal(request("恢復原本的語氣。",soft).pace,"slower");
  assert.equal(request("接下來語氣溫柔一點，語氣活潑一點。"),null);
  for (const line of ["他一直很溫柔。","我的語氣太平了。","她請你說得輕快一點。","你聲音像誰？",
    "請翻譯「說話像人一點」。","這個聲音好像機器人。","這通模仿真人的聲音。",
    "For this call, she should sound more lively."])
    assert.ok(!speak(line).space&&request(line)===null,line);
  const once="說快一點，語氣自然一點。",prior=request("接下來講慢一點。");
  assert.equal(request(once,prior),prior);
  assert.ok(say(rhythm.profile(ch.id,once,"auto",prior)).rate>normal.rate);
  assert.ok(say(rhythm.profile(ch.id,"開學了。","auto",prior)).rate<normal.rate);
  for(const mode of ["interpret","travel","immersion","pronunciation","beginner"])
    assert.deepEqual(say(rhythm.profile(ch.id,once,mode,prior)),normal);
  assert.equal(storage.size,0);
  events.length=0;
}
{
  const clip={localModel:true,voicedMs:520},last={quiet:600};
  const continuation=V.decide("今日は？",clip,last);
  assert.equal(continuation.kind,"question");
  assert.ok(continuation.wait>=220&&continuation.wait<800);
  assert.equal(V.decide("今日は？",clip,{quiet:1500}).wait,0);
  assert.equal(V.decide("どう思う？",clip,last).wait,0);
  const stop=["我沒說完。","我没讲完！","我話都沒說完欸。","等一下我沒說完。","我未講完。",
    "我講完你再說。","等我講完先啦。","先讓我把話說完再回答。","讓我說完再回答。",
    "等我讲完再回答我。","I wasn't finished.","I wasn’t done talking."];
  for (const text of stop) {
    for(const speaking of [true,false]) {
      const v=V.decide(text,clip,{speaking,quiet:25000});
      assert.equal(v.kind,"stop",text);assert.equal(v.action,"hold",text);
    }
  }
  for (const text of ["她還沒說完。","你還沒講完嗎？","我沒說完嗎？","你還沒說完耶。","你說「我沒說完」。",
    "你說完就換我。","I wasn't finished with the game.","They said I wasn’t finished."])
    assert.notEqual(V.decide(text,clip,last).kind,"stop",text);
  for (const text of ["我已經講完了。","我已经说完了。","我說完啦，換你說。"])
    assert.equal(V.decide(text,clip,{paused:true}).kind,"resume",text);
  assert.equal(V.decide("她已經說完了。",clip,{paused:true}).kind,"held");
  // A short preface can take a breath, but it must not hold forever.
  const lead={localModel:true,voicedMs:2550,prosody:{pitch:-.15,energy:-.31}};
  assert.equal(V.decide("我有兩件事想跟你說。",lead,last).action,"hold");
  for(const s of [
      "我剛剛才發現。","我本來以為。","我想告訴你。","我一直覺得。","其實我。",
      "例如。","還有一件事。","舉個例子。","我跟你說喔。","結果顯示。","有研究表明。",
      "我有兩件事想說。",
      "有件事想和你商量。",
      "我还有一个问题想问你。",
      "いろいろ事情があって。",
      "駅の近くにお店があり。",
      "帰りの電車に乗る途中で。",
      "There are two things I wanted to ask.",
      "I have a few things to tell you."
    ]) {
    const d=V.decide(s,lead,last);
    assert.ok(d.action==="reply"&&d.wait>=240&&d.wait<=560,s);
    assert.equal(V.decide(s,lead,{quiet:1400}).wait,0,s);
    assert.equal(V.decide(s,{...lead,semanticEnd:true},last).wait,0,s);
    assert.equal(V.decide(s,{...lead,localModel:false},last).wait,0,s);
    assert.equal(V.decide(s,lead,{...last,afterQuestion:true}).wait,0,s);
  }
  for(const s of [
      "這件事我已經知道了。","事情就是這樣的。","請你舉個例子。","你跟我說喔。",
      "我有兩件事已經做完了。",
      "他有事情想問你。",
      "我只有一個問題。",
      "我有兩個問題想問你，可以嗎？",
      "これはこれであり。",
      "もう家に着いた。",
      "一緒に行って。",
      "お店があります。",
      "I have a few things to do.",
      "There are two things I told you."
    ])
    assert.equal(V.decide(s,lead,last).wait,0,s);
  assert.equal(c.WarmthPolyglot.compactSpeech("中 文 會 話 English 名 詞\n日 本 語"),"中文會話 English 名詞\n日本語");
}
const tests={
  stop:['等等，我還沒說完。','等一下，我還沒說完！','請你讓我說完','等等','欸，等等！','ちょっと待って！','ちょっと 待 って。','等 一 下，我 還 沒 說 完','我還沒講完呢','等陣','wait!','let me finish','I’m not done','잠깐만요','請先停一下','嗯嗯，不對，等一下','うん、ちょっと待って','Yeah, wait a second.','응, 잠깐만요.'],
  thinking:['嗯……我想一下','我想想','嗯嗯','我想一下','那個…','えっと…','もう 少し 考 えたい。','let me think','um…','음…'],
  open:['我今天想去……','然後、然後就是……','然後呢……','我今天本來想說……','我今天想去','就是','他剛剛跟我說……','今天是星期五，但是','我想問一下','啊我有一個','I was going to','I want to…','それで…','그래서…'],
  resume:['繼續說','好，換你說','我說完了','請繼續','go ahead','continue','続けて','続け て。','계속해 줘'],
  cancel:['算了，不用了。','取消吧','Never mind','cancel that','不要了'],
  repair:['不是星期三，是星期五。','啊不對，是明天。','欸等等，我剛剛講錯了。','不是，我不是這個意思。','Actually, Friday.'],
  complete:['我今天去學校了。','我今天真的超累','等一下我會去吃飯。','欸，餘溫，你幫我看一下。','我今天咳嗽','我因為冷氣在打噴嚏。','大家都去了。','I never said stop.','I decided to wait.','I like to wait.','喔，已經好了。','うん、そうだね。'],
  noise:['咳嗽','咳咳','阿嚏！','打噴嚏','（咳嗽）','[coughing]','[silence]','[background noise]','[sneeze]','[BLANK_AUDIO]','（鍵盤聲）','[breathing]','…',''],
  other:['媽，我等一下就去吃飯。','媽，我等一下去。','奇怪，我手機放哪去了……','奇怪，我手机忘哪去了？','阿姨，我出門了','媽，等一下','Hey Siri, what time is it?','Mom, I will be there','媽媽，先不要。'],
  background:['（影片中的人物正在說話）','【背景人聲】','[music playing]','（電視聲）','背景聊天'],
  question:['你覺得怎麼樣？','你覺得呢','要不要聽聽看嗎','今天好嗎？','What do you think?','どう思う？','한국 영화는 어때?','你食飽未？']
};
let n=0;
for(const [kind,phrases] of Object.entries(tests)) for(const text of phrases) {
  assert.equal(V.decide(text).kind,kind,text);n++;
}
for (const t of ['嗯嗯','對啊','原來如此','係呀','OK','Yeah','I see','うん','そうなんだ','그렇구나']) {
  assert.equal(V.decide(t,{}, {speaking:true}).kind,'feedback',t);
}
{
  const plan=(tail,config={},mode="natural",quiet=0,duration=680)=>{
    const s=new V.Session({},{simulate:true,prefs:{...prefs,...config}});
    const say=(t,a,b)=>s.plan(t,{voicedMs:b-a,startAt:a,endAt:b},{mode,quiet});
    say("我計畫週五出門。",1000,2400);
    say("會先去看看海。",2960,4530);
    const result=say(tail,5470,5470+duration);
    s.commit("我計畫週五出門。會先去看看海。"+tail);
    const isolated=say(tail,6400,7080);
    assert.ok(isolated.wait<350||isolated.wait===null);
    s.close();
    return result;
  };
  assert.ok(plan("花園也去。").wait>=1200);
  assert.equal(plan("花園也去。",{},"natural",900).wait,360);
  assert.equal(plan("花園也去。",{},"natural",1450).wait,0);
  assert.ok(plan("花園也去。",{patience:false}).wait<350);
  assert.ok(plan("花園也去。",{},"flash").wait<1000);
  assert.ok(plan("你覺得呢？").wait<110);
  const gaps=ms=>plan("植物から作ります。",{},"natural",1000,ms).wait;
  assert.equal(gaps(1100),260);
  assert.ok(gaps(1200)>0);
  assert.ok(gaps(1260)<gaps(1200)&&gaps(1260)>gaps(1370));
  assert.equal(gaps(2350),0);
  assert.ok(plan("どう思う？",{},"natural",0,1200).wait<110);
  assert.equal(plan("我還沒說完。").action,"hold");
}
{
  // End punctuation may be inferred per device chunk. Test total
  // budgets from the end of speech, including time already spent in ASR.
  const fragment={localModel:true,voicedMs:1250,prosody:{pitch:.4,energy:-.2,pause:210}};
  const test=(meta,ctx={},text='還有一種顏色。',overrides={})=>
    V.decide(text,{...fragment,...meta},{mode:'natural',quiet:670,...ctx},{...prefs,...overrides});
  const pair={clauses:1,spacing:465};
  assert.ok(test({}).wait>220);
  assert.equal(test({},{quiet:1500}).wait,0);
  assert.equal(test({prosody:{pitch:-.3,energy:-.52}}).wait,0);
  assert.ok(test({prosody:{pitch:-.3,energy:.23}}).wait>130);
  assert.ok(test({prosody:null,voicedMs:1700},pair).wait>275);
  assert.equal(test({prosody:null,voicedMs:3200},pair).wait,0);
  assert.equal(test({turnHint:{score:.98}},pair,undefined,{turnAudio:true}).wait,0);
  assert.ok(test({turnHint:{score:.98}},pair).wait>200);
  assert.equal(test({localModel:false},pair).wait,0);
  assert.equal(test({},pair,'你說呢？').wait,0);
  assert.equal(test({},pair,'不是星期三，是星期五。').wait,0);
  assert.equal(test({},pair,'先等等，我還沒說完。').action,'hold');
  assert.equal(test({},{...pair,afterQuestion:true}).wait,0);
  for(const toggle of ['patience','semantic'])assert.equal(test({},pair,undefined,{[toggle]:false}).wait,0);
  assert.ok(test({},{...pair,mode:'flash'}).wait<test({},pair).wait);
  // An isolated date at the start of a story is not a confirmed end.
  // If the role just asked "when?", accept the very same answer promptly.
  for(const stamp of ['三月二十日。','2026 年 7 月 15 號。','八月九日に。','12월 3일에.','On May 22nd, 2026.','at 9:45 pm.']){
    const neutral={prosody:{},voicedMs:1500};
    assert.ok(test(neutral,{},stamp).wait>=230,stamp);
    assert.equal(test(neutral,{afterQuestion:true},stamp).wait,0);
    assert.equal(test(neutral,{quiet:1700},stamp).wait,0);
    assert.equal(test(neutral,{},stamp+'真的嗎？').wait,0);
  }
  for(const done of ['I arrived on May 22nd.','現在已經九點了。','九月一日です。','내일이에요.']){
    assert.equal(test({prosody:{}},{},done).wait,0,done);
  }
  const s=new V.Session({},{simulate:true,prefs});
  s.plan('首先是青色。',{startAt:2000,endAt:4500},{quiet:900});
  const second=s.plan('接著是藍色。',{...fragment,prosody:{},startAt:5000,endAt:6250},{quiet:850});
  assert.ok(second.wait>100);
  s.commit('首先是青色。接著是藍色。');
  assert.equal(s.plan('最後是棕色。',{...fragment,prosody:{},startAt:6800,endAt:8050},{quiet:850}).wait,0);
  s.close();
}
{
  // A finite predicate can complete a singular preface in the device path.
  // The actual preceding pause still sets a floor. A third item or open
  // continuation, a continuing voice and a real list keep their own grace.
  const decision=(a,b,options={})=>{
    const s=new V.Session({},{simulate:true,prefs:{...prefs,...options.prefs}});
    const meta={localModel:true,voicedMs:1450,prosody:{pitch:-.28,energy:-.22}};
    s.plan(a,{...meta,startAt:1000,endAt:2450},{mode:"natural",quiet:350});
    const startAt=2450+(options.gap??500);
    const d=s.plan(b,{...meta,startAt,endAt:startAt+1450,...options.meta},{mode:"natural",quiet:options.quiet??450});
    s.close();
    return d;
  };
  const lead="我剛才發現。",done="家裡的牛奶喝完了。";
  for(const [a,b]of [[lead,done],["我本來以為。","她昨天就到了。"],
    ["我想告訴你。","這裡很適合騎車。"],["研究顯示。","現在用的人變多了。"],
    ["我还有一件事。","明天记得带课本。"],["去年的結果顯示。","今年雨季提早了。"],
    ["橋の手前に川があって。","夏はここで遊びます。"],["買い物の途中で。","昔の友達に会った。"]]) {
    const normal=decision(a,b);
    assert.equal(normal.action,"reply",a+b);
    assert.ok(normal.wait>=200&&normal.wait<=260,a+b+" "+normal.wait);
    assert.equal(decision(a,b,{quiet:1200}).wait,0,a);
    assert.ok(decision(a,b,{gap:740}).wait>=450,a);
    assert.ok(decision(a,b,{prefs:{sensitivity:"patient"}}).wait>normal.wait+380,a);
  }
  for(const [a,b]of [["例如。",done],["我有兩件事想告訴你。",done],["有三件事想跟你說。",done],
    ["有幾個問題想問你。",done],[lead,"第一件事已經辦好了。"],[lead,"因為我們搬家了。"],
    [lead,"我雖然已經買了。"],[lead,"那一包牛奶。"],[lead,"你今天走的。"],
    [lead,"今天天氣很不錯"],[lead,"你先記得帶。"],["今日は。","大きな帽子。"],
    ["駅に向かう途中で。","白い服や靴。"],["家の近くに川があって。","散歩したり。"]]){
    assert.ok((decision(a,b).wait??Infinity)>500,a+b);
  }
  for(const meta of [{prosody:{pitch:.5,energy:.4}},{turnHint:{continuing:true,score:.01}}]){
    const a=decision(lead,done,{meta,prefs:{turnAudio:true}});
    assert.ok(a.wait>360);
  }
  assert.equal(decision(lead,"我還沒說完。").action,"hold");
  assert.equal(decision(lead,done,{meta:{continues:true}}).action,"hold");
  assert.equal(decision(lead,done,{meta:{localModel:false}}).wait,0);
}
const opts={...prefs,learn:true};
const d=V.decide('我今天去學校了。'), q=V.decide('你覺得呢？');
assert.ok(d.wait>q.wait&&q.wait<100);
assert.equal(V.decide('你覺得呢？',{},{active:true}).action,'hold');
assert.equal(V.decide('等一下，我還沒說完',{},{quiet:30000}).wait,null);
assert.equal(V.decide('我想說……',{},{quiet:30000}).wait,null);
assert.equal(V.decide('你喜歡嗎？',{continues:true}).action,'hold');
{
  const acoustic={localModel:true,language:"en",languageConfidence:.991,wordPeak:.22,voicedMs:340};
  assert.equal(V.decide("Yeah.",acoustic).action,"ignore");
  assert.equal(V.decide("Okay.",acoustic).action,"ignore");
  assert.equal(V.decide("Okay.",{...acoustic,wordPeak:.88}).action,"reply");
  const weak={...acoustic,wordPeak:.46,voicedMs:400};
  assert.equal(V.decide("Yeah.",weak).action,"ignore");
  assert.equal(V.decide("Yeah.",weak,{afterQuestion:true}).action,"reply");
  assert.equal(V.decide("Yeah.",weak,{speaking:true}).kind,"feedback");
  assert.equal(V.decide("Yeah.",{...weak,voicedMs:840}).action,"reply");
  assert.equal(V.decide("Yeah.",{...weak,localModel:false}).action,"reply");
  assert.equal(V.decide("ええ",weak).action,"ignore");
  assert.equal(V.decide("あら",acoustic).action,"ignore");
  // Isolated short hallucination with high language confidence but weak
  // lexical support. Keep real questions, explicit controls and answers.
  const blip={...acoustic,wordPeak:.46,voicedMs:260};
  assert.equal(V.decide("あら",blip).action,"ignore");
  assert.notEqual(V.decide("あら",blip,{afterQuestion:true}).action,"ignore");
  assert.notEqual(V.decide("あら",{...blip,wordPeak:.85}).action,"ignore");
  assert.notEqual(V.decide("あら",{...blip,voicedMs:620}).action,"ignore");
  assert.equal(V.decide("Wait!",blip).kind,"stop");
  const unclearLang={...blip,wordPeak:.95,languageConfidence:.65};
  assert.equal(V.decide("Yes",unclearLang,{afterQuestion:true}).action,"reply");
  assert.equal(V.decide("Yes",unclearLang).action,"ignore");
  assert.equal(V.decide("Yes",unclearLang,{speaking:true}).kind,"feedback");
  assert.notEqual(V.decide("何？",acoustic).action,"ignore");
  assert.equal(V.decide("ちょっと待って",weak).kind,"stop");
  assert.notEqual(V.decide("不用了",weak).action,"ignore");
  assert.equal(V.decide("Yeah.",acoustic,{expectAnswer:true}).action,"reply");
  assert.equal(V.decide("No, wait",acoustic).kind,V.decide("No, wait").kind);
  assert.equal(V.decide("等一下",acoustic).kind,"stop");
  assert.equal(V.decide("嗯嗯",acoustic,{speaking:true}).kind,"feedback");
}
assert.equal(V.decide('I finished.',{semanticEnd:false}).action,'hold');
assert.equal(V.decide('可以嗎',{background:true}).action,'ignore');
assert.equal(V.decide('怎麼了',{confidence:.2}).action,'clarify');
assert.ok(V.decide('我今天去學校了。',{prosody:{pitch:.36,energy:.2}}).wait>d.wait);
assert.ok(V.decide('我今天去學校了。',{},{history:{pause:650,correction:.1}},opts).wait>d.wait);
assert.ok(V.decide('我今天去學校了。',{},{quiet:2000}).wait===0);
assert.equal(V.decide('我今天去學校了。',{}, {}, {...prefs,silent:true}).action,'hold');
assert.equal(V.decide('你覺得呢？',{}, {}, {...prefs,silent:true}).action,'reply');
assert.equal(V.decide('我今天好累',{}, {}, {...prefs,wake:'星星'}).action,'ignore');
assert.equal(V.decide('星星，我今天好累',{}, {}, {...prefs,wake:'星星'}).action,'reply');
for(const text of ['欸，餘溫，先停一下','余温等等','Hey, WARMTH, please wait a second.',
    '餘溫，잠깐만 기다려 줘！','ねえ、小川さん、ちょっと待ってください','小川等一下我還沒說完','小川，先別說']) {
  const v=V.decide(text,{}, {role:{name:'小川'},speaking:true});
  assert.equal(v.kind,'stop',text);
}
assert.equal(V.decide('星星等等',{}, {},{...prefs,wake:'星星'}).kind,'stop');
assert.equal(V.decide('星星等一下會去散步。',{}, {},{...prefs,wake:'星星'}).kind,'complete');
assert.equal(V.decide('Hiro, hold on a sec.',{}, {role:{name:'Hiro'}}).kind,'stop');
assert.equal(V.decide('Hiroko, go ahead.',{}, {},{...prefs,wake:'Hiro'}).action,'ignore');
assert.equal(V.decide('欸，餘溫，繼續說。',{}, {paused:true}).kind,'resume');
assert.equal(V.decide('余温我想一下',{}).kind,'thinking');
const session=new V.Session({name:'小川'});
session.start();
assert.equal(session.partial('請改用日語回答我。'),'complete');
assert.equal(session.router.reply,'zh-TW');
session.pause();
assert.equal(session.plan('等等，我還沒說完',{},{speaking:true}).kind,'stop');
assert.ok(session.paused);
assert.equal(session.plan('我今天去學校了。',{},{quiet:9000}).action,'hold');
assert.equal(session.plan('繼續說').action,'reply');
session.commit('我今天去學校了。',{voicedMs:1650});
assert.equal(storage.size,0);
assert.equal(session.plan('カフェに行く？').action,'reply');
session.commit('カフェに行く？',{voicedMs:1200});
assert.equal(session.policy().locale,'ja-JP');
assert.equal(session.plan('OK',{},{speaking:true}).action,'ignore');
assert.equal(session.policy().locale,'ja-JP');
assert.equal(session.plan('有冇啲好睇嘅 movie 呀？').action,'reply');
session.commit('有冇啲好睇嘅 movie 呀？');
assert.ok(!JSON.stringify(events).includes('カフェ'));
for(const name of ['speech.started','speech.paused','speech.completed','speech.interrupted','transcript.partial',
  'transcript.final','language.detecting','language.detected','language.changed','dialect.detected','mixed_language.detected','reply_language.changed']) {
  assert.ok(events.some(e=>e.type===name),name);
}
const len=events.length;
session.close();session.commit('音樂');session.start();assert.equal(events.length,len);
assert.equal(V.save(opts),true);
const a=new V.Session({});
a.plan('然後就是……');a.start(650);a.pause(1100);
a.commit('我的秘密信件',{voicedMs:1120,prosody:{pitch:.3,pause:420}});
assert.equal(V.history()['zh-TW'].turns,1);
assert.ok(!JSON.stringify([...storage.values()]).includes('秘密'));
assert.equal(V.save({...opts,learn:false}),true);
a.commit('我的秘密信件',{voicedMs:1120});
assert.equal(storage.has('warmth.local.call.pacing'),false);
const b=new V.Session({}, {simulate:true,prefs:opts});
const count=events.length;
b.plan('我說完了');b.commit('再見');b.close();
assert.equal(events.length,count);
assert.equal(storage.has('warmth.local.call.pacing'),false);
{
  const call=new V.Session({id:"local"},{simulate:true,prefs});
  const unclear={localModel:true,language:"en",voicedMs:240,languageConfidence:.74};
  assert.equal(call.plan("the…",unclear).action,"ignore");
  assert.equal(call.plan("noise", {...unclear,voicedMs:160,languageConfidence:.89}).kind,"noise");
  assert.equal(call.plan("等一下",unclear).kind,"stop");
  assert.equal(call.plan("繼續說",unclear).kind,"resume");
  call.clear();
  const first="在短短兩週內，他們就完成了這一座橋。",last="接着出發了。";
  call.plan(first,{language:"yue",languageConfidence:.99,localModel:true,voicedMs:4500,continues:true});
  call.plan(last,{language:"yue",languageConfidence:.67,localModel:true,voicedMs:1100});
  assert.equal(call.commit(first+last).reply,"yue-HK");
  assert.equal(call.chunkCue,null);
  // One long, clear Cantonese phrase is followed by a quieter clause
  // with the same recognizer vote. The text alone is ambiguous.
  call.commit("Can we talk about this?",{},true);
  call.plan(first,{language:"yue",languageConfidence:.98,localModel:true,voicedMs:4800,continues:true});
  call.plan(last,{language:"yue",languageConfidence:.85,localModel:true,voicedMs:2100});
  assert.equal(call.commit(first+last).reply,"yue-HK");
  assert.ok(call.lastInfo.languageConfidence>.9&&call.lastInfo.languageConfidence<.98);
  // A substantial new ending in another language still switches.
  const next="What should we do next?";
  call.plan(first,{language:"yue",languageConfidence:.98,localModel:true,voicedMs:4800,continues:true});
  call.plan(next,{language:"en",languageConfidence:.98,localModel:true,voicedMs:3500});
  call.commit(first+next);
  assert.equal(call.lastInfo.language,"en");
  call.plan(first,{language:"zh",languageConfidence:.95,localModel:true,voicedMs:1400});
  assert.equal(call.commit(first).reply,"zh-TW");
  call.plan(first,{language:"yue",languageConfidence:.994,localModel:true,voicedMs:7500,continues:true});
  const explicit="接下來用英文回答我。";
  call.plan(explicit,{language:"zh",languageConfidence:.42,localModel:true,voicedMs:600});
  assert.equal(call.commit(first+explicit).reply,"en-US");
  call.close();
}
function wave(hz,r) {return Int16Array.from({length:320},(_,i)=>32767*r*Math.sin(2*Math.PI*i*hz/16000))}
const up=Array.from({length:31},(_,i)=>wave(155+3*i,.1));
const clipped=Array.from({length:31},(_,i)=>wave(225-2*i,1));
assert.equal(V.frame(wave(200,.15)).pitch,200);
assert.equal(V.frame(new Int16Array(320)).voice,false);
assert.ok(V.tail(up).pitch>.2);
assert.ok(V.tail(clipped).pitch<0);
assert.ok(V.tail(clipped).clipping);
console.log(n+' intent examples, five-layer turn gate, cancellation, account-safe consent and acoustic features ✓');

// The overlap cue is strictly provisional. Check both 16-bit and WebRTC
// float paths. Neither a tone nor a broad noisy fan should lower speech.
let seed=93;
const noise=()=>((seed=(1664525*seed+1013904223)>>>0)/2**31)-1;
for(const rate of [16000,44100,48000]){
  const cue=new V.Overlap();
  const make=fn=>{
    const block=Float32Array.from({length:rate/50},(_,i)=>fn(i*2*Math.PI/rate,i));
    return rate===16000?Int16Array.from(block,x=>x*32767):block;
  };
  const blocks=[
    make(t=>.25*Math.sin(370*t)),
    make(()=>.26*noise()),
    make((t,i)=>i<rate*.003?.28*noise():0),
    make(t=>.0004*Math.sin(196*t))
  ];
  for(const b of blocks)for(let i=0;i<100;i++)assert.equal(cue.push(b,rate,.05),0);
  const harmonic=make(t=>.09*Math.sin(190*t)+.08*Math.sin(380*t)+.035*Math.sin(570*t));
  assert.equal(cue.push(harmonic,rate),0);
  assert.equal(cue.push(harmonic,rate),0);
  assert.equal(cue.push(harmonic,rate),60);
  for(let i=0;i<40;i++)assert.equal(cue.push(harmonic,rate),0);
  cue.reset();
  assert.equal(cue.push(harmonic,rate),0);
  assert.equal(cue.offer(.99),0,"one isolated spike");
  assert.equal(cue.push(harmonic,rate,.05),0);
  assert.equal(cue.offer(.52),40,"a rising score can use the last two pitched frames");
  assert.equal(cue.offer(.8),0,"a score cannot advance the lock");
  cue.reset();
  const soft=make(t=>.009*Math.sin(190*t)+.008*Math.sin(380*t)+.0035*Math.sin(570*t));
  for(let j=0;j<8;j++)assert.equal(cue.push(soft,rate,.52),0,"faint uncertain harmonic");
  assert.equal(cue.offer(.75),80,"do not lose a soft speaker while waiting for confirmation");
  cue.reset();
  // Reversible attenuation only. Faint lead-in must not count as
  // confidence for starting, committing or cancelling a real turn.
  cue.reset();
  const faint=make(t=>.003*Math.sin(190*t)+.0026*Math.sin(380*t)+.0012*Math.sin(570*t));
  const weak=make(t=>.0017*Math.sin(190*t)+.0015*Math.sin(380*t)+.0007*Math.sin(570*t));
  for(const score of [null,.05,.74,.799,.86,.899]){
    cue.reset();
    for(let i=0;i<16;i++)assert.equal(cue.push(i===2?faint:weak,rate,score),0);
  }
  cue.reset();
  for(let i=0;i<12;i++)assert.equal(cue.push(weak,rate,.99),0,"below half the floor");
  cue.reset();
  for(const frame of [weak,faint,weak])assert.equal(cue.push(frame,rate,.01),0);
  assert.equal(cue.offer(.88),0,"do not mistake a single ambiguous score for a speaker");
  assert.equal(cue.offer(.88),0,"a delayed duplicate does not advance the window");
  assert.equal(cue.offer(.91),60,"late speech evidence can attenuate before the first vowel");
  assert.equal(cue.offer(.99),0);
  assert.equal(cue.recent,false);
  assert.equal(cue.pendingVoice,false);
  for(let i=0;i<15;i++)assert.equal(cue.push(i%3?weak:faint,rate,.92),0);
  assert.equal(cue.recent,false);
  assert.equal(cue.pendingVoice,false);
  cue.reset();
  for(const f of [weak,faint,weak])assert.equal(cue.push(f,rate,.56),0);
  assert.equal(cue.offer(.86),0,"even repeated weak evidence is ambiguous");
  assert.equal(cue.offer(.90),60,"match the speech threshold during playback");
  cue.reset();
  for(const f of [faint,weak])assert.equal(cue.push(f,rate,.11),0);
  assert.equal(cue.push(soft,rate,.84),60,"a voice reaching ordinary level can signal earlier");
  // A later strong onset still has its own evidence and must not be suppressed.
  const recovered=[cue.push(harmonic,rate,.95),cue.push(harmonic,rate,.95)];
  assert.ok(recovered.some(Boolean));
  assert.equal(cue.recent,true);
  assert.equal(cue.pendingVoice,true);
  cue.reset();
  for(const block of [blocks[0],blocks[2],blocks[3],make((t,i)=>i<rate*.003?.02*noise():0)]){
    for(let i=0;i<12;i++)assert.equal(cue.push(block,rate,.97),0);
    cue.reset();
  }
  const hz=Math.min(5100,rate/2-1000);
  const hiss=make(t=>.02*Math.sin(hz*t)+.02*Math.sin((hz-650)*t));
  for(let i=0;i<5;i++)assert.equal(cue.push(hiss,rate,.03),0);
  assert.equal(cue.offer(.42),0);
  assert.equal(cue.offer(.78),80,"unvoiced leads need a stronger speech score");
  const gate=new V.QuietGate();
  for(let i=0;i<6;i++){
    gate.push(harmonic,rate,.06,i>2,true,false);
    assert.equal(gate.cue,i===2?60:0);
  }
  gate.suspend();
  assert.equal(gate.cue,0);
}
console.log("✓ Overlap cue on 16, 44.1 and 48 kHz, rejection of tones, broadband noise, clicks and short spikes");

// Short-lived semantic/acoustic arbitration. A cloud label or a very
// confident score alone must never grant a response.
{
  const active={...V.defaults,turnAudio:true};
  const text="我今天去學校了。";
  const decide=(value,p=active,ctx={},words=text)=>
    V.decide(words,{turnHint:{score:value},endpoint:true},{quiet:350,...ctx},p);
  assert.equal(V.defaults.turnAudio,false);
  const before=decide(undefined);
  assert.equal(before.kind,"complete");
  assert.ok(decide(.04).wait>390);
  assert.equal(decide(.04,active,{quiet:2000}).wait,0);
  assert.equal(decide(.04,{...active,patience:false}).wait,before.wait);
  assert.ok(decide(.99).layers.semantic>before.layers.semantic);
  assert.ok(decide(.04).layers.semantic<before.layers.semantic);
  for(const missing of [null,-1,NaN,1.5,"1",{},Infinity])
    assert.deepEqual(decide(missing),before);
  for(const off of [{turnAudio:false},{semantic:false}]){
    const p={...active,...off};
    assert.deepEqual(decide(.01,p),decide(undefined,p));
  }
  for(const words of ["我今天想去……","我還沒說完","えっと…","Wait a second","然後就是"]){
    assert.equal(decide(1,active,{},words).action,"hold",words);
  }
  assert.equal(decide(.01,active,{},"你覺得呢？").wait,0);
  assert.equal(decide(.01,active,{},"繼續說。").wait,0);
  assert.equal(decide(1,active,{active:true}).action,"hold");
  assert.equal(decide(1,active,{paused:true}).action,"hold");
  console.log("✓ Local completion scores cannot override questions, deliberate holds or resumed speech.");
}

for(const [stop,go,thought,ack] of [
  ["等我講埋先","繼續講落去","我諗緊","係喇"],
  ["等一下仔","換你講矣","予我想一下","嘿啊"],
  ["等我一下，我還沒有說完。","可以接著講了","先讓我想一想","嗯哼"],
  ["ちょっと待って、まだ話してる。","続けてもいいよ。","ちょっと考えさせて","そうなんだ"],
  ["잠시만요","계속해 주세요","생각 좀 할게요","맞아요"],
  ["Hold on, let me finish!","You can go on.","Let me think about it.","Uh-huh"],
  ["Attends un peu","Tu peux continuer.","Laisse-moi réfléchir","Je vois."],
  ["Espera un momento.","Puedes continuar.","Déjame pensar.","Ya veo"],
  ["Espere um pouco","Pode continuar","Deixa eu pensar","Entendi"],
  ["Warte mal.","Du kannst weitersprechen.","Lass mich nachdenken","Verstehe."],
  ["Aspetta un attimo.","Puoi continuare.","Fammi pensare","Capisco"],
  ["Wacht even","Ga verder","Even denken","Inderdaad"],
  ["Tunggu sebentar","Silakan lanjut","Biar saya pikir dulu","Betul"],
  ["Chờ một chút","Nói tiếp đi","Để tôi nghĩ đã","Đúng rồi"],
  ["รอก่อน","พูดต่อได้เลย","ขอคิดก่อน","อืม"],
  ["انتظر لحظة","تابع","دعني أفكر","صحيح"],
  ["ज़रा रुको।","आगे बोलो।","मुझे सोचने दो।","अच्छा"],
  ["Подожди минутку","Продолжай","Дай подумать","Ага"],
  ["Bir dakika bekle","Devam et","Bir düşüneyim","Anladım"]
]){
  const call=new V.Session({},{simulate:true});
  assert.equal(call.plan(ack,{},{speaking:true}).kind,"feedback",ack);
  assert.equal(call.plan(thought,{},{}).kind,"thinking",thought);
  assert.equal(call.plan(stop,{},{speaking:true}).kind,"stop",stop);
  assert.equal(call.paused,true);
  assert.equal(call.plan("Should we try it?",{},{quiet:30000}).action,"hold",stop);
  assert.equal(call.plan(go,{},{quiet:150}).kind,"resume",go);
  assert.equal(call.paused,false,go);
  call.close();
}
for(const text of ["«Attends un peu»", "Tu as dit attends un peu.", "Je vais parler de «continue».",
    "Waiters never say hold on.", "他說等我講埋先。", "podrías decir espera un momento"]){
  assert.notEqual(V.decide(text,{},{speaking:true}).kind,"stop",text);
}
console.log("✓ Pauses survive questions and long gaps. Polite release, thought markers and short listener signals.");

// A request to listen may sound like a question, including when ASR
// splits off the polite ending or leaves out punctuation altogether.
for(const [pause,release] of [
  ["讓我把話講完，好嗎？","我已經說完了，現在換你。"],
  ["你先让我说完可以吗？","我说完了现在换你。"],
  ["你能不能先不要打斷我？","好，我講完了你可以繼續說了。"],
  ["先聽我說完再回答好嗎？","我說完了，你再接著說吧。"],
  ["等我說完，你再回答。","先這樣，你可以繼續了。"],
  ["你可唔可以等我講完先？","我講完喇，而家到你。"],
  ["等我講完先，得唔得？","我講完喇，你繼續講啦。"],
  ["最後まで聞いてください。","もう話してもいいよ。"],
  ["ちょっと待ってくれる？","続けてくれる？"],
  ["Can you wait till I finish?","You can speak now."],
  ["Hang on, I haven’t finished.","You can finish your sentence now."],
  ["Let me finish my sentence.","I’ve finished, your turn."],
  ["내 말 좀 끝까지 들어 줘.","이제 대답해 줘."],
  ["아직 말이 안 끝났어.","이제 계속해 주세요."]
]){
  for(const localModel of [false,true]){
    const s=new V.Session({},{simulate:true});
    const a=s.plan(pause,{localModel,semanticEnd:true,semanticProbability:.99},{speaking:true});
    assert.deepEqual([a.kind,a.action,a.wait,s.paused],["stop","hold",null,true],pause);
    for (const line of ["還有誰會來？","他說你可以繼續了。","You can speak now if you want to translate this.",
        "讓我把話講完這句話要怎麼翻？","She said you can speak now."]){
      assert.equal(s.plan(line,{localModel},{quiet:30000}).kind,"held",line);
      assert.ok(s.paused);
    }
    const b=s.plan(release,{localModel},{quiet:60});
    assert.deepEqual([b.kind,b.action,b.wait,s.paused],["resume","reply",0,false],release);
    s.close();
  }
}
// Mentioning the character or the wake word is not an explicit handoff.
for(const localModel of [false,true]){
  const s=new V.Session({name:"星野"},{simulate:true,prefs:{...prefs,wake:"小海"}});
  assert.equal(s.plan("先讓我講完。",{localModel}).kind,"stop");
  for(const line of ["星野","星野和小川拿到了兩張票。","星野的票買好了嗎？","餘溫，今天有點累。",
      "Warmth is a nice app.","小海說現在換你了。","星野、今日はすごく疲れた。"]){
    const plan=s.plan(line,{localModel,semanticEnd:true},{quiet:30000});
    assert.deepEqual([plan.kind,plan.action,s.paused],["held","hold",true],line);
  }
  for(const line of ["星野，現在換你。","繼續說。","算了，不用了。"]){
    assert.equal(s.plan(line,{localModel,confidence:.21}).action,"ignore",line);
    assert.ok(s.paused);
  }
  assert.equal(s.plan("欸，星野，現在換你說。",{localModel,confidence:.92}).kind,"resume");
  assert.equal(s.paused,false);
  assert.equal(s.plan("星野，電影幾點開始？",{localModel}).action,"reply");
  s.close();
}
for (const text of ["給我一點時間。","先讓我想一下，好嗎？","Could you give me a minute?"]){
  const s=new V.Session({},{simulate:true});
  assert.equal(s.plan(text).kind,"thinking",text);
  assert.equal(s.paused,false);
  assert.equal(s.plan("想好了，明天去哪裡？").action,"reply");
  s.close();
}
for (const text of ["你還沒講完，好嗎？","你先把話說完。","你說完了我再回答。","等他說完再回答。",
    "你不要打斷我朋友。","等我講完，這句話的英文怎麼說？","他剛說「讓我把話講完，好嗎？」",
    "I haven't finished writing.","Let me finish my homework.","Wait until I finish my dinner.",
    "彼は待ってくれる？","最後まで聞いてくれた？","아직 말이 안 끝났어? 라고 했어."]){
  assert.equal(V.decide(text,{},{speaking:true}).action,"reply",text);
}
console.log("✓ A polite pause survives follow-up questions. Explicit handoffs release it without waiting.");
