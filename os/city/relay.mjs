import {h} from '../shared/markup.mjs';
import {initial} from './engine.mjs';
import {point,near} from './grid.mjs';
import {jobs} from './jobs.mjs';
import {name,delivery,mark,chip,placeName} from './controls.mjs';
import {districts,walk} from './panels.mjs';
import {t} from './strings.mjs';
import {near as islandNear,location as islandAt,areas} from './tide-grid.mjs';
import {jobs as repairs} from './tide-work.mjs';
import {openSignals,repaired} from './harbor-model.mjs';
import {pixels,dailyStop} from './glass-grid.mjs';
import {planters} from './garden-model.mjs';

export const self=d=>d.players.find(p=>p.id===d.me);
const waves=['你好','在這裡','出發吧','等一下','收到','謝謝'];
const glyphs=['●','▲','◆','■'];
const labels=['圓形','三角形','菱形','正方形'];
const order=[
  '郵務員按原順序排列。',
  '植栽師從最後一個開始倒排。',
  '燈光師互換前兩個，再互換後兩個。'
];
const result=['郵件送達，收件處掛起了彩旗。','灌溉完成，花圃開花了。','燈組接通，這一區的地標亮了起來。'];
export const format=iso=>new Date(iso).toLocaleTimeString([], {hour:'2-digit',minute:'2-digit',hour12:false});
export const timer=end=>h`<time class="ct-remaining" data-until="${end}" dateTime="${end}">…</time>`;
const done=(d,j)=>(d.done & (1<<j.id))!==0;
const hasTime=(p,now)=>p.relay&&Date.parse(p.relay.until)>now;
export const says=(p,now)=>p.gesture!==undefined&&Date.parse(p.gestured)+6000>now?t(waves[p.gesture]):'';
export const signals=(d,now,job)=>d.players.filter(p=>hasTime(p,now)&&(job==null||job===p.relay.job));
const title=j=>t(j.role)+' · '+t(j.cargo);
const route=j=>h`<div class="ct-itinerary">${name(j.source)}${mark('walk')}${name(j.target)}</div>`;
const shape=i=>h`<i class="ct-shape" data-symbol="${i}" role="img" aria-label="${t(labels[i])}">${glyphs[i]}</i>`;
const ribbon=pattern=>h`<div class="ct-ribbon">${pattern.map(shape)}</div>`;

// Only current server positions are projected. Offset co-located avatars
// for legibility. Navigation and all decisions still use the exact tile.
export function projection(d,now,prev){
  const sea=d.harbor?.inside,me=self(d),city=initial(),pin=(sea?islandNear:near)(me.cell),counts=new Map([[me.cell,1]]);
  for(const p of d.players)if(p!==me)counts.set(p.cell,(counts.get(p.cell)||0)+1);
  const placed=new Map();
  city.peers=d.players.filter(p=>p!==me).map(p=>{
    const pos=point(p.cell),n=counts.get(p.cell),i=placed.get(p.cell)||0;
    placed.set(p.cell,i+1);
    if(n>1){
      // A busy platform needs a second ring. Keep the player's centre
      // free and use only the projected coordinates to group visitors.
      const same=p.cell===me.cell,total=same?n-1:n,split=total>8,inner=split&&i<5;
      const slots=split?(inner?5:total-5):total;
      let r=same?1.15:.67;
      if(split)r=inner?1.05:2.03;
      else if(n>5)r=1.55;
      else if(!same&&n===5)r=.82;
      const angle=(i+.18+(split&&!inner ? .5 : 0))*Math.PI*2/slots;
      pos.x+=Math.cos(angle)*r;pos.z+=Math.sin(angle)*r;
    }
    return {...pos,face:p.face,gesture:says(p,now)?p.gesture:undefined,relay:sea?Date.parse(p.aid?.until)>now:!!hasTime(p,now)};
  });
  city.waving=!!says(me,now);
  city.at=me.cell;city.face=me.face;
  if(!sea&&d.gallery){
    city.windowKey=JSON.stringify(d.gallery);
    city.windows=Array.from({length:6},(_,i)=>{
      const windows=[];
      if(d.gallery[i])windows.push({daily:false,tiles:pixels(d.gallery[i])});
      if(d.gallery[6]&&dailyStop(d.gallery.day)===i)windows.push({daily:true,tiles:pixels(d.gallery[6])});
      return windows;
    });
  }
  if(!sea&&d.garden){
    city.planters=planters(d);
    city.windowKey=(city.windowKey||'')+'|'+JSON.stringify(city.planters);
  }
  city.shared=true;
  city.seen=[...new Set([...(prev?.seen||[0]),...(pin?[pin.id]:[])])];
  // One full in-world day passes over the scheduled two hours.
  city.clock=Math.max(0,Math.floor((now-Date.parse(d.start))*.0012));
  if(sea){
    city.notes=[];
    city.done=repairs.filter(j=>repaired(d,j)).map(j=>({id:j.id}));
    const target=openSignals(d,now).find(p=>p!==me);
    if(target)city.task={id:target.aid.job,started:true};
  }else{
    city.done=jobs.filter(j=>done(d,j)).map(j=>j.id);
    const target=signals(d,now).find(p=>p!==me);
    if(target)city.task={id:target.relay.job,picked:true};
  }
  return {coast:city,shared:true,harbor:!!d.harbor,revision:d.seq};
}

