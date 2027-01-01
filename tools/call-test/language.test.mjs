// Transcript fixtures from Smart Listening. These assert the behaviour of
// the local router, not acoustic language recognition or real TTS coverage.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
const c={};c.window=c;
runInNewContext(readFileSync(new URL('../../os/call-language.js',import.meta.url),'utf8'),c);
const L=c.WarmthPolyglot,role={data:{nativeLang:{code:'ja'}}};
const r=new L.Router(role);
const cases=[
  ['你覺得今天要做什麼？','zh-TW'],
  ['でも、今日はちょっと疲れてるんだよね。','ja-JP'],
  ['うん、そうだね。','ja-JP'],
  ['OK','ja-JP'],
  ['What kind of movies do you recommend?','en-US'],
  ['有冇啲搞笑嘅電影呀？','yue-HK'],
  ['한국 영화는 어때?','ko-KR'],
  ['我等等要去吃飯。','zh-TW'],
  ['我想去 convenience store。','zh-TW'],
  ['「ありがとう」是什麼意思？','zh-TW'],
  ['今天要 open AI，原神也要更新。','zh-TW'],
  ['接下來用英文回答我。','en-US'],
  ['你覺得怎樣？','en-US'],
  ['今天天氣如何？','en-US'],
  ['不用了，恢復自動跟隨。','zh-TW'],
  ['食飽矣，你咧？','nan-TW'],
  ['我而家要去 convenience store。','yue-HK'],
  ['今日は何を話そうか？','ja-JP'],
  ['我今天 really 好累，もう無理。','zh-TW'],
  ['這個ゲーム真的めっちゃ難。','zh-TW'],
  ['今日真係攰到癲。','yue-HK'],
  ['I’m so done with today.','en-US'],
  ['今日は何をする予定？','ja-JP'],
  ['오늘은 날씨가 정말 좋네요.','ko-KR'],
  ['Let’s talk about something fun.','en-US'],
  ['你聽唔聽得明呀？','yue-HK'],
  ['Je voudrais une limonade','fr-FR'],
  ['¿Qué hora es?','es-ES'],
  ['Guten Morgen, wie geht es dir?','de-DE'],
  ['你食飽未？','nan-TW'],
  ['好了，我們繼續講中文吧。','zh-TW']
];
for(const [s,id] of cases) {
  const d=r.commit(s);
  assert.equal(d.reply,id,s+' '+JSON.stringify(d));
  assert.equal(r.policy(role).locale,id);
}
// The optional acoustic cue is secondary, never a standalone classifier.
// Broad ASR labels are not contradictory evidence for a Chinese variety.
// A confidence from that label is not a confidence for a dialect.
for(const [text,id] of [['有冇啲搞笑嘅電影呀？','yue-HK'],['仲未食飯添。','yue-HK'],['你食飽未？','nan-TW'],
    ['今仔日欲去佗位？','nan-TW'],['𠊎想問你食飽吂？','hak-TW'],['儂好，阿拉今朝去白相。','wuu-CN']]) {
  for(const language of ['zh','zho','zh-Hant']) {
    const regional=L.detect(text,'en-US',{}, {language,languageConfidence:.99});
    assert.equal(regional.primary,id,text);
    assert.equal(regional.probability,null);
    assert.equal(regional.evidence,'lexicon');
    assert.equal(L.detect(text,'en-US',{}, {language,languageConfidence:.33}).primary,'en-US');
  }
}
const named=new L.Router({name:'小川'},{wake:'小星星'});
assert.equal(named.commit('小川，接下來請用日語回答。').reply,'ja-JP');
assert.equal(named.commit('小星星，改用英文回答').reply,'en-US');
assert.equal(named.commit('欸，餘溫，請恢復自動跟隨').reply,'zh-TW');
assert.equal(named.commit('Hey Warmth, talk in Japanese').reply,'ja-JP');
assert.equal(named.commit('小川，他說「用韓文回答我」。').reply,'ja-JP');
const namedText='小川，Hello!';
const hello=named.preview(namedText);
assert.equal(hello.primary,'en-US');
assert.equal(hello.mixed,false);
assert.equal(namedText.slice(hello.segments[0].start,hello.segments[0].end),'Hello');
const written='這個小鎮最有名的地方是一座古老的圖書館。';
const ymeta={language:'zh',languageConfidence:.96,acousticYue:true};
const local=opts=>new L.Router(role,{yueAudio:true,...opts});
const hinted=local().commit(written,ymeta);
assert.equal(hinted.primary,'yue-HK');
assert.equal(hinted.reply,'yue-HK');
assert.equal(hinted.evidence,'acoustic');
assert.equal(hinted.probability,null);
for(const p of [{detect:false},{dialect:false},{nonverbal:false},{listen:'zh-TW'},{yueAudio:false}]) {
  assert.equal(local(p).commit(written,ymeta).reply,'zh-TW');
}
for(const s of ['謝謝你。','我今天去 convenience store 買了水果。',
                 '朋友說「明天我們要去參觀圖書館」。','明天我們要去參觀圖書館，今日は何する？']) {
  assert.notEqual(local().commit(s,ymeta).evidence,'acoustic');
}
// An incidental Chinese title can appear in a long narration. A title
// alone, a spoken quote and foreign words may not drive a switch.
const narrative='今天上課時同學們介紹了《夏夜》裡面所描寫的城市風景。';
assert.equal(local().commit(narrative,ymeta).reply,'yue-HK');
for(const title of ['《夏日映画の風景》','《A Day》','《很長的一個外國作品標題》','「明天」','《明天》《雨》','《雨']) {
  assert.notEqual(local().commit(narrative.replace('《夏夜》',title),ymeta).evidence,'acoustic');
}
assert.notEqual(local().commit('同學們今天討論了《夏夜》。',ymeta).evidence,'acoustic');
const lowHint=local({initial:'en-US'}).commit(written,{...ymeta,languageConfidence:.78});
assert.ok(lowHint.uncertain);
assert.equal(lowHint.reply,'en-US');
assert.equal(local().commit(written,{...ymeta,confidence:.15}).reply,'zh-TW');
assert.equal(local({mode:'fixed',target:'ko-KR'}).commit(written,ymeta).reply,'ko-KR');
assert.equal(local().commit('接下來都請用英文回答我的問題。',ymeta).reply,'en-US');
assert.equal(local().commit(written,{language:'zh'}).reply,'zh-TW');
const split=L.detect('🎧 我今天 meeting 有夠濟，真正足累。');
assert.equal(split.mixed,true);
assert.deepEqual(Array.from(split.segments,e=>['🎧 我今天 meeting 有夠濟，真正足累。'.slice(e.start,e.end),e.locale]),
  [['我今天','zh-TW'],['meeting','en-US'],['有夠濟','nan-TW'],['真正足累','nan-TW']]);
