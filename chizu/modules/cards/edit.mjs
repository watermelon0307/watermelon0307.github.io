import { html,useState } from '../../core/lib.mjs';
import { Area,Btn,Field,Icon,Input,Select,Check,sheet,toast,confirm } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { LANGS } from '../../core/speech.mjs';
import { today } from '../../core/time.mjs';
import { Form,Actions,run,draftExpense } from '../living/common.mjs';
import { tones } from './model.mjs';
import { getDeck,addCards,editCard,trash,saveDeck,stamp,check } from './data.mjs';

const names=['起司','芋泥','抹茶','蜜桃','晴空'];
function Tone({v,patch}){
  return html`<div class="fc-tones" role="group" aria-label="卡組配色">
    ${tones.map((color,i)=>html`<button type="button" data-tone=${color} aria-label=${names[i]} title=${names[i]}
      aria-pressed=${v.color===color} onClick=${()=>patch({color})}>${v.color===color&&html`<${Icon} n="check"/>`}</button>`)}
  </div>`;
}
function DeckForm({old,close,open,owner}){
  const [v,set]=useState(old||{title:'',desc:'',perDay:'20',color:'cheese'});
  const patch=p=>set(o=>({...o,...p}));
  function commit(){
    check(owner);
    const saved=saveDeck(v,old);
    close(saved.id);open?.(saved);toast(old?'卡組已更新':'已建立卡組',{undo:true});
  }
  return html`<${Form} commit=${commit}>
    <${Field} label="卡組名稱"><${Input} value=${v.title} auto maxlength="80" placeholder="例如，日語聽力" onInput=${title=>patch({title})}/></${Field}>
    <${Tone} v=${v} patch=${patch}/>
    <${Field} label="每日新卡"><${Input} inputmode="numeric" value=${v.perDay} onInput=${perDay=>patch({perDay})}/></${Field}>
    <small>填 0 只複習舊卡。每組最多一天 500 張新卡。</small>
    <${Field} label="正面朗讀語言" row>
      <${Select} label="正面朗讀語言" value=${v.language||''} options=${[{v:'',label:'自動辨識'},...LANGS.map(([v,label])=>({v,label}))]} onChange=${language=>patch({language})}/>
    </${Field}>
    <${Field} label="卡組說明"><${Area} value=${v.desc} rows=${2} maxlength="320" onInput=${desc=>patch({desc})}/></${Field}>
    <${Actions} valid=${!!v.title.trim()} ok=${old?'儲存設定':'建立卡組'}/>
  </${Form}>`;
}
export const deckForm=(open,old)=>{
  const owner=stamp();
  return sheet(({close})=>html`<${DeckForm} close=${close} open=${open} old=${old} owner=${owner}/>`,
    {title:old?'卡組設定':'建立卡組',icon:'cards-three',size:'s'}).done;
};

export function CardFields({v,patch,auto}){
  return html`<${Field} label="正面"><${Area} auto=${auto} rows=${2} value=${v.front} maxlength="1000" placeholder="單字、問題或填空" onInput=${front=>patch({front})}/></${Field}>
    <${Field} label="背面"><${Area} rows=${3} value=${v.back} maxlength="4000" placeholder="翻譯、答案或解釋" onInput=${back=>patch({back})}/></${Field}>
    <${Field} label="提示"><${Area} rows=${1} value=${v.hint} maxlength="400" placeholder="想不起來時的小線索" onInput=${hint=>patch({hint})}/></${Field}>`;
}
function CardForm({deck,old,close,owner}){
  const [v,set]=useState(old||{front:'',back:'',hint:''}),[next,again]=useState(false),[seq,bump]=useState(0);
  function commit(){
    check(owner);
    if(old)editCard(old,v);
    else addCards(deck,[v]);
    if(!old&&next){set({front:'',back:'',hint:''});bump(n=>n+1);}else close(true);
    toast(old?'卡片已更新':'已加入卡組',{undo:true});
  }
  return html`<${Form} commit=${commit}>
    <small translate="no">${deck.title}</small>
    <${CardFields} key=${seq} auto v=${v} patch=${p=>set(o=>({...o,...p}))}/>
    <${Actions} ok=${old?'儲存卡片':'加入卡組'} valid=${!!(v.front.trim()&&v.back.trim())}>
      ${old?html`<small>保留原本的複習進度</small>`:html`<section class="lv-row"><${Check} on=${next} onChange=${again} label="繼續新增"/>繼續新增</section>`}
    </${Actions}>
  </${Form}>`;
}
export const cardForm=(deck,old)=>{
  const owner=stamp();
  return sheet(({close})=>html`<${CardForm} owner=${owner} close=${close} deck=${deck} old=${old}/>`,
    {title:old?'編輯卡片':'新增卡片',icon:'cards',size:'m'}).done;
};
export async function removeOne(o,done){
  const owner=stamp();
  const group=o.kind==='deck';
  if(!await confirm({title:group?'移除整個卡組？':'移除這張卡片？',
    text:group?'「'+o.title+'」和其中的 '+store.all('card').filter(c=>c.deckId===o.id).length+' 張卡片都會移到垃圾桶。':o.front,
    ok:'移到垃圾桶',danger:true}))return;
  run(()=>{check(owner);trash(o);done();toast('已移到垃圾桶',{undo:true});});
}
export function expense(deck){
  const owner=stamp();
  function Course({close}){
    const [label,set]=useState('教材'),[useTitle,change]=useState(false);
    return html`<${Form} commit=${()=>{
      check(owner);
      const saved=getDeck(deck.id);
      if(!saved||saved.version!==deck.version)throw Error('請重新選取卡組。');
      close();draftExpense((useTitle?deck.title+' · ':'')+label,'study',today());
    }}>
      <${Field} label="支出類型"><${Select} label="支出類型" value=${label} onChange=${set}
        options=${['教材','課程','考試費','文具'].map(v=>({v,label:v}))}/></${Field}>
      <${Field} label="帶入卡組名稱" row><${Check} label="帶入卡組名稱" on=${useTitle} onChange=${change}/></${Field}>
      <small>在起司錢包填入金額、確認帳本後才會入帳。</small>
      <${Actions} ok="開啟記帳草稿"/>
    </${Form}>`;
  }
  sheet(({close})=>html`<${Course} close=${close}/>`,{title:'學習支出',icon:'wallet',size:'s'});
}
