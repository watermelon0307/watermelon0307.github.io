/* Shared, optional phrase book for AI calls and 語伴學院.
 * No audio input. The only outgoing requests are same-origin course files.
 * The study set never becomes part of the chat prompt or the call transcript. */
const key="warmth.local.call.cards.v1", normal=v=>String(v||"").normalize("NFKC").toLowerCase().replace(/\s+/gu," ").trim();
const clean=(s,max=800)=>String(s||"").replace(/[\p{Cc}]/gu," ").trim().slice(0,max);
const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const root=loc=>String(loc||"").split("-")[0].toLowerCase();
const lang=id=>{
  try {return globalThis.WarmthPolyglot?.name(id)||new Intl.DisplayNames("zh-Hant",{type:"language"}).of(id);}
  catch {return clean(id,30)||"原文";}
};
const normalizeLocale=id=>{
  try {return Intl.getCanonicalLocales(id)[0]||"und";}catch {return "und";}
};
const same=(a,b)=>a.locale===b.locale&&normal(a.text)===normal(b.text);
const uid=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4)),n=>n.toString(36)).join("-");
function inCall() {
  try {return !!(globalThis.YWCall||window.parent?.YWCall)?.state?.id;}
  catch { return true; }
}
const active=()=>globalThis.YWIdn?.isCurrent?.()!==false&&globalThis.WOS?.isCurrentProfile?.()!==false&&globalThis.ywLock?.writable?.()!==false;
function read() {
  if (!active()) throw Error("帳號已切換");
  const list=JSON.parse(localStorage.getItem(key)||"[]");
  if (!Array.isArray(list)||!list.every(c=>c?.id&&typeof c.text==="string"&&typeof c.locale==="string"))
    throw Error("請保留原來的卡片資料，這次無法寫入。");
  return list;
}
function write(list) {
  if (!active()) throw Error("帳號已切換");
  const json=JSON.stringify(list);
  localStorage.setItem(key,json);
  if(localStorage.getItem(key)!==json) throw Error("儲存失敗");
}
export const cards=()=>read().sort((a,b)=>b.at-a.at);
export function keep(input) {
  const list=read();
  const text=clean(input.text),sub=clean(input.sub);
  if(!text) throw Error("請輸入原文");
  const data={text,sub,locale:normalizeLocale(input.locale),reading:clean(input.reading,128),level:clean(input.level,32)};
  const old=list.find(c=>c.id===input.id);
  if(input.id&&(!old||input.at!==old.at))throw Error("卡片已變更，重新打開後再試。");
  if (list.some(c=>c!==old&&same(data,c)))throw Error("這句已經收藏。");
  const entry=old||{id:uid(),due:0,step:0};
  Object.assign(entry,data,{at:Date.now()});
  if(!old) list.unshift(entry);
  write(list);return entry;
}
export function forget(item) {
  const list=read(),n=list.findIndex(t=>t.id===item.id&&t.at===item.at);
  if(n<0) throw Error("卡片已變更。");
  list.splice(n,1);write(list);
}
export function grade(item,known,now=Date.now()) {
  const list=read(),saved=list.find(t=>t.id===item.id&&t.at===item.at);
  if(!saved)throw Error("卡片已變更。");
  saved.step=known?Math.min(6,(saved.step||0)+1):0;
  saved.due=now+(known?[0,1,3,7,14,30,60][saved.step]*86400000:600000);
  saved.at=now;
  write(list);
  return saved;
}
function hasCourse() {
  try {
    return ["warmth.store.owned","warmth.owned"].some(key=>{
      const list=JSON.parse(localStorage.getItem(key)||"null");
      return Array.isArray(list)?list.includes("academy-full"):!!list?.["academy-full"];
    });
  } catch {return false;}
}
const banks=new Map();
async function bank(id,signal) {
  if(!globalThis.AcademyIndex||!globalThis.YWQuestions) await Promise.all([
    globalThis.AcademyIndex||import("./academy-index.js"),
    globalThis.YWQuestions||import("./academy/questions.js")
  ]);
  if(!Object.hasOwn(AcademyIndex,id)||signal.aborted)return [];
  if(banks.has(id))return banks.get(id);
  const response=await fetch(new URL("./academy/"+id+".json",import.meta.url),{signal,credentials:"omit"});
  if(!response.ok)throw Error("教材目前無法載入。");
  const doc=await YWQuestions.read(response,id,AcademyIndex[id]);
  if(signal.aborted)return [];
  // Use the same chapter and entitlement data as Academy.html. Keep
  // dictionaries, never the phrase that was looked up, across dialogs.
  const chs=YWQuestions.library().lessons(id,doc).chs.map(ch=>({
    free:ch.free,words:ch.vocab,grammar:ch.grammar,label:ch.n
  }));
  banks.set(id,chs);
  if(banks.size>3)banks.delete(banks.keys().next().value);
  return chs;
}
const courses=new Set(["ja","ko","en","zh","fr","de","it","es","id","pt","ru","th","vi"]);
function languages(text,locale) {
  const set=new Set([root(locale)]);
  if(/[\u3040-\u30ff]/u.test(text))set.add("ja");
  if(/\p{Script=Hangul}/u.test(text))set.add("ko");
  if(!["de","es","fr","id","vi","pt","it"].includes(root(locale))&&/[a-z]{3,}/i.test(text))set.add("en");
  return Array.from(set).filter(k=>courses.has(k)).slice(0,3);
}
function chapterLevel(id,lv) {
  if(!lv||lv==="intro")return "入門";
  if(id==="ko")return "TOPIK "+lv+" 級";
  if(id==="ja")return "JLPT "+lv;
  return String(lv);
}
export function matches(text,id,chs,owned=false) {
  const t=normal(text),out=[],rules=[];
  const tokens=new Set(t.split(/[^\p{L}\p{N}’'-]/u).filter(Boolean));
  const east=/^(ja|ko|zh|th)$/.test(id);
  for(const ch of chs) {
    if(!owned&&!ch.free)continue;
    for(const v of ch.words) {
      const s=normal(v.w);
      if(!s)continue;
      let hit=east?t.includes(s):tokens.has(s)||s.includes(" ")&&(" "+t+" ").includes(" "+s+" ");
      if(id==="ko"&&s.length>2&&s.endsWith("다")&&!hit) hit=t.includes(s.slice(0,-1));
      if(!hit||out.some(x=>x.text===v.w))continue;
      out.push({text:v.w,reading:v.r||"",sub:v.m||"",level:chapterLevel(id,v.lv),locale:id,example:v.ex||""});
    }
    for(const g of ch.grammar) {
      if(!g.pat||!g.e)continue;
      const variants=normal(g.pat).replace(/[~～…]/gu,"").split(/[／/]/u).map(s=>s.trim());
      if(variants.some(s=>s.length>=2&&t.includes(s)))rules.push({pat:g.pat,e:g.e});
    }
  }
  out.sort((a,b)=>b.text.length-a.text.length);
  return {words:out.slice(0,16),grammar:rules.slice(0,2)};
}
export async function lookup(text,locale,signal,owned=false) {
  const ids=languages(text,locale);
  const sets=await Promise.all(ids.map(async id=>matches(text,id,await bank(id,signal),owned||hasCourse())));
  return {supported:!!ids.length,words:sets.flatMap(x=>x.words),grammar:sets.flatMap(x=>x.grammar)};
}
function phrase(input) {
  const locale=normalizeLocale(input.locale);
  const guess=globalThis.WarmthPolyglot?.detect(input.text,locale,{dialect:true,mixed:true});
  return {...input,id:undefined,text:clean(input.text),sub:clean(input.sub),locale:guess&&!guess.uncertain?guess.primary:locale};
}
const btn=(id,t,cls="")=>'<button type="button" class="'+cls+'" data-act="'+id+'">'+esc(t)+'</button>';
const dirs=(id,icon,title)=>'<button class="cs-dir" type="button" data-act="'+id+'" aria-label="'+title+'"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+icon+'"/></svg></button>';
let opened;
export function sheetStyle() {
  if(document.getElementById("cs-css"))return;
  const css=document.createElement("link");
  css.rel="stylesheet";css.id="cs-css";
  css.href=new URL("./call-study.css",import.meta.url).href;
  document.head.appendChild(css);
}
export function openStudy({phrases=[],allowed=active,owned=false,signal}={}) {
  if(!active()||!allowed()||signal?.aborted)return;
  opened?.();
  const back=document.activeElement;
  let host;
  try {host=window.top?.document?.documentElement;} catch {host=null;}
  sheetStyle();
  const box=document.createElement("dialog"),abort=new AbortController(),opt={signal:abort.signal};
  box.className="cs-dialog";box.setAttribute("aria-labelledby","cs-title");
  box.innerHTML='<header><div><small>WARMTH ACADEMY</small><h2 id="cs-title">通話複習卡</h2></div>'+
    dirs("close","M6 6L18 18M18 6L6 18","關閉")+'</header><nav aria-label="通話學習"></nav>'+
    '<div class="cs-scroll" tabindex="-1"></div><footer role="status" aria-live="polite"></footer>';
  const $=s=>box.querySelector(s),place=$(".cs-scroll"),status=$("footer");
  let mode=phrases.length?"call":"collection",index=0,item,words=[],editing=false,revealed=false,removing=false,job,speech;
  const incoming=phrases.filter(x=>x?.text).map(phrase).reverse();
  let library;
  try {library=cards();} catch {library=[];}
  const valid=()=>box.isConnected&&!abort.signal.aborted&&active()&&allowed()&&!signal?.aborted;
  function stopAudio() {
    if(speech) {
      speech.onend=speech.onerror=null;
      if(speechSynthesis.speaking||speechSynthesis.pending)speechSynthesis.cancel();
      speech=null;
    }
  }
  function close() {
    if(abort.signal.aborted)return;
    stopAudio();job?.abort();abort.abort();
    host?.removeAttribute("data-warmth-cards");
    if(opened===close)opened=null;
    box.close();box.remove();if(back?.isConnected)back.focus({preventScroll:true});
  }
  const notify=message=>{status.textContent=message;};
  const safe=fn=>{try{return fn();}catch(e){notify(e instanceof DOMException?"無法儲存，請檢查本機空間。":e.message);}};
  const choose=()=>mode==="call"?incoming:mode==="review"?library.filter(x=>x.due<=Date.now()).sort((a,b)=>a.due-b.due):library;
  function inspect() {
    const area=$(".cs-dictionary");
    if(!item||!area)return;
    const controller=job=new AbortController();
    area.textContent="查詢語伴學院教材…";
    lookup(item.text,item.locale,controller.signal,owned).then(data=>{
      if(!valid()||job!==controller||controller.signal.aborted)return;
      words=data.words;
      if(!data.supported||!words.length&&!data.grammar.length) {
        area.textContent=data.supported?"可用教材中沒有相符條目，仍可手動選詞收藏。":"此語言尚無對應教材，可以自訂詞卡。";
        return;
      }
      area.innerHTML='<h3>教材對照</h3><small>等級依學院自編教材推估，僅供練習。</small>'+
        words.map((w,i)=>'<button type="button" data-word="'+i+'"><span><b lang="'+esc(w.locale)+'">'+esc(w.text)+'</b> '+
          '<small>'+esc(w.reading)+'</small><br>'+esc(w.sub)+'</span><small>'+esc(w.level)+'</small></button>').join("")+
        data.grammar.map(g=>'<article><b>'+esc(g.pat)+'</b><p>'+esc(g.e)+'</p></article>').join("");
    },()=>{ if(valid()&&job===controller)area.textContent="暫時讀不到教材，仍可手動選詞收藏。"; });
  }
  function form(entry) {
    job?.abort();stopAudio();notify("");
    editing=true;
    const code=normalizeLocale(entry.locale);
    const opts=Array.from(new Set([code,...Object.keys(globalThis.WarmthPolyglot?.catalogue||{}),"ja-JP","ko-KR","zh-TW","en-US","fr-FR","de-DE","es-ES"]));
    place.innerHTML='<form><h3>'+(entry.id?"編輯複習卡":"新增複習卡")+'</h3><label>原文<textarea name="text" rows="3" maxlength="800" required dir="auto">'+esc(entry.text)+
      '</textarea></label><label>語言<select name="locale">'+opts.map(v=>'<option value="'+esc(v)+'">'+esc(lang(v))+'</option>').join("")+
      '</select></label><label>讀音<input name="reading" value="'+esc(entry.reading)+'" maxlength="128"></label>'+
      '<label>譯文或筆記<textarea name="sub" dir="auto" rows="3" maxlength="800">'+esc(entry.sub)+'</textarea></label>'+
      (entry.example?'<p>'+esc(entry.example)+'</p>':"")+'<div class="cs-actions">'+btn("back","取消")+'<button type="submit" class="main">儲存</button></div></form>';
    place.scrollTop=0;
    $("form").onsubmit=ev=>{
      ev.preventDefault();if(!valid())return close();
      const values=Object.fromEntries(new FormData(ev.target));
      if(!values.text.trim())return notify("請輸入想收藏的內容。");
      safe(()=>{
        const card=keep({...entry,...values,level:entry.text===values.text&&entry.locale===values.locale?entry.level:""});
        library=cards();mode="collection";index=library.findIndex(v=>v.id===card.id);
        render();notify("已儲存在本機，可到語伴學院複習。");
      });
    };
  }
  function render() {
    if(!valid())return close();
    job?.abort();stopAudio();editing=removing=revealed=false;
    words=[];notify("");
    $("nav").innerHTML=(incoming.length?btn("call","本通話",mode==="call"?"picked":""):"")+
      btn("collection","收藏 "+library.length,mode==="collection"?"picked":"")+
      btn("review","複習 "+library.filter(w=>w.due<=Date.now()).length,mode==="review"?"picked":"");
    const list=choose();
    index=Math.max(0,Math.min(list.length-1,index));
    item=list[index];place.scrollTop=0;
    if(!item) {
      place.innerHTML='<article class="cs-empty">'+(mode==="review"?"目前沒有到期的複習卡。":"還沒有收藏的詞句。")+'</article>'+btn("new","自訂複習卡","main");
      return;
    }
    const review=mode==="review";
    const meta=[lang(item.locale),item.level&&"教材 "+item.level].filter(Boolean).join(" · ");
    place.innerHTML='<div class="cs-pager">'+dirs("prev","M15 5L8 12L15 19","上一句")+
      '<b>'+(index+1)+' / '+list.length+'</b>'+dirs("next","M9 5L16 12L9 19","下一句")+'</div>'+
      '<article><small>'+esc(meta)+'</small><p class="cs-source" lang="'+esc(item.locale)+'" dir="auto">'+esc(item.text)+'</p>'+
      '<div class="cs-notes" '+(review?"hidden":"")+'>'+[item.reading,item.sub].filter(Boolean).map(n=>'<p dir="auto">'+esc(n)+'</p>').join("")+'</div>'+
      (review?btn("reveal","看答案","main"):
        '<div class="cs-actions">'+(item.id?btn("edit","編輯")+btn("remove","刪除"):btn("edit","收藏這句","main")+btn("select","選詞收藏"))+
        (inCall()?"":btn("read","裝置朗讀"))+'</div>')+'</article>'+
      (review?'<div class="cs-actions" hidden>'+btn("again","再練一次")+btn("known","記住了","main")+'</div>':
        '<div class="cs-dictionary"></div>'+(item.id?btn("new","自訂複習卡"):""));
    for(const b of box.querySelectorAll(".cs-pager button"))b.disabled=list.length<2;
    if(!review)inspect();
  }
  function speak() {
    const synth=globalThis.speechSynthesis;
    if(!synth||!globalThis.SpeechSynthesisUtterance)return notify("裝置未提供朗讀。");
    if(inCall())return notify("結束通話後，可從語伴學院用裝置音色朗讀。");
    const source=synth.getVoices().filter(v=>v.localService&&root(v.lang)===root(item.locale));
    const voice=source.find(v=>v.lang===item.locale)||source[0];
    if(!voice)return notify("這台裝置沒有安裝此語言的離線音色。");
    if(synth.speaking||synth.pending)return notify("裝置正在播放其他語音。");
    const u=speech=new SpeechSynthesisUtterance(item.text);
    u.voice=voice;u.lang=voice.lang;
    u.onend=()=>{if(u===speech)speech=null;};
    u.onerror=()=>{if(u===speech){speech=null;notify("裝置暫時無法朗讀。");}};
    synth.speak(u);
  }
  box.addEventListener("click",ev=>{
    const b=ev.target.closest("button[type=button]");
    if(!b)return;
    if(!valid())return close();
    const a=b.dataset.act;
    if(a==="close")return close();
    if(a==="back")return render();
    if(["call","collection","review"].includes(a)) {mode=a;index=0;render();return;}
    if(a==="new")return form({locale:"zh-TW"});
    if(editing)return;
    if(b.dataset.word!=null) return form(words[Number(b.dataset.word)]);
    if(a==="prev"||a==="next") {const n=choose().length;index=(index+(a==="next"?1:n-1))%n;render();}
    else if (a==="edit") form(item);
    else if (a==="select") {
      form({text:item.text,locale:item.locale});
      const input=$("textarea");input.focus();input.select();
      notify("在原文欄保留想收藏的詞。");
    } else if (a==="read")speak();
    else if (a==="remove"&&removing)safe(()=>{
      forget(item);library=cards();render();notify("已刪除這張卡片。");
    });
    else if(a==="remove") {b.textContent="確定刪除";removing=true;}
    else if(a==="reveal") {
      revealed=true;$(".cs-notes").hidden=false;$(".cs-actions").hidden=false;b.hidden=true;
      if(!item.reading&&!item.sub)notify("這張卡片還沒有筆記，可以從收藏補上。");
    }
    else if(revealed&&(a==="again"||a==="known"))safe(()=>{
      const next=grade(item,a==="known");library=cards();render();
      notify("下次複習 "+new Date(next.due).toLocaleString("zh-TW",{month:"numeric",day:"numeric",hour:"2-digit",minute:"2-digit"}));
    });
  });
  box.oncancel=ev=>{ev.preventDefault();close();};
  document.body.append(box);
  opened=close;
  document.addEventListener("yw:owner-leaving",close,{...opt,once:true});
  window.addEventListener("pagehide",close,{...opt,once:true});
  signal?.addEventListener("abort",close,{...opt,once:true});
  window.addEventListener("storage",ev=>{if(!valid())close();else if(ev.key===key&&!editing)safe(()=>{library=cards();render();});},opt);
  render();box.showModal();host?.setAttribute("data-warmth-cards","");
  return close;
}
