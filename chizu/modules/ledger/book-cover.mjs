// 封面留在個人錢包。共用帳本只交換帳目，封面和這台裝置的配色不會替別人更改。
import {html,useState} from '../../core/lib.mjs';
import {Btn,Icon,Field,Select,sheet} from '../../core/ui.mjs';
import {titleOf} from '../../core/registry.mjs';
import {Cover} from './card-face.mjs';
import {CardEditor} from './card-editor.mjs';
import {Papers} from './paper-design.mjs';
import {paperOf,paperStyle,walletShapes} from './papers.mjs';
import {shut,bookShut} from './lock.mjs';

const initial={look:{art:4},paper:'oat',shape:'default'};
const shapeName=id=>walletShapes.find(x=>x.id===id)||walletShapes[0];
const face=b=>({type:'book',look:b.jacket?.look||initial.look});
function Caption({book,amount,caption}){
  const jacket=book.jacket||initial;
  return html`<span class="le-book-spine" aria-hidden="true"></span>
    <span class="le-book-page" style=${paperStyle(jacket.paper)} data-cut=${shapeName(jacket.shape).id}>
      <span><${Icon} n=${book.mark||'book-open'}/>${book.currency}${amount!=null&&html` · ${book.cycle==='month'?'本月支出':book.cycle==='week'?'本週支出':'支出'}`}</span>
      <strong>${book.title?.trim()?titleOf(book):'我的帳本'}</strong>
      ${amount!=null&&html`<span class="le-book-value">${amount}</span>`}
      ${caption&&html`<small>${caption}</small>`}
    </span>`;
}
export function BookCover({book,amount,caption,open}){
  if(!book.jacket||bookShut(book)||shut())return null;
  return html`<div class="le-bound-book"><${Cover} a=${face(book)} open=${open} binding>
    <${Caption} book=${book} amount=${amount} caption=${caption}/>
  </${Cover}></div>`;
}
export function BookCoat({book,change}){
  const jacket=book.jacket;
  const edit=()=>sheet(({close})=>html`<${Designer} book=${book} change=${change} close=${close}/>`,
    {title:'帳本封面',size:'m',icon:'book-open'});
  return html`<${Field} row label="帳本封面" hint=${jacket?paperOf(jacket.paper).name+' · '+shapeName(jacket.shape).name:'可使用照片或插畫'}>
    <${Btn} icon="palette" onClick=${edit}>${jacket?'更換封面':'設計封面'}</${Btn}>
  </${Field}>`;
}
function Designer({book,change,close}){
  const [jacket,set]=useState(book.jacket||initial),[loading,busy]=useState(false);
  if(shut()||bookShut(book))return null;
  const preview={...book,jacket};
  const apply=next=>{
    if(loading||shut()||bookShut(book))return;
    change(next);
    close();
  };
  return html`<div class="le-main le-jacket-studio">
    <${CardEditor} a=${face(preview)} binding=${html`<${Caption} book=${preview}/>`}
      loading=${loading} setLoading=${busy} change=${look=>set(v=>({...v,look}))}/>
    <${Field} label="內頁配色"><${Papers} paper=${jacket.paper} tint=${paper=>set(v=>({...v,paper}))}/></${Field}>
    <${Field} row label="內頁樣式"><${Select} label="內頁樣式" size="s" value=${jacket.shape}
      options=${walletShapes.map(w=>({v:w.id,label:w.name}))} onChange=${shape=>set(v=>({...v,shape}))}/></${Field}>
    <p class="cz-dim">儲存帳本後才會保留照片。交換帳本時不會附上封面。</p>
    <div class="le-acts">
      ${book.jacket&&html`<${Btn} kind="plain" disabled=${loading} onClick=${()=>apply(null)}>移除封面</${Btn}>`}
      <span class="sp"/><${Btn} kind="primary" disabled=${loading} onClick=${()=>apply(jacket)}>套用封面</${Btn}>
    </div>
  </div>`;
}
