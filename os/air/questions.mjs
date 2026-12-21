// The question box holds one authorized page in memory. Drafts are never
// copied to the ordinary composer, playlists, replay exports or a model.
// A role reply uses the host’s separate notes and carries a visible byline.
import {h} from '../shared/markup.mjs';
import {fault} from './session.mjs';
import {t} from './strings.mjs';
import {button,area,submit,stamp,messageCard,message} from './views.mjs';

const filters=()=>({all:t('所有提問'),open:t('待回答'),answered:t('已回答'),mine:t('我的提問')});
const seq=n=>Number.isSafeInteger(n)&&n>0&&n<=10000;
const available=s=>s?.inbox===1&&['live','ended'].includes(s.phase)&&s.id&&s.me&&s.owner&&s.cursor&&s.scope;
const host=s=>!!(available(s)&&s.host&&s.me===s.owner&&!s.muted&&s.phase==='live');
const check=(ok,why='LINK_AIR_STALE')=>{if(!ok)throw fault(why);};
export function request(show,policy={}){
  const {filter='all',stack=[],focus=null}=policy;
  check(available(show));
  check(Object.hasOwn(filters(),filter)&&Array.isArray(stack)&&stack.length<=201&&
    stack.every((n,i)=>seq(n)&&(!i||n<stack[i-1]))&&
    (focus===null||seq(focus)&&filter==='all'&&!stack.length),'LINK_AIR_INPUT');
  return {p_show:show.id,p_me:show.me,p_cursor:show.cursor,p_filter:filter,p_before:stack.at(-1)??null,p_focus:focus};
}
function entry(raw,kind,s){
  check(raw&&raw.kind===kind&&seq(raw.seq)&&typeof raw.author==='string'&&raw.author&&
    raw.mine===(raw.author===s.me)&&typeof raw.name==='string'&&raw.name&&
    typeof raw.text==='string'&&raw.text.trim()&&[...raw.text].length<=640&&
    typeof raw.at==='string'&&Number.isFinite(Date.parse(raw.at)),'NET');
  const {seq:n,at,author,mine,name,text}=raw;
  return {seq:n,kind,at,author,mine,name,text};
}
export function read(show,policy,data){
  const {p_filter:filter,p_before:before,p_focus:focus}=request(show,policy);
  check(data?.v===1&&data.id===show.id&&data.me===show.me&&data.cursor===show.cursor&&
    data.filter===filter&&data.focus===focus&&Array.isArray(data.items)&&data.items.length<=(focus?1:12)&&
    typeof data.more==='boolean'&&(!data.more||data.items.length===12),'NET');
  const used=new Set();
  let prev=before??10001;
  const items=data.items.map(pair=>{
    const question=entry(pair?.question,'question',show);
    const answer=pair.answer===null?null:entry(pair.answer,'note',show);
    check(question.seq<prev&&question.seq<=show.rev&&(!focus||question.seq===focus)&&
      (filter!=='mine'||question.mine)&&(filter!=='answered'||answer)&&(filter!=='open'||!answer)&&
      (!answer||answer.author===show.owner&&answer.seq>question.seq&&answer.seq<=show.rev)&&
      !used.has(question.seq)&&(!answer||!used.has(answer.seq)),'NET');
    used.add(question.seq);
    if(answer)used.add(answer.seq);
    prev=question.seq;
    return {question,answer};
  });
  return {filter,stack:policy?.stack?.slice()||[],focus,items,more:data.more};
}
export function move(data,step){
  const {filter,stack,items}=data;
  if(step==='next'&&data.more&&items.length)return {filter,stack:[...stack,items.at(-1).question.seq]};
  if(step==='prev'&&stack.length)return {filter,stack:stack.slice(0,-1)};
  if(Object.hasOwn(filters(),step))return {filter:step};
  throw fault('LINK_AIR_INPUT');
}
export function prepare(show,item,raw){
  check(host(show)&&Number.isSafeInteger(show.edition)&&show.edition>=0&&
    item?.question?.kind==='question'&&!item.answer&&seq(item.question.seq)&&item.question.seq<=show.rev);
  check(typeof raw==='string','LINK_AIR_INPUT');
  const text=raw.replace(/[\x00-\x1f\x7f]+/g,' ').trim();
  check(text&&[...text].length<=640&&!/[\u202a-\u202e\u2066-\u2069]/.test(text),'LINK_AIR_INPUT');
  return {p_show:show.id,p_me:show.me,p_question:item.question.seq,p_text:text,p_edition:show.edition};
}
// Every mutation advances rev. A withdrawal or an invisible entry leaves
// a gap in the feed. Preserve a page only for a complete run of new,
// unrelated entries. Do not infer continuity from the final item alone.
function canKeepPage(prior,show,writing){
  if(!Number.isSafeInteger(prior.rev)||!Number.isSafeInteger(show.rev)||
    prior.edition!==show.edition||prior.host!==show.host||prior.muted!==show.muted||
    !Array.isArray(show.feed)||show.rev<=prior.rev)return false;
  let seen=prior.rev;
  for(const e of show.feed){
    if(e.seq<=prior.rev)continue;
    if(e.seq!==seen+1||!(e.kind==='chat'||e.kind==='song'||writing&&e.kind==='question'))return false;
    seen=e.seq;
  }
  return seen===show.rev;
}
export function stillValid(show,d){
  const prior=d.show;
  if(!available(show)||prior.id!==show.id||prior.me!==show.me||
      prior.scope!==show.scope||prior.phase!==show.phase)return false;
  if(d.pair&&(!host(show)||prior.edition!==show.edition))return false;
  if(prior.cursor===show.cursor)return true;
  if((d.pair||d.page)&&canKeepPage(prior,show,!!d.pair))return true;
  if(!d.pair)return false;
  // A new listener message need not throw away the host's work. Continue
  // only if the current feed still shows exactly the selected question.
  const q=d.pair.question;
  return !!show.feed?.some(e=>e.kind==='question'&&e.seq===q.seq&&e.author===q.author&&e.text===q.text&&e.at===q.at);
}
export function list(show,data){
  const {filter,focus,items,more,stack}=data;
  return h`<div class="box-filters">
    ${Object.entries(filters()).map(([key,word])=>h`<button type="button" data-act="qPage" data-id="${key}"
      aria-pressed="${!focus&&filter===key?'true':'false'}">${word}</button>`)}
  </div>
  <div class="line"><small>${show.title} · ${show.name}</small>${button('qReload',t('重新整理'),'flat','','reload')}</div>
  ${!items.length&&h`<p class="quiet">${focus?t('這則提問已無法查看。'):t('這一頁沒有符合的提問。')}</p>`}
  <ol class="box-list">${items.map(({question:q,answer:a})=>h`<li data-qid="${q.seq}" tabindex="-1">
    <div class="line"><b><bdi>#${q.seq}</bdi>　${q.name}</b><small>${stamp(q.at)}</small></div>
    <p>${q.text}</p>
    ${a?h`<div class="passage" data-reply="${a.seq}"><small>${t('已回答')} · ${a.name} · ${stamp(a.at)}</small><p>${a.text}</p></div>`:
      host(show)?h`<div class="row">${button('qAnswer',t('回答這一題'),'primary',q.seq)}
        ${button('qRole',t('角色回信'),'',q.seq)}</div>`:h`<small>${t('待回答')}</small>`}
    ${show.phase==='ended'&&h`<div class="row">
      ${button('qJump',t('跳到提問'),'lookup',q.seq)}
      ${a&&button('qJump',t('跳到答覆'),'lookup',a.seq)}</div>`}
  </li>`)}</ol>
  <div class="line">${stack.length>0&&button('qPage',t('上一頁'),'','prev')}
    ${more&&button('qPage',t('下一頁'),'','next')}</div>`;
}
export function replayPoint(show,d,id){
  check(show.phase==='ended'&&stillValid(show,d)&&seq(id)&&show.cursor===d.show.cursor,'POSITION');
  const pair=d.page?.items.find(p=>p.question.seq===id||p.answer?.seq===id);
  check(pair,'POSITION');
  return {id,kind:id===pair.question.seq?'question':'note',row:pair.question.seq,policy:d.query};
}
// Re-read the exact question at both boundaries of generation and before
// publication. A view can remain open while a different device withdraws it.
// Checking the reply and inserting the pair is atomic inside air_answer.
export async function verifySource(s,show,pair){
  check(host(show)&&pair?.question?.kind==='question'&&!pair.answer);
  const policy={focus:pair.question.seq};
  const fresh=read(show,policy,await s.call('questions',request(show,policy))).items[0];
  const prior=pair.question;
  check(fresh&&!fresh.answer&&fresh.question.seq===prior.seq&&fresh.question.author===prior.author&&
    fresh.question.at===prior.at&&fresh.question.text===prior.text,'LINK_AIR_ENTRY');
}
export function signature(actor){
  const name=actor?.name;
  check(typeof name==='string'&&name.trim()&&name.length<=32&&
    !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069〔〕]/.test(name),'role_permission');
  return '〔AI · '+name.trim()+'〕';
}
export function signed(show,pair,actor,raw){
  const line=prepare(show,pair,raw).p_text;
  const prefix=signature(actor);
  return prepare(show,pair,prefix+' '+line);
}
export function letter(pair,draft,line=draft.text){
  const by=signature(draft.actor);
  return h`<div class="passage">${messageCard(pair.question)}</div>
    <form data-form="qLetter">
      <strong>${by}</strong>${area('line',t('公開答覆'),640-by.length-1,line)}
      <small>${t('回信會附上 AI 署名，由主持人發布。請確認沒有私人資料，也已獲得分享授權。')}</small>
      <div class="row">${button('qReturn',t('返回'))}${submit(t('核對答覆'))}</div>
    </form>`;
}
export function form(pair,draft=''){
  return h`<div class="passage">${messageCard(pair.question)}</div>
    <form data-form="qReply">
      ${area('reply',t('公開答覆'),640,draft)}
      <small>${t('答覆將以主持稿公開，請勿轉貼提問者的個人資料。')}</small>
      <div class="row">${button('qReturn',t('返回'))}${submit(t('核對答覆'))}</div>
    </form>`;
}
export function review(s,pair,text){
  return h`<p>${s.name} · ${s.title}</p>
    <div class="passage">${messageCard(pair.question)}</div>
    <h3>${t('公開答覆')}</h3><p class="passage" data-to-send>${text}</p>
    <p>${t('只有答覆文字會以主持稿播出。原群友可以回看，提問撤回後答覆仍會保留。')}</p>
    <div class="row">${button('qEdit',t('返回修改'))}${button('qSend',t('確認公開答覆'),'primary')}</div>`;
}
export const refresh=e=>h`<div role="status">
  <p>${e?message(e):t('節目有更新，請重新核對提問。')}</p>
  ${button('qReload',e?t('重試'):t('重新整理'),'primary','','reload')}</div>`;