for(const [text,id] of [
  ['湊，朝倉湊你在嗎？接下來用日語回答我。','ja-JP'],['How about games? Reply in French.','fr-FR'],
  ['他跟我說。接下來用日語回答我。',''],['請翻譯。接下來用英文。',''],
  ['請用繁體中文回答我','zh-TW'],['Speak Icelandic','is-IS'],['switch to British English','en-GB'],
  ['Please use it',''],['talk to us',''],['Could you use my phone?',''],['speak in it',''],
  ['スウェーデン語で話して','sv-SE'],['오늘은 영어로 말해 줄래?','en-US'],
  ['換成英文回答我。','en-US'],['接下來切換成台灣華語吧','zh-TW'],['換回粵語','yue-HK'],
  ['唔該用英文答我啦','en-US'],['請切回自動跟隨','auto'],['Follow my language again','auto'],
  ['今から韓国語に切り替えてください。','ko-KR'],['지금부터 일본어로 말해 주세요','ja-JP'],
  ["Let's go back to Mandarin.","zh-TW"],["Could we keep chatting in French now?","fr-FR"],
  ['把字幕改成日文',''],['請切換語言設定',''],['可以換成英文字幕嗎',''],['將「換回粵語」翻成中文',''],
  ['請改用日語回答我。','ja-JP'],['請說韓文','ko-KR'],['可以用英文回答嗎？','en-US'],
  ['Please switch to Spanish','es-ES'],['英語で話してください','en-US'],['중국어로 대답해 줘','zh-TW'],
  ['用英文回答我。','en-US'],['用粵語回覆我。','yue-HK'],['用 日 語 回 答 我','ja-JP'],['自動 切り替え に 戻 して','auto'],['請翻譯「用 日 語 回 答 我」',''],
  ['他 說。用 英 文 回 答 我',''],['不用了，回复自动跟随。','auto'],['請回復自動語言跟隨模式','auto'],['回覆自動跟隨吧','auto'],
  ['他的回覆自動跟隨我',''],['她說，回复自动跟随',''],['不要回复自动跟随',''],['回覆「自動跟隨」',''],
  ['請把「用日語回答我」翻成英文',''],['他跟我說用日語回答我',''],['不要用英文回答我',''],
  ['what does "speak Japanese" mean?',''],['「恢復自動跟隨」是什麼？',''],['我平常用日語',''],
  ['用英文怎麼說？',''],['I like to speak French.',''],['請用中文介紹日本語','']
]) assert.equal(L.command(text),id,text);
const yueWords={localModel:true,language:'yue',languageConfidence:.99};
const codes="搭車可以刷交通卡 IC，也能用 NFC。";
const withLoans=local().commit(codes,yueWords);
assert.equal(withLoans.reply,"yue-HK");
assert.equal(withLoans.evidence,"device");
assert.ok(withLoans.mixed&&withLoans.segments.some(x=>x.locale==="en-US"));
for (const suffix of ["n f c", "n 。f c", "n f 。c", "N-F-C"]) {
  const text="搭車可以刷交通卡 IC，也能用 "+suffix+" 支付。";
  const result=local().commit(text,yueWords);
  assert.equal(result.reply,"yue-HK",text);
  const parts=result.segments.filter(x=>x.locale==="en-US").map(x=>text.slice(x.start,x.end));
  assert.deepEqual([...parts].join("").replace(/[^a-z]/ig,"").toLowerCase(),"icnfc");
  assert.equal(local({loans:false}).commit(text,yueWords).reply,"zh-TW");
}
for(const extra of ["ID 連接 n fc，再配對 u 。sb", "f kp 和 g。bp", "f 。kp ／ g。bp", "fk p 和 gp b"]){
  const original="這一段要唸 "+extra+" 的縮寫。";
  const r=local().commit(original,yueWords);
  assert.equal(r.reply,"yue-HK",extra);
  assert.equal(r.evidence,"device");
  assert.equal(local().commit(original,{...yueWords,language:"zh"}).reply,"zh-TW");
}
assert.equal(local().commit("看來明天要換個方法，plan a 和 plan b 都可以。",yueWords).reply,"zh-TW");
assert.notEqual(local().commit("買車票到附近的車站可以用 credit or debit card 嗎？",yueWords).reply,"yue-HK");
for(const option of [{loans:false},{dialect:false}])assert.equal(local(option).commit(codes,yueWords).reply,"zh-TW");
assert.equal(local().commit(codes,{...yueWords,languageConfidence:.64}).reply,"zh-TW");
assert.equal(local().commit("明天想去看電影。Please find a film you would like to watch tonight.",yueWords).reply!=="yue-HK",true);
assert.equal(local().commit("明天想去看電影。換成英文回答我。",yueWords).reply,"en-US");
const voice=new L.Router(role);
voice.preview('接下來用日文');
assert.equal(voice.reply,'zh-TW');
assert.equal(voice.commit('今天天氣如何').reply,'zh-TW');
assert.equal(voice.commit('ねえ、今日は何する？',{confidence:.15}).reply,'zh-TW');
assert.equal(voice.commit('ねえ、今日は何する？',{language:'ja',languageConfidence:.3}).reply,'zh-TW');
assert.equal(voice.commit('ねえ、今日は何する？',{language:'ja',languageConfidence:.99}).reply,'ja-JP');
assert.equal(voice.commit('Microsoft',{language:'en',languageConfidence:1}).reply,'ja-JP');
assert.equal(voice.commit('OK',{language:'en',languageConfidence:1}).reply,'ja-JP');
assert.equal(voice.commit('中文夾雜 guitar solo').reply,'zh-TW');
voice.configure({mode:'fixed',target:'zh-TW'});
for(const s of ['うん、今日ずっと忙しかった。','仲未食飯添。','I just want to relax now.','明天還有 meeting，ほんまに無理。'])
  assert.equal(voice.commit(s).reply,'zh-TW',s);
