// Private phonetic underlay for the local synthesizer. No speech service,
// microphone, original lyrics, or settings are needed to pronounce a score.
// Only a short ASCII reading per note survives the one-time editor.
import {makeIndex} from "./finder/pinyin.mjs";

const mora=new Map();
for(const [glyphs,onset] of [
  ["あいうえお",""],["かきくけこ","k"],["がぎぐげご","g"],
  ["さしすせそ","s"],["ざじずぜぞ","z"],["たちつてと","t"],["だぢづでど","d"],
  ["なにぬねの","n"],["はひふへほ","h"],["ばびぶべぼ","b"],["ぱぴぷぺぽ","p"],
  ["まみむめも","m"],["らりるれろ","r"],["や_ゆ_よ","y"],["わゐ_ゑを","w"]
]){
  [...glyphs].forEach((ch,i)=>{if(ch!=="_")mora.set(ch,onset+"aiueo"[i]);});
}
for(const [letter,sound] of Object.entries({
  し:"shi",ち:"chi",つ:"tsu",ぢ:"ji",じ:"ji",づ:"zu",ふ:"fu",を:"o",ゔ:"vu",ん:"n"
})) mora.set(letter,sound);
const small={"ゃ":"a","ゅ":"u","ょ":"o","ぁ":"a","ぃ":"i","ぅ":"u","ぇ":"e","ぉ":"o"};
const onset="g g n d d r m b p s s - j j ch k t p h".split(" ");
const vowel="a ae ya ya e e ye ye o wa wae we yo u wo we wi yu eu ui i".split(" ");
const tail="- k k k n n n t l k m l l l p l m p p t t ng t t k t p t".split(" ");
const hiragana=ch=>/[ァ-ヶ]/.test(ch)?String.fromCodePoint(ch.codePointAt(0)-96):ch;
function korean(ch) {
  const i=ch.codePointAt(0)-44032;
  return (onset[Math.floor(i/588)]+vowel[Math.floor(i/28)%21].replace("w","u").replace("y","i")+tail[i%28]).replace(/-/g,"");
}
const valid=/^(?:(?:hm|m|ng|(?:gw|kw|ng|[bpmfdtnlgkhwzcsj])?(?:a(?:a?[iumnptk]|a?ng|a)?|e(?:[ikntu]|ng|o[int])?|i(?:[kmnptu]|ng)?|o(?:e(?:k|ng)?|[ikntu]|ng)?|u(?:[iknt]|ng)?|yu[nt]?))[1-6]|ng|n|m|(?:[bpmfdtnlgkhjqxrzcsywv]|sh|ch|zh|ts|ng|kh|th|ph|[kgbpmnhdr]y)?[aiueov]{1,3}(?:ng|[nmrlptk])?)$/;
function latin(text) {
  return text.toLowerCase().replace(/ü/gu,"v").normalize("NFD")
    .replace(/u[\p{M}]*\u0308/gu,"v").replace(/\p{M}/gu,"")
    .replace(/[0-9]$/,"").replace(/([gkdthpb])w(?=[aeoi])/,"$1u");
}
// Cantonese tones survive as Jyutping numbers in the score. Only
// the local synthesizer approximates the nucleus and tone contour.
const variants={樂:"ngok6",行:"hong4",長:"zoeng2",重:"cung4 zung6",朝:"ziu1",彈:"taan4",還:"waan4",覺:"gaau3",數:"sou2",空:"hung3",便:"pin4",轉:"zyun3",種:"zung3",為:"wai6",更:"gang3",和:"wo4"};
export function jyutIndex(data){
  const map=new Map();
  if(data?.syllables?.length!==1869)throw Error("jyutping");
  for(const [sound,glyphs] of data.syllables){
    if(!valid.test(sound)||!/[1-6]$/.test(sound)||typeof glyphs!=="string")throw Error("jyutping");
    const single={sounds:[sound]};
    for(const glyph of glyphs){
      const more=variants[glyph];
      map.set(glyph,more?{sounds:[sound,...more.split(" ")]}:single);
    }
  }
  if(map.size!==29936)throw Error("jyutping");
  return map;
}
function yueSounds(sounds,chars,i){
  const pair=chars[i-1]+chars[i],following=chars[i]+chars[i+1];
  // A few frequent compounds. Always let the singer override.
  const first=({音樂:"ngok6",銀行:"hong4",成長:"zoeng2",睡覺:"gaau3"})[pair]||
    ({樂器:"ngok6",樂隊:"ngok6",行業:"hong4",重來:"cung4",重新:"cung4",重複:"cung4",長大:"zoeng2",朝早:"ziu1",彈琴:"taan4",種子:"zung2"})[following];
  return first?[first,...sounds]:sounds;
}
// Tâi-lô input is already segmented. The practice synth approximates
// nasalisation with a coda, glottal stops with a short release.
function tai(text){
  return latin(text).replace(/^tsh/,"ch").replace(/h$/,"t")
    .replace(/nnt$/,"t").replace(/nn$/,"ng").replace(/oo/,"o");
}

