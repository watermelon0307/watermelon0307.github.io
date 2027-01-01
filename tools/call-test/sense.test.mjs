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
// Only explicit instructions last beyond one committed utterance.
{
  runInNewContext(readFileSync(new URL('../../yw-call-turn.js',import.meta.url),'utf8'),c);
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
  for(const mode of ["interpret","travel","immersion","polite","pronunciation","beginner"])
    assert.equal(c.YWTurn.voiceRequest("接下來慢一點。",null,mode),null);
  assert.equal(storage.size,0);
  assert.ok(!JSON.stringify(events).includes("接下來"));
  events.length=0;
}
{
  const clip={localModel:true,voicedMs:520},last={quiet:600};
  const continuation=V.decide("今日は？",clip,last);
  assert.equal(continuation.kind,"question");
  assert.ok(continuation.wait>=220&&continuation.wait<800);
  assert.equal(V.decide("今日は？",clip,{quiet:1500}).wait,0);
  assert.equal(V.decide("どう思う？",clip,last).wait,0);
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
