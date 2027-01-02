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

// Keep pauses local to the exact request. A quoted phrase or a transition to
// a different task must neither suspend the call nor release an existing hold.
for(const [pause,resume] of [
  ["等一下下，我還在說話。","我講好了，換你。"],
  ["你先聽我把話說完。","你繼續講下去。"],
  ["你先聽我把這段講完。","沒事了，你繼續。"],
  ["先讓我把這句說完。","没事了你继续。"],
  ["拜託先讓我講完。","你接著剛剛的話題說吧。"],
  ["等我一下，我還要補充。","好了，你現在可以講了。"],
  ["你可以先不要急著接話嗎？","可以了你繼續。"],
  ["可以不要插嘴嗎？","我都說完了。"],
  ["我還在說話呢。","換你接著說。"],
  ["哎先等一下了。","現在輪到你說了。"],
  ["等我一下，我還要補充。","我講完了，該你說了。"]
]){
  const call=new voice.Session({},{simulate:true});
  assert.equal(call.plan(pause,local,{speaking:true}).kind,"stop",pause);
  assert.equal(call.plan("我這邊有點吵。",local).kind,"held",pause);
  assert.equal(call.plan(resume,local).kind,"resume",resume);
  assert.equal(call.plan("明天幾點見？",local).action,"reply");
  call.close();
}
for(const text of ["你可以等一下再說嗎？","你先聽我說，這題怎麼寫？","我還在講電話",
  "我還沒講完就被同事打斷了。","你可以不要講那麼快嗎？","先停一下這個影片。","等一下我們再去吃麵。",
  "先不要回我剛才那封信。","他說先讓我講完。","他說沒事了，你繼續。","我說完了就回家。","換你來講個笑話。",
  "你可以繼續說日文嗎？","我想一下班就去健身。","我在想該怎麼跟他說呢？","這句日文該怎麼講呢？"]){
  assert.equal(voice.decide(text,local).action,"reply",text);
  assert.notEqual(voice.decide(text,local,{paused:true}).kind,"resume",text);
}
for(const text of ["我在想，該怎麼說呢。","那個，我在想。","嗯，怎麼講呢。","我還在想要怎麼說。","我正在想該怎麼講呢。"])
  assert.equal(voice.decide(text,local).kind,"thinking",text);
for(const text of ["我講錯了。","我剛剛說錯了。","我刚讲错了。"]){
  for(const src of [local,{...local,localModel:false}]){
    const plan=voice.decide(text,src,{quiet:400});
    assert.equal(plan.kind,"repair",text);
    assert.ok(plan.wait>=250&&plan.wait<=430,text);
    assert.equal(voice.decide(text,src,{quiet:840}).wait,0,text);
  }
}
for(const text of ["這次不是我的問題。","其實不是今天。","今天趕報告趕到一半。","剛剛說錯了。","可是我不知道。","但是我還不確定。"]){
  assert.ok(voice.decide(text,local,{quiet:450}).wait>=300,text);
  assert.equal(voice.decide(text,local,{quiet:1200}).wait,0,text);
}
for(const text of ["這次不是我的問題，是他弄錯了。","這次不是我的問題嗎？","今天趕完報告了。","剛剛說錯了，是禮拜六。","可是我不知道該怎麼做。","我今天只有做到一半而已。"])
  assert.equal(voice.decide(text,local,{quiet:490}).wait,0,text);
for(const text of ["8，我馬上過去。","八，我现在就回来。"]){
  assert.equal(voice.decide(text,local).kind,"other",text);
  assert.equal(voice.decide(text,local,{afterQuestion:true}).action,"reply",text);
  assert.equal(voice.decide(text,{...local,localModel:false}).action,"reply",text);
}
for(const text of ["8 我等一下去嗎？","8 點我會過去。","8，我馬上過去，你也來嗎？","我要選 8。"])
  assert.equal(voice.decide(text,local).action,"reply",text);
