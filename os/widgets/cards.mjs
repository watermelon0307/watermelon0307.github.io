import {h} from '../shared/markup.mjs';
import {widgetTitle} from '../shared/widget-labels.mjs';
import {t,lang} from './strings.mjs';
const icons={
  money:'M3 8V6a2 2 0 0 1 2-2h13v4M3 6a2 2 0 0 0 2 2h16v12H5a2 2 0 0 1-2-2V6Zm18 6h-4a2 2 0 0 0 0 4h4',
  clock:'M12 7v5l4 2M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0',
  month:'M6 4h12a2 2 0 0 1 2 2v14H4V6a2 2 0 0 1 2-2ZM8 2v4M16 2v4M4 9h16M8 13h2M14 13h2M8 16h2',
  tasks:'M3 6l2 2 4-5M12 6h9M3 13l2 2 4-5M12 13h9M4 20h5m3 0h9',
  agenda:'M4 5h7l2 3h7v12H4ZM8 13h8M8 16h5',
  files:'M4 3h11l5 5v13H4ZM14 3v6h6M8 13h8M8 17h4',
  table:'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10M12 2v4',
  stage:'M3 4h18v16H3ZM3 15Q11 10 9 4M21 15Q13 10 15 4M9 20v-2a3 3 0 0 1 6 0v2',
  receipts:'M3 12h4l3-8 4 16 3-8h4',
  move:'M9 5v1m0 5v1m0 5v1m6-13v1m0 5v1m0 5v1',
  pin:'M6 3h12M8 3v6l-3 5h14l-3-5V3M12 14v7',
  locked:'M5 10h14v11H5zM8 10V7a4 4 0 1 1 8 0v3M12 14v3'
};
export const title=k=>widgetTitle(k,lang());
export const route={
  money:'Chizu.html#/ledger',addMoney:'Chizu.html#/ledger?new=out',moneyBills:'Chizu.html#/ledger/list',
  moneySubs:'Chizu.html#/ledger/fixed?t=sub',moneyFund:'Chizu.html#/ledger/funds',
  moneyBudget:'Chizu.html#/ledger/budget',moneyTools:'Chizu.html#/ledger/widgets',
  clock:'Clock.dc.html',month:'Settings.dc.html#todo',tasks:'Settings.dc.html#todo',
  agenda:'Settings.dc.html#todo',files:'Files.html',table:'Files.html',stage:'Stage.html',receipts:'Universe.html'
};
export const icon=k=>h`<svg aria-hidden="true" viewBox="0 0 24 24"><path d="${icons[k]}"/></svg>`;
export const attr=on=>on?h`disabled`:'';
export const btn=(cmd,label,k='',off=false,cl='')=>h`<button data-do="${cmd}" data-kind="${k}" class="${cl}" ${attr(off)}>${label}</button>`;
const stamps=new Map();
export function date(at,fields){
  const key=lang()+JSON.stringify(fields);
  if(!stamps.has(key))stamps.set(key,new Intl.DateTimeFormat(lang(),fields));
  return stamps.get(key).format(at);
}
function month(now){
  const d=new Date(now),day=d.getDate(),year=d.getFullYear(),m=d.getMonth();
  const first=new Date(year,m,1).getDay(),days=new Date(year,m+1,0).getDate();
  return h`<div class="calendar" aria-label="${date(now,{dateStyle:'full'})}">
    <strong>${date(now,{month:'long',year:'numeric'})}</strong>
    <div>${Array.from({length:7},(_,i)=>h`<b>${date(new Date(2023,0,i+1),{weekday:'narrow'})}</b>`)}
      ${Array.from({length:first+days},(_,i)=>i<first?h`<i></i>`:
        h`<i ${i+1-first===day?h`aria-current="date"`:''}>${i+1-first}</i>`)}</div></div>`;
}
function clock(now) {
  const d=new Date(now),minutes=d.getMinutes();
  const angle=(d.getHours()%12+minutes/60)*30;
  return h`<div class="clock">
    <svg viewBox="0 0 100 100" aria-hidden="true">
      ${Array.from({length:12},(_,i)=>h`<path d="M50 7v6" transform="rotate(${i*30},50,50)"/>`)}
      <path stroke-width="4" d="M50 50V29" transform="rotate(${angle},50,50)"/>
      <path stroke-width="2" d="M50 50V15" transform="rotate(${minutes*6},50,50)"/>
      <circle cx="50" cy="50" r="3"/></svg>
    <div><strong>${date(now,{hour:'2-digit',minute:'2-digit',hourCycle:'h23'})}</strong>
      <span>${date(now,{month:'short',day:'numeric',weekday:'short'})}</span></div>
  </div>`;
}
function rows(kind,size,value,now){
  if(kind==='money'){
    const actions=['addMoney','moneyBills','moneyBudget','moneySubs','moneyFund','moneyTools'].slice(0,size==='l'?6:size==='m'?3:1);
    return h`<div class="money-actions">${actions.map(k=>btn('open',title(k),k))}</div>`;
  }
  if(kind==='month')return month(now);
  if(kind==='clock')return clock(now);
  if(!value)return h`<p class="blank">${icon('locked')} ${t('內容已隱藏')}</p>`;
  if(value.error)return h`<p class="blank">${t('無法讀取，請重試。')}</p>`;
  if(kind==='receipts')return value.last?
    h`<p class="blank"><b>${t('最近一筆')}</b>${globalThis.WarmthI18n?.t("core."+value.last.topic,title('receipts'))||title('receipts')}<small>${date(value.last.at,{dateStyle:'short',timeStyle:'short'})}</small></p>`:
    h`<p class="blank">${t('尚無可顯示的紀錄')}</p>`;
  if(!value.items?.length)return h`<p class="blank">${t(kind==='tasks'?'目前沒有待辦':kind==='agenda'?'這週沒有安排':'尚無可顯示的檔案')}</p>`;
  return h`<ul>${value.items.slice(0,size==='l'?4:2).map(row=>h`<li>
    <span>${row.title}</span>
    <time class="${kind==='tasks'&&row.at&&row.at<now?'late':''}">${row.at?date(row.at,row.allDay?
      {month:'numeric',day:'numeric'}:{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):''}</time>
  </li>`)}</ul>`;
}
export function card(item,index,model,editing,canSee){
  const {kind:k,size}=item;
  const invisible=YWDeskWidgets.scopes.includes(k)&&!model.allowed[k];
  const data=model.data[k],available=canSee||k==='clock'||k==='month';
  return h`<article data-id="${k}" data-size="${size}" class="${editing?'editing':''}">
    <div class="cap">${icon(k)}<b>${title(k)}</b>
      ${!editing&&available&&Number.isInteger(data?.total)?h`<span>${data.total}</span>`:''}
      ${editing?h`<button data-drag="${k}" aria-label="${t('移動')} ${title(k)}">${icon('move')}</button>`:''}
    </div>
    ${editing?h`<div class="order">
      <label>${t('尺寸')}<select data-size-of="${k}">${YWDeskWidgets.sizes.map(v=>
        h`<option value="${v}" ${v===size?h`selected`:''}>${title(v)} · ${v==='s'?'1×1':v==='m'?'2×1':'2×2'}</option>`)}</select></label>
      <div>${btn('before',h`<span aria-hidden="true">←</span><span class="sr">${t('往前移')}</span>`,k,!index)}
      ${btn('after',h`<span aria-hidden="true">→</span><span class="sr">${t('往後移')}</span>`,k,index===model.board.items.length-1)}
      ${btn('remove',h`<span aria-hidden="true">−</span><span class="sr">${t('移除')}</span>`,k)}</div>
    </div>`:h`<div class="face">${available?rows(k,size,data,model.now):h`<p class="blank">${t('預覽排列')}</p>`}</div>
    ${available&&invisible?btn('allow',t('允許顯示'),k,false,'allow'):btn('open',t('開啟')+' ↗',k,false,'link')}`}
  </article>`;
}
