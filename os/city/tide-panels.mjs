import {h} from '../shared/markup.mjs';
import {t} from './strings.mjs';
import {mark,chip,stop,name,steps} from './controls.mjs';
import {point,pins,areas,near,location,kinds,pier} from './tide-grid.mjs';
import {phases,tide,timetable,until,stamp,watch} from './tide-engine.mjs';
import {light} from './engine.mjs';
import {jobs,active,nextPlace,progress,roles,installed,chart,allowed,observations,species,motifs} from './tide-work.mjs';

const stories=[
  '潮水流進岩石間的小池，岸上是觀察海鳥的木屋。',
  '這裡曾用小船運送瓷土。碼頭的藍色屋頂在滿潮時會映進水裡。',
  '織工用風車捲起晾乾的染布，山丘下方是成片的蘆葦。'
];
const symbols=['tree','compass','field'];
const doneText=['岸邊種下新草，水鳥回到淺池。','海上的航標亮起了。','工坊把完成的拼畫嵌進了展牆。'];
const offer=['讀懂三種生物的特徵，將觀察卡配對。','避開礁石，經過兩個浮標再抵達港口。','轉動四塊彩磚，讓圖案和樣板一致。'];
const inPhase=(c,phase)=>tide(c.clock).phase===phase;
const minutes=n=>Math.ceil(n/6)+' '+t('分鐘');
const when=at=>{const s=stamp(at);return t('旅程日')+' '+s.day+' · '+s.time;};
const known=(c,n)=>c.notes.find(o=>o.id===n);
const here=(c,p)=>near(c.at)===p;
const walk=(pin,dist)=>chip('walk',t('步行前往')+' · '+steps(dist[pin.at]),pin.id,'strong','walk');
const wait=(c,n)=>chip('wait',t('等到')+' '+t(phases[n])+' · '+minutes(until(c.clock,n)),n,'','time');
const clue=p=>h`<b>${name(p)}</b><small>${t(areas[p.area].name)} · ${t(kinds[p.kind])}</small>`;
const total=c=>c.shared?h`<small>${t('地標')} ${c.seen.length}/24　${t('共同完成')} ${c.done.length}/9</small>`:h`<small>${t('地標')} ${c.seen.length}/24　${t('修復')} ${c.done.length}/9　${t('觀察')} ${c.notes.length}/12</small>`;
const highlight=i=>h`<div class="ct-row">${areas.map((a,j)=>h`<button class="ct-chip" type="button" data-city="zone"
  data-key="${j}" aria-pressed="${String(i===j)}">${t(a.name)}</button>`)}</div>`;
export const nearest=distance=>areas.map((_,i)=>pier(i)).sort((a,b)=>distance[a.at]-distance[b.at])[0];

