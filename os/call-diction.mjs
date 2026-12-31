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
const valid=/^(?:ng|n|m|(?:[bpmfdtnlgkhjqxrzcsywv]|sh|ch|zh|ts|ng|kh|th|ph|[kgbpmnhdr]y)?[aiueov]{1,3}(?:ng|[nmrlptk])?)$/;
function latin(text) {
  return text.toLowerCase().replace(/ü/gu,"v").normalize("NFD")
    .replace(/u[\p{M}]*\u0308/gu,"v").replace(/\p{M}/gu,"")
    .replace(/[0-9]$/,"").replace(/([gkdthpb])w(?=[aeoi])/,"$1u");
}
let dictionary;
function readings(){
  // The request URL is fixed. Never put user text in a request or log.
  if(!dictionary) dictionary=fetch(new URL("./finder/readings.json",import.meta.url),{
    credentials:"omit",referrerPolicy:"no-referrer"
  }).then(r=>{if(!r.ok)throw Error();return r.json();}).then(makeIndex).catch(e=>{
    dictionary=null;throw e;
  });
  return dictionary;
}
export async function parsePhrase(value,load=readings) {
  const raw=value.normalize("NFKC").trim();
  if(raw.length>256)return {error:"請縮短這一段歌詞。"};
  const parts=[],chars=Array.from(raw);
  let index;
  if(/[\u3400-\u9fff]/u.test(raw)){
    try {index=await load();}
    catch {return {error:"本機讀音表尚未就緒。可先用空格分開的拼音。"};}
  }
  const unsupported=ch=>({error:"「"+ch+"」需要改用拼音或假名。"});
  for(let i=0;i<chars.length;i++){
    const letter=chars[i],c=hiragana(letter);
    if(/^[\s.,!?、。…・·，！？~—:;\-]$/u.test(c))continue;
    let text=letter,choices;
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
    else if(index?.has(c)) choices=index.get(c).sounds.map(latin);
    else if(/\p{Script=Latin}/u.test(c)){
      while(/^[\p{Script=Latin}\p{M}\d]$/u.test(chars[i+1]||""))text+=chars[++i];
      choices=[latin(text)];
    }else return unsupported(letter);
    choices=[...new Set(choices.filter(s=>valid.test(s)))];
    if(!choices.length)return unsupported(text);
    parts.push({text,choices});
    if(parts.length>32)return {error:"每段最多可填 32 個音節。"};
  }
  return {parts};
}

// This editor is a child of the call panel's lifetime. Discard all text
// if the call, account or selected score changes during a dictionary load.
export function openDiction({owner,score,index,lane,current,apply,closed}){
  const dialog=document.createElement("dialog");
  const slots=score.notes.slice(index).filter(n=>!(n.rests&(1<<lane))&&n.strength);
  const name=lane===0?"主旋律":"和聲";
  let revision=0,done=false,choices=[];
  dialog.className="wcp wcp-diction"+(owner.classList.contains("night")?" night":"");
  dialog.setAttribute("aria-labelledby","wd-title");
  dialog.innerHTML='<div class="wd-head"><button type="button" data-cancel>取消</button>'+
    '<h2 id="wd-title">逐音配詞</h2><button type="button" data-apply disabled>填入</button></div>'+
    '<div class="wcp-body"><div class="wcp-block"><div class="wcp-stack">'+
    '<label class="wcp-line" for="wd-text">'+name+' · 從第 '+(index+1)+' 音開始<output></output></label>'+
    '<textarea id="wd-text" rows="3" maxlength="256" autocomplete="off" autocapitalize="none" spellcheck="false" '+
    'placeholder="輸入漢字、假名、韓文或拼音"></textarea>'+
    '<small>每個音節佔一個音符，自動跳過休止。拼音用空格分開，多音字可以選讀音。</small>'+
    '<div class="wd-parts"></div><span class="wd-hint" role="status"></span>'+
    '</div></div><div class="wcp-block"><label class="wd-consent">'+
    '<input type="checkbox">這是我的原創歌詞，且有權用於演唱</label></div>'+
    '<p class="wcp-note">本機合成練習，讀音為近似值。樂譜和 MIDI 會保留拼讀音節。歌房不帶入自訂讀音。</p></div>';
  const pick=s=>dialog.querySelector(s);
  const input=pick("textarea"),list=pick(".wd-parts"),check=pick("input"),ok=pick("[data-apply]");
  const active=()=>!done&&dialog.open&&current();
  const update=()=>{ok.disabled=!(choices.length&&choices.length<=slots.length&&check.checked);};
  const counter=n=>{pick("output").textContent=n+" / "+slots.length;};
  function dismiss(){
    if(done)return;
    done=true;revision++;input.value="";list.replaceChildren();choices=[];
    if(dialog.open)dialog.close();
    dialog.remove();
    closed();
  }
  async function preview(){
    const n=++revision;
    check.checked=false;choices=[];update();
    list.replaceChildren();counter(0);
    const status=pick(".wd-hint");status.textContent="";
    const {parts,error}=await parsePhrase(input.value);
    if(!active()||n!==revision)return;
    if(error){status.textContent=error;return;}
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
  input.oninput=preview;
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