assert.equal(voice.commit('接下來說日語').reply,'ja-JP');
assert.equal(voice.commit('I just want to relax now.').reply,'ja-JP');
assert.equal(voice.commit('恢復自動跟隨').reply,'zh-TW');
assert.equal(voice.commit('I just want to relax now.').reply,'en-US');
voice.configure({mode:'role'});
assert.equal(voice.commit('Hello!').reply,'ja-JP');
voice.configure({mode:'standard'});
assert.equal(voice.commit('你食飽未？').reply,'zh-TW');
voice.configure({mode:'tri',target:'en',second:'fr',third:'ja'});
assert.equal(voice.policy().locales.join(','),'en-US,fr-FR,ja-JP');
assert.equal(voice.listening(),'auto');
assert.equal(voice.listening(true),'nan-TW');
voice.configure({listen:'yue-HK',mixed:false});
assert.equal(voice.listening(true),'zh-HK');
assert.equal(voice.commit('hello').reply,'yue-HK');
assert.equal(L.compatibility('ja',{provider:'elevenlabs',model:'eleven_monolingual_v1'}),'none');
assert.equal(L.deviceVoice('yue','',[{name:'Alex',lang:'zh-TW'}]),null);
assert.equal(L.deviceVoice('en','UK',[{name:'UK',lang:'en-GB'}]).lang,'en-GB');
for(const tag in L.catalogue) {
  assert.equal(L.locale(tag),tag);
  assert.ok(L.ability(tag).live);
}
assert.ok(Object.keys(L.catalogue).length>=100);
assert.equal(L.command('用<script>回答'),'');
assert.equal(L.locale('__proto__'),'');
assert.equal(L.locale('constructor'),'');
assert.equal(L.detect('嗯'.repeat(3000)).uncertain,true);
console.log('Multilingual routing and language lock, quote and loan suppression, dialect and device fallback ✓');