export function timeplate(c){
  const a=areas[location(c.at)],l=light(c);
  return h`<span>${t(a.name)}</span><b>${mark('time')}${l.shown} · ${t(phases[tide(c.clock).phase])}</b>`;
}
export function status(c){
  const p=point(c.at),a=near(c.at),dest=nextPlace(c);
  return h`${dest?h`<button type="button" class="ct-route" data-city="active">
    ${mark(symbols[active(c).k])}<span>${t(active(c).name)} · ${t(dest.name)}</span>${mark('next')}</button>`:''}
    <button type="button" class="ct-here" data-city="${a?'spot':'index'}" data-key="${a?.id??''}">
    ${a?stop(a):mark('pin')}<b>${a?t(a.name):'X '+p.x+' · Z '+p.z}</b>${mark('next')}</button>`;
}
export function index(c,f){
  return {title:'潮汐列島',body:h`<canvas id="city-overview" role="img" aria-label="${t('三座島嶼由棧橋連接。渡船沿著南岸往返。')}"></canvas>
    <div class="ct-row">${total(c)}${chip('nearest','最近碼頭','','','rail')}</div>
    <div class="ct-zones">${[-1,0,1,2].map(i=>h`<button type="button" data-city="zone"
      aria-pressed="${String(i===f.area)}" data-key="${i}">${i<0?t('全部'):t(areas[i].name)}</button>`)}</div>
    <input id="city-query" type="search" maxlength="48" placeholder="${t('搜尋地標、用途或站碼')}" aria-label="${t('搜尋地標、用途或站碼')}" value="${f.query}">
    <div class="ct-list" id="city-results"></div>`};
}
export function places(c,f,dist){
  const q=f.query.trim().normalize('NFKC').toLowerCase();
  const items=pins.filter(p=>(f.area<0||p.area===f.area)&&
    [p.name,t(p.name),areas[p.area].name,t(areas[p.area].name),p.code,t(kinds[p.kind])].some(v=>v.normalize('NFKC').toLowerCase().includes(q)))
    .sort((a,b)=>dist[a.at]-dist[b.at]);
  return items.length?items.map(p=>h`<button type="button" data-city="spot" data-key="${p.id}" class="ct-item">
    <span class="grow">${clue(p)}</span>${c.seen.includes(p.id)?mark('done'):''}
    <small>${here(c,p)?t('所在位置'):steps(dist[p.at])}</small>${mark('next')}</button>`):
    h`<p>${t('找不到地標。試試其他字詞。')}</p>`;
}
export function spot(c,id,d){
  const p=pins[id],at=here(c,p),job=jobs.find(j=>j.source===p||j.target===p);
  const note=!c.shared&&watch.find(n=>n.pin===p),saved=note&&known(c,note.id);
  return {title:p.name,body:h`<div class="ct-row">${stop(p)}<span class="grow">
    <b>${t(areas[p.area].name)} · ${t(kinds[p.kind])}</b>
    <small>${t(at?'所在位置':c.seen.includes(id)?'曾經到訪':'尚未到訪')} · X ${p.x} · Z ${p.z}</small></span></div>
    <p>${t(stories[p.area])}</p>
    ${note?h`<div class="ct-note"><b>${t('觀察')} · ${t(phases[note.phase])}</b>
      ${saved?h`<p>${t(note.text)}</p><small>${when(saved.at)}</small>
        ${chip('tide-dream','到夢境預覽這一則',saved.id,'','log')}`:
        at&&inPhase(c,note.phase)?h`<p>${t(note.text)}</p>${chip('tide-note','記入觀察簿',note.id,'strong','log')}`:
        h`<p>${t('在指定潮位抵達此處，就能記錄觀察。')}</p>${at?wait(c,note.phase):''}`}</div>`:''}
    ${job?h`<button data-city="job" type="button" class="ct-item" data-key="${job.id}">
      ${mark(symbols[job.k])}<span class="grow"><b>${t(job.name)}</b>
      <small>${t(job.role)} · ${t(installed(c,job.target)?'已完成':job.source===p?'起點':'修復地點')}</small></span>${mark('next')}</button>`:''}`,
    actions:at?[p.kind===0?chip('rail','渡船','','strong','rail'):'',chip('vista','遠眺','','','view')]:walk(p,d)};
}

