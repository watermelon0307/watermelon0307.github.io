/* Call-only policy. This module is also used by the voice settings preview.
   No device access, model requests, timers, text logging or persistent audio. */
(() => {
  "use strict";
  if (window.WarmthRhythm) return;
  const defaults = Object.freeze({speed:1, pitch:75, pause:55, emotion:65, filler:20, style:"natural", length:"auto", words:"", packTerms:false});
  const modes = Object.freeze({
    flash:   {name:"極速", end:200, question:35, normal:110, first:4, max:34, gap:.66, eagerness:"high"},
    natural: {name:"自然", end:300, question:65, normal:180, first:5, max:44, gap:1, eagerness:"auto"},
    studio:  {name:"細緻", end:480, question:135, normal:310, first:9, max:62, gap:1.18, eagerness:"low"},
    auto:    {name:"自動"}
  });
  const engines = Object.freeze({hybrid:"角色語音",device:"本機辨識",pack:"裝置多語",webrtc:"OpenAI · WebRTC",socket:"OpenAI · WebSocket",scribe:"Scribe · 角色音色",smart:"自動選擇",moss:"MOSS · Live"});
  const styles = {natural:"自然", light:"輕快", calm:"沉穩", soft:"溫和", playful:"幽默"};
  const lengths = {auto:"依話題", short:"簡短", long:"詳細"};
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  function write(key,value) {
    try {
      if (window.YWIdn?.isCurrent?.()===false) return false;
      if (value==null) localStorage.removeItem(key); else localStorage.setItem(key,value);
      return true;
    } catch { return false; }
  }
  function mode() {
    const name=read("warmth.local.call.mode");
    return Object.hasOwn(modes,name) ? name : read("yw_call_fast")==="off" ? "studio" : "natural";
  }
  function setMode(name) {
    if (!Object.hasOwn(modes,name) || !write("warmth.local.call.mode",name)) return false;
    write("yw_call_fast",name==="studio" ? "off" : null);
    return true;
  }
  function engine() {
    const direct=read("warmth.local.call.engine");
    if (typeof direct==="string" && Object.hasOwn(engines,direct)) return direct;
    return read("yw_call_engine")==="moss"?"moss":"hybrid";
  }
  function setEngine(value) {
    if (typeof value!=="string" || !Object.hasOwn(engines,value)) return false;
    return write("warmth.local.call.engine",value);
  }
  function route(id,ch) {
    const name=engine();
    if (name!=="smart") return name;
    if (typeof RTCPeerConnection!=="function" || !window.WarmthCallContext?.ready?.(id,ch?.id)) return "hybrid";
    const v=ch?.data?.voice;
    if (resolve()==="studio" || v?.provider && !["browser","openai"].includes(v.provider)) return "hybrid";
    return "webrtc";
  }
  function resolve(name=mode(),text="",net=navigator.connection) {
    if (name!=="auto") return Object.hasOwn(modes,name) ? name : "natural";
    if (net?.saveData || net?.rtt>300 || /2g/.test(net?.effectiveType) || navigator.hardwareConcurrency<=2 ||
        /快問|快答|快说|快說|遊戲中|游戏中|quick answer/i.test(text)) return "flash";
    return /講故事|讲故事|讀給我|读给我|朗讀|朗读|慢慢[說说]|読み聞かせ|read aloud/i.test(text) ? "studio" : "natural";
  }
  const range=(v,lo,hi,alt)=>Number.isFinite(v) ? Math.max(lo,Math.min(hi,v)) : alt;
  function validate(value) {
    const raw=value && typeof value==="object" ? value : {};
    const p={...defaults};
    p.packTerms=raw.packTerms===true;
    p.speed=Math.round(range(raw.speed,.75,1.35,1)*100)/100;
    for (const k of ["pitch","pause","emotion","filler"]) p[k]=Math.round(range(raw[k],0,100,p[k]));
    if (Object.hasOwn(styles,raw.style)) p.style=raw.style;
    if (Object.hasOwn(lengths,raw.length)) p.length=raw.length;
    // Terms are literal data.
    const seen=new Set();
    p.words=String(raw.words||"").slice(0,800).normalize("NFC").split(/\r?\n/).map(v=>v.trim())
      .filter(v=>{
        const parts=v.split(/[=＝]/).map(s=>s.trim());
        if (parts.length>2 || !parts.every(x=>/^[\p{L}\p{N}\p{M} .'\-·・]{1,32}$/u.test(x)) || seen.has(parts[0])) return false;
        seen.add(parts[0]); return true;
      }).slice(0,12).join("\n");
    return p;
  }
  function dictionary(p) {
    return p.words.split("\n").filter(Boolean).map(v=>v.split(/[=＝]/).map(s=>s.trim())).sort((a,b)=>b[0].length-a[0].length);
  }
  function pronounce(text,p) {
    const d=dictionary(p).filter(row=>row[1]);
    if (!d.length) return text;
    const lookup=new Map(d);
    const words=d.map(([k])=>k.replace(/\./g,"\\.")).join("|");
    // Only whole words in speech.
    return text.replace(new RegExp("\\[[^\\]]*\\]|〔[^〕]*〕|(?<![a-zA-Z0-9])(?:"+words+")(?![a-zA-Z0-9])","gu"),m=>lookup.get(m)||m);
  }
  const key=id=>"warmth.local.call.dna."+encodeURIComponent(id);
  function dna(id) {
    try { return validate(JSON.parse(read(key(id)))); }
    catch { return {...defaults}; }
  }
  function save(id,v) { return !!id && write(key(id),v==null?null:JSON.stringify(validate(v))); }

  const noise=/^(?:[\[(（【]?(?:咳[咳嗽]*|雜音|杂音|環境音|靜音|静音|音樂|無聲|拍手|無法辨識|[a-z ]*(?:noise|cough|coughing|silence|inaudible)|咳払い)[\])）】]?)$/i;
  const stop=/^(?:(?:[欸誒诶先請请你]|等等?)[ ,，]*)?(?:停|先?停一下|停下[來来]|不要[講讲]了|[別别][說说]了|[暫暂]停|等我?一下|等一?等|稍等|等下|我[還还][沒没][說说講讲]完|[讓让]我(?:[說说]完|想想)|先[聽听]我[說说]|我想一下|ちょっと待って|まだ話してる|待って|please wait|wait|hold on|one moment|stop|pause|let me finish|i['’]?m not done)$/i;
  const more=/^(?:好[了啊]?[,，]?\s*|[請请你])?(?:[繼继][續续][說说講讲吧]?|(?:接[著着]|[換换]?你)[說说]|[說说]吧|続けて|どうぞ|go on|carry on|continue|resume|your turn)$/i;
  const thinking=/(?:^[嗯呃唔]+|^那[個个]|(?:^|[^幫帮替])我想(?:想|一下)|[讓让]我想一想|我先想一下|^えっと|^あの[ーぉ]*$|ちょっと考え|^u+h+|^[uh]+m+|let me think|give me a second)$/i;
  const dangling=/(?:然[後后]呢?|我是想|本[來来]想[說说]|我想[說说]|想[問问]一下|有一[個个]|因[為为]|所以|可是|不過|但是|如果|[還还]有|要是|っていうか|それで|だから|というのは|(?:^|\s)(?:well|and|so|but|because|if|i (?:was|am) (?:going|trying) to))$/i;
  function classify(input) {
    const text=String(input||"").trim().replace(/[。，、,!?！？.…～\s]+$/u,"").trim();
    const t=text.replace(/^(?:嗯+|呃+|唔+|欸+|uh+|um+)[，,….、\s]+/i,"");
    if (!text || noise.test(text)) return "noise";
    if (stop.test(t)) return "stop";
    if (more.test(t)) return "resume";
    if (thinking.test(t)) return "thinking";
    if (/[?？]\s*$/.test(input) || /[嗎吗呢嘛]$|怎麼辦|怎么办|どう思う|どうですか|でしょうか|^(?:(?:well|so|then|hey|and|but)[, ]+)?(?:what|why|where|who|when|how|can you|do you)\b/i.test(text) && !/然[後后]呢$/.test(text)) return "question";
    if (dangling.test(t) || /(?:…{1,}|\.{3,}|[，、,：:])\s*$/.test(input)) return "open";
    return "complete";
  }
  function timing(kind,options={}) {
    const {patient=false,browser=false,quiet=0,mode="natural",pause=55}=options;
    const m=modes[resolve(mode)];
    if (kind==="resume") return 0;
    if (kind==="stop" || kind==="thinking" || kind==="noise" || kind==="open") return null;
    // Credit the recognizer's silence buffer.
    const question=kind==="question";
    const base=question ? m.question : patient ? 460 : m.normal;
    const goal=Math.round(base*(.64+pause/155));
    return Math.max(0,goal-Math.min(Math.max(0,quiet),browser ? goal : 1000));
  }
  // Count TTS time. Ignore packet cuts.
  function ending(text) {
    const tail=text.slice(-24).replace(/[」』"'”’）)\s]+$/u,"");
    return /[?？؟]$/.test(tail)?"ask":/[!！]$/.test(tail)?"bright":
      /(?:…|\.{2,}|—)$/.test(tail)?"trail":/[，、,،]$/.test(tail)?"link":
      /[:：;；؛]$/.test(tail)?"beat":/[.。।۔]$/.test(tail)?"fall":"run";
  }
  function gap(text,ms,p,m,space=0) {
    const base={run:0,link:64,beat:128,fall:155,bright:172,ask:210,trail:276}[ending(text)];
    const rest=(base*(text.length<7?.8:1)+space)*(p.pause/55)**.8*modes[m].gap/p.speed;
    return Math.max(0,Math.round(rest-ms));
  }
  // Fixed cues only. No user text in instructions.
  const cues={
    slower:"放慢一點，清楚咬字，在意思轉折時留一拍。",
    faster:"直接講重點，語速輕快，保留必要的停頓。",
    casual:"像平常聊天，接著對方的話說。補充時連著說，轉折留一拍。不用解釋語氣調整。",
    repair:"只接更正的地方，沿用新資訊。有疑問只問那一點。",
    share:"挑一個具體細節，簡短回應對方。別代替對方發言，也別急著分析或給建議。",
    cheer:"用輕快的口吻恭喜對方，別把對方的成果說成自己的。",
    story:"講出畫面，輕重要有變化，說到轉折再放慢。",
    answer:"第一句就回答問題，接著只補需要的細節。"
  };
  function scene(text) {
    const s=String(text||"").slice(-320).replace(/「[^」]*」|“[^”]*”|"[^"]*"/g,"");
    if(/翻譯|翻译|怎[麼么][說说]|translate|訳して/i.test(s))return "";
    // Also used on clients where YWTurn has not loaded. Require a complete
    // instruction here too. Reported speech must not override even one turn.
    const pace=String(text||"").length<=96?String(text||"").trim()
      .replace(/[.。，,!?！？]+$/u,"").replace(/[講讲说]/gu,"說").replace(/說[話话]/gu,"說"):"";
    if(/[快慢]/u.test(pace)) {
      const t=pace.replace(/\s+/gu,"").replace(/^[下這这]次[，,]?/u,"")
        .replace(/^(?:[請请]|麻[煩烦])?(?:你的?)?(?:可以|可不可以|能不能|能)?/u,"")
        .replace(/[，,]?(?:拜[託托]|我有[點点][跟聽听]不上|好[嗎吗])$/u,"").replace(/[嗎吗喔吧啦]$/u,"");
      const critique=/^(?:說[的得]?|[語语]速)太([快慢])了?$/u.exec(t);
      if(critique)return critique[1]==="快"?"slower":"faster";
      if(/^(?:不要|[別别])說[的得]?(?:太|[這这那][麼么])快了?$/u.test(t))return "slower";
      const requested=/^(?:說[的得]?|[語语]速)?(?:再|稍微|放|可不可以|可以)?([快慢])一?[點点些](?:說完?)?$/u.exec(t);
      if(requested)return requested[1]==="快"?"faster":"slower";
      if(t==="慢慢說")return "slower";
    }
    const direct=pace.toLowerCase().replace(/^(?:(?:can|could|would|will) you )?(?:please )?/u,"")
      .replace(/,? please$/u,"").replace(/\s+/gu," ");
    if(/^(?:slow down|(?:speak|talk) (?:a bit |a little )?(?:slow(?:er|ly)?|more slowly)|(?:もっと|もう少し|少し)?ゆっくりと?話して(?:ください)?|천천히 말해 ?(?:줘요?|주세요)?)$/u.test(direct))return "slower";
    if(/^(?:(?:speak|talk) (?:a bit |a little )?faster|(?:もっと|もう少し|少し)?[早速]く話して(?:ください)?|빨리 말해 ?(?:줘요?|주세요)?)$/u.test(direct))return "faster";
    const plain=pace.replace(/可不可以|能不能|可以/gu,"可");
    if(/^(?:[請请]|麻[煩烦])?(?:你[的]?)?可?(?:[語语][氣气]|[聲声]音|[說聊用])?(?:[得的]|方面|[聽听]起[來来])?可?(?:(?:有[點点]|好|太|[別别]|不[用要])(?:再|太|[這这那][麼么])?(?:僵硬|生硬|正式|[機机]械|像(?:在[唸念]稿|客服|[機机]器人))|(?:再|稍微)?(?:自然|口[語语]|[輕轻][鬆松])一?[點点些](?:的[語语][氣气])?)[了嗎吗喔吧啦]?$/u.test(plain)||
       /^(?:(?:please |can you )?(?:speak|talk|sound) (?:a (?:bit|little) )?(?:more (?:natural|casual)(?:ly)?|less (?:formal|robotic))|you sound (?:so |too )?robotic|(?:もっと|もう少し)?自然に話して(?:ください)?|(?:좀 더 )?자연스럽게 말해 ?줘)$/iu.test(plain))return "casual";
    if(/[講讲說说][錯错]|我[的]?意思是|不[對对][，,]|i meant|じゃなくて|말고/i.test(s))return "repair";
    if(/講.{0,5}故事|讲.{0,5}故事|tell .{0,12}story|物語を/i.test(s))return "story";
    if(/[？?؟]\s*$|怎[麼么]|[幫帮]我|建議|建议|how (?:to|do)|どうすれ/i.test(s))return "answer";
    if(/(?:[好超很真太]|有[點点]|真的)累|累[死壞坏翻]了|好[煩烦攰]|吐槽|太[難难]了|疲れた|しんどい|피곤해|\bi(?:'m|’m| am) (?:(?:so|really|a bit) )?(?:tired|exhausted|worn out)\b/i.test(s)&&
       !/[沒没不別别無][^。，、!！,.\s]{0,5}[累煩烦攰]|疲れ(?:て)?ない|않|n't|\bnot (?:\w+ ){0,2}(?:tired|exhausted|worn)\b/i.test(s))return "share";
    if(/好[開开]心|太棒了|[終终][於于](?:成功|通過|通过|考上|做完|完成)|やった[！!ー]|嬉しい|신난다|so happy|we did it/i.test(s)&&
       !/不|沒有|没有|isn't|\bnot\b/i.test(s))return "cheer";
    return "";
  }
  function rules(p,m) {
    const length=p.length==="short" || m==="flash" ? "先用一兩句接話，直接回到重點。" :
      p.length==="long" ? "需要解釋或說故事時分段說，留給對方補充的空間。" :
      "閒聊一到三句，討論時再多說些。";
    const style=p.style==="natural"?"":styles[p.style]+"的語調。";
    const filler=p.filler===0 ? "省略口頭助詞。" : p.filler<40 ? "少用語助詞。" : "可以自然用口頭語，別每次重複。";
    return "AI 角色通話，依人設，不自稱真人。"+length+style+filler+
      (p.pitch<35?"語調平緩。":p.pitch>80?"重點稍微揚聲。":"")+
      (p.emotion<35?"表達含蓄。":p.emotion>75?"語氣貼合情境，別誇張。":"")+
      "只說自己的台詞。先接一個細節或直接回答，像聊天，句子長短相間，重點稍慢。省去複述、客服套話、條列和例行追問。沒聽清只問關鍵處，不編造見聞、經歷或對方的心情。";
  }
  // A short agreement can flow into the explanation. Give a reassurance
  // room to settle. Match only a whole, unquoted line in the role's speech.
  function beat(text) {
    const t=text.trim();
    if(/^(?:好[啊呀哇耶]|可以[呀啊]?|[沒没][問问][題题]|[對对][呀啊]|太好了|いいね|いいよ|もちろん|좋아|좋아요|sure|sounds good|absolutely)[。.]$/iu.test(t))return 1;
    if(/^(?:先?不急|先?[別别]急|慢慢[來来]|[沒没][關关][係系]|辛苦了|休息一下吧|大丈夫だよ|ゆっくりでいいよ|お疲れさま|천천히 해|괜찮아|no rush|take your time|it's okay)[。.]$/iu.test(t))return -1;
    return 0;
  }
  function canLead(text) {
    const s=text.trim();
    return /[，、,]$/u.test(s)&&!!beat(s.slice(0,-1)+".");
  }
  // When a full stop is followed by another thought in this reply,
  // distinguish adding a detail from changing direction. Never delay the
  // first phrase to look ahead, or send sentence text as instructions.
  function follow(text,prev) {
    if(!prev||!/[\p{L}\p{M}][.。]$/u.test(prev)||text.length>80||
       /[\d〔「『“"【<\[]/u.test(text))return 0;
    const s=text.trimStart();
    if(/^(?:接著|接着|接下[來来]|[還还]有|[順顺]便|而且|再把|然[後后]|也可以|[這这][樣样].{1,8}才|跟住|仲有|それから|次に|그리고\s|그다음에\s|(?:then|and|also|plus|you could also)\b).{3}/iu.test(s))return 1;
    if(/^(?:不[過过](?!是)|可是|但其[實实]|[沒没]想到|[結结]果|點知|でも|だけど|ところが|(?:근데|하지만)\s|(?:but|except|instead|however)\b).{3}/iu.test(s))return -1;
    return 0;
  }
  const paceOffset=speed=>speed==="slower"?-.10:speed==="faster"?.07:0;
  // Explicit mood, voice and learning controls take precedence.
  function delivery(text,prev,{p,act,call,task},marked=false) {
    const end=ending(text), first=!prev;
    const linked=!first&&["link","run"].includes(ending(prev));
    const precise=/\d(?:\s*[:.,/-]\d|\d{2})/.test(text);
    const scale=p.emotion/100*(marked?.35:1);
    const style=({light:2,playful:2,soft:-2,calm:-2})[p.style]||0;
    const pace=paceOffset(call?.pace||act);
    const step=precise?-6:end==="trail"?-7:end==="bright"?4:end==="ask"?-2:
      end==="link"?3:linked?-2:first&&text.length<10?2:text.length>20?-1:0;
    // Wh-questions often fall.
    const wh=end==="ask"&&/(?:哪[裡里個个邊边兒儿]|什[麼么]|為何|怎[麼么樣样]|幾點|几[点點]|多少|誰|谁|どこ|どうして|なぜ|いつ|어디|왜|누구|^(?:what|where|why|how|who|when|which)\b)/iu.test(text)&&!/[嗎吗]/.test(text);
    const pitch=end==="ask"?(wh?-1:4):end==="bright"?4:end==="trail"?-3:end==="link"?2:
      end==="fall"?(first?-1:-3):0;
    const expressive=!marked&&!precise&&scale>0, casual=expressive&&(act==="casual"||call?.casual&&(!act||act==="answer"||act==="slower"||act==="faster"));
    const free=expressive&&(!task||["auto","fixed","mix","native","role","dialect","standard","casual"].includes(task));
    const accent=free&&!casual&&p.style==="natural"&&(!act||act==="answer")&&end==="fall"&&text.length<=24?beat(text):0;
    const preset=free&&(!act||act==="answer"||act==="slower"||act==="faster")
      ? (p.style==="light"?"bright":p.style==="soft"?"soft":null) : null;
    const shade=casual?call?.shade:preset;
    const flow=free&&!accent&&!shade&&p.style==="natural"&&end==="fall"&&
      (!act||act==="answer"||act==="story"||act==="casual")?follow(text,prev):0;
    const tone=shade==="soft"?(first?-1.55:-1):shade==="bright"?(first?1.5:.85):
      accent?(accent>0?1.35:-2):casual&&!flow?(first?.6:-.8):
      first&&expressive?(act==="cheer"?1:act==="share"?-1:0):0;
    // The spoken direction replaces the matching preset. Never stack both
    // colors or let one swallow the requested pace or a measured number.
    const drift=range(step+(shade?0:style)+3*tone+flow*4.5,-10,10,0);
    const rate=Math.round(100+100*pace+scale*drift)/100;
    // A change of direction resets the pitch a little, but slows
    // the words down. A continuation stays close to the prior note.
    const reset=flow<0?3:flow;
    const lift=1+(pitch+(tone+reset)*scale)*p.pitch/10000*(marked?.45:1);
    const cue=precise?"Enunciate the numbers.":end==="trail"?"Let the voice trail off.":
      wh?"Let the question settle.":end==="ask"?"A gentle lift, no exaggeration.":end==="bright"?"Light, lively emphasis.":
      end==="link"||end==="run"?"Carry through into the next thought.":
      linked?"Continue the same breath, then settle.":"Ease into the ending.";
    const focus=flow>0?"keep the thought moving. ":flow<0?"slight emphasis on the change of thought. ":
      shade==="soft"?"gentle, finish softly. ":shade==="bright"?"bright, easy emphasis. ":
      casual?"relaxed, vary the stress. ":tone<0?"gentle, give it space. ":tone>0?"bright, understated. ":"stress the new detail. ";
    const shaped={rate,lift,guide:scale&&!marked?"Conversational, "+focus+cue:""};
    if(shade)shaped.space=Math.round(scale*(shade==="soft"?76:-38));
    else if(accent)shaped.space=Math.round(scale*(accent>0?-65:110));
    if(flow)shaped.before=-flow*Math.round(scale*66);
    return shaped;
  }
  function profile(id,text,task,preference) {
    const p=dna(id), m=resolve(mode(),text);
    const turn=window.YWTurn, change=turn?.adjustment?.(text,task)?.change;
    const free=turn?.ownDelivery?.(task)??!["interpret","travel","business","immersion","beginner","advanced","polite","pronunciation","local"].includes(task);
    const act=!free?"":
      change?.casual?"casual":change?.pace||scene(text);
    // Include standalone requests like "Slow down, please" on the native
    // path too. One response only, without modifying the saved direction.
    const direct=change||((act==="slower"||act==="faster")?{pace:act}:undefined);
    const call=turn?.direction?.(task,preference,act,cues,direct);
    const pace=call?.pace;
    const speed=Math.round(p.speed*(1+paceOffset(pace))*100)/100;
    return {p,m,act,call,task,speed,settings:modes[m],prompt:rules(p,m)+(cues[act]||"")+(call?.prompt||"")};
  }
  // Completed turns from this call only.
  const topics=[
    /貓|猫|ねこ|ネコ|고양이|\bcats?\b/u,
    /狗|小犬|いぬ|イヌ|강아지|\bdogs?\b/u,
    /寵物|宠物|動物|动物|ペット|동물|반려|\b(?:pets?|animals?)\b/u,
    /音[樂乐楽]|樂器|歌手|樂團|歌單|演唱|バンド|음악|노래|\b(?:songs?|bands?|music|concert)\b/u,
    /電影|电影|映画|드라마|영화|\b(?:movies?|films?)\b/u,
    /遊戲|游戏|ゲーム|게임|\b(?:games?|gaming)\b/u,
    /名[前字]|名稱|昵称|暱稱|이름|\b(?:name|nickname)\b/u,
    /約定|约定|約束|予定|약속|幾點|几点|何時|시간|\b(?:plans?|appointment|schedule|meeting)\b/u,
    /顏色|颜色|いろ|色が|何色|색깔|\bcolou?rs?\b/u,
    /旅行|旅遊|旅游|여행|\b(?:trips?|vacation|travel)\b/u
  ];
  const common=new Set("what which where about that have will with this from when there your some just please remember tell like want would could should said talk before going".split(" "));
  function queries(text){
    const s=String(text||"").slice(-500).normalize("NFKC").toLowerCase();
    const roots=new Set();
    for(const term of s.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]{2,}|[\p{L}\p{N}\p{M}]{3,}/gu)||[]){
      if(/^\p{Script=Han}/u.test(term)||/[\p{Script=Hiragana}\p{Script=Katakana}]/u.test(term)){
        const letters=Array.from(term);
        for(let n=1;n<letters.length;n++)roots.add(letters[n-1]+letters[n]);
      }else if(!common.has(term))roots.add(term);
    }
    return {terms:[...roots].slice(-16),matches:topics.filter(re=>re.test(s))};
  }
  function earlier(list,end,query,units=2300){
    if(end<2)return [];
    const {terms,matches}=queries(query);
    const best=[];
    for(let i=0;i+1<end;i++){
      const user=list[i],reply=list[i+1];
      if(user?.who!=="user"||reply?.who!=="char"||!user.text||!reply.text||
        user.shots?.length||reply.shots?.length||user.text.length+reply.text.length>units)continue;
      // Always keep some opening context.
      let rank=i<=2?1:0;
      if(terms.length||matches.length){
        const a=user.text.toLowerCase(),b=reply.text.toLowerCase();
        for(const k of terms)rank+=a.includes(k)?4:b.includes(k)?2:0;
        for(const re of matches)rank+=re.test(a)?10:re.test(b)?5:0;
      }
      if(!rank)continue;
      const spot=best.findIndex(v=>rank>=v.rank);
      if(spot>=0)best.splice(spot,0,{rank,i});
      else if(best.length<3)best.push({rank,i});
      if(best.length>3)best.pop();
    }
    const indices=[];
    for(const {i} of best){
      const cost=list[i].text.length+list[i+1].text.length;
      if(cost>units)continue;
      units-=cost;indices.push(i);
    }
    return indices.sort((a,b)=>a-b).flatMap(i=>[list[i],list[i+1]]);
  }
  // Whole turns, UTF-16 budget.
  function callWindow(lines,query,speed=resolve(mode(),query),recall=true) {
    const [count,budget]=speed==="flash"?[42,5200]:speed==="studio"?[114,12000]:[90,9000];
    let edge=lines.length,remaining=budget;
    while(edge>0&&lines.length-edge<count){
      const size=lines[edge-1].text?.length||0;
      if(remaining<size&&lines.length-edge>=2)break;
      remaining-=size;edge--;
    }
    if(!edge)return {rows:lines,prior:0};
    if(lines[edge]?.who==="char"&&lines.length-edge>2)edge++;
    const prior=recall?earlier(lines,edge,query):[];
    return {rows:prior.concat(lines.slice(edge)),prior:prior.length};
  }
  // Volatile per-account metrics, keyed by clock and input.
  const samples=new Map();
  function note(name,ms) {
    if (!["spoken","native","typed","barge","caption","firstToken","turnWait","synthesis","reconnect"].includes(name) ||
        !Number.isFinite(ms) || ms<0 || ms>300000) return;
    const list=samples.get(name)||[];
    if(list.length===256) list.shift();
    list.push(Math.round(ms)); samples.set(name,list);
  }
  function stats() {
    const result={};
    for(const [name,values] of samples) {
      const sorted=[...values].sort((a,b)=>a-b);
      const pct=n=>sorted[Math.ceil(n*sorted.length)-1];
      result[name]={n:sorted.length,p50:pct(.5),p95:pct(.95)};
    }
    return result;
  }
  // One turn. Times stay local.
  function latency(t) {
    if(!t||![t.speechEnd,t.sttBack,t.sent,t.audio1].every(Number.isFinite)||
        t.sttBack<t.speechEnd||t.sent<t.sttBack||t.audio1<t.sent||
        t.audio1-t.speechEnd>300000||t.audio1<=t.speechEnd)return null;
    const total=Math.round(t.audio1-t.speechEnd);
    const parts=[];
    let elapsed=0;
    const add=(label,to)=>{
      const end=Math.round(to-t.speechEnd);
      parts.push({label,ms:end-elapsed});elapsed=end;
    };
    add("辨識與停頓",t.sttBack);
    add("等候接話",t.sent);
    const valid=(v,from)=>Number.isFinite(v)&&v>=from&&v<=t.audio1;
    const first=valid(t.first,t.sent);
    if(first)add("等候第一個字",t.first);
    const seg=valid(t.seg1,first?t.first:t.sent);
    if(seg)add(first?"組成首句":"生成首句",t.seg1);
    const start=valid(t.tts1Req,seg?t.seg1:first?t.first:t.sent);
    const ready=start&&valid(t.tts1Back,t.tts1Req);
    if(start&&(!seg||t.tts1Req>t.seg1))add(seg?"準備合成":"準備首句",t.tts1Req);
    if(ready)add("取得語音",t.tts1Back);
    add(ready?"開始播放":start||seg?"合成與播放":"其餘時間",t.audio1);
    return total>0?{total,parts}:null;
  }
  const clear=()=>samples.clear();
  document.addEventListener("yw:owner-leaving",clear);
  window.WarmthRhythm=Object.freeze({profile,mode,modes,resolve,setMode,engines,engine,setEngine,route,defaults,styles,lengths,dna,save,
    validate,dictionary,pronounce,classify,timing,ending,gap,delivery,canLead,rules,stats,note,clear,latency,earlier,callWindow});
})();
