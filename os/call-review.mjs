/* Explicit recap of one finished AI call. Extract verbatim passages on this
   device. Only the edited title of a confirmed task goes to the todo API. */
import {openStudy, sheetStyle} from "./call-study.mjs";

const clean=(value,n=800)=>String(value||"").replace(/\[\[[^\]]*\]\]/g,"").replace(/\s+/gu," ").trim().slice(0,n);
const key=text=>text.normalize("NFKC").toLowerCase().replace(/[\p{P}\p{Z}]/gu,"");
const filler=/^(?:嗯+|喂+|好[的啊哦]?|對[啊呀對]*|謝謝你?|再見|辛苦了|晚安|早安|哈哈+|收到|拜拜|うん|そうだね|はい|ありがとう|またね|응|네|그래|고마워|hmm+|ok(?:ay)?|yeah|thanks?|goodbye|bye|allright)$/i;
const correct=/(?:講錯|說錯|口誤|啊不對|不是這個|應該是|更正|改[成在為]|唔係|說反了|算了|取消|不用了|やっぱり|違った|訂正|아니|취소|\b(?:actually|correction|instead|i meant|scratch that|cancel that|never mind)\b)/i;
const decision=/(?:決定|就這樣|說好|那就|最後|結論|約好|要記得|決めた|にしよう|기로|決まり|\b(?:decided|agreed|plan is|let['’]s)\b)/i;
const task=/(?:記得要|記住要|提醒我|要記得|(?:^|我|今天|明天|後天|星期.|下週)(?:要去|要先|要做|要交|得去|還要|打算|計[畫劃]|記得|待會要|要|會去|準備去)|我要|我得|我聽日|我遲啲|別忘了|不要忘[記了]|しなきゃ|しないと|する予定|忘れずに|リマインド|할게|해야 [해돼]|할 거야|\b(?:remind me to|i['’]ll|i will|i (?:still )?(?:need|have|plan) to|remember to|don['’]t forget to)\b)/i;
const avoid=/(?:嗎|[?？]|不想|我不要(?!忘)|不用|取消|不必|先不要|算了|沒必要|可以不用|不要再|唔使|唔想|やめた|しなくて|필요 없|\b(?:won['’]t|cancel|never mind|no longer|already|do not need|don['’]t need)\b|[「“"]|(?:他|她|佢)說)/i;

// Word and adjacent character pairs keep the computation bounded and avoid
// shipping a segmenter. A repeated sentence gets no extra votes.
function terms(text) {
  const out=new Set();
  for(const match of text.toLowerCase().matchAll(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]{2,}|[\p{Script=Latin}]{4,}|[0-9]{1,4}/gu)){
    const word=match[0];
    if(/^[\p{Script=Latin}0-9]/u.test(word)) out.add(word);
    else for(let i=0;i<word.length-1 && out.size<64;i++) out.add(word.slice(i,i+2));
    if(out.size>=64)break;
  }
  return out;
}
export function digest(lines) {
  const input=Array.isArray(lines)?lines:[];
  const start=Math.max(0,input.length-750);
  const seen=new Set(),rows=[],jobs=[],counts=new Map();
  for(let i=start;i<input.length;i++){
    const line=input[i],text=clean(line?.text);
    if(!text||!["user","char"].includes(line?.who)) continue;
    const me=line.who==="user";
    // Ignore routine call markers. Never inspect image or audio attachments.
    if(/^[(（](?:唱了|哼了|送出|通話|語音|視訊)/.test(text))continue;
    const norm=key(text);
    if(norm.length<2||filler.test(norm))continue;
    const revised=me&&correct.test(text);
    if(revised) {
      const last=rows.findLast(r=>r.me);
      if(last&&last.i>=i-3) {
        last.replaced=true;
        if(jobs.at(-1)===last)jobs.pop();
        seen.delete(last.norm);
      }
    }
    if(seen.has(norm))continue;
    seen.add(norm);
    const row={i,me,text,sub:clean(line.sub),norm,terms:terms(text),task:me&&text.length<=120&&task.test(text)&&!avoid.test(text)};
    rows.push(row);
    if(row.task)jobs.push(row);
  }
  const available=rows.filter(r=>!r.replaced);
  for(const row of available) for(const word of row.terms)counts.set(word,(counts.get(word)||0)+1);
  for(const row of available) {
    let topic=0;
    for(const word of row.terms)topic+=Math.min(3,counts.get(word)-1);
    row.rank=topic/Math.max(1,row.terms.size)+Math.min(row.norm.length/14,1)+
      Number(row.me)*.7+Number(row.task||decision.test(row.text))+.25*(row.i-start)/Math.max(1,input.length-start);
  }
  // Prefer a handful of distinct, source-linked passages in time order.
  const best=[],used=new Set();
  const limit=Math.min(6,Math.max(2,Math.ceil(Math.sqrt(available.length))));
  for(const row of available.sort((a,b)=>b.rank-a.rank)) {
    let same=0;
    for(const word of row.terms) if(used.has(word))same++;
    if(same && same/row.terms.size>.8)continue;
    best.push(row);
    for(const word of row.terms)used.add(word);
    if(best.length===limit)break;
  }
  const pick=({i,text,sub,me})=>({i,text,sub,me});
  return {start,highlights:best.sort((a,b)=>a.i-b.i).map(pick),tasks:jobs.slice(-12).map(pick)};
}

const escape=s=>String(s).replace(/[<>&"']/g,c=>({"<":"&lt;",">":"&gt;","&":"&amp;",'"':"&quot;","'":"&#39;"}[c]));
const attr=(id,text,style="")=>'<button type="button" data-review="'+id+'" class="'+style+'">'+text+'</button>';
let dismiss;
export function openReview({lines,author,when,parent,allowed,copy,focusLine}) {
  const W=window.WOS;
  const current=()=>parent.isConnected&&parent.classList.contains("in")&&allowed()&&
    window.YWIdn?.isCurrent?.()!==false&&W?.isCurrentProfile?.()!==false&&window.ywLock?.writable?.()!==false;
  if(!current())return;
  dismiss?.();
  sheetStyle();
  const {highlights,tasks,start}=digest(lines),added=new Map(),edits=new Map();
  const phrases=lines.slice(-120).filter(l=>l.who==="char"&&l.text).slice(-48);
  const back=document.activeElement,dialog=document.createElement("dialog");
  dialog.className="cs-dialog kc-review-dialog";
  dialog.setAttribute("aria-labelledby","kc-review-title");
  dialog.innerHTML='<header><div><small>WARMTH VOICE</small><h2 id="kc-review-title">通話回顧</h2></div>'+
    '<button class="cs-dir" type="button" data-review="close" aria-label="關閉回顧"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6L18 18M18 6L6 18"/></svg></button></header>'+
    '<nav aria-label="回顧選項">'+attr("highlights","重點")+attr("tasks","待辦"+(tasks.length?" "+tasks.length:""))+
    attr("study","複習卡")+'</nav><div class="cs-scroll" tabindex="-1"></div><footer role="status"></footer>';
  const $=s=>dialog.querySelector(s),area=$(".cs-scroll"),status=$("footer");
  const ctrl=new AbortController(),{signal}=ctrl;
  const valid=()=>!signal.aborted&&current()&&dialog.isConnected;
  let saving=false,reading=false,mode="highlights",study;
  const owner=new MutationObserver(()=>{if(!valid())close();});
  function close() {
    if(signal.aborted)return;
    owner.disconnect();ctrl.abort();study?.();dialog.close();dialog.remove();
    if(dismiss===close)dismiss=null;
    if(back?.isConnected)back.focus({preventScroll:true});
  }
  const top=()=>'<div class="kc-recap-meta"><b>'+escape(author)+'</b><small>'+escape(when)+'</small></div>';
  const tag=row=>escape(row.me?"你":author)+' · 第 '+(row.i+1)+' 句';
  const label=row=>row?.i??"blank";
  function taskCard(row) {
    const id=label(row),done=added.get(id),value=done??edits.get(id)??row?.text??"";
    return '<article><small>'+(row?tag(row):"自訂待辦")+'</small>'+
      (done?'<p dir="auto">'+escape(done)+'</p><strong>已加入待辦</strong>':
      '<label>待辦名稱<textarea maxlength="120" rows="2" dir="auto" autocomplete="off" data-draft="'+id+'">'+escape(value)+'</textarea></label>'+
      attr("add-"+id,"加入我的待辦","main"))+'</article>';
  }
  function draw(next) {
    mode=next;
    status.textContent="";
    area.scrollTop=0;
    for(const button of dialog.querySelectorAll("nav button:not([data-review=study])")){
      const active=mode===button.dataset.review;
      button.classList.toggle("picked",active);button.setAttribute("aria-pressed",String(active));
    }
    const note=start?"整理最近 750 句。":"";
    if(mode==="tasks") {
      area.innerHTML=top()+'<p class="kc-local">'+note+
        (tasks.length?"依你說過的話整理，請核對內容。":"沒有找到明確的待辦。")+
        "僅加入確認過的名稱，不設定日期。</p>"+tasks.map(taskCard).join("")+taskCard();
    } else {
      area.innerHTML=top()+'<p class="kc-local">'+note+"本機摘錄 · "+lines.length+" 句</p>"+
        (highlights.length?highlights.map(row=>'<article><small>'+tag(row)+'</small><p dir="auto">'+escape(row.text)+'</p>'+
          (row.sub?'<p class="kc-recap-sub" dir="auto">'+escape(row.sub)+'</p>':"")+
          attr("line-"+row.i,"查看原句","kc-source")+'</article>').join("")+
          attr("copy","複製摘錄","main"):'<article class="cs-empty">這次沒有足夠的內容可供摘錄。</article>');
    }
  }
  async function add(id,button) {
    const input=button.closest("article").querySelector("textarea"),title=input.value.trim();
    if(!title) {status.textContent="請填寫待辦名稱。";input.focus();return;}
    if(saving||!valid())return;
    saving=true;area.inert=true;status.textContent="正在加入待辦…";
    try {
      if(!window.YWTodoCore)await import("./todo-core.js");
      if(!valid())return close();
      await window.YWTodoCore.add(W,{title});
      if(!valid())return close();
      added.set(id==="blank"?id:Number(id),title);
      const offset=area.scrollTop;
      draw(mode);area.scrollTop=offset;
      status.textContent="已加入我的待辦。";
    } catch {
      if(valid())status.textContent="尚未確認儲存，請先檢查待辦清單。";
    } finally {saving=false;area.inert=false;}
  }
  async function studyCards() {
    reading=true;
    try {
      if(!window.WarmthPolyglot)await import("./call-language.js");
      if(!valid())return close();
      study=openStudy({phrases,allowed:valid,signal});
    } catch {
      if(valid())status.textContent="目前無法打開複習卡。";
    } finally {reading=false;}
  }
  dialog.addEventListener("input",e=>{
    if(e.target.hasAttribute("data-draft")){
      const id=e.target.dataset.draft;
      edits.set(id==="blank"?id:Number(id),e.target.value);
    }
  });
  dialog.addEventListener("click",e=>{
    const b=e.target.closest("[data-review]");
    if(!valid())return close();
    if(!b||saving||reading)return;
    const action=b.dataset.review;
    if(action==="close")return close();
    if(action==="study")return studyCards();
    if(action==="copy"){
      const text=highlights.map(row=>tag(row)+"\n"+row.text).join("\n\n");
      copy(text);return;
    }
    if(action.startsWith("add-"))return add(action.slice(4),b);
    if(action.startsWith("line-")){
      close();focusLine(Number(action.slice(5)));return;
    }
    if(action==="tasks"||action==="highlights")draw(action);
  });
  // The chat sheet also handles Escape in capture. Let the top native
  // dialog consume it without dismissing the transcript underneath.
  window.addEventListener("keydown",e=>{if(e.key==="Escape")e.stopPropagation();},{capture:true,signal});
  window.addEventListener("pagehide",close,{signal});
  document.addEventListener("yw:owner-leaving",close,{signal});
  window.addEventListener("storage",()=>{if(!valid())close();},{signal});
  owner.observe(parent,{attributeFilter:["class"]});
  if(parent.parentNode)owner.observe(parent.parentNode,{childList:true});
  dialog.oncancel=e=>{e.preventDefault();close();};
  document.body.append(dialog);
  dismiss=close;draw("highlights");dialog.showModal();
  return close;
}