export function rail(c,d){
  const p=near(c.at),at=p?.kind===0;
  const first=at?p:nearest(d);
  const routes=areas.flatMap((area,i)=>{
    if(first.area===i)return [];
    const plan=timetable(c.clock,first.area,i);
    return [h`<button type="button" class="ct-item" data-city="${at?'line':'spot'}" data-key="${at?i:pier(i).id}">
      ${stop(pier(i))}<span class="grow"><b>${t(area.name)}</b><small>${t(pier(i).name)}</small></span>
      <small>${at?c.shared?'':plan.depart+' → '+plan.arrive:steps(d[pier(i).at])}</small>${mark('next')}</button>`];
  });
  return {title:'渡船',body:h`<div class="ct-note"><small>${t(at?'所在位置':'最近碼頭')}</small>
    <h3>${name(first)}</h3><p>${t(at?c.shared?'渡船即時出發，所有人使用同一個時鐘。':'每十五分鐘一班，只推進城市時間。':'請先到碼頭搭船或返回海岸。')}</p>
    ${!at?walk(first,d):''}</div><div class="ct-list">${routes}</div>`,
    actions:at?chip('return','返回海岸線','','','compass'):''};
}
export function line(c,i){
  const p=near(c.at),to=pier(i),v=timetable(c.clock,p.area,i);
  return {title:'渡船',body:h`<div class="ct-note"><div class="ct-row">${name(p)}<b>${c.shared?'':v.depart}</b></div>
    <div class="ct-row">${name(to)}<b>${c.shared?'':v.arrive}</b></div></div><p>${t(stories[i])}</p>`,
    actions:[chip('back','返回'),chip('ride',t('搭船出發')+(c.shared?'':' · '+minutes(v.ticks)),i,'strong','rail')]};
}
export function mainland(){
  return {title:'返回海岸線',body:h`<p>${t('接駁船會回到原來的海岸位置，經過十五分鐘的城市時間。下次可從這座碼頭繼續。')}</p>`,
    actions:[chip('back','返回'),chip('tide-return','確認返程','','strong','rail')]};
}
export function clock(c){
  const phase=tide(c.clock),l=light(c);
  return {title:'島嶼潮汐',body:h`<div class="ct-note"><small>${when(c.clock)} · ${t(l.sky)}</small>
    <h3>${t(phases[phase.phase])} → ${phase.next} ${t(phases[(phase.phase+1)%4])}</h3>
    <p>${t('每三小時換一次潮位。可以直接等到需要的潮位，不用在現實中等待。')}</p></div>
    <div class="ct-actions">${phases.map((p,i)=>i===phase.phase?'':wait(c,i))}</div>
    <p>${t('想調整光線，可以選擇另一個時段。')}</p>
    <div class="ct-actions">${[7,12,17,21].map(hour=>chip('rest',String(hour).padStart(2,'0')+':00',hour))}</div>`};
}