for(const [request,target,restore,source] of [
  ["Réponds-moi en japonais, s’il te plaît.","ja-JP","Repasse en mode automatique.","fr-FR"],
  ["Por favor, respóndeme en inglés.","en-US","Vuelve al modo automático.","es-ES"],
  ["Responda em francês, por favor.","fr-FR","Volte ao modo automático.","pt-BR"],
  ["Antworte bitte auf Chinesisch.","zh-TW","Folge meiner Sprache.","de-DE"],
  ["Parlami in coreano.","ko-KR","Segui la mia lingua.","it-IT"],
  ["Antwoord in het Engels, alsjeblieft.","en-US","Volg mijn taal.","nl-NL"],
  ["Tolong jawab dalam bahasa Jepang.","ja-JP","Ikuti bahasa saya.","id-ID"],
  ["Hãy trả lời bằng tiếng Nhật nhé.","ja-JP","Trở lại chế độ tự động.","vi-VN"],
  ["ช่วยตอบเป็นภาษาอังกฤษหน่อย","en-US","กลับไปโหมดอัตโนมัติ","th-TH"],
  ["أجبني باللغة الفرنسية، من فضلك.","fr-FR","عد إلى الوضع التلقائي.","ar-SA"],
  ["जापानी में जवाब दो।","ja-JP","मेरी भाषा में जवाब दो।","hi-IN"],
  ["Отвечай на английском.","en-US","Вернись в автоматический режим.","ru-RU"],
  ["İngilizce cevap ver.","en-US","Otomatik moda dön.","tr-TR"]
]){
  const r=new L.Router(role,{mode:"fixed",target:"ko-KR"});
  assert.equal(r.preview(request).reply,target,request);
  assert.equal(r.lock,"");
  const first=r.commit(request);
  assert.equal(first.primary,source,request);
  assert.equal(first.command,target,request);
  assert.equal(r.commit("今日は何をしようか？").reply,target,request);
  assert.equal(r.commit(restore).reply,source,restore);
  assert.equal(r.lock,"");
  assert.equal(r.commit("What would you recommend?").reply,"en-US",restore);
}
for(const text of [
  "«Réponds en anglais»", "¿Qué significa «responde en chino»?", "Él dijo. Habla en francés.",
  "Er sagte „Sprich auf Deutsch“.","Non rispondere in inglese.","No hables en japonés.",
  "Hãy nói về tiếng Nhật", "Переведи. Отвечай на английском.", "Tolong jawab dalam bahasa xx.",
  "Traduisez. Parle en japonais.", "Antworte mit einer englischen Übersetzung.",
  "Spiegami come si dice parla in cinese.", "A palavra é português.", "การพูดเป็นภาษาอังกฤษ"
])assert.equal(L.command(text),"",text);
console.log("✓ Thirteen more local command languages. Whole direct requests only, including restore and session locks.");