// The spelling never leaves the editor. Read one fixed, signed-off
// document, not a word-specific URL. Binary search avoids keeping
// 124,919 JS keys and arrays alive in an active call.
let english;
export async function englishIndex(bytes) {
  if(bytes.byteLength!==801566)throw Error("cmu");
  const sha=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
  const hash=Array.from(sha,b=>b.toString(16).padStart(2,"0")).join("");
  if(hash!=="71c99d0fbf51f15aea06b6680a50afac301f11728aefb3e5b391a62f0d566ded")throw Error("cmu");
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  const data=await new Response(stream).text();
  const mark="\n@WARMTH-CMU-1\n",symbols=data.indexOf(mark)+mark.length;
  const first=data.indexOf("\n",symbols)+1;
  const codes=data.slice(symbols,first-1).split(" ");
  if(data.length!==2047248||codes.length!==69)throw Error("cmu");
  return word=>{
    const target=word.toLowerCase().replaceAll("’","'");
    let lo=first,hi=data.length;
    while(lo<hi){
      const i=data.lastIndexOf("\n",((lo+hi)>>1)-1)+1;
      const split=data.indexOf(" ",i),key=data.slice(i,split);
      if(key>target)hi=i;
      else{
        lo=data.indexOf("\n",split)+1;
        if(key===target){
          return data.slice(split+1,lo-1).split("|")
            .map(seq=>englishNotes(Array.from(seq,x=>codes[x.charCodeAt(0)-48])));
        }
      }
    }
    return [];
  };
}
const clusters=new Set(("bl br bw by dr dw dy fl fr fy gl gr gw gy kl kr kw ky ly my ny pl pr py " +
  "sk sl sm sn sp st sw sy tr tw ty vy shr thr thw skl skr skw sky spl spr spy str sty").split(" "));
