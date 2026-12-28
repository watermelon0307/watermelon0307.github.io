import { html, useState, useEffect, useRef, useLayoutEffect } from '../../core/lib.mjs';
import { useBlobUrl } from '../../core/blobs.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Icon, cx } from '../../core/ui.mjs';
import {masked,cardType,isBank} from './bank-model.mjs';
import { aspect, photoStyle, material } from './card-frame.mjs';
import * as L from './data.mjs';
import {tr} from '../../core/lang.mjs';
import {homePrice} from './short-price.mjs';

export const TINTS = ['cheese','caramel','matcha','sea','taro','strawberry','cocoa','gray'];
export const tintOf = a=>TINTS.includes(a.look?.tint)?a.look.tint:({
  cash:'cheese',transit:'sea',giftcard:'caramel',bank:'sea',card:'taro',epay:'matcha',
  save:'strawberry',fx:'caramel',due:'cocoa',point:'cheese'
})[a.type]||'gray';
const cur=a=>a.currency||L.base();
export const shown=(a,n=L.balance(a))=>a.hide?`${L.displaySign(cur(a))}••••`:L.fmt(n,cur(a));

// 舊圖集的編號保持原義。只有未指定封面的卡片跟著主題變。
export const artworks=['夜梟','潮汐','花影','雪峰','零錢包','薄荷船','花瓣夢','月光'];
export function illustration(a) {
  const l=a.look||{};
  if(l.img||l.draft||l.pat||l.tint||l.art===-1)return -1;
  if(Number.isInteger(l.art)&&artworks[l.art])return l.art;
  if(L.isPoint(a.currency))return -1;
  const offset=settings.get('ledger.appearance','cheese')==='cheese'?4:0;
  return offset+(({cash:0,bank:1,card:2,epay:3,fx:1,transit:2,save:3})[a.type]??0);
}

function usePhoto(look) {
  const saved=useBlobUrl(/^blob_[0-9A-Z]{26}$/.test(look.img)?look.img:null);
  const draft=look.draft instanceof Blob?look.draft:null;
  const [preview,set]=useState(null);
  useEffect(()=>{
    if(!draft){set(null);return;}
    const url=URL.createObjectURL(draft);
    set(url);
    return ()=>URL.revokeObjectURL(url);
  },[draft]);
  return draft?preview:look.img?saved:null;
}

// 只用指標的相對位置。觸控捲動交給瀏覽器，無需動作感測器權限。
function useLight(still) {
  const anim=useRef();
  const end=e=>{
    cancelAnimationFrame(anim.current);
    const el=e.currentTarget;
    el.classList.remove('le-lit');
    for(const k of ['--rx','--ry','--lx','--ly'])el.style.removeProperty(k);
  };
  useEffect(()=>()=>cancelAnimationFrame(anim.current),[]);
  const move=e=>{
    if(still||matchMedia('(prefers-reduced-motion:reduce)').matches)return;
    const el=e.currentTarget,{clientX,clientY}=e;
    cancelAnimationFrame(anim.current);
    anim.current=requestAnimationFrame(()=>{
      const r=el.getBoundingClientRect(),center=(n,max)=>Math.min(1,Math.max(0,n/max));
      const x=center(clientX-r.left,r.width), y=center(clientY-r.top,r.height);
      el.classList.add('le-lit');
      el.style.setProperty('--rx',(0.5-y)*9+'deg');
      el.style.setProperty('--ry',(x-0.5)*10+'deg');
      el.style.setProperty('--lx',x*100+'%');
      el.style.setProperty('--ly',y*100+'%');
    });
  };
  return still?{}:{onPointerMove:move,onPointerDown:move,onPointerLeave:end,onPointerCancel:end,
    onPointerUp:e=>{if(e.pointerType!=='mouse')end(e);}};
}

function Photo({src,look}){
  const ref=useRef(),[box,setBox]=useState(aspect);
  useLayoutEffect(()=>{
    const card=ref.current.parentElement;
    const read=()=>{if(card.clientWidth&&card.clientHeight)setBox(card.clientWidth/card.clientHeight);};
    read();
    if(typeof ResizeObserver!=='function')return;
    const observer=new ResizeObserver(read);
    observer.observe(card);
    return ()=>observer.disconnect();
  },[]);
  return html`<img ref=${ref} draggable="false" src=${src} alt="" style=${look.ratio?photoStyle(look,box):null}/>`;
}

export function Cover({a,big,summary,children,editing=false,amount,open,binding=false}) {
  const look=a.look||{},art=illustration(a),u=usePhoto(look),shine=useLight(editing);
  const info=!binding&&amount==null&&L.balanceInfo(a);
  const b=binding?0:amount??info.amount, say=a.type==='card'?(b<0?'目前欠':''):a.type==='due'?(b<0?'我欠的':'欠我的'):'';
  const value=say?Math.abs(b):b,tagged=big&&isBank(a);
  const hasPhoto=!!(look.img||look.draft),hasArt=art>=0;
  const cls=cx('le-cov le-wallet-face t-'+tintOf(a),binding&&'le-bound','finish-'+material(look.finish),big&&'is-big',hasPhoto&&'is-img',
    hasArt&&'is-art art-'+art,art>=4&&'is-kitten',!hasPhoto&&['dot','stripe'].includes(look.pat)&&'p-'+look.pat);
  const Tag=open?'button':'span';
  return html`<${Tag} class=${cls} type=${open?'button':null} onClick=${open} ...${shine}>
    ${u&&html`<${Photo} key=${u} src=${u} look=${look}/>`}
    <i class="le-card-light" aria-hidden="true"></i>
    ${!binding&&html`<span class="le-cov-h"><${Icon} n=${L.accIcon(a)}/><b translate=${a.title?'no':null}>${titleOf(a)}</b></span>
    ${tagged&&html`<span class="le-card-label">
      ${!L.veiled()&&html`<span>${tr(cardType(a))}</span>`}
      <span>${[L.veiled()?'••••':masked(a),cur(a)].filter(Boolean).join(' · ')}</span>
    </span>`}
    ${!big&&masked(a)&&!L.veiled()&&html`<span class="le-compact-no">${masked(a)}</span>`}
    <span class="le-stamp" aria-hidden="true"><i></i><span>CHEESE</span></span>
    <span class="le-cov-n">${info?.miss&&!a.hide&&!L.veiled()?html`<small>待核對匯率</small>`:say&&html`<small>${say}</small>`}<em class=${b<0&&!say?'is-neg':''}>${summary||tagged?homePrice(value,cur(a),a.hide,tagged):shown(a,value)}</em></span>`}
    ${children}
  </${Tag}>`;
}
