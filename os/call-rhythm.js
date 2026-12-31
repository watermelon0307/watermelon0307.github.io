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
    // One term or "name = pronunciation" per line. Never paste a dictionary
    // into the instruction channel or interpret it as a regular expression.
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
    // Leave provider control tags, bilingual captions and words like "aim"
    // intact even when the dictionary contains a short key like "ai".
    return text.replace(new RegExp("\\[[^\\]]*\\]|〔[^〕]*〕|(?<![a-zA-Z0-9])(?:"+words+")(?![a-zA-Z0-9])","gu"),m=>lookup.get(m)||m);
  }
  const key=id=>"warmth.local.call.dna."+encodeURIComponent(id);
  function dna(id) {
    try { return validate(JSON.parse(read(key(id)))); }
    catch { return {...defaults}; }
  }
  function save(id,v) { return !!id && write(key(id),v==null?null:JSON.stringify(validate(v))); }

  const noise=/^(?:[\[(（【]?(?:咳[咳嗽]*|雜音|杂音|環境音|靜音|静音|音樂|無聲|拍手|無法辨識|[a-z ]*(?:noise|cough|coughing|silence|inaudible)|咳払い)[\])）】]?)$/i;
  const stop=/^(?:(?:欸|誒|诶|等等|先|請|请|你|等)[ ,，]*)?(?:停|先停一下|停一下|停下來|停下来|不要講了|別說了|别说了|暫停|暂停|等我一下|等一下|等等|等一等|稍等|等下|我還沒說完|我还没说完|我還沒講完|我还没讲完|讓我說完|让我说完|先聽我說|先听我说|我想一下|讓我想想|让我想想|ちょっと待って|まだ話してる|待って|please wait|wait|hold on|one moment|stop|pause|let me finish|i['’]?m not done)$/i;
  const more=/^(?:好[了啊]?[,，]?\s*|請|请|你)?(?:繼續(?:說|講|吧)?|继续(?:说|讲|吧)?|接著說|接着说|換你說|换你说|你說|你说|說吧|说吧|続けて|どうぞ|go on|carry on|continue|resume|your turn)$/i;
  const thinking=/(?:^嗯+$|^呃+$|^那個$|^那个$|^唔+$|我想想|我想一下|讓我想一想|让我想一想|我先想一下|^えっと|^あの[ーぉ]*$|ちょっと考え|^u+h+$|^u+m+$|^h+m+$|let me think|give me a second)$/i;
  const dangling=/(?:然[後后]呢?|我是想|本來想說|本来想说|我想[說说]|想問一下|想问一下|有一[個个]|因[為为]|所以|可是|不過|但是|如果|還有|还有|要是|っていうか|それで|だから|というのは|(?:^|\s)(?:well|and|so|but|because|if|i (?:was|am) (?:going|trying) to))$/i;
  function classify(input) {
    const text=String(input||"").trim().replace(/[。，、,!?！？.…～\s]+$/u,"").trim();
    const t=text.replace(/^(?:嗯+|呃+|唔+|欸+|uh+|um+)[，,….、\s]+/i,"");
    if (!text || noise.test(text)) return "noise";
    if (stop.test(t)) return "stop";
    if (more.test(t)) return "resume";
    if (thinking.test(t)) return "thinking";
    if (/[?？]\s*$/.test(input) || /[嗎吗呢嘛]$|怎麼辦|怎么办|どう思う|どうですか|でしょうか|(?:^|\s)(?:what|why|where|who|when|how|can you|do you)\b/i.test(text) && !/然[後后]呢$/.test(text)) return "question";
    if (dangling.test(t) || /(?:…{1,}|\.{3,}|[，、,：:])\s*$/.test(input)) return "open";
    return "complete";
  }
  function timing(kind,options={}) {
    const {patient=false,browser=false,quiet=0,mode="natural",pause=55}=options;
    const m=modes[resolve(mode)];
    if (kind==="resume") return 0;
    if (kind==="stop" || kind==="thinking" || kind==="noise" || kind==="open") return null;
    // A final recognition event already includes the engine's silence
    // detector. Wait only for the part of the hand-off that is still missing.
    const question=kind==="question";
    const base=question ? m.question : patient ? 460 : m.normal;
    const goal=Math.round(base*(.64+pause/155));
    return Math.max(0,goal-Math.min(Math.max(0,quiet),browser ? goal : 1000));
  }
  function gap(text,ms,p,m) {
    const base=/[!?！？][”"’'」』]?\s*$/.test(text) ? 285 : /[，,：:]$/.test(text) ? 100 : 190;
    return Math.max(0,Math.round(base*modes[m].gap*(.25+p.pause/73)/p.speed)-ms);
  }
  function rules(p,m) {
    const length=p.length==="short" || m==="flash" ? "先用一兩句接話，直接回到重點。" :
      p.length==="long" ? "需要解釋或說故事時分段說，留給對方補充的空間。" :
      "閒聊一到三句，討論時再多說些。";
    const style=p.style==="natural"?"":styles[p.style]+"的語調。";
    const filler=p.filler===0 ? "省略口頭助詞。" : p.filler<40 ? "少用語助詞。" : "可以自然用口頭語，別每次重複。";
    return "這是與 AI 角色的即時通話。保留角色用語，不能自稱真人。"+length+style+filler+
      (p.pitch<35?"語調平緩。":p.pitch>80?"重點稍微揚聲。":"")+
      (p.emotion<35?"表達含蓄。":p.emotion>75?"貼合語境讓語氣有變化，別誇張。":"")+
      "別照本宣科、分點、複述、每句反問或急著給建議。被打斷先聽清更正，沒聽清就簡短確認。別編造經歷、畫面或對方的情緒。";
  }
  function profile(id,text) {
    const p=dna(id), m=resolve(mode(),text);
    return {p,m,settings:modes[m],prompt:rules(p,m)};
  }
  // Select only completed exchanges from this call. No generated
  // summaries, embeddings, storage, external lookup or chat history.
  // A shared noun can bridge a language change even when spelling cannot.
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
      // Keep a little of the opening even if there is no lexical match.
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
  // Character limits use UTF-16 units. Preserve entire utterances and
  // keep gaps explicit. Never trim or edit the source transcript.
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
  // All data stays in memory and is cleared on account handoff. Never join
  // clocks from two devices, count a typed turn as spoken, or report a goal
  // as an observation. Each distribution has its own sample count.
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
  // One real spoken turn, not the sum of unrelated percentiles. Some
  // engines give only a playback callback. Merge unobserved spans instead
  // of inventing a synthesis or buffer time for them. No timestamps leave.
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
    validate,dictionary,pronounce,classify,timing,gap,rules,stats,note,clear,latency,earlier,callWindow});
})();