for(const text of ["えっと、カフェラテ。","えっとショッピング。"]){
  const source={...local,language:"ja"};
  assert.equal(voice.decide(text,source).kind,"thinking",text);
  assert.equal(voice.decide(text,source,{afterQuestion:true}).action,"reply",text);
}
assert.equal(voice.decide("えっと、カフェラテ？",local).action,"reply");
for(const text of ["幫我想一下。","我先回家換衣服，你先幫我想想。","你替我想想。","你幫我想想看。","帮我想一下。"]){
  assert.equal(voice.decide(text,local).action,"reply",text);
  assert.equal(voice.decide(text,local,{paused:true}).kind,"held",text);
}
for(const text of ["我想跟你說的是。","我想對你講的是","我想和你说的是。"]){
  assert.equal(voice.decide(text,local).kind,"open",text);
  assert.equal(voice.decide(text+"週五再見。",local).action,"reply",text);
}
assert.equal(voice.decide("我想一下我。",local).kind,"thinking");
assert.equal(voice.decide("我想一下我能做什麼？",local).action,"reply");
for(const text of ["我們先去吃午餐。","我先做報告。","這週末我想去海邊。","今天我打算去書店。"]){
  assert.ok(voice.decide(text,local,{quiet:420}).wait>200,text);
  assert.equal(voice.decide(text,local,{quiet:420,afterQuestion:true}).wait,0,text);
  assert.equal(voice.decide(text,local,{quiet:820}).wait,0,text);
}
for(const text of ["我先去吃飯了。","我們先去吃午餐，再去逛書店。","今天我打算去看電影，你呢？","這週末我想去海邊啊！"]){
  assert.equal(voice.decide(text,local,{quiet:420}).wait,0,text);
}
// Fast device recognition can finish between a lead-in and the next
// onset. ASR very often places a period at that acoustic boundary.
assert.equal(voice.decide("今天除了學日語，",local).action,"hold");
for (const text of ["今天除了画画。","我除了看電影之外。","除了咖啡以外。","今天除了學日語。",
                    "我 們 這 週 除 了 上 課。","她不但會彈琴。","他不仅会画画。","雖然外面在下雨。","這次雖然很忙。"]){
  for(const mode of ["flash","natural","studio"]){
    const ctx={quiet:334,mode};
    const plan=voice.decide(text,{...local,voicedMs:1500},ctx);
    assert.equal(plan.action,"reply",text);
    assert.ok(plan.wait>=300 && plan.wait<=580,text+" got "+plan.wait);
    assert.equal(voice.decide(text,local,{quiet:1200,mode}).wait,0,text);
    assert.equal(voice.decide(text,{...local,semanticEnd:true},{quiet:450,mode}).wait,0,text);
    assert.equal(voice.decide(text,local,{quiet:460,mode},{...voice.defaults,patience:false}).wait,0,text);
  }
  assert.equal(voice.decide(text,local,{paused:true}).kind,"held",text);
}
for(const text of ["今天除了畫畫，還想去看展覽。","今天除了画画还想去看展览。","除了畫畫我也會游泳。",
                   "除了我大家都到了。","除了她沒別人了。","除了日文以外有其他選項嗎？","除了畫畫呢？",
                   "我刪除了照片。","他解除了封鎖。","我排除了這個可能。","我不但會唱而且會跳。",
                   "雖然下雨但是我會去。","雖然很累我還是想試。","雖然我晚到了，可是沒遲到。","他說除了故事還要圖。"]){
  assert.equal(voice.decide(text,local,{quiet:390}).wait,0,text);
}
{
  function follow(start,end,prosody={pitch:-.56,energy:-.4},gap=320) {
    const s=new voice.Session({},{simulate:true});
    const frame=(text,startAt,extra={})=>s.plan(text,{...local,startAt,endAt:startAt+1500,voicedMs:1500,...extra},{quiet:345});
    frame(start,1000);
    return frame(end,2500+gap,{prosody}).wait;
  }
  // A known closing clause should not inherit the full wait for a list.
  for(const [a,b] of [["今天除了畫畫。","還想去看展覽。"],["除了寫作業。","我也想去散步。"],
                      ["他不但會彈琴。","而且還會畫畫。"],["雖然下雨。","但我還是想出門。"]]){
    const w=follow(a,b);
    assert.ok(w>=170&&w<=260,a+b+" got "+w);
    assert.ok(follow(a,b,undefined,625)>w+120,b);
    assert.ok(follow(a,b,{pitch:.55,energy:.35})>w+240,b);
  }
  for(const [a,b] of [["第一件事。","還想去看展覽。"],["除了我。","還有你的朋友。"],
                      ["除了音樂。","但是我想去散步。"],["雖然在下雨。","還想去看展覽。"],
                      ["除了我。","天氣看起來不錯。"]]){
    assert.ok(follow(a,b)>475,a+b);
  }
}
console.log("✓ Pauses, direct handoffs, asides and edits across a break");

