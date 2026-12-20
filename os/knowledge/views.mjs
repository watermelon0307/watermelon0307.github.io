import {h} from '../shared/markup.mjs';
import {t,date} from './strings.mjs';
import {icon,poster} from './art.mjs';
import {limits,position} from './document.mjs';
import {graph} from './graph.mjs';

export const button=(act,key,mark='',id='',cls='')=>h`<button type="button" class="btn ${cls}" data-act="${act}" data-id="${id}">${mark&&icon(mark)}${t(key)}</button>`;
export const tool=(act,key,mark,id='')=>h`<button type="button" class="tool" data-act="${act}" data-id="${id}" title="${t(key)}" aria-label="${t(key)}">${icon(mark)}</button>`;
const option=(v,label,pick)=>h`<option value="${v}" ${v===pick?'selected':''}>${label}</option>`;
const submit=(key,mark='')=>h`<button class="btn primary" type="submit">${mark&&icon(mark)}${t(key)}</button>`;
const title=(val='',key='projectTitle',max=100)=>h`<label>${t(key)}<input name="name" required maxlength="${max}" value="${val}" autocomplete="off" autofocus></label>`;
const back=()=>button('cancel','cancel');
const find=(op,key,value)=>h`<form class="find" data-form="${op}"><input name="q" type="search" aria-label="${t(key)}" placeholder="${t(key)}" value="${value||''}" maxlength="100" autocomplete="off">
 <button type="submit" class="tool" title="${t('search')}" aria-label="${t('search')}">${icon('search')}</button></form>`;
const pages=(cursor,next)=>!cursor&&!next?'':h`<div class="row">
 ${cursor>0&&button('more','previous','back',Math.max(0,cursor-30))}
 ${next!=null&&button('more','next','next',next)}</div>`;
const no=()=>h`<p class="box faint">${t('noMatch')}</p>`;
const panel=(key,mark)=>h`<span class="symbol">${icon(mark)}</span><span>${t(key)}</span>`;
const tags=card=>card.tags.length?h`<div class="tags">${card.tags.map(x=>h`<bdi>#${x}</bdi>`)}</div>`:'';
export const nameOf=(head)=>head?.state==='ok'?head.title:t(head?.state||'missing');
export const header=book=>h`${tool('back','back','back')}
  <div class="grow"><small>${book?t('title')+' · v'+book.rev:'WARMTH OS'}</small><h1><bdi>${book?.title||t('title')}</bdi></h1></div>
  ${tool('refresh','reload','refresh')}${tool('help','help','help')}`;
export const modal=(caption,content)=>h`<div class="row cap"><h2 id="caption">${caption}</h2>${tool('cancel','close','cancel')}</div>
 <div id="panel" class="stack">${content}</div><p id="warning" role="alert" hidden></p><div id="pending" role="status" hidden></div>`;
export const help=()=>h`<div class="posterbox">${poster()}</div><p>${t('hint')}</p><p>${t('size')}</p><p>${t('sourceHint')}</p>
 <p>${t('retention')}</p><div class="row">${button('files','files','folder')}${button('cancel','close')}</div>`;
export function library({list,cursor,q,hint}){
  return h`<div class="wrap stack">
    <section class="hero"><div><small class="eyebrow">WARMTH KNOWLEDGE</small>
      <h2>${t('intro')}</h2><p>${t('lead')}</p>
      <div class="row">${button('new','new','add','','primary')}${button('files','files','folder')}</div></div>
      ${poster()}</section>
    ${hint&&h`<div class="box lead"><div class="row">${panel('pickProject','link')}${tool('drop','cancel','cancel')}</div></div>`}
    <div class="row spread"><h2>${t('projects')}</h2>${(list.items.length||q||cursor)?find('find','findProject',q):''}</div>
    <div class="deck">${list.items.map((b,i)=>h`<button type="button" data-act="open" data-id="${b.id}" class="book box tone${i%6}">
      <span class="cover">${icon('logo')}</span><span class="grow"><bdi>${b.title}</bdi><small>${date(b.updated)} · v${b.rev}</small></span>${icon('next')}</button>`)}</div>
    ${!list.items.length&&(q||cursor?no():h`<p class="box faint">${t('none')}</p>`)}
    ${pages(cursor,list.next)}<p class="faint">${t('projectHint')}</p></div>`;
}
export function create(copy=false,val='',sources=false){
  return h`<form class="stack" data-form="create">
    ${title(val)}<p>${t('projectHint')}</p>
    ${sources&&h`<label class="check"><input type="checkbox" name="plain">${t('onlyNotes')}</label>`}
    <div class="row end">${back()}${submit(copy?'copy':'create','add')}</div></form>`;
}
export function error(message){return h`<div class="wrap stack"><p role="alert">${message}</p>
  <div class="row">${button('retry','retry','refresh')}${button('files','files','folder')}</div></div>`;}
