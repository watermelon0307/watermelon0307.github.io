// Intentionally difficult transcripts for the shared floor policy.
// These are regression examples, not measured microphone accuracy.
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
const c={navigator:{},document:new EventTarget()};
c.window=c;
for(const m of ["call-language","call-rhythm","call-sense"])
  runInNewContext(readFileSync(new URL("../../os/"+m+".js",import.meta.url),"utf8"),c);
const voice=c.WarmthVoiceSense;
const sets={
  "stop": [
    "等我一下下。",
    "給我幾秒鐘",
    "欸，等一下啦，我話還沒說完喔。",
    "先不要回我。",
    "我還有話要說。",
    "我还没讲完了。",
    "我還沒說完咧",
    "請先聽我講完。",
    "先別急著回答我",
    "等我講埋先啦",
    "啊等一下，我仲未講完呀！",
    "先停一停",
    "先讓我講完。",
    "等我一下，我想一下。",
    "你可以先等一下嗎？",
    "等會兒，我還沒講完",
    "等我說完再回答。",
    "等等，別打斷我。",
    "No, wait.",
    "Hold on a moment.",
    "Just a sec, please.",
    "Wait, I'm still talking.",
    "Please don't interrupt me.",
    "Let me finish first.",
    "One moment please",
    "Wait a bit.",
    "等我諗一諗先。",
    "ちょっと待ってね。",
    "えっとちょっと待って。",
    "えっとじょっと待 って。",
    "えっと、ちょっと待って。",
    "まだ話の途中だよ。",
    "ちょっと待って、まだ話し終わってないよ。",
    "아직 말 안 끝났어.",
    "잠깐만 기다려 줘."
  ],
  "resume": [
    "可以了，你繼續。",
    "好了，請接著說",
    "我講完了，換你。",
    "我讲完了换你。",
    "我說完了你接著說吧",
    "我講完了請繼續。",
    "好了换你说吧",
    "就这样换你讲",
    "じゃあ続けてください",
    "もういいよ続けて。",
    "就這樣，換你說。",
    "可以講了。",
    "你繼續講吧。",
    "Go ahead now.",
    "I'm done, go ahead.",
    "Okay, please continue.",
    "好啦，你講啦。",
    "もういいよ、続けて。",
    "응, 계속해 줘."
  ],
  "thinking": [
    "我先想一想。",
    "もうちょっと時間 が必要です。",
    "我想一下喔",
    "那個，我想一下喔。",
    "先讓我想想看。",
    "我想想看",
    "讓我想一下下",
    "我要想一下",
    "呃，那個……",
    "等我諗下",
    "Give me a moment to think.",
    "Let me think for a second.",
    "ちょっと考えさせて。",
    "음, 잠시 생각할게."
  ],
  "open": [
    "我是想說的是",
    "我剛剛想問的是",
    "所以我的意思是",
    "就是那個",
    "我主要是想",
    "然後我就",
    "我原本以為",
    "呃，我是說……",
    "我還要講的就是",
    "啊不對，應該是",
    "欸我跟你說",
    "那天我就想",
    "我想要的是",
    "突然想到一件事，就是",
    "我想去那個",
    "要不然我們",
    "我是在想要不要",
    "我話都未",
    "我本來諗住",
    "我想問吓",
    "我頭先想講",
    "我今天想去。",
    "我今天想去？",
    "我的意思是？",
    "I was about to.",
    "I was wondering if.",
    "What I was trying to say is",
    "I was thinking about",
    "I mean, maybe we could",
    "I wanted to ask you",
    "えーと、つまり",
    "あの、それは",
    "私が言いたいのは",
    "제가 하고 싶은 말은",
    "The reason is",
    "So what I meant was",
    "It depends on"
  ],
  "feedback": [
    "嗯哼",
    "嗯對",
    "對對對",
    "喔喔，對耶。",
    "對啦",
    "原來是這樣",
    "原來是這樣啊",
    "好喔",
    "是喔",
    "喔，這樣啊",
    "なるほどね",
    "うんうん",
    "へえ、そうなんだ",
    "Yeah, right.",
    "Mm-hmm.",
    "Got it.",
    "I get it.",
    "맞아요",
    "係囉",
    "啊，知道了。"
  ],
  "repair": [
    "啊，不對，是星期五才對。",
    "我剛說反了。",
    "等一下，我是說明天。",
    "不對，不是紅色，是藍色。",
    "欸，等等，我剛剛講錯了。",
    "等等，我是指前面那個",
    "I meant tomorrow, sorry.",
    "No, I meant Friday."
  ],
  "question": [
    "你覺得呢？",
    "是嗎？",
    "對嗎？",
    "好嗎？",
    "那然後呢？",
    "餘溫，真的嗎？",
    "嗯？",
    "Yeah?",
    "Right?",
    "Really?",
    "真的還是假的？",
    "你今天有沒有空",
    "為什麼",
    "我該怎麼做才好",
    "欸欸你覺得這個怎麼用",
    "它要怎麼開",
    "他說「等一下」是什麼意思？",
    "請問一下，我是不是按錯了？",
    "他說過「等等」，為什麼？",
    "えっと今日は何を話そうか？",
    "係唔係真㗎？",
    "有冇啲搞笑嘅電影呀？",
    "你可唔可以再講一次",
    "Why",
    "Do you have a moment",
    "오늘 날씨는 어때?"
  ],
  "complete": [
    "我說等一下就來。",
    "我剛剛叫他等一下。",
    "今天真的好累喔",
    "這個好好吃",
    "我想說明天一起去",
    "我需要你給我一點時間的建議。",
    "我等一下要去吃飯啊。",
    "等一下我會找你",
    "我很喜歡這個",
    "今天星期二",
    "我路上要去買便當",
    "我知道怎麼去",
    "等一下再打電話給我。",
    "我沒說要你等一下。",
    "我不是說那個。",
    "今天先到這裡",
    "He said wait.",
    "I'm not done with school.",
    "I thought about it.",
    "I want to keep going.",
    "We can wait a second.",
    "I don't know how to do that.",
    "I love the sound of rain.",
    "そうだね、でも今日は疲れた。",
    "うん，今日は晴れだよ。",
    "我而家要去 convenience store。"
  ]
};
let checked=0;
for(const [expected,examples] of Object.entries(sets)){
  for(const text of examples) {
    const speaking=!["open","thinking","complete"].includes(expected);
    const result=voice.decide(text,{},{speaking,quiet:900});
    assert.equal(result.kind,expected,text);
    if(["stop","open","thinking"].includes(expected)){
      assert.equal(result.action,"hold",text);
      assert.equal(result.wait,null,text);
    }
    if(expected==="feedback")assert.equal(result.action,"ignore",text);
    if(expected==="question")assert.equal(result.wait,0,text);
    checked++;
  }
}
for(const t of ["你可以等一下再說嗎？","我想要的是哪一種？","他叫我先聽他講完。",
                "媽媽，你先聽我講完。","我沒有叫你停一下","How do you say ‘let me finish’?",
                "We can hold on a moment.","She said, please wait.","彼は待ってねと言った。","我就喜歡那個。"]){
  const result=voice.decide(t,{},{speaking:true});
  assert.notEqual(result.action,"hold",t);
}
for(const t of ["嗯？","是嗎？","對不對","Right?","餘溫，對嗎？","そうなの？"]){
  assert.equal(voice.decide(t,{},{speaking:true}).kind,"question",t);
}
for(const s of ["我講完了換你上台演講。","我说完了换你去公园。","他剛剛說換你。","我說完了就回家","你講完了嗎？","「我說完了換你」是什麼意思？","他說好啦你繼續吧","『続けて』と言った。"]){
  assert.equal(voice.decide(s,{},{paused:true}).kind,"held",s);
}
assert.equal(voice.decide("我今天想去？",{semanticEnd:true}).kind,"question");
assert.equal(voice.decide("然後呢？").kind,"question");
assert.equal(voice.decide("那然后呢。").kind,"question");
assert.equal(voice.decide("那然後呢……").kind,"open");
assert.equal(voice.decide("那然後呢。",{},{fragment:true}).kind,"open");
assert.equal(voice.decide("那然後呢。",{semanticEnd:false}).kind,"open");
assert.equal(voice.decide("我走過去，然後呢。").kind,"open");
assert.equal(voice.decide("我今天想去？",{},{paused:true,speaking:true}).kind,"held");
for(const s of ["不是明天。","如果天氣好。","今日 じゃ なく て。","Not tomorrow.","If it rains."]){
  const brief=voice.decide(s,{},{quiet:385});
  assert.equal(brief.action,"reply",s);
  assert.ok(brief.wait>=400,s+" got "+brief.wait);
  assert.equal(voice.decide(s,{},{quiet:1850}).wait,0);
  assert.equal(voice.decide(s,{semanticEnd:true},{quiet:470}).wait,0);
}
for(const s of ["不是今天嗎？","不是星期三，是星期六。","如果下雨就走吧。","If it rains then we can stay."]){
  assert.equal(voice.decide(s,{},{quiet:485}).wait,0,s);
}
assert.equal(voice.decide("等一下啦",{media:true},{speaking:true}).action,"ignore");
assert.equal(voice.decide("對啦",{},{afterQuestion:true}).action,"reply");
assert.equal(voice.decide("先聽我講完。",{confidence:.12},{speaking:true}).kind,"stop");
// Retain an explicit pause across an ordinary sentence. The handoff
// must work on its own, after ASR drops punctuation and after a question.
for(const [hold,rest,release] of [
  ["我都還沒說完耶","我還有兩個想法。","好了，你可以繼續說了。"],
  ["我话还没讲完","你先听我说。","我说完啦换你说"],
  ["等下啦我話還沒講完","我先想想。","你接著講吧"],
  ["你先等等喔","我還有一點想補充。","現在可以講了"],
  ["俾我講埋先","仲有少少。","好了，你講埋啦。"],
  ["Can you let me finish?","There's one more thing.","You can keep going."],
  ["Hang on a sec.","The other idea would take longer.","Go ahead please."],
  ["Wait I'm not finished yet","I almost forgot to mention this.","Your turn now!"],
  ["最後まで聞いて。","行きたい場所があるんだ。","続きを聞かせて。"],
  ["待ってまだ話してる","それとね。","いいよ、続けて。"],
  ["잠시만 기다려 주세요.","하나만 더 있어요.","이제 말해도 돼."],
]){
  const session=new voice.Session({},{simulate:true});
  assert.equal(session.plan(hold,{}, {speaking:true}).kind,"stop",hold);
  assert.equal(session.plan(rest,{}, {quiet:5000}).action,"hold",rest);
  assert.equal(session.plan(release).kind,"resume",release);
  assert.equal(session.plan("你覺得怎麼樣？").action,"reply",release);
  session.close();
}
for(const t of [
  "不停頓會不會比較自然？","先不要說答案，先給我提示。","我等一下要出門。",
  "先聽我說完的英文是什麼？","他剛剛叫我等一下。","我沒說要你等一下。",
  "不要講那麼快。","講慢一點好不好？","我講好了要先回家。","我想換你先選。",
  "她問我，現在可以講了嗎？","I need a second opinion.","Can you wait for the bus?",
  "How do I say this in Japanese?","Let me finish my homework first.","まだ話してる人は誰？",
]){
  assert.equal(voice.decide(t,{},{speaking:true}).action,"reply",t);
}
for(const t of [
  "嗯讓我想想喔","等我想一下下","我還在想","我的意思是說","怎麼講呢",
  "I was going to say","How should I put it","Actually I meant","Let me think about it",
  "ええとね","なんていうか","뭐라고 해야 하지"
])assert.equal(voice.decide(t).action,"hold",t);
for(const t of ["欸你剛剛打斷我了","你又搶話了","Not yet, please"]){
  const session=new voice.Session({},{simulate:true});
  assert.equal(session.plan(t,{}, {speaking:true}).action,"hold",t);
  // Give the floor back without requiring an explicit resume.
  assert.equal(session.plan("我們先去海邊怎麼樣？").action,"reply",t);
  session.close();
}