{
  const {slowerCheck,recheckHandoff,checkRequest,recheckRequest}=runInNewContext(stt.slice(stt.indexOf("  function slowerCheck("),
    stt.indexOf("  function cleanFinal("))+";({slowerCheck,recheckHandoff,checkRequest,recheckRequest})",c);
  const input=Int16Array.of(-32000,-10000,10000,0,32000,30000,-31000,-300,300,600,0,0);
  const slower=slowerCheck(input);
  assert.ok(slower.length>input.length-1);
  assert.equal(slower[0],input[0]);
  assert.equal(slower[1],-12200);
  assert.equal(slowerCheck(input,.8)[1],-14400);
  assert.equal(input[1],-10000);
  const original=Object.freeze({...local,text:"现在话你说了。"});
  const confirmed=Object.freeze({...local,text:"現在換你說了。"});
  let queries=0;
  const verify=async()=>{queries++;return confirmed};
  for(const other of [{nonverbal:true},{language:"ja"},{localModel:false},{holdHint:"stop"},{languageConfidence:.8},
    {text:"先別換你說"},{text:"現在是不是換你說了？"},{text:"現在話你說了嗎？"},{text:"他說現在話你說了。"},
    {text:"現在不准你說了"},{text:"現在話我說了。"},{text:"我還在說話。"},{text:"現在換你說了。"}])
    assert.notEqual(await recheckHandoff({...original,...other},verify,()=>true),confirmed);
  assert.equal(await recheckHandoff(original,verify,()=>false),original);
  assert.equal(queries,0);
  assert.equal(await recheckHandoff(original,verify,()=>true),confirmed);
  assert.equal(queries,1);
  assert.equal(await recheckHandoff(original,async()=>{throw Error("unavailable")},()=>true),original);
  let live=true;
  assert.equal(await recheckHandoff(original,async()=>{live=false;return confirmed},()=>live),original);
  for(const other of [{nonverbal:true},{languageConfidence:.8},{language:"en"},{localModel:false},{text:"現在換你說了嗎"},
    {text:"等我把話說完"},{text:"現在換你說"},{text:"現在換你說了嗎？"},{text:"我只是在說現在換你說了"}]){
    const after=await recheckHandoff(original,async()=>({...confirmed,...other}),()=>true);
    assert.equal(after,original);
  }
  const uncertain=Object.freeze({...local,text:"how现在换你。"});
  const clearly=Object.freeze({...local,text:"好，現在換你。"});
  assert.equal(await recheckHandoff(uncertain,async()=>clearly,()=>true),clearly);
  for(const [text,exact,scale] of [
    ["好現在話你說。","好，現在換你說。",.9],
    ["好，现在欢你说了。","好現在換你說了。",.98],
    ["how現在換你。","好現在換你。",.98],
    ["現在話你說了。","現在換你說了。",.9]
  ]){
    const unsure=Object.freeze({...local,text});
    const answer=Object.freeze({...local,text:exact});
    let speed=0;
    const second=async(_,rate)=>{speed=rate;return answer};
    assert.equal(await recheckHandoff(unsure,second,()=>true),answer);
    assert.equal(speed,scale);
    for(const t of [text,"好，現在換你說了嗎？","我說好現在換你。","好現在不換你。","好現在換我說。"])
      assert.equal(await recheckHandoff(unsure,async()=>({...answer,text:t}),()=>true),unsure);
  }
  for(const text of ["好現在歡你說了嗎？","好現在話你畫。","好現在不換你。","他說好現在話你說。",
      "how現在換你嗎？","好，現在換你說。"]){
    let retried=false;
    const first={...local,text};
    assert.equal(await recheckHandoff(first,async()=>{retried=true;return clearly},()=>true),first);
    assert.equal(retried,false);
  }
  for(const text of ["好","how現在換你","現在換你","好現在換你嗎","好現在換你說了","好現在不換你。"])
    assert.equal(await recheckHandoff(uncertain,async()=>({...local,text}),()=>true),uncertain);
  let calls=0;
  const heard=async(review)=>{
    calls++;
    const d={...local,text:"逆现让我说完可以吗？",choices:["你现让我说完可以吗？","逆先让我说完可以吗？"]};
    return {...d,holdHint:review(d)};
  };
  const suspect=Object.freeze({...local,text:"逆线让我说完可以吗？"});
  for(const other of [{nonverbal:true},{language:"ja"},{languageConfidence:.89},{holdHint:"thinking"},
    {text:"你先让我说完可以吗？"},{text:"他先让我说完可以吗？"},{text:"你别让我说完可以吗？"},
    {text:"逆线让我说完"},{text:"「逆线让我说完可以吗？」"},{text:"小川跟我說，請讓我講完好嗎？"}]){
    const original={...suspect,...other};
    assert.equal(await recheckRequest(original,heard,()=>true),original);
  }
  assert.equal(await recheckRequest(suspect,heard,()=>false),suspect);
  assert.equal(calls,0);
  const checked=await recheckRequest(suspect,heard,()=>true);
  assert.equal(calls,1);
  assert.equal(checked.text,suspect.text);
  assert.equal(checked.holdHint,"stop");
  assert.equal(voice.decide(checked.text,checked).kind,"stop");
  assert.equal(voice.decide(suspect.text,suspect).kind,"question");
  const inspect=checkRequest(suspect);
  for(const second of [{...suspect,choices:["你线让我说完可以吗？"]},
    {...suspect,text:"你先让我说完好吗？"},{...suspect,text:"你先让我说完可以吗？",languageConfidence:.8},
    {...suspect,text:"你别让我说完可以吗？",choices:["你先让我说完可以吗？"]}]){
    assert.equal(inspect(second),undefined);
  }
  live=true;
  assert.equal(await recheckRequest(suspect,async f=>{live=false;return heard(f)},()=>live),suspect);
  assert.equal(await recheckRequest(suspect,async()=>{throw Error("timeout")},()=>true),suspect);
}
console.log("✓ Check a damaged handoff only on the same live turn with independent local confirmation");