export function workspace(state){
  const {book,tab,heads}=state,{cards,links}=book.doc;
  const total=cards.length,done=cards.filter(c=>c.phase===2).length;
  const tabs=[['graph','logo'],['cards','list'],['search','search']];
  return h`<div class="desk">
    <div class="bar">
      <nav aria-label="${t('title')}">${tabs.map(([key,mark])=>h`<button type="button" data-act="tab" data-id="${key}" aria-pressed="${String(tab===key)}">${icon(mark)}${t(key)}</button>`)}</nav>
      <div class="commands">${button('write','add','add','','primary')}${button('attach','attach','link')}</div>
    </div>
    ${!total?h`<section class="empty"><div>${poster()}<h2>${t('start')}</h2><p>${t('startHint')}</p></div></section>`:
      tab==='graph'?graph(book,heads):tab==='cards'?table(state):lookup(state)}
    <footer><span>${t('cards')} ${total} / 60</span><span>${t('links')} ${links.length}</span><span>${t('p2')} ${done} / ${total}</span></footer>
  </div>`;
}
function table({book,phase,tag,heads}){
  const list=book.doc.cards.filter(c=>(phase===-1||c.phase===phase)&&(!tag||c.tags.includes(tag)));
  const tagsUsed=[...new Set(book.doc.cards.flatMap(c=>c.tags))].sort();
  return h`<section class="scroller"><div class="inside stack">
   <div class="fields">
   <label>${t('phase')}<select id="phase">${option(-1,t('all'),phase)}${[0,1,2].map(n=>option(n,t('p'+n),phase))}</select></label>
   <label>${t('tag')}<select id="tag">${option('',t('all'),tag)}${tagsUsed.map(v=>option(v,v,tag))}</select></label>
   </div>
   <div class="deck">${list.map(c=>{
     const info=heads.get(c.id);
     return h`<article class="entry box tone${c.color}">
       <button class="open" type="button" data-act="read" data-id="${c.id}">
         <small>${icon(c.kind)}${t(c.kind)}</small><bdi>${nameOf(info)}</bdi>
         ${info.preview&&h`<span class="clip">${info.preview}</span>`}${tags(c)}</button>
       <div class="row spread"><button type="button" class="phase" data-act="phase" data-id="${c.id}" aria-label="${t('phase')} · ${t('p'+c.phase)}">
         ${icon(c.phase===2?'done':'refresh')}${t('p'+c.phase)}</button>
         ${tool('locate','locate','fit',c.id)}</div>
       </article>`;
    })}</div>${!list.length&&no()}</div></section>`;
}
const meta=(c)=>h`<div class="fields">
 <label>${t('phase')}<select name="phase">${[0,1,2].map(n=>option(n,t('p'+n),c.phase))}</select></label>
 <label>${t('color')}<select name="color">${[0,1,2,3,4,5].map(n=>option(n,t('c'+n),c.color))}</select></label></div>
 <label>${t('tags')}<input name="tags" maxlength="100" value="${c.tags.join(', ')}" autocomplete="off"></label>`;
