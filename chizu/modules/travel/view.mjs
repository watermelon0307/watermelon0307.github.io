import { html,useState,useEffect,useRef } from '../../core/lib.mjs';
import { today,fmtDate,fmtShort,fmtDuration,diffDays,daysOf } from '../../core/time.mjs';
import { isOn } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { Page,Btn,Icon,IconBtn,Check,Input,Search,sheet } from '../../core/ui.mjs';
import { Line,Nav,run } from '../living/common.mjs';
import { Files } from '../living/docs.mjs';
import { path as route,trips,current,putPack,voucherList } from './data.mjs';
import { gaps,clock,dayLabel,duration,icons,types,urlFor } from './model.mjs';
import { editTrip,editStop,packForm,agenda } from './form.mjs';
import { Wallet,spend } from './wallet.mjs';
import { exportTrip,draftTrip } from './plan.mjs';
import { Weather,available } from './weather.mjs';
import {localOnly} from '../../ai/providers.mjs';
import {me} from '../../core/account.mjs';

const tabs=[['plan','行程','route'],['pack','行李','backpack'],['files','票券','ticket'],['money','旅費','wallet']];
const dateText=t=>fmtDate(t.from,{year:true,week:false})+' – '+fmtDate(t.to,{year:t.from.slice(0,4)!==t.to.slice(0,4),week:false});
const days=t=>diffDays(t.from,t.to)+1;
const tripState=(t,d=today())=>t.from>d?'還有 '+diffDays(d,t.from)+' 天':t.to<d?'已結束':dayLabel(t,d);
function TravelArt(){
  return html`<svg class="tr-art" aria-hidden="true" viewBox="0 0 176 136" fill="none">
    <g transform="rotate(-8 78 72)" stroke="var(--tr-air)" stroke-linejoin="round" stroke-width="2">
      <path d="M12 47l43-11 45 13 53-8v74l-53 9-45-13-43 8z" fill="var(--surface)"/>
      <path d="M16 50l36-9v66l-36 8zm88 2l45-7v66l-45 8z" fill="var(--tr-cloud)" stroke="none"/>
      <path d="M55 36v75m45-62v75" opacity=".42"/>
      <path d="M16 63q42-1 58 27t75 6" stroke="#79b9c2" stroke-width="7" opacity=".45"/>
      <path d="M33 91q13-30 32-20t31 7l23-18" stroke="var(--tr-ink)" stroke-width="2" stroke-linecap="round" stroke-dasharray="3 6"/>
      <circle cx="33" cy="91" r="4" fill="var(--surface)" stroke="var(--tr-ink)"/>
      <path d="M127 65q-16-19-16-29a16 16 0 0 1 32 0q0 10-16 29Z" fill="var(--accent)" stroke="var(--tr-ink)"/>
      <circle cx="127" cy="36" r="6" fill="var(--surface)" stroke="var(--tr-ink)"/>
    </g>
  </svg>`;
}
function Intro({t,open}){
  if(!t)return html`<section class="lv-intro tr-cover"><div class="lv-stack"><small>TRAVEL JOURNAL</small>
    <h2>想去哪裡走走？</h2><p>選好日期，把路線、行李、票券和旅費放在一起。</p>
    <div><${Btn} icon="plus" kind="primary" onClick=${()=>editTrip(open)}>新增旅程</${Btn}></div></div>
    <${TravelArt}/>
  </section>`;
  return html`<section class="lv-intro tr-cover"><div class="lv-stack">
    <div class="lv-row"><span class="tr-state">${tripState(t)}</span><small>${days(t)} 天 · ${t.destination||t.timezone}</small></div>
    <h2>${t.title}</h2><small>${dateText(t)}</small>
    <div class="lv-row"><${Btn} iconEnd="arrow-right" kind="primary" onClick=${()=>open(t.id)}>查看旅程</${Btn}></div>
  </div><${TravelArt}/></section>`;
}
function Explore({seed,service,t}){
  const [q,set]=useState(seed),[source,choose]=useState(service),owner=useRef(me.value.id);
  if(owner.current!==me.value.id||!available(t))return html`<p>旅程已變更，請重新開啟。</p>`;
  if(localOnly())return html`<p>純本機模式下不會查詢外部地圖或天氣。</p>`;
  return html`<div class="lv-stack tr-explore">
    <div class="lv-row">${[['map','地圖'],['food','找餐廳'],['weather','天氣預報']].map(([k,label])=>html`
      <${Btn} key=${k} size="s" kind=${source===k?'primary':'soft'} onClick=${()=>choose(k)}>${label}</${Btn}>`)}</div>
    <${Input} placeholder="地點或關鍵字" aria-label="地點或關鍵字" value=${q} onInput=${set}/>
    ${source==='weather'&&html`<${Weather} key=${q} t=${t} query=${q}/>`}
    <small>開啟外部網站時會帶入上面的地點或關鍵字。芝芝不會取得你的即時位置。</small>
    ${q.trim()&&html`<div class="lv-row">${(source==='weather'?[['weather','Google 天氣搜尋']]:[['google','Google 地圖'],['apple','Apple 地圖']]).map(([k,name])=>
      html`<a key=${k} href=${urlFor(k,q+(source==='food'?' 餐廳':''))} target="_blank" rel="noopener noreferrer">${name} <${Icon} n="arrow-right" size=${14}/></a>`)}</div>`}
  </div>`;
}
const search=(t,seed,service='map')=>sheet(()=>html`<${Explore} t=${t} seed=${seed} service=${service}/>`,{title:'探索目的地',icon:'compass',size:'m'});
function Tools({t}){
  const pane=usePane();
  return html`<section class="lv-card"><h2>隨身工具</h2>
    <div class="tr-utils">
      ${[['map','地圖','map'],['food','找餐廳','utensils'],['weather','看天氣','cloud-sun']].map(([k,label,icon])=>html`
        <button type="button" key=${k} onClick=${()=>search(t,t.destination,k)}><${Icon} n=${icon}/>${label}</button>`)}
      ${isOn('translate')&&html`<button type="button" onClick=${()=>pane.go('#/translate')}><${Icon} n="translate"/>翻譯</button>`}
    </div>
    ${t.note&&html`<p class="lv-text">${t.note}</p>`}
    <small>地圖與天氣會先讓你確認查詢位置。</small>
  </section>`;
}
function Export({t}){
  return html`<section class="lv-card">
    <h2>匯出旅程</h2><small>行程檔保留時間和地點。Markdown 另含行李。皆不包含票券、備註和旅費。</small>
    <div class="lv-row">${[['ics','日曆 ICS'],['csv','CSV'],['md','Markdown']].map(([format,label])=>html`
      <${Btn} key=${format} size="s" icon="download" disabled=${!t.stops.length&&format!=='md'} onClick=${()=>run(()=>exportTrip(t,format))}>${label}</${Btn}>`)}</div>
  </section>`;
}
function Stop({t,s,busy}){
  return html`<div class="tr-stop">
    <i><${Icon} n=${icons[types.indexOf(s.type)]}/></i>
    <div class="tr-desc">
      <button type="button" onClick=${()=>editStop(t,s.date,s)}>
        <strong>${s.title}</strong><small>${clock(s)} · ${fmtDuration(duration(s))}</small>
        ${(s.timezone!==t.timezone||s.endZone!==s.timezone)&&html`<small>${s.timezone} → ${s.endZone}</small>`}
        ${busy&&html`<small class="lv-warn">與其他安排重疊</small>`}
        ${s.location&&html`<small>${s.location}</small>`}
        ${s.note&&html`<p class="lv-text">${s.note}</p>`}
      </button>
      <div class="lv-row">
        <${Btn} kind="plain" size="s" icon="map" onClick=${()=>search(t,s.location||s.title)}>地圖</${Btn}>
        ${isOn('ledger')&&html`<${Btn} kind="plain" size="s" icon="wallet" onClick=${()=>spend(t,s)}>記旅費</${Btn}>`}
      </div>
    </div><${IconBtn} n="pencil-simple" size="s" label=${'編輯'+s.title} onClick=${()=>editStop(t,s.date,s)}/>
  </div>`;
}
function Route({t}){
  const [pick,choose]=useState(null),list=useRef(null),busy=gaps(t.stops);
  const dates=daysOf(t.from,t.to),day=dates.includes(pick)?pick:dates.includes(today())?today():dates[0];
  const rows=t.stops.filter(s=>s.date===day);
  useEffect(()=>{
    const nav=list.current,el=nav?.querySelector('[aria-current]');
    if(el)nav.scrollLeft=el.offsetLeft-(nav.clientWidth-el.offsetWidth)/2;
  },[day]);
  return html`<div class="lv-grid">
    <section class="lv-card">
      <header><h2>${dayLabel(t,day)} · ${fmtDate(day)}</h2>
        <${Btn} size="s" icon="plus" kind="primary" onClick=${()=>editStop(t,day)}>新增行程</${Btn}>
      </header>
      <div class="tr-dates" ref=${list}>${dates.map((d,i)=>html`
        <button type="button" key=${d} aria-current=${day===d?'date':undefined} onClick=${()=>choose(d)}>
          <small>D${i+1}</small><b>${fmtShort(d)}</b>${t.stops.some(s=>s.date===d)&&html`<i/>`}
        </button>`)}</div>
      ${rows.length?html`<div>${rows.map(s=>html`<${Stop} key=${s.id} t=${t} s=${s} busy=${busy.has(s.id)}/>`)}</div>`:
        html`<div class="tr-free"><${Icon} n="route" size=${28}/><b>這天還有空白</b><small>加一站，或一次貼上多天的行程。</small></div>`}
      <div class="lv-row tr-footer"><${Btn} size="s" icon="list-plus" onClick=${()=>draftTrip(t)}>批量安排</${Btn}>
        ${isOn('calendar')&&html`<${Btn} size="s" icon="calendar-plus" disabled=${!t.stops.length} onClick=${()=>agenda(t)}>加入日程</${Btn}>`}
      </div>
    </section><aside class="lv-stack"><${Tools} t=${t}/><${Export} t=${t}/></aside>
  </div>`;
}
function Pack({t}){
  const done=t.pack.filter(x=>x.done).length,n=t.pack.length;
  const groups=[...new Set(t.pack.map(x=>x.group))];
  return html`<div class="lv-stack">
    <section class="lv-card">
      <header><h2>行李已收好 ${done} / ${n}</h2><${Btn} size="s" icon="plus" kind="primary" onClick=${()=>packForm(t)}>新增行李</${Btn}></header>
      ${n?html`<progress class="tr-meter" value=${done} max=${n} aria-label="收拾進度"/>`:html`<small>可以一次輸入多樣用品，也能先選隨身、過夜或海外建議。</small>`}
    </section>
    <div class="lv-cards">${groups.map(g=>html`<section class="lv-card" key=${g}>
      <h2>${g}</h2><div class="lv-list">${t.pack.filter(p=>p.group===g).map(p=>html`<div class="lv-line" key=${p.id}>
        <${Check} on=${p.done} label=${p.title} onChange=${done=>run(()=>putPack(t,[{...p,done}]))}/>
        <button type="button" class=${'tr-item'+(p.done?' is-done':'')} onClick=${()=>packForm(t,p)}>${p.title}</button>
        <small>× ${p.qty}</small>
      </div>`)}</div>
    </section>`)}</div>
  </div>`;
}
function Trip({t,tab,go}){
  const active=tabs.some(x=>x[0]===tab)?tab:'plan';
  const file={kind:'voucher',name:'旅行票券',label:'加入票券',empty:'留一份車票、電子機票或住宿確認單，離線也能查看。',props:{tripId:t.id},date:t.from,dateLabel:'使用日期',guard:()=>current(t.id)};
  return html`<div class="lv-body tr-body">
    <section class="tr-heading">
      <div class="tr-desc"><small>${dateText(t)}</small><h2>${t.title}</h2><small>${t.destination||'旅程'} · ${t.timezone}</small></div>
      <span class="tr-state">${tripState(t)}</span>
    </section>
    <${Nav} items=${tabs} label="旅行選單" value=${active} go=${k=>go(route(t,k),{replace:true})}/>
    ${active==='pack'?html`<${Pack} t=${t}/>`:active==='files'?html`<${Files} config=${file} docs=${voucherList(t)}/>`:
      active==='money'?html`<${Wallet} t=${t} go=${go}/>`:html`<${Route} t=${t}/>`}
  </div>`;
}
export default function Travel({path=[],query={}}){
  const pane=usePane(),all=trips(),[q,search]=useState('');
  const go=(...a)=>pane.go(...a),open=id=>go(id?'#/travel/'+id:'#/travel');
  const t=all.find(x=>x.id===path[0]),first=all[0],match=all.filter(x=>(x.destination+' '+x.title+' '+x.note).toLowerCase().includes(q.trim().toLowerCase()));
  useEffect(()=>{if(query.new==='1'){go('#/travel',{replace:true});editTrip(open);}},[query.new]);
  if(path[0])return html`<${Page} title="旅程" back=${()=>open('')} actions=${t&&html`<${IconBtn} n="pencil-simple" label="編輯旅行" onClick=${()=>editTrip(open,t)}/>`}>
    ${t?html`<${Trip} key=${t.id} t=${t} tab=${query.tab} go=${go}/>`:html`<p>這次旅程目前無法查看。</p>`}
  </${Page}>`;
  return html`<${Page} title="旅行" actions=${html`<${IconBtn} n="plus" label="新增旅程" onClick=${()=>editTrip(open)}/>`}>
    <div class="lv-body tr-body">
      <${Intro} t=${first} open=${open}/>
      ${all.length>0&&html`<section class="lv-card"><header><h2>旅程足跡</h2>
        <${Btn} icon="plus" size="s" onClick=${()=>editTrip(open)}>新增旅程</${Btn}></header>
        ${all.length>3&&html`<${Search} placeholder="搜尋旅程、目的地" value=${q} onInput=${search}/>`}
        <div class="lv-list">${match.map(x=>html`<${Line} key=${x.id} title=${x.title} sub=${dateText(x)+' · '+x.stops.length+' 站'} icon="suitcase-rolling" onClick=${()=>open(x.id)}><small>${tripState(x)}</small></${Line}>`)}</div>
        ${!match.length&&html`<small>沒有符合的旅程。</small>`}</section>`}
    </div>
  </${Page}>`;
}