const consonant=token=>token==="HH"?"h":token==="JH"?"j":token.toLowerCase();
// One vowel nucleus per note. Split consonant clusters at the longest
// common English onset. Keep the dictionary's stress on the nucleus.
function englishNotes(sounds){
  const syllables=[];
  let onset="",vowel="",middle=[];
  for(const token of sounds){
    if(!/\d$/.test(token)){middle.push(consonant(token));continue;}
    let split=0;
    if(vowel){
      split=middle.length;
      while(split>0&&(split===middle.length?middle.at(-1)!=="ng":clusters.has(middle.slice(split-1).join(""))))split--;
      syllables.push(onset+vowel+middle.slice(0,split).join(""));
    }
    onset=middle.slice(split).join("");
    vowel=token;
    middle=[];
  }
  syllables.push(onset+vowel+middle.join(""));
  return syllables;
}
async function englishSounds(){
  return english??=fetch(new URL("./finder/cmu-en.bin",import.meta.url),{
    credentials:"omit",referrerPolicy:"no-referrer",mode:"same-origin",redirect:"error"
  }).then(r=>{if(!r.ok)throw Error();return r.arrayBuffer();})
    .then(englishIndex).catch(e=>{english=null;throw e;});
}
let dictionary,cantonese;
function readings(mode){
  if(mode==="en")return englishSounds();
  if(mode==="yue"){
    return cantonese??=fetch(new URL("./finder/jyutping.json",import.meta.url),{
      credentials:"omit",referrerPolicy:"no-referrer",mode:"same-origin",redirect:"error"
    }).then(r=>{if(!r.ok)throw Error();return r.json();}).then(jyutIndex).catch(e=>{
      cantonese=null;throw e;
    });
  }
  // The request URL is fixed. Never put user text in a request or log.
  if(!dictionary) dictionary=fetch(new URL("./finder/readings.json",import.meta.url),{
    credentials:"omit",referrerPolicy:"no-referrer"
  }).then(r=>{if(!r.ok)throw Error();return r.json();}).then(makeIndex).catch(e=>{
    dictionary=null;throw e;
  });
  return dictionary;
}
export async function parsePhrase(value,load=readings,mode="zh",selected={}) {
  const raw=value.normalize("NFKC").trim();
  if(raw.length>256)return {error:"請縮短這一段歌詞。"};
  const parts=[],chars=Array.from(raw),variants=[];
  let index,lookup;
  if(mode==="en"&&/[A-Za-z]/.test(raw)){
    try {lookup=await load("en");}
    catch{return {error:"英文讀音表無法載入，請檢查網路和瀏覽器支援。"};}
  }
  if(/\p{Script=Han}/u.test(raw)){
    if(mode==="nan")return {error:"台語請直接輸入台羅，音節之間用空格或連字號。"};
    try {index=await load(mode==="en"?"zh":mode);}
    catch {return {error:"本機讀音表尚未就緒。可先用空格分開的拼音。"};}
  }
  const unsupported=ch=>({error:"「"+ch+"」"+(mode==="yue"?"請改用粵拼和 1–6 聲調數字。":
    mode==="nan"?"請檢查台羅，音節用空格分開。":"需要改用拼音或假名。")});
  for(let i=0;i<chars.length;i++){
    const letter=chars[i],c=hiragana(letter);
    if(/^[\s.,!?、。…・·，！？~—:;\-]$/u.test(c))continue;
    let text=letter,choices;
    if(lookup&&/[a-zA-Z]/.test(c)){
      while(/^[a-zA-Z]$/.test(chars[i+1]||"")||/^['’]$/.test(chars[i+1]||"")&&/^[a-zA-Z]$/.test(chars[i+2]||""))text+=chars[++i];
      const options=lookup(text);
      if(!options.length)return {error:"英文讀音表找不到「"+text+"」。請檢查拼字或換個詞。"};
      const pick=Number.isInteger(selected[i])&&options[selected[i]]?selected[i]:0;
      if(options.length>1)variants.push({word:text,key:i,pick,options});
      for(const [j,sound] of options[pick].entries()){
        parts.push({text:j?"· "+(j+1):text,choices:[sound]});
      }
      if(parts.length>32&&!variants.length)return {error:"每段最多可填 32 個音節。"};
      continue;
    }
    if(mora.has(c)){
      let phone=mora.get(c),next=hiragana(chars[i+1]||"");
      if(small[next]&&c!=="ん"){
        const base=phone.slice(0,-1);
        phone=base+(phone.endsWith("i")&&/^[kgnhbpmr]$/.test(base)?"y":"")+small[next];
        text+=chars[++i];
      }
      choices=[phone];
    }else if(c==="ー"&&parts.length) {
      const previous=parts.at(-1).choices[0];
      choices=[previous.match(/[aiueov](?!.*[aiueov])/)?.[0]||"n"];
    }else if(c==="っ") {
      // A small tsu shortens the previous mora. Leave the next attack
      // on its original beat instead of creating a new voiced note.
      if(!parts.length)return unsupported(letter);
      const prev=parts.at(-1);
      prev.choices=prev.choices.map(x=>x.replace(/[aiueov]$/,"$&t"));
      prev.text+=letter;
      continue;
    }else if(/[가-힣]/u.test(c)) choices=[korean(c)];
    else if(index?.has(c)){
      const sounds=index.get(c).sounds;
      choices=mode==="yue"?yueSounds(sounds,chars,i):sounds.map(latin);
    }
    else if(mode!=="en"&&/\p{Script=Latin}/u.test(c)){
      while(/^[\p{Script=Latin}\p{M}\d]$/u.test(chars[i+1]||""))text+=chars[++i];
      choices=[mode==="nan"?tai(text):mode==="yue"&&/\d$/.test(text)?text.toLowerCase():latin(text)];
    }else return unsupported(letter);
    choices=[...new Set(choices.filter(s=>valid.test(s)))];
    if(!choices.length)return unsupported(text);
    parts.push({text,choices});
    if(parts.length>32&&!variants.length)return {error:"每段最多可填 32 個音節。"};
  }
  if(parts.length>32)return {error:"每段最多可填 32 個音節。",variants};
  return variants.length?{parts,variants}:{parts};
}

// This editor is a child of the call panel's lifetime. Discard all text
// if the call, account or selected score changes during a dictionary load.
export function openDiction({owner,score,index,lane,current,apply,closed}){
  const dialog=document.createElement("dialog");
  const slots=score.notes.slice(index).filter(n=>!(n.rests&(1<<lane))&&n.strength);
  const name=lane===0?"主旋律":"和聲";
  let revision=0,done=false,choices=[],selected={};
  dialog.className="wcp wcp-diction"+(owner.classList.contains("night")?" night":"");
  dialog.setAttribute("aria-labelledby","wd-title");
  dialog.innerHTML='<div class="wd-head"><button type="button" data-cancel>取消</button>'+
    '<h2 id="wd-title">逐音配詞</h2><button type="button" data-apply disabled>填入</button></div>'+
    '<div class="wcp-body"><div class="wcp-block"><div class="wcp-stack">'+
    '<label class="wcp-line" for="wd-text">'+name+' · 從第 '+(index+1)+' 音開始<output></output></label>'+
    '<label class="wcp-row">字音<select id="wd-lang" aria-label="配詞字音"><option value="zh">華語 · 拼音</option><option value="yue">粵語 · 粵拼</option><option value="nan">台語 · 台羅</option><option value="en">英語 · 音節</option></select></label>'+
    '<textarea id="wd-text" rows="3" maxlength="256" autocomplete="off" autocapitalize="none" spellcheck="false" '+
    'placeholder="輸入漢字、假名、韓文或拼音"></textarea>'+
    '<small class="wd-guide"></small><div class="wd-variants"></div>'+
    '<div class="wd-parts"></div><span class="wd-hint" role="status"></span>'+
    '</div></div><div class="wcp-block"><label class="wd-consent">'+
    '<input type="checkbox">這是我的原創歌詞，且有權用於演唱</label></div>'+
    '<p class="wcp-note">本機合成練習，讀音為近似值。樂譜和 MIDI 會保留拼讀音節。歌房不帶入自訂讀音。</p></div>';
  const pick=s=>dialog.querySelector(s);
  const input=pick("textarea"),list=pick(".wd-parts"),check=pick("input"),ok=pick("[data-apply]");
  const variants=pick(".wd-variants"),guide=pick(".wd-guide");
  const guideDefault="每個音節佔一個音符，自動跳過休止。拼音用空格分開，多音字可以選讀音。";
  guide.textContent=guideDefault;
  const active=()=>!done&&dialog.open&&current();
  const update=()=>{ok.disabled=!(choices.length&&choices.length<=slots.length&&check.checked);};
  const counter=n=>{pick("output").textContent=n+" / "+slots.length;};
  function dismiss(){
    if(done)return;
    done=true;revision++;input.value="";list.replaceChildren();variants.replaceChildren();choices=[];selected={};
    if(dialog.open)dialog.close();
    dialog.remove();
    closed();
  }
  async function preview(){
    const n=++revision;
    check.checked=false;choices=[];update();
    list.replaceChildren();variants.replaceChildren();counter(0);
    const status=pick(".wd-hint");status.textContent="";
    const mode=pick("#wd-lang").value;
    guide.textContent=mode==="en"?"美式讀音，每個音節佔一音。1 主重音、2 次重音、0 輕音。首次輸入英文時載入約 802 KB 的本機詞典。":guideDefault;
    input.placeholder=mode==="en"?"輸入英文，可混合漢字、假名和韓文":mode==="nan"?"lí hó · Tâi-uân":mode==="yue"?"輸入漢字或粵拼，如 nei5 hou2":"輸入漢字、假名、韓文或拼音";
    if(mode==="en"&&/[a-z]/i.test(input.value)&&!english)status.textContent="正在載入英語讀音表…";
    const {parts,error,variants:alternates}=await parsePhrase(input.value,readings,mode,selected);
    if(!active()||n!==revision)return;
    status.textContent=error||"";
    for(const {key,word,pick,options} of alternates||[]){
      const label=document.createElement("label"),select=document.createElement("select");
      label.className="wcp-row";
      label.append(word,select);
      select.setAttribute("aria-label",word+" 的讀音");
      for(const [j,option] of options.entries())select.append(new Option(option.join(" · "),j));
      select.value=String(pick);
      select.onchange=async()=>{
        selected[key]=Number(select.value);
        await preview();
        if(active())variants.querySelectorAll("select")[alternates.findIndex(v=>v.key===key)]?.focus({preventScroll:true});
      };
      variants.append(label);
    }
    if(error)return;
    counter(parts.length);
    if(parts.length>slots.length){
      status.textContent="還差 "+(parts.length-slots.length)+" 個音符。可先切分音符或換個起點。";
      return;
    }
    choices=parts.map(p=>p.choices[0]);
    for(const [i,p] of parts.entries()){
      const el=document.createElement("label"),glyph=document.createElement("b");
      glyph.textContent=p.text;el.append(glyph);
      if(p.choices.length>1){
        const select=document.createElement("select");
        select.setAttribute("aria-label","第 "+(i+1)+" 音，"+p.text+"的讀音");
        for(const sound of p.choices)select.append(new Option(sound,sound));
        select.onchange=()=>{choices[i]=select.value;check.checked=false;update();};
        el.append(select);
      }else{
        const sound=document.createElement("span");sound.textContent=choices[i];el.append(sound);
      }
      list.append(el);
    }
    update();
  }
  input.oninput=pick("#wd-lang").onchange=()=>{selected={};preview();};
  check.onchange=update;
  ok.onclick=()=>{
    if(active()&&!ok.disabled){const result=choices.slice();dismiss();apply(result);}
  };
  pick("[data-cancel]").onclick=dismiss;
  dialog.oncancel=e=>{e.preventDefault();dismiss();};
  dialog.onclose=dismiss;
  counter(0);
  document.body.append(dialog);
  try{dialog.showModal();input.focus();}catch(e){dismiss();throw e;}
  return dismiss;
}