for(const t of ["好了","可以了","いいよ","I'm ready now","What were you saying?"]){
  assert.notEqual(voice.decide(t).kind,"resume",t);
  assert.equal(voice.decide(t,{},{paused:true}).kind,"resume",t);
}
const local={localModel:true,language:"zh",languageConfidence:.95};
for(const t of ["好啦換你說了。","好喇換你講了","好辣换你讲了"])
  assert.equal(voice.decide(t,local,{paused:true}).kind,"resume",t);
for(const t of ["好像換你說了","好不換你說了","好辣，我還沒說完","他說好啦換你講了","我只是說「好啦，換你講了」。"])
  assert.notEqual(voice.decide(t,local,{paused:true}).kind,"resume",t);
for(const t of ["那我想一下下","欸，那個，我想想看","你等我想一下下","嗯我想想看","你聽我想一下下","你懂我想一下下"])
  assert.equal(voice.decide(t,local).action,"hold",t);
for(const t of ["你要我想一下下嗎？","你說我想一下下","你讓我想想看嗎？","你想一下下。"])
  assert.equal(voice.decide(t,local).action,"reply",t);

// CTC alternatives are evidence for waiting only. The perceived text
// remains available, unchanged. Keep confirmations and wake words strict.
const stt=readFileSync(new URL("../../yw-stt.js",import.meta.url),"utf8");
const hint=runInNewContext(stt.slice(stt.indexOf("  function pauseHint("),stt.indexOf("  function cleanFinal("))+";pauseHint",c);
const sample=Object.freeze({...local,text:"先不要结话。",choices:Object.freeze(["先不要截话。","先不要接话。"])});
assert.equal(hint(sample),"stop");
assert.equal(hint({...local,text:"你懂我想一下下。",choices:["你等我想一下下。"]}),"thinking");
for(const patch of [
  {text:"先不要结话？"},{text:"先不要结话了。"},{text:"先不要结5。"},{text:"他說先不要結話。"},
  {text:"「先不要结话」"},{text:"先不要接話"},{text:"先不要结话，等一下。"},
  {language:"ja-JP"},{localModel:false},{languageConfidence:.5},{nonverbal:true},
  {choices:[]},{choices:["先不要接他"]},{choices:["先不要接話"]},{choices:["先別接话"]},
  {text:"先不要结话。",choices:["可以回答我了。"]},
  {text:"你接著讀吧",choices:["你接著說吧"]},{text:"你先不要回我信",choices:["你先不要回我了"]}
])assert.equal(hint({...sample,...patch}),undefined,JSON.stringify(patch));
const held={...local,holdHint:hint(sample)};
const kind=(m={},ctx={},prefs={})=>voice.decide(sample.text,{...held,...m},ctx,{...voice.defaults,...prefs}).kind;
assert.equal(kind(),"stop");
for(const args of [
  [{media:true}],[{nonverbal:true}],[{echo:true}],[{continues:true}],[{holdHint:"resume"}],
  [{localModel:false}],[{},{expectAnswer:true}],[{},{paused:true}],[{},{},{semantic:false}],
  [{},{},{wake:"小川"}]
])assert.notEqual(kind(...args),"stop",JSON.stringify(args));
assert.equal(kind({},{engaged:true},{wake:"小川"}),"stop");
console.log("✓ "+checked+" conversational cases plus quoted controls, direct replies, local uncertainty and safe turn exchanges");