export function offers(c,f){
  const selected=active(c);
  const rows=jobs.filter(j=>j.area===f.area);
  return {title:'島嶼修復',body:h`${total(c)}${selected?h`<div class="ct-note"><small>${t('進行中')}</small>
    ${chip('job',selected.name,selected.id,'strong',symbols[selected.k])}</div>`:''}
    <p>${t('選擇接案地點。要前往其他島嶼，可以走棧橋或搭渡船。')}</p>
    ${highlight(f.area)}<div class="ct-list">${rows.map(j=>h`<button type="button" class="ct-item" data-city="job" data-key="${j.id}">
      ${mark(symbols[j.k])}<span class="grow"><b>${t(j.name)}</b><small>${t(j.role)} · ${t(phases[j.phase])}</small></span>
      ${selected===j?mark('pin'):installed(c,j.target)?mark('done'):''}${mark('next')}</button>`)}</div>`};
}
export function job(c,id,d){
  const j=jobs[id],selected=active(c)===j,done=installed(c,j.target);
  const started=selected&&c.task.started,p=started?j.target:j.source;
  const reached=here(c,p);
  const item=(label,a)=>h`<div class="ct-row"><span class="grow"><small>${t(label)} · ${t(areas[a.area].name)}</small>
    <b>${name(a)}</b></span><small>${here(c,a)?t('所在位置'):steps(d[a.at])}</small></div>`;
  let actions=[];
  if(done)actions=[here(c,j.target)?chip('vista','遠眺','','','view'):walk(j.target,d)];
  else if(!selected){
    if(!c.task)actions=[chip('tide-accept','承接委託',id,'strong','work')];
    else actions=[chip('active','查看現在的委託','','','work')];
  }else{
    let main;
    if(!reached)main=walk(p,d);
    else if(!started)main=chip('tide-start','領取工具',id,'strong','work');
    else if(!inPhase(c,j.phase))main=wait(c,j.phase);
    else main=chip('game','開始修復',id,'strong',symbols[j.k]);
    actions=[chip('drop','取消委託',id),main];
  }
  return {title:j.name,body:h`<div class="ct-row">${mark(symbols[j.k])}<b>${t(roles[j.k])}</b>
    <small>${t(done?'已完成':selected?'進行中':'可以承接')}</small></div>
    <div class="ct-note">${item(started||done?'已領取':'領取工具',j.source)}${item('修復地點',j.target)}</div>
    <p>${t(done?doneText[j.k]:offer[j.k])}</p>
    ${!done?h`<p>${t('指定潮位')} · <b>${t(phases[j.phase])}</b>　${t('目前')} · ${t(phases[tide(c.clock).phase])}</p>`:''}
    ${!done&&selected&&started&&!reached&&j.target.area!==location(c.at)?chip('rail','渡船','','','rail'):''}
    ${!done&&!selected&&c.task?h`<p>${t('一次只能進行一份委託。請先完成或取消現在的委託。')}</p>`:''}`,actions};
}
export function drop(id){
  return {title:'取消委託',body:h`<p>${t(jobs[id].name)}</p><p>${t('可以重新承接，工具需重新領取。')}</p>`,
    actions:[chip('back','返回'),chip('tide-drop','取消委託',id,'strong')]};
}
export function complete(c,id){
  const j=jobs[id];
  return {title:'修復完成',body:h`<div class="ct-note"><small>${t(j.role)}</small><h3>${t(j.name)}</h3>
    <p>${t(doneText[j.k])}</p><b>${t(areas[j.target.area].name)} · ${progress(c,j.target.area)} / 3</b></div>${total(c)}`,
    actions:[chip('jobs','島嶼修復','','','work'),chip('vista','遠眺','','strong','view')]};
}

const directions=['↑','→','↓','←'],compass=['向上','向右','向下','向左'];
const cell=(n,width)=>t('橫列')+' '+(1+Math.floor(n/width))+' · '+t('直行')+' '+(1+n%width);
export function puzzle(j,a){
  if(j.k===0)return observations(j).map((label,i)=>h`<fieldset class="ti-pair">
    <legend>${i+1}　${t(label)}</legend>
    <div class="ct-actions">${species[j.area].map((animal,n)=>h`<button type="button" class="ct-chip"
      data-city="specimen" data-key="${3*i+n}" aria-pressed="${String(a[i]===n)}">${t(animal)}</button>`)}</div>
    </fieldset>`);
  if(j.k===1){
    const plan=chart(j);
    return h`<div class="ti-course">${Array.from({length:16},(_,n)=>{
      const at=a.indexOf(n),rock=plan.reefs.includes(n),mark=plan.marks.includes(n);
      const label=rock?'礁石':mark?'浮標':n===3?'港口':n===12?'起點':'水道';
      return h`<button type="button" data-city="chart" data-key="${n}"
        aria-label="${t(label)} · ${cell(n,4)}${at<0?'':' · '+t('步數')+' '+(at+1)}"
        data-cell="${rock?'rock':at>=0?'route':mark||n===3?'mark':'sea'}"
        ${allowed(plan,a,n)?'':h`disabled`}>${at>=0?at+1:rock?'×':n===3?'⚑':mark?'◆':'·'}</button>`;
    })}</div><p role="status">${t('浮標')}　${plan.marks.filter(n=>a.includes(n)).length} / 2</p>
    ${chip('erase','退一步','','','back',a.length<=1)}`;
  }
  return h`<div class="ti-tiles"><div><p>${t('樣板')}</p><div class="ti-patch" role="img"
    aria-label="${motifs[j.area].map((v,i)=>cell(i,2)+' '+t(compass[v])).join(' / ')}">
    ${motifs[j.area].map(v=>h`<b>${directions[v]}</b>`)}</div></div>
    <div><p>${t('彩磚')}</p><div class="ti-patch">${a.map((v,i)=>h`<button type="button"
      aria-label="${t('旋轉')} · ${cell(i,2)} · ${t(compass[v])} · ${t('樣板')} ${t(compass[motifs[j.area][i]])}" data-city="tile" data-key="${i}">${directions[v]}</button>`)}</div></div></div>`;
}
export function game(f){
  const j=jobs[f.id];
  return {title:j.name,body:h`<p>${t(offer[j.k])}</p>
    ${j.k===1?h`<p>${t('從左下的 1 出發，點相鄰水道，經過兩個 ◆ 到右上 ⚑。不能斜走、重走或穿過 ×。')}</p>`:
      j.k===2?h`<p>${t('點一塊彩磚順時針轉動，同一排的另一塊會逆時針轉動。')}</p>`:''}
    <div id="city-puzzle">${puzzle(j,f.answer)}</div>`,
    actions:[chip('clear','重新開始'),chip('tide-complete','檢查成果',j.id,'strong','done')]};
}