export function crew(d,now){
  const sea=d.harbor?.inside;
  const where=at=>sea?t(islandNear(at)?.name||areas[islandAt(at)].name):placeName(at);
  return {title:'同行旅人',body:h`<div class="ct-row"><b>${t('同區可見')} ${d.players.length} · ${t('全場上限')} ${d.capacity||8}</b>
    <small>${t('結束時間')} · ${format(d.until)}</small></div>
    ${d.meet||d.garden?h`<div class="ct-actions">
      ${d.meet?chip('stations','六站會合','','','seal'):''}
      ${d.garden?chip('garden','月臺花園','','','tree'):''}</div>`:''}
    <div class="ct-list">${d.players.map((p,i)=>h`<div class="ct-item">
      <canvas class="ct-peer" data-portrait="${i}" aria-hidden="true"></canvas>
      <span class="grow"><b>${p.name}${p.id===d.me?' · '+t('自己'):''}</b>
        <small>${p.host?t('群主')+' · ':''}${where(p.cell)}${says(p,now)?' · '+says(p,now):''}</small>
      </span>
      ${sea&&Date.parse(p.aid?.until)>now?chip('job','修復',p.aid.job,'','work'):hasTime(p,now)?chip('job','接力',p.relay.job,'','work'):p.id!==d.me&&p.cell!==self(d).cell?
        chip('visit','前往',p.id,'','walk'):''}
    </div>`)}</div>${d.harbor?h`<p>${t('只會顯示同一張地圖上的同行旅人。')}</p>`:''}<small>${t('只走到對方目前的位置，不會自動跟隨。')}</small>`,
    actions:[chip('wave','打招呼','','','turn'),chip('leave','離開同行','','strong','back')]};
}
export function greetings(){
  return {title:'打招呼',body:h`<p>${t('表情顯示六秒，不會傳到群聊。')}</p>
    <div class="ct-actions">${waves.map((w,i)=>chip('greet',w,i))}</div>`};
}
export function info(d,group){
  return {title:'新霓市・群組同行',body:h`<div class="ct-note"><b>${group}</b>
    <p>${t('結束時間')} · ${format(d.until)}　${t('共同完成')} · ${jobs.filter(j=>done(d,j)).length}/18</p></div>
    <p>${t('點街道移動，或從地圖選目的地。鍵盤可用方向鍵、M 地圖、J 接力。')}</p>
    <p>${t('一人在起點發出圖案，另一人在終點依規則重排。兩人都要留在現場。')}</p>
    <p>${t('訊號最多保留九十秒。移動或離開會收回訊號。')}</p>
    ${d.meet?h`<p>${t('打開同行旅人，選六站會合。兩位旅人可以在同一座車站集章。')}</p>`:''}
    ${d.harbor?h`<p>${t('各站可轉乘渡船。只有同一張地圖上的人看得見彼此。')}</p>`:''}
    <small>${t('離開後不再分享位置。關閉或切到背景會離場。斷線最遲四十秒後失效。')}</small>`,
    actions:[chip('jobs','接力','','strong','work'),chip('crew','同行旅人','','','person')]};
}
export function offers(d,f,now){
  const list=jobs.filter(j=>j.origin===f.area||f.area<0);
  const on=signals(d,now);
  return {title:'城市接力',body:h`<div class="ct-row">
    <b>${t('共同完成')}　${jobs.filter(j=>done(d,j)).length}/18</b>${chip('help','操作說明','','plain','help')}</div>
    ${on.length?h`<div class="ct-note"><b>${t('等待接力')}</b><div class="ct-list">${on.map(p=>{
      const j=jobs[p.relay.job];
      return h`<button class="ct-item" type="button" data-city="job" data-key="${j.id}">
        ${mark(delivery[j.k])}<span class="grow"><b>${p.name}</b><small>${t('送往')} · ${t(j.target.name)}</small></span>
        ${timer(p.relay.until)}${mark('next')}</button>`;
    })}</div></div>`:''}
    <small>${t('按起點篩選')}</small>${districts(f.area)}
    <div class="ct-list">${list.map(j=>h`<button type="button" class="ct-item" data-city="job" data-key="${j.id}">
      ${mark(delivery[j.k])}<span class="grow"><b>${title(j)}</b>
        <small>${t(j.source.name)} → ${t(j.target.name)}</small></span>${mark(done(d,j)?'done':'next')}</button>`)}</div>`};
}
export function offer(d,now,j,dist){
  const me=self(d),at=near(me.cell),others=signals(d,now,j.id).filter(p=>p!==me);
  const source=at===j.source,target=at===j.target;
  const waiting=hasTime(me,now)&&me.relay.job===j.id;
  const complete=done(d,j);
  const action=complete?chip('jobs','接力','','strong','work'):waiting?
    chip('stop','收回訊號',me.relay.id):source?chip('signal','發出圖案',j.id,'strong','turn'):
      others.length?target?'':walk(j.target,dist):target?'':walk(j.source,dist);
  return {title:title(j),body:h`${route(j)}
    ${complete?h`<p>${t(result[j.k])}</p>`:h`<p>${t('一人在起點發出圖案，另一人在終點依規則重排。兩人都要留在現場。')}</p>
    <div class="ct-note">${waiting?h`<b>${t('等待接力')} · ${timer(me.relay.until)}</b>
      ${ribbon(me.relay.pattern)}<small>${t('訊號最多保留九十秒。移動或離開會收回訊號。')}</small>`:
      h`<b>${t(order[j.k])}</b><p>${t(source?'訊號最多保留九十秒。移動或離開會收回訊號。':
        target&&!others.length?'等待另一位旅人在起點發出圖案。':others.length?'請到終點接力。':'請先到起點發出圖案。')}</p>`}</div>
    ${others.map(p=>h`<div class="ct-row"><span class="grow"><b>${p.name}</b>
      <small>${timer(p.relay.until)}</small></span>
      ${target?chip('sort','接收圖案',p.relay.id,'strong','work'):''}</div>`)}
    <div class="ct-actions">${chip('spot','起點',j.source.id,'','pin')}${chip('spot','終點',j.target.id,'','pin')}</div>`}`,
    actions:action};
}
export function arrange(d,now,f){
  const p=signals(d,now).find(x=>x.relay.id===f.turn);
  if(!p)return {title:'城市接力',body:h`<p>${t('此訊號已結束，請選新的接力。')}</p>`,actions:chip('jobs','接力')};
  const j=jobs[p.relay.job];
  return {title:title(j),body:h`<div class="ct-row"><b>${p.name}</b>${timer(p.relay.until)}</div>
    ${ribbon(p.relay.pattern)}<b>${t(order[j.k])}</b>
    <div id="ct-board">${board(f)}</div>`,
    actions:[chip('clear','重排'),chip('submit','交付圖案',f.turn,'strong','done',f.order.length!==4)]};
}
export function board(f){
  return h`<div class="ct-keys">${glyphs.map((g,i)=>h`<button type="button" data-city="symbol" data-key="${i}"
    aria-pressed="${String(f.order.includes(i))}" aria-label="${t(labels[i])}">
    ${shape(i)}<b>${f.order.includes(i)?f.order.indexOf(i)+1:'·'}</b></button>`)}</div>
    <small>${t('依序點選四個圖案。再點一次可取回。')}</small>`;
}
export function where(d,now,city){
  const me=self(d),s=hasTime(me,now)?me:signals(d,now)[0];
  if(!s)return h`<button type="button" class="ct-route" data-city="jobs">
    ${mark('work')}<span>${t('接力')} · ${city.done.length}/18</span>${mark('next')}</button>`;
  const j=jobs[s.relay.job];
  return h`<button type="button" class="ct-route" data-city="job" data-key="${j.id}">
    ${mark(delivery[j.k])}<span>${s===me?t('等待接力'):t(j.target.name)}</span>
    ${timer(s.relay.until)}${mark('next')}</button>`;
}