runInNewContext(readFileSync(new URL("../../yw-call-turn.js",import.meta.url),"utf8"),c);
// Shorten only the list part of the grace after a local topic + predicate.
{
  function closing(head,tail,ending={},gap=380){
    const session=new voice.Session({},{simulate:true});
    const piece=(text,startAt,config={})=>session.plan(text,{...local,startAt,endAt:startAt+1300,voicedMs:1300,
      prosody:{pitch:-.45,energy:-.45},...config},{quiet:360});
    piece(head,1000);
    return piece(tail,2300+gap,ending);
  }
  for(const [a,b] of [
    ["明日の予定は？","旅行です。"],["駅についた時。","みんなが待っていた。"],
    ["제가 좋아하는 색은.","보라색이에요."],["昨天吃完飯之後。","我們就去散步了。"],
    ["我最近有點。","不太習慣這個天氣。"]
  ]){
    assert.equal(closing(a,b).wait,200,a+b);
    assert.ok(closing(a,b,{},635).wait>=420,a+b);
    assert.ok(closing(a,b,{prosody:{pitch:.58,energy:.5}}).wait>530,a+b);
  }
  for(const [a,b] of [
    ["明日の予定は？","東京と大阪。"],["こんばんは。","大丈夫です。"],
    ["제가 좋아하는 영화는.","가족과 함께."],["昨天吃完飯之後。","花園的下午茶。"],
    ["我最近有點。","不知道要怎麼。"],["第一件事情。","我們都走回家了。"]
  ])assert.ok(closing(a,b).wait>480,a+b);
}
// Local ASR often inserts a period between a topic and its predicate.
{
  const thought=(text,info={},ctx={},prefs={})=>voice.decide(text,{
    localModel:true,voicedMs:2140,prosody:{pitch:-.4,energy:-.35},...info
  },{quiet:500,...ctx},{...voice.defaults,...prefs});
  const pitch={prosody:{pitch:.5,energy:-.25}};
  for(const [text,info={}] of [
    ['我今天有點。'],['我今天有一点。'],['每次等公車的時候。'],
    ['今朝電話したときは。'],['友達が帰った時。'],['今日のお昼は。'],['내가 고른 색은.'],['제가 좋아하는 영화는.'],
    ["Someone who's learning to ski.",pitch],['People who walk to work.',pitch]
  ]){
    const normal=thought(text,info);
    assert.equal(normal.action,'reply',text);
    assert.ok(normal.wait>=330&&normal.wait<=600,text+' '+normal.wait);
    assert.ok(thought(text,info,{mode:'flash'}).wait<normal.wait,text);
    assert.equal(thought(text,info,{quiet:1700}).wait,0,text);
    for(const ctx of [{afterQuestion:true},{expectAnswer:true}])assert.equal(thought(text,info,ctx).wait,0,text);
    for(const overrides of [{patience:false},{semantic:false}])assert.equal(thought(text,info,{},overrides).wait,0,text);
    for(const more of [{localModel:false},{semanticEnd:true}])assert.equal(thought(text,{...info,...more}).wait,0,text);
    assert.equal(thought(text,{...info,turnHint:{score:.95}},{},{turnAudio:true}).wait,0,text);
    assert.equal(thought(text,info,{paused:true}).action,'hold',text);
  }
  for(const text of ['我今天有點累。','我出門的時候下雨了。','這是我的時間。','那是什麼時候？',
      '明日の予定は？','今日は休みです。','今朝電話したとき彼はいなかった。','明天怎麼樣？',
      '제가 고른 색은 빨간색입니다.','오늘은 어때?','People who travel learn a lot.','Who was at the door?']){
    assert.equal(thought(text).wait,0,text);
  }
  for(const text of ['こんにちは。','こんばん は！','みなさんこんばんは。']){
    for(const voicedMs of [840,1630])assert.equal(thought(text,{voicedMs}).wait,0,text);
  }
  assert.ok(thought('きょうは。',{voicedMs:740}).wait>=330);
  // The previous AI question can invite a multi-part answer. A short
  // Japanese topic still owns the floor while the next syllable starts.
  for(const head of ['今日は？','明日 は。','来週の予定は？']){
    const mic={localModel:true,voicedMs:440,prosody:{pitch:.07,energy:-.55}};
    const ctx={afterQuestion:true,quiet:320};
    for(const mode of ['natural','flash','studio']){
      const t=thought(head,mic,{...ctx,mode});
      assert.equal(t.action,'reply');
      assert.ok(t.wait>=450,head+' '+mode);
      assert.equal(thought(head,mic,{...ctx,mode,quiet:1500}).wait,0);
    }
    for(const opts of [{semantic:false},{patience:false}])assert.equal(thought(head,mic,ctx,opts).wait,0);
    assert.equal(thought(head,{...mic,localModel:false},ctx).wait,0);
    assert.equal(thought(head,{...mic,semanticEnd:true},ctx).wait,0);
    assert.equal(thought(head,{...mic,turnHint:{score:.97}},ctx,{turnAudio:true}).wait,0);
    assert.equal(thought(head,mic,{...ctx,paused:true}).action,'hold');
  }
  for(const line of ['こんにちは？','こんばんは。','今何時？','そうだよ。','明日は休みです。','明天見！']){
    assert.equal(thought(line,{voicedMs:800},{afterQuestion:true,quiet:390}).wait,0,line);
  }
  for(const text of ['来週 の 予定 は？','家族の好きな色は？']){
    const info={voicedMs:1400};
    assert.equal(thought(text,info).wait,450);
    assert.equal(thought(text,info,{quiet:1000}).wait,0);
    for(const ctx of [{afterQuestion:true},{expectAnswer:true},{clauses:1}])assert.equal(thought(text,info,ctx).wait,0);
    for(const more of [{prosody:{pitch:.23,energy:-.4}},{prosody:{pitch:-.36,energy:.1}},{semanticEnd:true}])
      assert.equal(thought(text,{...info,...more}).wait,0);
    for(const disabled of [{prosody:false},{patience:false},{semantic:false}])
      assert.equal(thought(text,info,{},disabled).wait,0);
    assert.equal(thought(text,{...info,turnHint:{score:.91}},{},{turnAudio:true}).wait,0);
  }
  assert.equal(thought('People who like hiking.',pitch,{}, {prosody:false}).wait,0);
  assert.equal(thought('Everyone who likes music.',{},{}).wait,0);
  for(const text of ['On September.', 'On May.', 'バナナや。']){
    assert.ok(thought(text).wait>=810,text);
    assert.equal(thought(text,{},{quiet:1500}).wait,0);
    assert.equal(thought(text,{},{afterQuestion:true}).wait,0);
    assert.equal(thought(text,{},{expectAnswer:true}).wait,0);
    assert.equal(thought(text,{semanticEnd:true}).wait,0);
  }
  for(const text of ['In September.','Monday.','On May 4 we open.','今日は休みや。','隣の部屋。','バナナやリンゴ。','我喜歡山與海。','咖啡與下午茶。']){
    assert.equal(thought(text).wait,0,text);
  }
  assert.ok(thought('レモンや。',{},{clauses:1}).wait>=810);
  assert.ok(thought('문을 열어 두고.',{},{clauses:2}).wait>400);
  assert.equal(thought('이건 내 책은.',{},{clauses:2}).wait,0);
  assert.ok(thought('原則上可以。').wait>300);
  assert.equal(thought('可以。').wait,0);
  const held={voicedMs:3250,prosody:{pitch:.03,energy:.54}};
  assert.ok(thought('提到周末的安排。',held).wait>=300);
  assert.equal(thought('提到周末的安排。',held,{},{prosody:false}).wait,0);
  assert.equal(thought('提到周末的安排。',{...held,semanticEnd:true}).wait,0);
  assert.equal(thought('今天去公園嗎？',held).wait,0);
  assert.ok(thought('咖啡與下午茶。',{prosody:{pitch:-.1,energy:.07}}).wait>400);
  assert.equal(thought('我喜歡山與海。',{prosody:{pitch:-.1,energy:.07}}).wait,0);
}
