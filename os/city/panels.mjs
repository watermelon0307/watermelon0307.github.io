import {h} from '../shared/markup.mjs';
import {t} from './strings.mjs';
import {areas,near,pins,loop,types,service,point} from './grid.mjs';
import {jobs,letters,blooms,lights,restored} from './jobs.mjs';
import {light,hours,discovered} from './engine.mjs';
import {mark,chip,name,delivery,steps,collected,stop} from './controls.mjs';

const descriptions=[
  '辦公樓頂的天線映著朝霞。從中央站搭上環線，可以到達其餘五區。',
  '低矮的屋簷一座挨著一座，印刷小屋還留著上一季的活字。',
  '天文圖書室和觀星臺共用一份星圖，日落以後窗邊亮起暖燈。',
  '河的南邊是露天舞臺，沿岸往東能望見夕照摩天輪。',
  '社區菜園隔壁是白樺廣場，清晨可以聽到樹梢上的鳥聲。',
  '潮水沿防波堤分成兩道，東岸燈塔是環線最遠的路標。'
];
const rewards=['郵件送達，收件處掛起了彩旗。','灌溉完成，花圃開花了。','燈組接通，這一區的地標亮了起來。'];
const effects=['彩旗','花圃','燈景'];
const periodNames=['清晨','午間','黃昏','夜晚'];
const tally=(label,n)=>h`<span><strong>${n}</strong><small>${t(label)}</small></span>`;
export function districts(i,all=true){
  return h`<div class="ct-zones">${[...(all?[-1]:[]),1,0,2,4,3,5].map(n=>h`<button type="button"
    aria-pressed="${String(n===i)}" data-city="zone" data-key="${n}">${n<0?t('全市'):t(areas[n].name)}</button>`)}</div>`;
}
export function index(city,form){
  return {title:'街區地圖',body:h`<canvas id="city-overview" role="img" aria-label="${t('橘線為環線電車，深藍點為目前位置。')}"></canvas>
    <div class="ct-row"><small>${t('橘線為環線電車，深藍點為目前位置。')}</small>${chip('nearest','最近車站','','','rail')}</div>
    ${districts(form.area)}
    <input id="city-query" type="search" maxlength="48" placeholder="${t('搜尋地標、用途或站碼')}" aria-label="${t('搜尋地標、用途或站碼')}" value="${form.query}">
    <div id="city-results" class="ct-list"></div>`};
}
export function places(city,form,distance){
  const query=form.query.trim().normalize('NFKC').toLowerCase();
  const relevant=p=>form.area<0||form.area===p.area;
  const found=p=>[p.name,t(p.name),areas[p.area].name,t(areas[p.area].name),p.code,t(types[p.kind])]
    .some(s=>s.normalize('NFKC').toLowerCase().includes(query));
  const results=pins.filter(p=>relevant(p)&&found(p)).sort((a,b)=>distance[a.at]-distance[b.at]||a.id-b.id);
  return results.length?results.map(p=>h`<button type="button" data-city="spot" data-key="${p.id}" class="ct-item">
    ${stop(p)}<span class="grow"><b>${t(p.name)}</b>
    <small>${t(areas[p.area].name)} · ${t(types[p.kind])}</small></span>
    ${city.seen.includes(p.id)?mark('done'):''}<small>${p===near(city.at)?t('所在位置'):steps(distance[p.at])}</small>${mark('next')}</button>`):
    h`<p>${t('找不到地標。試試全市或其他字詞。')}</p>`;
}
export function walk(pin,distance){
  return chip('walk',t('步行前往')+' · '+steps(distance[pin.at]),pin.id,'strong','walk');
}
function seal(trip,i){
  const city=trip.coast,n=discovered(city,i),saved=collected(trip,i);
  if(saved)return chip('album','查看手帳中的地區章',i,'','seal');
  return h`<div class="ct-note">
    <p>${t('走訪三處車站以外的地標後，回到本站收藏地區章。')} ${Math.min(n,3)}/3</p>
    ${n>=3?chip('stamp','收藏地區章',i,'strong','seal'):chip('area','找地標',i,'','map')}</div>`;
}
export function spot(trip,id,distance){
  const city=trip.coast,p=pins[id],here=near(city.at)===p;
  const j=jobs.find(j=>j.source===p||j.target===p);
  const source=j?.source===p,finish=!!j&&city.done.includes(j.id);
  return {title:p.name,body:h`<div class="ct-row">${stop(p)}
    <span class="grow"><b>${t(areas[p.area].name)} · ${t(types[p.kind])}</b>
      <small>${t(here?'所在位置':city.seen.includes(p.id)?'曾經到訪':'尚未到訪')} · X ${p.x} · Z ${p.z}</small></span></div>
    <p>${t(descriptions[p.area])}</p>
    ${j?h`<div class="ct-note"><b>${t(j.role)} · ${t(j.cargo)}</b>
      <p>${finish?t(rewards[j.k]):h`${t(source?'送往':'來自')} ${name(source?j.target:j.source)}`}</p>
      ${!finish?chip('job','查看委託',j.id,'',delivery[j.k]):''}</div>`:''}
    ${!trip.shared&&here&&p.kind===0?seal(trip,p.area):''}`,
    actions:here?[p.kind===0?chip('rail','搭電車','','strong','rail'):'',
      p.kind===7||p.kind===4||finish?chip('vista','遠眺','','','view'):'',
      chip('area','探索這一區',p.area,'','map')]:walk(p,distance)};
}
export function stamp(trip,i){
  return {title:'收藏地區章',body:h`<h3>${t(areas[i].name)}</h3>
    <p>${t('這枚章會放入下方世界線的集章冊，並計入小屋解鎖進度。')}</p>
    <div class="ct-note"><b>${trip.title}</b><small>${trip.name} · ${trip.line.slice(-5)}</small></div>
    <p>${t('不會自動寫入角色記憶或發佈到社群。')}</p>`,
    actions:chip('district','確認收藏',i,'strong','seal')};
}
export function closest(city,distance){
  return pins.filter(p=>!p.kind).sort((a,b)=>distance[a.at]-distance[b.at])[0];
}
export function rail(trip,distance){
  const city=trip.coast,p=near(city.at),on=p?.kind===0;
  const first=on?p:closest(city,distance),origin=first.area;
  return {title:'環線電車',body:h`<div class="ct-note"><small>${t(on?'現在月臺':'最近車站')}</small>
    <h3>${name(first)}</h3>${!on?h`<p>${t(trip.shared?'抵達月臺後就能搭車。':'抵達月臺後就能搭車。每站經過九分鐘的城市時間。')}</p>${walk(first,distance)}`:''}</div>
    ${on&&(!trip.shared||trip.harbor)?h`<button type="button" class="ct-item ct-tidal" data-city="${trip.shared?'harbor':'islands'}">
      ${mark('compass')}<span class="grow"><b>${t('潮汐列島')}</b>
      <small>${t('轉乘渡船，前往三座離島。')}</small></span>${mark('next')}</button>`:''}
    <div class="ct-list">${loop.filter(i=>i!==origin).map(i=>{
      const pin=pins[i*8],hops=service(origin,i).length-1;
      return h`<button class="ct-item" type="button" data-city="${on?'line':'spot'}" data-key="${on?i:pin.id}">
        ${stop(pin)}<span class="grow"><b>${t(pin.name)}</b><small>${t(areas[i].name)}</small></span>
        <small>${on?trip.shared?hops+' '+t('站'):hops*9+' '+t('分鐘'):steps(distance[pin.at])}</small>${mark('next')}</button>`;
    })}</div>${on&&!trip.shared?seal(trip,origin):''}`};
}
export function departure(trip){
  const city=trip.coast;
  return {title:'潮汐列島',body:h`<div class="ct-note"><small>${t('現在月臺')}</small>
    <h3>${name(near(city.at))}</h3>
    <p>${t('接駁船經過十五分鐘的城市時間。海岸線的位置和原有委託都會保留。')}</p>
    <p>${t('在島上觀察潮汐、修復棲地、繪製航線和拼貼牆畫。可以從任一座碼頭返程。')}</p>
    ${trip.tide?h`<p>${t('繼續上次的列島進度')} · ${trip.tide.seen.length} / 24</p>`:''}</div>`,
    actions:[chip('back','返回'),chip('tide-embark','搭船出發','','strong','compass')]};
}
export function line(city,i){
  const stations=service(near(city.at).area,i),n=(stations.length-1)*9;
  return {title:'搭電車',body:h`<div class="ct-line">${stations.map(j=>h`<div>
    ${name(pins[j*8])}<small>${t(areas[j].name)}</small></div>`)}</div>
    <p>${city.peers?(n/9)+' '+t('站'):t('城市時間')+' +'+n+' '+t('分鐘')}</p>`,
    actions:chip('ride','出發',i,'strong','rail')};
}
export function clock(city){
  const data=light(city);
  return {title:'城市時間',body:h`<div class="ct-sun" data-period="${data.period}">
    <b>DAY ${data.day} · ${t(data.sky)}</b><strong>${data.shown}</strong></div>
    <p>${t('每走六步過一分鐘。休息會前進到下一個指定時刻，只影響這條世界線的城市。')}</p>
    <div class="ct-grid">${hours.map((hour,i)=>chip('rest',t(periodNames[i])+' · '+String(hour).padStart(2,'0')+':00'+
      (hour<=data.h?' · '+t('明天'):''),hour))}</div>`};
}
export function log(trip){
  const c=trip.coast,pt=point(c.at);
  return {title:'旅行足跡',body:h`<div class="ct-note"><b>${trip.title}</b>
    <small>${trip.name} · ${trip.line.slice(-5)} · X ${pt.x} · Z ${pt.z}</small></div>
    <div class="ct-tally">${tally('步數',c.steps)}${tally('搭車',c.rings)}${tally('地標',c.seen.length+'/48')}${tally('委託',c.done.length+'/18')}</div>
    <h3>${t('街區變化')} · ${areas.filter((_,i)=>restored(c,i)).length}/6</h3>
    <div class="ct-list">${areas.map((a,i)=>h`<button class="ct-item" type="button" data-city="area" data-key="${i}">
      ${stop(pins[i*8])}<span class="grow"><b>${t(a.name)} · ${c.seen.filter(id=>pins[id].area===i).length}/8</b>
      <small>${[letters,blooms,lights].map((fn,j)=>(fn(c,i)?'✓ ':'○ ')+t(effects[j])).join(' · ')}</small></span>
      ${collected(trip,i)?mark('seal'):''}${mark('next')}</button>`)}</div>
    <p>${t('抵達車站以外的三個地標，就能回該區車站蓋章。每區的三份送達委託能改變街景。')}</p>`,
    actions:[chip('jobs','委託','','','work'),chip('time','城市時間','','','time')]};
}

