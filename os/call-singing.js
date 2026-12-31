/* WARMTH · singing controls. Nothing here records audio. A cloud
   performance requires an explicit request and a valid, authorized cast.
   The local synthesizer runs separately from the realtime audio clock. */
(() => {
  "use strict";
  if (window.WarmthSinging) return;
  const worker=new URL("call-score.js",document.currentScript?.src||new URL(/\/os\/[^/]+[.]html$/i.test(location.pathname)?"./call-singing.js":"./os/call-singing.js",location.href));
  const L=()=>window.WarmthPolyglot;
  const Y=()=>window.YWSing||window.parent?.YWSing;
  const current=()=>window.YWIdn?.isCurrent?.()!==false&&window.ywLock?.writable?.()!==false;
  const key=id=>"warmth.local.call.singing."+encodeURIComponent(id);
  const modes={hum:"本機哼唱",song:"原創歌曲",voice:"授權清唱"};
  const languages={"":"跟隨回覆","zh-TW":"台灣華語","zh-CN":"普通話","ja-JP":"日語","ko-KR":"韓語","en-US":"英語",
    "yue-HK":"粵語","nan-TW":"台語","es-ES":"西班牙語","fr-FR":"法語","de-DE":"德語"};
  const colors={nasal:"嗯 · 鼻音",round:"嗚 · 圓唇",open:"啊 · 開口"};
  // IDs are stable across saved scores, worker versions and KTV. A sharp
  // inherits the fixed-do syllable of the natural note on the same staff line.
  const syllables=Object.freeze(["跟隨音色","啊 · a","咿 · i","嗚 · u","欸 · e","喔 · o",
    "啦 · la","咪 · mi","呢 · ne","哆 · do","唻 · re","發 · fa","嗦 · so","西 · si",
    "噠 · ta","嚕 · lu","哪 · na","固定唱名"]);
  const pronunciation=/^(?:(?:hm|m|ng|(?:gw|kw|ng|[bpmfdtnlgkhwzcsj])?(?:a(?:a?[iumnptk]|a?ng|a)?|e(?:[ikntu]|ng|o[int])?|i(?:[kmnptu]|ng)?|o(?:e(?:k|ng)?|[ikntu]|ng)?|u(?:[iknt]|ng)?|yu[nt]?))[1-6]|ng|n|m|(?:[bpmfdtnlgkhjqxrzcsywv]|sh|ch|zh|ts|ng|kh|th|ph|[kgbpmnhdr]y)?[aiueov]{1,3}(?:ng|[nmrlptk])?)$/;
  const english=/^[bcdfghjklmnprstvwyz]{0,3}(?:A[AEHOWY]|E[HRY]|I[HY]|O[WY]|U[HW])[012][bcdfghjklmnprstvwyz]{0,7}$/;
  const phone=value=>typeof value==="string"&&
    (value.length<=7&&pronunciation.test(value)||value.length<=13&&english.test(value));
  function cue(n,lane,shift=0) {
    if(phone(n.readings?.[lane]))return n.readings[lane];
    const id=n.syllables?.[lane]||0;
    if(id===17)return "哆哆唻唻咪發發嗦嗦啦啦西"[(n[parts[lane][0]]+shift)%12];
    return id?syllables[id]?.[0]||"":"";
  }
  const styles={natural:"自然",soft:"柔和",bright:"活潑",ballad:"抒情",bold:"有力"};
  const genres={pop:"流行",jpop:"J-POP",folk:"民謠",acoustic:"木吉他",piano:"鋼琴",rock:"搖滾",electronic:"電子",jazz:"爵士",lofi:"Lo-fi"};
  const defaults=Object.freeze({
    singMode:"hum",songLanguage:"",singStyle:"natural",genre:"pop",
    bpm:90,shift:0,vibrato:45,breath:30,feeling:75,backing:0,harmony:0,lead:85,room:15,
    humColor:"nasal",harmonyColor:"round",handsFree:false,lowDb:0,midDb:0,highDb:0,compress:0
  });
  const clamp=(v,l,h,f)=>Number.isFinite(v)?Math.round(Math.max(l,Math.min(h,v))):f;
  const select=(list,k,d)=>Object.hasOwn(list,k)?k:d;
  function validate(x={}) {
    const d={...defaults};
    for (const k of ["vibrato","breath","feeling","lead","backing","harmony","room","compress"]) d[k]=clamp(x[k],0,100,d[k]);
    for(const k of ["lowDb","midDb","highDb"])d[k]=clamp(x[k],-9,9,0);
    d.bpm=clamp(x.bpm,55,175,d.bpm); d.shift=clamp(x.shift,-12,12,0);
    d.singStyle=select(styles,x.singStyle,d.singStyle);
    d.genre=select(genres,x.genre,d.genre);
    d.humColor=select(colors,x.humColor,d.humColor);
    d.harmonyColor=select(colors,x.harmonyColor,d.harmonyColor);
    d.songLanguage=select(languages,x.songLanguage,"");
    d.singMode=select(modes,x.singMode,d.singMode);
    d.handsFree=x.handsFree===true;
    return d;
  }
  function settings(id,fallback={}) {
    try { return validate(JSON.parse(localStorage.getItem(key(id)))||fallback); }
    catch {return validate(fallback);}
  }
  function save(id,x) {
    try {
      if (!id||!current()) return false;
      const v=validate(x);
      if (JSON.stringify(v)===JSON.stringify(defaults)) localStorage.removeItem(key(id));
      else localStorage.setItem(key(id),JSON.stringify(v));
      return true;
    } catch {return false;}
  }
  const localeWords=[
    ["ja-JP",/日[語语文]|日本語|japanese|일본어/iu],["ko-KR",/[韓韩][語语文]|韓国語|korean|한국어/iu],
    ["en-US",/英[語语文]|英語|english|영어/iu],["yue-HK",/[粵粤][語语]|[廣广][東东][話话]|cantonese/iu],
    ["nan-TW",/[台臺][語语]|閩南語|taiwanese|hokkien/iu],["zh-CN",/普通[話话]/iu],
    ["zh-TW",/中文|[華华][語语]|中国語|chinese|mandarin|중국어/iu],
    ["fr-FR",/法[文語语]|french/iu],["es-ES",/西班牙[文語语]|spanish/iu],["de-DE",/德[文語语]|german/iu]
  ];
  const localeHint=t=>localeWords.find(([,r])=>r.test(t))?.[0]||"";
  const single=/^(?:你(?:會|会|可以|能|能不能)(?:[唱哼](?:歌|曲子)?)[嗎吗]?|你[會会]不[會会]唱歌|can you (?:sing|hum)|歌える|歌えますか|노래할 수 있어)$/iu;
  const reject=/翻唱|原曲|照著|照着|跟原|現成的歌|现成的歌|副歌部分|原版|原唱|模仿|仿唱|重現|重现|原封不動|歌手的|一模一[樣样]|照抄|音色克隆|一字不差|[《》]|原曲通り|카피|커버곡|\b(?:cover|copy|remake|recreate|clone|karaoke|replicate|imitate|famous|verbatim|in the style of|to the tune of|sound like|same melody)\b/iu;
  const asked=/^(?:請|请|能不能|可以|麻煩|讓|你|幫我|帮我|給我|给我|想聽你|想听你|再|用|接下[來来]|[ ,，]){0,5}(?:(?:日|韓|英|中|粵|台)[語语文])?(?:唱|哼|清唱|來一首|来一首)|(?:オリジナル|鼻歌|曲を|一曲).{0,16}(?:歌って|うたって|お願い|聞かせて)|(?:노래|허밍).{0,20}(?:불러|들려|해줘)|^(?:(?:could|can|will|would) you |please )?(?:sing|hum|compose|make up|write me) (?:\w+ ){0,7}(?:song|melody|tune|something|music|for me)|^(?:hum|sing) (?:please|for me)$/iu;
  const contextOnly=/歌[詞词]是|唱(?:得|過|过|了|完|給你|给你|的|歌的)|[他她](?:[說说]|唱|在唱)|[你妳]剛|下次|等等再|不是要|不要|[別别]唱|不想|明天|待會|也許|歌[詞词]怎|可以唱歌嗎|我去唱|我在唱|我想唱|我[們们]去|\b(?:not|never|don't|tomorrow|later|yesterday|stopped|lyrics)\b/iu;
  const pause=/^(?:(?:請|请|你|先|欸|喂|好|等等|等一下|ok)[,，!！ ]*){0,3}(?:休息一下|[暫暂]停(?:一?下)?|停一?下|等等|等一下|先停|wait|pause(?: the song| singing)?|hold on|ちょっと待って|一時停止|잠깐만|잠시 멈춰)(?:吧|喔|好嗎)?$/iu;
  const stop=/^(?:(?:好了|好|等等|等一下|請|请|先|可以|please)[,，!！ ]*){0,4}(?:[別别]唱|不要唱|不用唱|不要再唱|不唱|停止(?:唱歌|演唱|音樂|音楽)?|停停*|不聽|不用了|算了|安靜|先別唱|返回[對对][話话]|回去聊天|stop(?: the (?:music|song)| singing| it)?|cancel|no more singing|やめて|歌を止めて|그만|노래 그만)(?:了|啦|吧|啊|喔|好嗎|就好)*$/iu;
  const resume=/^(?:請|请|再|好[了啊][,， ]*|可以|please )?(?:[繼继][續续](?:唱|哼|播放|剛才的歌|演唱)?|接著唱|接着唱|從剛才那裡唱|再接下去|resume(?: singing| the song)?|continue(?: singing)?|keep singing|続けて|続きから歌って|계속 불러|이어서 불러)(?:了|吧|呀|啊|喔|好嗎)?$/iu;
  const replay=/^(?:再唱一[次遍]|重[播唱]|再[聽听]一遍|從頭唱|從頭播放|play (?:it )?again|replay|もう一度|다시 불러)$/iu;
  function intent(input,options={}) {
    const t=(L()?.compactSpeech?.(input)??String(input||"")).normalize("NFKC").trim().replace(/[。？！.!?,，…\s]+$/u,"");
    if(!t||t.length>150) return null;
    if (/["「『“”』」]/u.test(t)) return null;
    if(options.active) {
      if (stop.test(t)) return {kind:"stop"};
      if (pause.test(t)) return {kind:"pause"};
      if (resume.test(t)) return {kind:"resume"};
      if (replay.test(t)) return {kind:"replay"};
      const num=t.match(/(\d{1,3})/u), amount=num?Number(num[1]):/[兩两二]/u.test(t)?2:/三/u.test(t)?3:1;
      if (/^(?:[設设]成|調到|速度|tempo |set tempo to )?\s*\d{2,3}\s*(?:bpm|拍)$/iu.test(t))
        return {kind:"tune",bpm:clamp(amount,55,175,90)};
      const cmd=t.replace(/^(?:(?:唱|哼|[請请]|你|可以|能不能|再|幫我|帮我|速度|稍微|把歌|please |a bit )[,， ]*){1,4}|(?:可以嗎|好嗎|嗎|吗|吧|呀| please)$/giu,"");
      if (/^(?:[快慢](?:一?[點点些]|點唱|点唱|一下)?|(?:加|減|减)速|放慢|快唱|slow(?:er| down)?|faster|speed up|ゆっくり|もっと速く|느리게|빠르게)$/iu.test(cmd))
        return {kind:"tune",tempo:/快|加|fast|speed|速く|빠르/iu.test(cmd)?1:-1};
      if (/^(?:升|降|調高|调高|調低|调低|高|低|pitch up|pitch down|higher|lower|キーを上げて|キーを下げて|키 올려|키 내려)(?:調|调)?\s*(?:[一二兩两三]|\d\d?)?\s*(?:個?半音|个半音|key|階|階音| semitones?)?$/iu.test(cmd))
        return {kind:"tune",semitones:(/升|高|up|higher|上げ|올려/iu.test(cmd)?1:-1)*Math.min(12,amount)};
      const lang=localeHint(t);
      if(lang&&/^(?:(?:請|请|改|換|换|用|可以|再|你|成){1,6}.{1,8}(?:唱|哼|演唱|唱吧|唱一次|版本)|switch to .{2,20}|sing it in .{2,20}|.{1,12}で歌って|.{1,12}로 불러)$/iu.test(t)&&!reject.test(t))
        return {kind:"language",language:lang};
    }
    if(single.test(t)||contextOnly.test(t)||/^(?:你|妳|我|TA|他|她)?(?:[唱哼]片|唱法|唱功|哼笑|[唱哼]得|唱歌[時时]|唱歌是|唱歌會|唱歌好|[唱哼]什麼|[唱哼]什么|唱歌怎麼|唱歌怎么)|不要[再換换]|如果|假如|翻譯|翻译|請問|请问|能唱[嗎吗]|[唱哼]的|\b(?:if|translate|how|what|couldn.t|wouldn.t|no|shouldn.t|is singing)\b/iu.test(t)) return null;
    const fallback=Y()?.wants?.(t);
    if(!asked.test(t)&&!fallback) return null;
    if(reject.test(t)||/[唱哼]\s*[^，,]{1,23}的(?:歌|曲)|(?:song by|track by|sing the song)\b/iu.test(t)) return {kind:"protected"};
    const hum=/哼|鼻歌|허밍|\bhum\b/iu.test(t);
    const theme=t.match(/(?:主[題题]是|以|關於|关于|about )([^。，,？！\r\n]{1,50})/iu)?.[1]?.trim()||"";
    // A raw request, title, named performer or melody is never used as
    // a score. Only an explicit original theme or a broad topic is passed.
    // Hands-free cloud generation has a much narrower grammar than
    // opening a confirmation sheet. Require an explicit original request.
    const explicit=/^(?:(?:請|请|幫我|帮我|你|用|再|[日中英韓粵台][語语文]){0,5}(?:清?唱|來|来)(?:一[首段曲])?(?:全新|原[創创])(?:的|日文|中文|[日英韓粵台][語语文])?(?:歌[曲詞]?|曲子|清唱|音樂)(?:吧|給我聽)?|(?:please )?(?:sing|compose|write) (?:an |a )?(?:new|original) song(?: in [a-z]+)?|オリジナルの曲を歌って|오리지널 노래 불러줘)$/iu.test(t);
    return {kind:"sing",explicit,mode:hum?"hum":/清唱|a cappella/iu.test(t)?"voice":"song",language:localeHint(t),
      topic:theme||(fallback?.theme?.length<=12?fallback.theme:"")};
  }
  function request(x={},locale="zh-TW") {
    const prefs=validate(x);
    const target=prefs.songLanguage||locale;
    const resolved=Object.keys(languages).find(id=>id&&id===target)||
      Object.keys(languages).find(id=>id&&L()?.root(id)===L()?.root(target));
    const topic=String(x.topic||"").replace(/[\p{Cc}]/gu," ").trim().slice(0,50);
    if (reject.test(topic)||/["「『“”』」]|[仿照]著|[模仿]擬|歌[詞词]|旋律照/u.test(topic)) return {error:"請改用生活、風景或心情作為原創主題。"};
    if (prefs.singMode==="hum"&&!(prefs.lead||prefs.harmony||prefs.backing)) return {error:"請至少打開一條音軌。"};
    if(prefs.singMode!=="hum"&&!resolved) return {error:"這個語言尚未接入演唱，請選其他演唱語言或使用無詞哼唱。"};
    return {prefs,language:resolved||"",topic};
  }
  function voiceStyle(p) {
    const s=validate(p);
    const style={natural:"natural phrasing",soft:"gentle",bright:"playful",ballad:"lyrical",bold:"strong delivery"}[s.singStyle];
    const genre={pop:"pop",jpop:"J-pop",folk:"folk",acoustic:"acoustic guitar",piano:"piano ballad",rock:"rock",
      electronic:"synth pop",jazz:"jazz",lofi:"lo-fi"}[s.genre];
    return [s.singMode==="voice"?"unaccompanied a cappella":genre,style,
      s.vibrato>65?"expressive vibrato":s.vibrato<25?"very little vibrato":"light vibrato",
      s.breath>65?"airy vocal":s.breath<25?"clear resonant vocal":"gentle breath",
      s.feeling>60?"expressive dynamics":"restrained dynamics"].join(", ");
  }
  function adjust(p,command) {
    const v={...p};
    if (command.tempo) v.bpm=Math.round(v.bpm*(command.tempo>0?1.1:.9));
    if (command.bpm) v.bpm=command.bpm;
    if (command.semitones) v.shift+=command.semitones;
    return validate(v);
  }
  const parts=[["pitch","lead","主旋律"],["lower","harmony","和聲"],["bass","backing","伴奏"]];
  const muted=(n,lane)=>!!((n.rests||0)&(1<<lane));
  function audible(score,prefs) {
    return score.notes.some(n=>n.strength&&parts.some(([,name],i)=>prefs[name]&&!muted(n,i)));
  }
  // A phrase is always four complete bars. Keep a flat timeline so a
  // song saved before section editing opens as one playable phrase.
  const maxSections=8;
  function sections(score) {
    const last=score?.notes?.at(-1),n=(last?.tick+last?.duration)/32;
    return Number.isInteger(n)&&n>=1&&n<=maxSections?n:0;
  }
  function passage(score,part) {
    const start=part*32;
    if(!Number.isInteger(part)||part<0||part>=sections(score))return;
    return {seed:score.seed,notes:score.notes.filter(n=>n.tick>=start&&n.tick<start+32)
      .map(n=>({...n,tick:n.tick-start}))};
  }
  // Return the selection with the edit. Only the existing score enters
  // this operation, never a recording, character name or outside song.
  function sequence(score,index,cmd) {
    const total=sections(score);
    if(!total||!score.notes[index])return;
    const sectionsList=Array.from({length:total},()=>[]);
    for(const n of score.notes)sectionsList[Math.floor(n.tick/32)].push(n);
    let at=Math.floor(score.notes[index].tick/32);
    if(cmd==="repeat"||cmd==="vary"){
      if(total>=maxSections)return;
      const notes=JSON.parse(JSON.stringify(sectionsList[at]));
      if(cmd==="vary"){
        // A new contour within the same harmony. Change chord direction
        // in pairs, keeping rhythm, lyrics, rests and the final cadence.
        const sounding=notes.filter(n=>n.strength&&n.rests!==7);
        for(let i=0;i+2<sounding.length;i+=2){
          const a=sounding[i],b=sounding[i+1];
          for(const [key] of parts)[a[key],b[key]]=[b[key],a[key]];
        }
      }
      sectionsList.splice(++at,0,notes);
    }else if(cmd==="remove"){
      if(total===1)return;
      sectionsList.splice(at,1);
      at=Math.min(at,total-2);
    }else{
      const to=at+(cmd==="later"?1:cmd==="earlier"?-1:0);
      if(to<0||to>=total||to===at)return;
      sectionsList.splice(to,0,...sectionsList.splice(at,1));
      at=to;
    }
    const notes=sectionsList.flatMap((list,i)=>list.map(n=>({...n,tick:i*32+n.tick%32})));
    return {score:{seed:score.seed,notes},index:notes.findIndex(n=>n.tick===at*32)};
  }
  // Add an explicitly approved four-bar transcription. Only copy note
  // fields. The original score remains available to the editor's undo.
  function fromTake(score,part,notes) {
    const count=sections(score);
    if(!Number.isInteger(part)||part<0||part>=count||!Array.isArray(notes)||notes.length>32)return;
    const replace=count===maxSections,offset=(part+(replace?0:1))*32;
    let ticks=0,sound=false;
    const line=[];
    for(const n of notes){
      if(!n||n.tick!==ticks||!Number.isInteger(n.duration)||n.duration<1||n.duration>8||
         ticks%8+n.duration>8||!Number.isInteger(n.pitch)||n.pitch<30||n.pitch>88||
         !Number.isInteger(n.strength)||n.strength<1||n.strength>127||![6,7].includes(n.rests))return;
      if(n.rests===6)sound=true;
      line.push({tick:offset+ticks,duration:n.duration,pitch:n.pitch,strength:n.strength,rests:n.rests,
        lower:53,bass:48,fromHum:true});
      ticks+=n.duration;
    }
    if(!sound||ticks!==32)return;
    const before=score.notes.filter(n=>n.tick<offset);
    const after=score.notes.filter(n=>n.tick>=offset+(replace?32:0)).map(n=>({...n,tick:n.tick+(replace?0:32)}));
    return {index:before.length,score:{seed:score.seed,notes:[...before,...line,...after]}};
  }
  // Each vertical slice shares the clock across all three tracks. Split and
  // join operate on this grid. Pitch, attack and rest are track-specific.
  function edit(score,index,lane,action,value) {
    const list=score.notes,unit=list[index],part=parts[lane];
    if(!unit||!part)return false;
    const [k]=part,following=list[index+1];
    switch(action){
      case "pitch": {
        const target=unit[k]+value;
        if(!Number.isInteger(target)||target<30||target>88)return false;
        unit[k]=target;break;
      }
      case "rest":
        unit.rests=(unit.rests||0)^(1<<lane);break;
      case "level":
        if(!Number.isInteger(value)||value<1||value>127||unit.levels?.[lane]===value)return false;
        unit.levels=[...(unit.levels||[unit.strength,unit.strength,unit.strength])];
        unit.levels[lane]=value;break;
      case "phrase": {
        if(lane!==0&&lane!==1||!Array.isArray(value)||!value.length||value.length>32||
           !Array.from(value).every(phone))return false;
        const targets=list.slice(index).filter(n=>!muted(n,lane)&&n.strength);
        if(targets.length<value.length||value.every((x,i)=>targets[i].readings?.[lane]===x))return false;
        value.forEach((x,i)=>{
          const n=targets[i];
          n.readings=[...(n.readings||["",""])];
          n.readings[lane]=x;
          if(n.syllables) {
            n.syllables=[...n.syllables];
            n.syllables[lane]=0;
            if(!n.syllables.some(Boolean))delete n.syllables;
          }
        });
        break;
      }
      case "syllable":
      case "scale": {
        if(lane!==0&&lane!==1)return false;
        const auto=action==="scale",id=auto?17:value;
        if(!Number.isInteger(id)||id<0||id>=syllables.length)return false;
        const targets=auto?list:[unit];
        if(targets.every(n=>(n.syllables?.[lane]??0)===id&&!n.readings?.[lane]))return false;
        for(const n of targets) {
          if(n.readings?.[lane]) {
            n.readings=[...n.readings];
            n.readings[lane]="";
            if(!n.readings.some(Boolean))delete n.readings;
          }
          const pair=[...(n.syllables||[0,0])];
          pair[lane]=id;
          if(pair[0]||pair[1])n.syllables=pair;
          else delete n.syllables;
        }
        break;
      }
      case "split": {
        if(unit.duration<2||list.length>=maxSections*32)return false;
        const length=Math.ceil(unit.duration/2);
        list.splice(index+1,0,{...unit,tick:unit.tick+length,duration:unit.duration-length});
        unit.duration=length;break;
      }
      case "join":
        if(!following||Math.floor(following.tick/8)!==Math.floor(unit.tick/8))return false;
        unit.duration+=following.duration;
        list.splice(index+1,1);break;
      default:return false;
    }
    return true;
  }
  function perform(role,opts) {
    const timeout=15000+2700*Math.max(0,sections(opts.score)-1);
    let task,done,reject;
    function close() { clearTimeout(done);task?.terminate();task=null; }
    const promise=new Promise((resolve,fail)=>{
      reject=fail;
      const no=()=>{close();fail(Object.assign(new Error("render"),{code:"render",say:"本機哼唱暫時無法啟動。"}));};
      done=setTimeout(no,timeout);
      try {
        const seed=opts.score?0:crypto.getRandomValues(new Uint32Array(1))[0];
        task=new Worker(worker,{name:"warmth-score"});
        task.onerror=no;
        task.onmessage=({data:o})=>{
          if(!o?.wav||!current()) return no();
          close();
          const blob=new Blob([o.wav],{type:"audio/wav"});
          const song={title:opts.topic||"星光小調",bpm:o.prefs.bpm,lines:o.timeline.lines.map(({text})=>({text,syl:Array.from(text)}))};
          // Explicitly underlaid readings share the private lyric path.
          // Never place them in the call transcript or request translation.
          const written=o.score.notes.some(n=>n.readings?.some(Boolean));
          if(written)song.authored=true;
          const dry=opts.compare&&o.dry?new Blob([o.dry],{type:"audio/wav"}):null;
          resolve({character:role,song,source:"local",...dry&&{dry},blob,url:URL.createObjectURL(blob),seconds:o.timeline.total,
            rights:{origin:"local-score",share:"private",vocal:"synth",generatedAt:Date.now(),...written&&{lyrics:"author"},
              ...o.score.notes.some(n=>n.fromHum===true)&&{melody:"self"}},
            res:{env:o.env,timeline:o.timeline,mode:"hum",singer:"合成哼唱",fmt:"wav",score:o.score,prefs:o.prefs,midi:o.midi}});
        };
        // The score can include validated phonetic cues. Never forward
        // original lyrics, chat history, character IDs or voice recordings.
        const group=opts.choir;
        let choir;
        if(group) {
          if(!Array.isArray(group.cast)||group.cast.length<2||group.cast.length>4||
             !["relay","duet","choir"].includes(group.mode))throw Error("ensemble");
          choir={mode:group.mode,cast:group.cast.map(raw=>{
            const {humColor,singStyle,feeling,breath,vibrato}=validate(raw);
            return {humColor,singStyle,feeling,breath,vibrato};
          })};
        }
        task.postMessage({seed,prefs:validate(opts.prefs),score:opts.score||null,compare:opts.compare===true,choir});
      } catch { no(); }
    });
    return {promise,cancel(){ if(!task)return;close();reject(Object.assign(new Error("cancelled"),{code:"cancelled"})); }};
  }
  // Solo the current draft without interrupting a conversation, changing
  // the bookmarked performance, opening a microphone or using a service.
  // The rendering clock is also the loop clock, so the cursor never
  // accumulates setInterval drift over successive bars.
  function audition({score,prefs,lane,index,title,mode,sink="",allowed,done,cache}) {
    const [,key,label]=parts[lane],n=score.notes[index];
    const section=mode==="stem"&&sections(score)>1?-1:Math.floor(n.tick/32);
    const base=Math.max(0,section)*32;
    const unit=30/prefs.bpm,bar=Math.floor(n.tick/8)*8;
    const start=(mode==="note"?n.tick:mode==="loop"?bar:base)*unit;
    const span=(mode==="note"?n.duration:mode==="loop"?8:32)*unit;
    const exporting=mode==="stem",compare=mode==="compare";
    let closed=false,ctx,src,job,began=0,timer,dryGain,wetGain,splitter,side="wet";
    const switchMix=next=>{
      if(!compare||!valid()||!["wet","dry"].includes(next))return false;
      side=next;
      if(wetGain) {
        // A short equal-time crossfade avoids discontinuities. Dry and
        // wet share one stereo source so changing sides never seeks.
        const t=ctx.currentTime;
        wetGain.gain.setTargetAtTime(next==="wet"?1:0,t,.008);
        dryGain.gain.setTargetAtTime(next==="dry"?1:0,t,.008);
      }
      return true;
    };
    const stop=(reason="")=>{
      if(closed)return;
      closed=true;clearTimeout(timer);
      job?.cancel();job=null;
      if(src) {
        src.onended=null;
        try {src.stop();src.disconnect();} catch {}
        src=null;
      }
      splitter?.disconnect();dryGain?.disconnect();wetGain?.disconnect();
      if(ctx&&ctx.state!=="closed")ctx.close().catch(()=>{});
      done(reason);
    };
    const valid=()=>!closed&&current()&&allowed();
    const launch=async()=>{
      if(compare&&!audible(score,prefs))return stop("請至少保留一個有聲的音符。");
      if(!compare&&!prefs[key])return stop("請先在混音調高"+label+"音量。");
      const end=start+span;
      if(!compare&&!score.notes.some(x=>!muted(x,lane)&&x.strength&&x.tick*unit>=start-.0001&&x.tick*unit<end-.0001))
        return stop("這段是休止。");
      const isolated=compare?{...prefs,singMode:"hum"}:
        // Keep isolated stems dry. Master compression is level-dependent,
        // so compressing each stem independently would alter the balance.
        {...prefs,singMode:"hum",lead:0,harmony:0,backing:0,[key]:prefs[key],
          room:0,lowDb:0,midDb:0,highDb:0,compress:0};
      if(!exporting) {
        ctx=new (window.AudioContext||window.webkitAudioContext)({latencyHint:"interactive"});
        const jobs=[ctx.resume()];
        if(sink) {
          if(!ctx.setSinkId)return stop("無法使用通話的輸出裝置。");
          jobs.push(ctx.setSinkId(sink));
        }
        await Promise.all(jobs);
      }
      if(!valid())return stop();
      // One rendered WAV per lane inside this editor only. Edited scores
      // are immutable snapshots, and the knob values are part of the key.
      const identity=JSON.stringify(isolated);
      const slot=compare?"master":lane;
      let rendered=cache.get(slot);
      if(rendered?.score!==score||rendered?.identity!==identity||rendered.section!==section) {
        const excerpt=section<0?score:passage(score,section);
        if(!excerpt)return stop("樂譜格式無法讀取。");
        job=perform(null,{score:excerpt,prefs:isolated,compare});
        const p=await job.promise;
        URL.revokeObjectURL(p.url);
        if(!valid())return stop();
        rendered={identity,score,section,rights:p.rights,blob:p.blob,dry:p.dry};
        cache.set(slot,rendered);
      }
      if(exporting) {
        if(!download({...rendered,song:{title:title+"－"+label}},"wav"))throw Error("download");
        return stop();
      }
      const decode=async blob=>ctx.decodeAudioData(await blob.arrayBuffer());
      const [buffer,dry]=await Promise.all([decode(rendered.blob),compare?decode(rendered.dry):null]);
      if(!valid())return stop();
      src=ctx.createBufferSource();
      if(compare) {
        if(buffer.length!==dry.length)throw Error("mix-length");
        const pair=ctx.createBuffer(2,buffer.length,buffer.sampleRate);
        pair.copyToChannel(buffer.getChannelData(0),0);
        pair.copyToChannel(dry.getChannelData(0),1);
        src.buffer=pair;
        splitter=ctx.createChannelSplitter(2);
        wetGain=ctx.createGain();dryGain=ctx.createGain();
        wetGain.gain.value=side==="wet"?1:0;dryGain.gain.value=1-wetGain.gain.value;
        src.connect(splitter);
        splitter.connect(wetGain,0);splitter.connect(dryGain,1);
        wetGain.connect(ctx.destination);dryGain.connect(ctx.destination);
      } else {
        src.buffer=buffer;
        src.connect(ctx.destination);
      }
      const local=start-base*unit;
      if(mode==="loop") {
        src.loop=true;src.loopStart=local;src.loopEnd=local+span;
      }
      src.onended=()=>stop();
      began=ctx.currentTime;
      src.start(began,local);
      src.stop(began+span*(src.loop?8:1));
      clearTimeout(timer);
    };
    timer=setTimeout(()=>stop("這次未能啟動試聽。"),exporting?36000:15000);
    // Defer callbacks for rests and missing tracks until the panel has
    // installed its cancellation handle. The gesture is still current.
    Promise.resolve().then(()=>{if(valid())return launch();stop();})
      .catch(()=>stop(exporting?"無法匯出這條音軌。":"無法播放這段試聽。"));
    return {mode,stop,switchMix,position:()=>{
      if(!src||!ctx||closed)return null;
      return (start+(Math.max(0,ctx.currentTime-began)%span))/unit;
    }};
  }
  function download(p,kind) {
    if (!current()||!p?.rights||!p.blob) return false;
    const midi=kind==="midi";
    if (midi&&!p.res.midi) return false;
    const blob=midi?new Blob([p.res.midi],{type:"audio/midi"}):p.blob;
    const a=document.createElement("a");
    a.href=URL.createObjectURL(blob);
    a.download=String(p.song.title||"餘溫").replace(/[\\/:*?"<>|\p{Cc}]/gu," ").trim().slice(0,45)+"."+
      (midi?"mid":/wav/i.test(blob.type)?"wav":/ogg/i.test(blob.type)?"ogg":"mp3");
    try { a.click(); } finally { setTimeout(()=>URL.revokeObjectURL(a.href),2000); }
    return true;
  }
  window.WarmthSinging=Object.freeze({settings,save,validate,defaults,styles,modes,languages,genres,colors,
    intent,request,voiceStyle,adjust,perform,download,audition,parts,muted,audible,edit,syllables,cue,sequence,sections,passage,fromTake,maxSections});
})();
