import {validShot} from './snapshot-model.mjs';
import {netPosition} from './position.mjs';
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today,addDays } from '../../core/time.mjs';
import { Btn, sheet, toast } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import * as L from './data.mjs';
import { shut } from './lock.mjs';
import { snapshotOptions,openSnapshots,maskedShot } from './snapshot-compare.mjs';

function currentPosition(){
  const date=today(),currency=L.base(),{rows:all,worth}=netPosition();
  const rows=all.map(({id,name,amount,currency,hidden,group,value,miss})=>({
    id,name,amount,currency,hidden:!!hidden,group,value,...(miss&&{miss})
  }));
  return {title:`${date} 資產快照`,date,currency,rows,assets:worth.plus,liabilities:worth.minus,net:worth.n,miss:worth.miss};
}

export function assetSnapshot() {
  if(shut())return;
  if(L.missingEntries())return toast('請先解鎖所有帳本，才能更新資產快照。');
  const data=currentPosition(),existing=store.where('assetshot',x=>!x.archived&&x.date===data.date&&x.currency===data.currency)
    .sort((a,b)=>String(b.updatedAt).localeCompare(String(a.updatedAt)))[0];
  if(existing)store.update(existing.id,data,{label:'更新今日資產快照'});
  else store.create('assetshot',data,{label:'儲存資產快照'});
  toast('已保存今日資產快照',{undo:true});
}
function detail(shot){
  sheet(({close})=>{
    if(shut()||L.missingEntries())return null;
    const x=store.get(shot.id);
    if(!validShot(x))return html`<p>快照已移除或資料不完整。</p>`;
    const mask=maskedShot(x);
    return html`<div class="le-form"><dl class="le-pairs">
      <div><dt>淨值</dt><dd>${mask?'••••':L.fmt(x.net,x.currency)}</dd></div>
      <div><dt>資產</dt><dd>${mask?'••••':L.fmt(x.assets,x.currency)}</dd></div>
      <div><dt>負債</dt><dd>${mask?'••••':L.fmt(x.liabilities,x.currency)}</dd></div>
      ${x.rows.map(r=>html`<div key=${r.id}><dt translate=${r.id?.startsWith('shared_')?null:'no'}>${r.name}</dt><dd>${r.hidden||L.accOf(r.id)?.hide?'••••':L.fmt(r.amount,r.currency)}</dd></div>`)}
    </dl>
    <p class="cz-dim">依儲存當下的可用匯率計算。點數不計入淨值。${x.miss?`${x.miss} 筆缺少匯率。`:''}</p>
    <footer><${Btn} icon="trash" kind="plain" onClick=${()=>{store.remove(x.id);close();toast('快照已移除',{undo:true});}}>移除快照</${Btn}>
      <span class="sp"/><${Btn} onClick=${()=>close()}>關閉</${Btn}></footer>
    </div>`;
  },{title:shot.title,size:'s',privateArea:'money'});
}
export function Snapshots() {
  const pane=usePane(), saved=store.all('assetshot',{archived:false});
  const all=saved.filter(validShot).sort((a,b)=>String(b.date).localeCompare(String(a.date)));
  const due=L.accounts().filter(a=>a.expires&&a.expires<=addDays(today(),30)).sort((a,b)=>a.expires.localeCompare(b.expires));
  if(L.missingEntries())return html`<p class="cz-dim">未計入上鎖帳本的交易。解鎖後才能查看及儲存資產快照。</p>`;
  const now=all.some(x=>x.date===today()&&x.currency===L.base());
  return html`${due.length>0&&html`<section class="le-card"><h2>到期提醒</h2>
    ${due.map(x=>html`<button class="le-pairline" type="button" key=${x.id} onClick=${()=>pane.go('#/ledger/acc/'+x.id)}><span>${x.title}</span><b>${x.expires} ${x.expires<today()?'已到期':'到期'}</b></button>`)}
  </section>`}
  <section class="le-card"><header><h2>資產快照</h2>
    <${Btn} icon="camera" size="s" kind="plain" onClick=${assetSnapshot}>${now?'更新今日快照':'儲存今日快照'}</${Btn}></header>
    ${saved.length!==all.length&&html`<p class="cz-dim">有快照資料不完整，已暫停顯示。</p>`}
    ${!L.veiled()&&snapshotOptions(all).length>0&&html`<${Btn} icon="chart-line" onClick=${()=>openSnapshots(currentPosition)}>比較資產快照</${Btn}>`}
    ${!all.length?html`<p class="cz-dim">保留這一天的資產、負債、淨值與各帳戶餘額。</p>`:
      html`<details class="le-pref"><summary>${all.length} 份快照 · 最近一次 ${all[0].date}</summary>
      ${all.map(x=>html`<button type="button" class="le-pairline" key=${x.id} onClick=${()=>detail(x)}><span>${x.date} · ${x.currency}</span><b>${maskedShot(x)?'••••':L.fmt(x.net,x.currency)}</b></button>`)}
    </details>`}
  </section>`;
}

export function PositionGroups({position}){
  const pane=usePane(),groups=new Map();
  for(const r of position.rows){
    if(!groups.has(r.group))groups.set(r.group,{value:0,miss:0,hidden:false,rows:[]});
    const g=groups.get(r.group),v=r.value;
    g.miss+=r.miss||0;
    if(v==null)g.miss++;
    else g.value+=v;
    if(r.hidden)g.hidden=true;
    g.rows.push(r);
  }
  return html`<section class="le-card le-position">
    <header><h2>資產分類</h2><small>${L.base()}</small></header>
    ${[...groups].sort((a,b)=>b[1].value-a[1].value).map(([name,g])=>html`<details key=${name}>
      <summary><span>${name}</span><b>${g.hidden?'••••':L.fmt(g.value)}</b></summary>
      ${g.rows.map(r=>html`<button key=${r.id} type="button" onClick=${()=>pane.go('#/ledger/'+r.route)}>
        <span translate=${r.id.startsWith('shared_')?null:'no'}>${r.name}</span><b>${r.hidden?'••••':L.fmt(r.amount,r.currency)}</b></button>`)}
      ${g.miss>0&&html`<p class="cz-dim">${g.miss} 筆缺少匯率</p>`}
    </details>`)}
    <div class="le-acts">
      <${Btn} size="s" icon="boxes" onClick=${()=>pane.go('#/ledger/items?t=assets')}>實物資產</${Btn}>
      <${Btn} size="s" icon="gift" onClick=${()=>pane.go('#/ledger/giftcard')}>禮品卡</${Btn}>
    </div>
    <small>實物以自行填寫的估值計算。點數及尚未確認的草稿不列入。</small>
  </section>`;
}
