import {h} from '../shared/markup.mjs';
import {stamp} from './art.mjs';
import {t} from './strings.mjs';
import {fits,foods,foodName,kitchenView,targetBatches} from './kitchen.mjs';

const sprite=i=>stamp(['lunch','egg','pepper','greens','shiitake'][i]);
const remaining=n=>n?n+' s':t('可裝盒');
const panLabel=(p,mine)=>h`<div class="pan ${mine?'mine':''}">
  ${p.food?sprite(p.food):stamp('pan')}
  <div><small>${mine?t('你的鍋'):t('隊友的鍋')}</small>
  <strong>${p.food?foodName(p.food)+' ×'+p.portions:t('空鍋')}</strong>
  <span>${!p.food?t('準備開鍋'):p.unused?t('可換菜'):
    h`<b data-hot="${p.due}">${remaining(p.seconds)}</b>`}</span></div></div>`;

function ticket(k,row,i,on){
  const {seat,pan}=k;
  const ready=fits(row,seat,pan.food)&&!!pan.portions;
  const mine=row.sides[seat],done=mine&&row.sides[1-seat];
  const seconds=k.pans[seat].seconds;
  const hint=done?t('已送出'):mine?t('等隊友'):t('待備料');
  return h`<li class="lunch-row ${done?'served':ready?'fits':''}">
    <b class="lunch-no">#${i+1}</b>
    ${row.want.map(f=>{
      const who=row.sides.indexOf(f);
      return h`<div class="dish ${who<0?'':'added'}">${sprite(f)}
        <span>${foodName(f)}<small>${who<0?t('尚缺'):who===seat?t('你')+' ✓':t('隊友')+' ✓'}</small></span></div>`;
    })}
    ${ready?h`<button type="button" class="btn main" data-act="step" data-op="pack" data-id="${i}"
      aria-label="${t('裝入')} ${foodName(pan.food)} · #${i+1}"
      data-choice="${pan.food}" data-pack-at="${pan.due}" data-enabled="${on?'yes':'no'}"
      ${seconds||!on?'disabled':''}>${seconds?seconds+' s':t('裝盒')}</button>`:
      h`<span class="sent">${done?'✓ ':''}${hint}</span>`}
  </li>`;
}

export function kitchenBoard(g,on,now){
  const k=kitchenView(g,now);
  const {seat,orders,pan,pans,usable,complete,need,served}=k;
  const tip=!need.length?t('你這一邊已裝好，等隊友放菜。'):
    pans[seat].seconds?t('倒數結束後，選一份便當裝盒。'):t('選一份便當，按「裝盒」。');
  const canCook=!served&&!usable&&need.length>0;
  return h`<section class="galley">
    <div class="run"><strong>${t('已送出')} ${complete} / ${orders.length}</strong>
      <span>${t('備料鍋數')} <b>${k.batches}</b></span></div>
    <progress class="lunch-progress" aria-label="${t('已送出')}" max="${orders.length}" value="${complete}"></progress>
    ${served?h`<div class="lunch-total">${sprite(0)}
      <strong>${k.batches===targetBatches[g.layout]?t('用最少的鍋數完成了！'):t('今天的便當都送出了。')}</strong>
      <small>${t('最少備料鍋數')} · ${targetBatches[g.layout]}</small></div>`:
      h`<div class="pans">${panLabel(pans[seat],true)}${panLabel(pans[1-seat],false)}</div>
      ${canCook?h`<h3>${pan.portions?t('這道菜已經夠了，換一道吧。'):t('選一道菜，一鍋兩份。')}</h3>
        <div class="pantry">${foods.map(f=>h`<button type="button" data-act="step" data-op="cook"
          data-id="${seat}" data-choice="${f}" aria-label="${t('開鍋')} · ${foodName(f)}"
          ${!on||!need.includes(f)?'disabled':''}>${sprite(f)}<span>${foodName(f)}</span></button>`)}</div>`:
        h`<p class="chef-tip" role="status">${tip}</p>`}`}
    <ol class="lunch-list">${orders.map((row,i)=>ticket(k,row,i,on))}</ol>
    ${!served&&h`<p class="hint">${t('每份便當兩道菜，兩人各放一道。可以先準備不同餐點。')}</p>`}
  </section>`;
}

// Update only clock labels and eligibility. Never issue an action or a
// network request from a timer. The server checks the deadline again.
export function tickKitchen(root,now,blocked){
  let delay=Infinity;
  for(const el of root.querySelectorAll('[data-hot],[data-pack-at]')){
    const button=el.hasAttribute('data-pack-at');
    const due=Number(button?el.dataset.packAt:el.dataset.hot);
    const ms=due-now;
    const caption=ms>0?Math.ceil(ms/1000)+' s':button?t('裝盒'):t('可裝盒');
    if(el.textContent!==caption)el.textContent=caption;
    if(button)el.disabled=ms>0||blocked||el.dataset.enabled!=='yes';
    if(ms>0)delay=Math.min(delay,ms%1000+18);
  }
  const tip=root.querySelector('.chef-tip');
  if(tip&&root.querySelector('[data-pack-at]:enabled')&&tip.textContent!==t('選一份便當，按「裝盒」。'))
    tip.textContent=t('選一份便當，按「裝盒」。');
  return delay;
}
