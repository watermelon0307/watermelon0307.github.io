import {h,set} from '../shared/markup.mjs';
export {h,set};
import {t,lang} from './strings.mjs';
export {t,lang};
export const time=at=>new Intl.DateTimeFormat(lang(),{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit'}).format(new Date(at));
export const sign=n=>n>0?'+'+n:String(n);
export const attrs=['body','wit','heart','grace'];
export const attr=k=>({body:t('體魄'),wit:t('機智'),heart:t('心志'),grace:t('靈巧')})[k]||'';
export const rules=k=>k==='warmth'?t('餘溫')+' · 2d6':t('燈塔')+' · d20';
export const phase=k=>({lobby:t('組隊中'),active:t('進行中'),paused:t('休團中'),finished:t('已結團')})[k]||'';
export const current=g=>g.cards.find(c=>c.seat===g.turn);
export const canMove=g=>g.phase==='active' && current(g)?.mine && !g.board?.moved;
export const label=(text,content,cls='')=>h`<label class="field ${cls}"><span>${text}</span>${content}</label>`;
export const input=(name,max=56,value='',required=true)=>h`<input name="${name}" autocomplete="off" maxlength="${max}" value="${value}" ${required?'required':''}>`;
export const area=(name,max,value='',rows=4,required=true)=>h`<textarea name="${name}" maxlength="${max}" rows="${rows}" ${required?'required':''}>${value}</textarea>`;
export const select=(name,list,value='',required=true)=>h`<select name="${name}" ${required?'required':''}>${list.map(([k,v])=>h`<option value="${k}" ${k===value?'selected':''}>${v}</option>`)}</select>`;
export const submit=(text,cls='primary')=>h`<button type="submit" class="${cls}">${text}</button>`;
export const btn=(act,text,cls='',id='',disabled=false)=>h`<button type="button" data-act="${act}" data-id="${id}" class="${cls}" ${disabled?'disabled':''}>${text}</button>`;
export const title=(text,note='')=>h`<div class="line"><h2>${text}</h2>${note&&h`<small>${note}</small>`}</div>`;
const paths={
  back:'M15 5l-7 7 7 7',
  refresh:'M20 5v6h-6M20 11a8 8 0 10-1 5',
  close:'M5 5l14 14M5 19L19 5',
  party:'M6 11a3.7 3.7 0 1 0 0-7.4A3.7 3.7 0 0 0 6 11Zm-5 9v-1a5 5 0 0 1 5-5h1a5 5 0 0 1 5 5v1M14 4a4 4 0 1 1 0 7m1 3a6 6 0 0 1 7 6',
  table:'M2 6l6-3 8 3 6-3v15l-6 3-8-3-6 3zM8 3v15M16 6v15',
  clues:'M18.5 3.5A3 3 0 1 1 18.5 9.5A3 3 0 0 1 18.5 3.5ZM4 12l12-5M6 15l8 4M4 10a3 3 0 1 1 0 6 3 3 0 0 1 0-6Zm13 6a3 3 0 1 1 0 6 3 3 0 0 1 0-6Z',
  log:'M6 3h13v18H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2ZM8 3v18m3-13h5m-5 4h3',
  director:'M12 2 3 8l2 12h14l2-12zM5 20l7-11 7 11M3 8l9 1 9-1m-9 1V2',
  voice:'M9 5a3 3 0 1 1 6 0v6a3 3 0 0 1-6 0ZM5 10v1a7 7 0 1 0 14 0v-1m-7 8v4m-3 0h6',
  new:'M12 4v16M4 12h16',
  craft:'M4 16 17 3l4 4L8 20l-6 2zM14 6l4 4M4 16l4 4'
};
export const icon=key=>h`<svg aria-hidden="true" class="icon" viewBox="0 0 24 24"><path d="${paths[key]}"/></svg>`;
export const tool=(act,text,key=act,cls='')=>h`<button type="button" data-act="${act}" aria-label="${text}" title="${text}" class="tool ${cls}">${icon(key)}</button>`;
export function download(name,data,compact=false) {
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,compact?0:2)],{type:'application/json'}));
  const a=document.createElement('a');
  a.href=url; a.download=name.replace(/[^\p{L}\p{N} _.-]/gu,'-')+'.json';
  document.body.append(a);
  a.click(); a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
}
