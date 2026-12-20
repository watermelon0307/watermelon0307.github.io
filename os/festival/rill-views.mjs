import {h} from '../shared/markup.mjs';
import {requests,lines,skies,moves,scores,selectable,question,seconds} from './rill.mjs';
import {t} from './strings.mjs';

const button=(action,label,id='',cls='')=>h`<button type="button" data-act="rill-${action}" data-id="${id}" class="${cls}">${t(label)}</button>`;
const names={move:'動作',sky:'場景',score:'樂句'};
const variants={move:moves,sky:skies,score:scores};
export const sign=()=>h`<article class="card tide">
    <b class="folio">ANGEL LIVE　/　RILL</b>
    <h2>${t('潮汐信箱')}</h2>
    <p>${t('安排漣漣的九秒演出。公開場次可以回應觀眾點播，也能先在這裡離線彩排。')}</p>
    <div class="row">${button('sample','試演一段','','fill')}</div>
  </article>`;
export const screen=()=>h`<section class="tide-tv">
    <div class="spread"><b>ANGEL Live　/　${t('漣漣')}</b><span data-state></span></div>
    <canvas width="800" height="450" role="img" aria-label="${t('飛行的星光魟魚')}"></canvas>
    <progress max="${seconds}" value="0" aria-label="${t('進度')}"></progress>
    <div class="tide-lines"><strong data-slogan aria-live="polite"></strong><small data-credit></small></div>
    <div class="row">${button('motion','動態畫面')}${button('audio','樂音')}</div>
  </section>`;
export function receiver(f,live){
  const shots=f.signals;
  if(!shots?.length)return '';
  return h`<div class="tide-box">
    ${screen()}
    <div class="row tide-takes">${shots.map((s,i)=>h`<button type="button" data-act="rill-play" data-id="${i}">
      ▷ ${t('重播')} ${i+1}</button>`)}
      ${live&&button('sync','跟上現場')}
    </div>
  </div>`;
}
export function board(show,f){
  if(!f.signals?.length)return '';
  const live=show.phase==='live',audience=live&&show.enrolled&&!show.work.mine;
  const totals=(live?show.totals:f.counts)?.requests;
  if(!totals)return '';
  return h`<section class="tide-post">
    <h3>${t('潮汐信箱')}</h3>
    ${audience&&h`<p>${t('每人可送一句點播，再點一次撤回。這句台詞結束後只保留總數，已播出的回應會留在回看裡。')}</p>`}
    <div class="poll">${requests.map((text,i)=>audience?
      h`<button type="button" data-act="rill-request" data-id="${i}" aria-pressed="${String(f.requested===i)}">
        <span>${t(text)}</span><b>${totals[i]}</b></button>`:
      totals[i]>0&&h`<p class="tally"><span>${t(text)}</span><b>${totals[i]}</b></p>`)}
    </div>
    ${!audience&&!totals.some(Boolean)&&h`<small>${t('這句台詞沒有點播。')}</small>`}
  </section>`;
}
export function author(show){
  if(show.phase!=='live'||!show.enrolled||!show.work.mine||!show.totals?.requests)return '';
  const n=show.frames.at(-1).signals?.length||0;
  const used=show.frames.reduce((sum,f)=>sum+(f.signals?.length||0),0);
  return h`<div class="mix">
    <div class="spread"><b>ANGEL Live</b><small>${n} / 4　·　${used} / 48</small></div>
    ${n<4&&used<48?button('open','潮汐信箱 · 導播'):h`<small>${t('已達播出上限。')}</small>`}
  </div>`;
}
const fields=(p,name,choices)=>h`<fieldset><legend>${t(names[name])}</legend>
  <div class="row">${choices.map((label,i)=>h`<button type="button" data-act="rill-change" data-id="${name}.${i}"
    aria-pressed="${String(i===p[name])}">${t(label)}</button>`)}</div></fieldset>`;
export function desk(plan,show,counts){
  const list=selectable(counts);
  const n=question(plan.line);
  // A request may have disappeared during review. Keep the actual draft
  // visible in the picker but prevent reselecting a withdrawn request.
  if(n>=0&&!list.includes(plan.line))list.push(plan.line);
  return h`<div class="tide-desk">
    ${screen()}
    <div class="row">${button('test','重播')}${show&&button('ai','請 AI 編排')}</div>
    <label>${t('主持台詞')}
      <select name="rill-line">${list.map(i=>h`<option value="${i}" ${i===plan.line&&'selected'} ${question(i)>=0&&!counts[question(i)]&&'disabled'}>
        ${question(i)>=0?t(requests[question(i)])+'　→ ':''}${t(lines[i])}
      </option>`)}</select>
    </label>
    ${n>=0&&h`<p>${t('回應點播')} · ${t(requests[n])}　× ${counts[n]}</p>`}
    ${Object.entries(variants).map(([k,v])=>fields(plan,k,v))}
    ${show?h`<p>${t('每句最多四段，每場最多四十八段。換句會中斷現場，回看保留完整片段。')}</p>
      <div class="row">${button('check','核對播出內容','','fill')}</div>`:
      h`<small>${t('僅在本機試演，不連線、不存檔。')}</small>`}
  </div>`;
}
export const proof=p=>h`<div class="tide-desk">
   <h3>${t(lines[p.line])}</h3><p>${t(skies[p.sky])} · ${t(moves[p.move])} · ${t(scores[p.score])}</p>
   ${p.ai&&h`<small>${t('主持人標記 AI 協作')}</small>`}
   <p>${t('已登入的觀眾可以收看、點播及回看。發出後無法收回這一段，撤回作品會一併下架所有場次。')}</p>
   <div class="row">${button('return','回到彩排')}${button('cast','確認公開播出','','fill')}</div>
  </div>`;
export const model=(route,counts)=>h`<div class="tide-desk">
    <strong>${route.provider}　·　${route.model}</strong>
    <p>${t(route.mode==='own'?'使用自己的模型服務，可能產生供應商費用。':'使用餘溫官方模型，將按現有方案計費。')}</p>
    <p>${t('送出場景類別、心情、轉場類型、點播總數和內建選項。AI 選擇主持台詞與表演，先在本機試演。')}</p>
    ${counts.map((x,i)=>x>0&&h`<small>${t(requests[i])}　× ${x}</small>`)}
    <p>${t('不傳劇本、觀眾身分或私聊。即使停止或沒有播出，模型已完成的編排仍可能計費。')}</p>
    <div class="row">${button('return','回到彩排')}${button('direct','確認並請 AI 編排一次','','fill')}</div>
  </div>`;
export const wait=()=>h`<div class="tide-desk"><p role="status">${t('正在編排…')}</p>
    <div class="row">${button('return','停止並回到彩排')}</div></div>`;