export function log(c){
  const notes=c.notes.map(n=>n.id);
  return {title:'觀察簿',body:h`${total(c)}<p>${t('點選地標查看潮位與路線，抵達後可記錄觀察。')}</p>
    ${areas.map((a,i)=>h`<h3>${t(a.name)} · ${t('修復')} ${progress(c,i)}/3</h3>
      <div class="ct-list">${watch.slice(i*4,i*4+4).map(n=>h`<button type="button" data-city="spot" data-key="${n.pin.id}" class="ct-item">
        ${stop(n.pin)}<span class="grow"><b>${t(n.pin.name)}</b>
          <small>${t(phases[n.phase])}${notes.includes(n.id)?' · '+when(known(c,n.id).at):''}</small></span>
        ${notes.includes(n.id)?mark('done'):''}${mark('next')}</button>`)}</div>`)}
      ${c.done.length?h`<h3>${t('完成的修復')}</h3>${c.done.map(x=>h`<p>${when(x.at)} · ${t(jobs[x.id].name)}</p>`)}`:''}`,
    actions:c.done.length||c.notes.length?chip('file-log','另存到檔案','','','log'):''};
}
export function report(c,id){
  const title=t('潮汐列島')+' · '+t('觀察簿');
  const lines=[...c.done.map(x=>[x.at,t(jobs[x.id].name)+'　'+t(doneText[jobs[x.id].k])]),
    ...c.notes.map(x=>[x.at,t(watch[x.id].pin.name)+'　'+t(watch[x.id].text)])].sort((a,b)=>a[0]-b[0]);
  return {op:'create',id,kind:'text',title:title+' · '+id.slice(0,6),
    text:[title,...lines.map(([at,text])=>when(at)+'　'+t(phases[tide(at).phase])+'\n'+text)].join('\n\n')};
}
export function review(doc){
  return {title:'另存到檔案',body:h`<p>${t('只會將下列記錄另存為虛擬文字檔。刪除手帳時，副本仍會保留。')}</p>
    <div class="ct-note"><b>${doc.title}</b></div><pre class="ti-log">${doc.text}</pre>`,
    actions:[chip('back','返回'),chip('export-log','另存新檔','','strong','done')]};
}
export function help(){
  return {title:'潮汐列島',body:h`<p>${t('三座島嶼由棧橋連接。渡船沿著南岸往返。')}</p>
    <p>${t('點地面或用方向鍵移動。M 開地圖，J 查看修復。拖曳旋轉視角。')}</p>
    <p>${t('先承接修復、領取工具，再到指定地點等候潮位。觀察記錄可以在觀察簿另存成檔案。')}</p>
    <p>${t('離開手帳時進度會保留。想回海岸線，請從最近碼頭選擇返程。')}</p>`,
    actions:[chip('index','地圖','','','map'),chip('jobs','島嶼修復','','strong','work')]};
}
