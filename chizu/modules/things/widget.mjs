import { html,useState,useEffect } from '../../core/lib.mjs';
import { Box,Go } from '../today/widgets.mjs';
import { ready } from '../ledger/lock.mjs';
import { owned,available } from './data.mjs';
import { low,openPackage } from './model.mjs';

export default function Low(){
  const [ok,set]=useState(false);
  useEffect(()=>{let live=true;ready.then(()=>live&&set(true));return()=>{live=false;};},[]);
  const visible=ok&&available(),l=visible?owned():[];
  return html`<${Box} title="補貨與包裹" to="#/things">${visible?html`<div class="td-ls">
    <${Go} to="#/things?tab=stock"><b>待補貨</b><small>${l.filter(low).length} 項</small></${Go}>
    <${Go} to="#/things?tab=parcels"><b>未收件</b><small>${l.filter(openPackage).length} 件</small></${Go}>
  </div>`:html`<p class="td-quiet">請先開啟並解鎖起司錢包。</p>`}</${Box}>`;
}