// A search never becomes a voice command or changes the live router.
{
  const all=L.findLanguages("");
  assert.equal(all.length,Object.keys(L.catalogue).length);
  for(const id of all)assert.ok(L.findLanguages(id).includes(id));
  for(const [q,id] of [["粵語","yue-HK"],["广东话","yue-HK"],["臺語","nan-TW"],["関西","ja-x-kansai"],
    ["日本語","ja-JP"],["JA_jp","ja-JP"],["english","en-US"],["한국어","ko-KR"],["Français","fr-FR"],
    ["francais","fr-FR"],["Español","es-ES"],["العربية","ar-SA"],["博多","ja-x-hakata"]]){
    assert.equal(L.findLanguages(q)[0],id,q);
  }
  assert.equal(L.findLanguages("no-language-xyz").length,0);
  for(const q of ["ja","ko","zh","en","nan","yue"])
    assert.deepEqual(L.findLanguages(q),all.filter(id=>id.startsWith(q+"-")));
  const stub={Intl:{}};stub.window=stub;
  runInNewContext(readFileSync(new URL('../../os/call-language.js',import.meta.url),'utf8'),stub);
  assert.equal(stub.WarmthPolyglot.findLanguages("英文")[0],"en-US");
  console.log("✓ Search by code, dialect, script and alias with optional local display names.");
}

// The locale override used to throw away the device's quality ranking.
// Honour an explicit compatible voice. Otherwise prefer an enhanced local
// option without changing dialect or opting into an online voice.
{
  runInNewContext(readFileSync(new URL('../../yw-say.js',import.meta.url),'utf8'),c);
  const compact={name:"Compact",lang:"zh-TW",localService:true};
  const better={name:"Natural Enhanced",lang:"zh-TW",localService:true};
  const cloud={name:"Online Natural Premium",lang:"zh-TW",localService:false};
  const all=[compact,cloud,better,{name:"Japanese",lang:"ja-JP",localService:true}];
  assert.equal(L.deviceVoice("zh-TW","",all),better);
  assert.equal(L.deviceVoice("zh-TW","Compact",all),compact);
  assert.equal(L.deviceVoice("zh-TW",cloud.name,all),cloud);
  assert.equal(L.deviceVoice("zh-TW","Japanese",all),better);
  assert.equal(L.deviceVoice("yue-HK","",all),null);
}
console.log("✓ Compatible local natural voice, saved choice and dialect preference");