export function offers(city,form){
  const picked=city.task?.id,now=jobs[picked];
  return {title:'城市委託',body:h`<p>${t('先接下委託，抵達起點領取物品。送達後完成當地的工作，讓街景出現變化。')}</p>
    ${now?h`<button type="button" class="ct-item ct-current" data-city="job" data-key="${picked}">
      ${mark(delivery[now.k])}<span class="grow"><small>${t('進行中')} · ${t(now.role)}</small>
      <b>${t(now.cargo)} → ${t((city.task.picked?now.target:now.source).name)}</b></span>${mark('next')}</button>`:''}
    <h3>${t('依起點查看')} · ${city.done.length}/18</h3>
    ${districts(form.area)}
    <div class="ct-list">${jobs.filter(j=>form.area<0||j.origin===form.area).map(j=>h`<button type="button" class="ct-item" data-city="job" data-key="${j.id}">
      ${mark(delivery[j.k])}<span class="grow"><b>${t(j.role)} · ${t(j.cargo)}</b>
      <small>${t(j.source.name)} → ${t(j.target.name)}</small></span>
      ${city.done.includes(j.id)?mark('done'):picked===j.id?mark('pin'):''}${mark('next')}</button>`)}</div>`};
}
const tasks=['按投遞時間排好四封信。','調整兩道水閥，讓三個花圃得到需要的水量。','接通六盞燈，重現指定的燈號。'];
export function job(city,id,distance){
  const j=jobs[id],engaged=city.task?.id===id,done=city.done.includes(id);
  const carried=engaged&&city.task.picked;
  const pin=carried?j.target:j.source,at=near(city.at)===pin;
  const item=(label,p)=>h`<div class="ct-row"><span class="grow"><small>${t(label)} · ${t(areas[p.area].name)}</small><b>${name(p)}</b></span>
    <small>${near(city.at)===p?t('所在位置'):steps(distance[p.at])}</small></div>`;
  return {title:j.cargo,body:h`<div class="ct-row">${mark(delivery[j.k])}<b>${t(j.role)}</b>
    <small>${t(done?'已完成':engaged?'進行中':'可以承接')}</small></div>
    <div class="ct-note">${item(carried||done?'已領取':'領取',j.source)}${item(done?'已送達':'送往',j.target)}</div>
    <p>${t(done?rewards[j.k]:tasks[j.k])}</p>
    ${!engaged&&!done&&city.task?h`<p>${t('一次只能進行一份委託。請先完成或取消現在的委託。')}</p>`:''}
    ${engaged?h`<div class="ct-row"><b>${t(carried?'送往':'領取')} · ${t(pin.name)}</b>
      ${chip('drop','取消委託',id,'plain')}</div>`:''}`,
    actions:done?chip('spot','查看目的地',j.target.id,'','pin'):
      engaged?(at?(carried?chip('game','開始工作',id,'strong',delivery[j.k]):chip('pickup','領取物品',id,'strong',delivery[j.k])):
        [walk(pin,distance),chip('rail','電車','','','rail')]):
        city.task?chip('active','進行中的委託'):chip('accept','接下委託',id,'strong','done')};
}
export function cancel(id){
  return {title:'取消委託',body:h`<b>${t(jobs[id].cargo)}</b>
    <p>${t('未送達的物品會歸還起點，之後仍可重新承接。')}</p>`,
    actions:[chip('back','繼續委託'),chip('cancel','確認取消',id,'plain')]};
}
export function delivered(id){
  const j=jobs[id];
  return {title:'委託完成',body:h`<div class="ct-result">${mark(delivery[j.k])}
      <h3>${t(j.cargo)}</h3>${name(j.target)}</div>
    <p>${t(rewards[j.k])}</p>`,
    actions:[chip('vista','查看街景','','strong','view'),chip('jobs','其他委託','','','work')]};
}
export function help(){
  return {title:'操作說明',body:h`<p>${t('點地面就會沿街道走過去。按地標代碼或打開地圖，選擇目的地後也能自動步行。')}</p>
    <p>${t('拖動街景可轉動視角。用加減鍵縮放，按羅盤重設。平面模式可完成同樣的委託。')}</p>
    <p>${t('需要微調位置時，按十字鍵叫出方向按鈕。按一下走一格，按住可連走。')}</p>
    <div class="ct-note">${[['↑↓←→ / WASD','步行'],['Q / E','轉動視角'],['− / +','縮放'],['M','地圖'],['J','委託'],['Esc','返回']].map(([code,label])=>
      h`<div class="ct-row"><kbd>${code}</kbd><span>${t(label)}</span></div>`)}</div>
    <p>${t('走路、搭車、領取和交付後會自動存入這本手帳。尚未送出的答案和還沒套用的造型不會儲存。')}</p>
    <p>${t('這是個人旅程。沒有真人連線、定位、模型呼叫或消費。時間和天氣只屬於這條世界線。')}</p>`,
    actions:chip('index','街區地圖','','strong','map')};
}