export function edit(card){
  return h`<form data-form="card" class="stack">
    ${card.kind==='card'&&h`${title(card.title,'cardTitle',limits.title)}
      <label>${t('body')}<textarea rows="6" name="text" maxlength="${limits.body}">${card.text}</textarea></label>`}
    ${meta(card)}
    <div class="row end">${back()}${submit('save','done')}</div></form>`;
}
export function positionPicker(c){
  const [x,y]=position(c.slot);
  const options=(n,sel)=>Array.from({length:n},(_,i)=>option(i,i+1,sel));
  return h`<form class="stack" data-form="move"><p>${t('swap')}</p><div class="fields">
    <label>${t('column')}<select name="x">${options(limits.cols,x)}</select></label>
    <label>${t('row')}<select name="y">${options(limits.rows,y)}</select></label></div>
    <div class="row end">${back()}${submit('move','move')}</div></form>`;
}
export function remove(c){
  return h`<p>${t('removeHint')}</p><p class="faint">${t('retention')}</p>
    <div class="row end">${back()}${button('delete','remove','remove',c.id,'danger')}</div>`;
}
export function read({book,heads},c,entry){
 const links=book.doc.links.filter(e=>e.from===c.id||e.to===c.id);
 const options=book.doc.cards.filter(n=>n.id!==c.id&&!links.some(e=>e.from===c.id&&e.to===n.id));
 const ok=entry.state==='ok';
 return h`<div class="box preview tone${c.color}">
   <div class="row spread"><small>${icon(c.kind)}${t(c.kind)}</small><b>${t('p'+c.phase)}</b></div>
   <h3><bdi>${nameOf(entry)}</bdi></h3>${tags(c)}
   ${ok?h`<pre>${entry.body||t('emptyBody')}</pre>`:entry.state==='changed'?button('update','check','refresh',c.id):''}
 </div>
 <div class="row">${button('edit','edit','card',c.id)}
   ${button('move','move','move',c.id)}${button('locate','locate','fit',c.id)}
 </div>
 ${links.length>0&&h`<h3>${t('links')}</h3><div class="links">${links.map(e=>{
   const id=e.from===c.id?e.to:e.from;
   return h`<div class="row"><button type="button" class="linked grow" data-act="read" data-id="${id}">
     ${icon(e.from===c.id?'arrow':'back')}<span class="grow"><bdi>${nameOf(heads.get(id))}</bdi>${e.label&&h`<small>${e.label}</small>`}</span>
     </button>${tool('unlink','unlink','cancel',book.doc.links.indexOf(e))}</div>`;
 })}</div>`}
 ${options.length>0&&h`<form data-form="connect" class="stack">
   <label>${t('target')}<select name="to">${options.map((n,i)=>option(n.id,(i+1)+' · '+nameOf(heads.get(n.id)),null))}</select></label>
   <label>${t('relation')}<input name="label" maxlength="24" autocomplete="off"></label>
   <div>${submit('connect','link')}</div></form>`}
 <div class="row end">${button('remove','remove','remove',c.id,'quiet danger')}</div>`;
}
export function sources({kind,list,q,cursor}){
 return h`<nav>${['file','memo'].map(type=>h`<button type="button" data-act="sources" data-id="${type}" aria-pressed="${String(type===kind)}">${icon(type)}${t(type)}</button>`)}</nav>
   <p class="faint">${t(kind+'Scope')}</p>${find('sources','search',q)}
   <div class="links">${list.items.length?list.items.map(r=>h`<button type="button" class="linked" data-act="inspect" data-id="${r.id}">
     ${icon(kind)}<span class="grow"><bdi>${r.title}</bdi><small>${date(r.updated)}</small></span>${icon('next')}</button>`):no()}</div>
   ${pages(cursor,list.next)}`;
}
export function inspect(ref,c,update){
 return h`<form class="stack" data-form="attach"><div class="box preview">
   <small>${icon(c.kind)}${t(c.kind)}</small>
   <h3><bdi>${ref.title}</bdi></h3><pre>${ref.body||t('emptyBody')}</pre></div>
   <p>${t('sourceHint')}</p>
   ${meta(c)}
   <div class="row end">${back()}${submit(update?'changeSource':'attachNow','link')}</div>
 </form>`;
}
export function conflict(copy){
 return h`<p>${t('file_changed')}</p><div class="row">
  ${copy&&button('copy','copy','file')}${button('restore','reload','refresh')}</div>`;
}
function lookup({hits,text,chosen}){
 const allowed=hits?.items.some(x=>x.snippet.trim());
 return h`<section class="scroller"><div class="inside stack">
   <form class="stack" data-form="query"><p class="faint">${t('askHint')}</p>
    <label>${t('question')}<input name="text" type="search" maxlength="180" autocomplete="off" required value="${text}"></label>
    <div class="row">${submit('local','search')}${hits&&tool('reset','cancel','cancel')}</div></form>
   ${hits&&h`
     ${hits.unavailable>0&&h`<small>${t('omitted')} · ${hits.unavailable}</small>`}
     ${allowed&&h`<div class="review row spread"><b>${t('selected')} <span id="nselect">${chosen.size}</span> / 4</b>
       <button type="button" class="btn primary" data-act="review" ${!chosen.size?'disabled':''}>${icon('ai')}${t('review')}</button></div>`}
     ${hits.items.length?hits.items.map((r,i)=>h`<article class="hit box">
       <label class="check">${r.snippet.trim()&&h`<input type="checkbox" name="select" data-id="${r.id}" ${chosen.has(r.id)?'checked':''}>`}
       <span class="grow"><small>${String(i+1).padStart(2,'0')} · ${t(r.kind)}</small>
       <bdi>${r.title}</bdi></span></label>
       <pre>${r.snippet||t('emptyBody')}</pre>
       <div class="row">${button('read','original','file',r.id)}${button('locate','locate','fit',r.id)}</div>
     </article>`):no()}`}
 </div></section>`;
}
function snippets(review,used=[]){
 return h`<ol class="passages">${review.hits.map((r,i)=>h`<li class="box">
   <small>[${i+1}] ${used.includes(i+1)&&t('mentioned')}</small><pre>${r.snippet}</pre>
   ${used.length!==0&&button('read','original','file',r.id)}</li>`)}</ol>`;
}
export function review(item){
 return h`<div class="box preview"><small>${t('model')} · ${t(item.mode==='official'?'official':'personal')}</small>
  <bdi>${item.provider} · ${item.model}</bdi></div>
  <p>${t('consent')}</p><h3>${item.question}</h3>
  ${snippets(item)}
  <div class="row end">${back()}${button('ask','send','ai','','primary')}</div>`;
}
export function answer(item,result){
 return h`<div class="box preview"><small>${icon('ai')}${item.provider} · ${item.model}</small>
   <h3>${item.question}</h3><pre>${result.answer}</pre></div>
   <p>${t(result.used.length?'verify':'noRef')}</p>
   <h3>${t('sent')}</h3>${snippets(item,result.used)}
   <div class="row end">${button('cancel','close')}</div>`;
}
