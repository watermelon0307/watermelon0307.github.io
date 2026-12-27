import { html,useState,useRef,useEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { today,fmtShort,fmtDate,diffDays } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { Page,Icon,IconBtn,Btn,Empty,Search,Select,Img,download,sheet,toast } from '../../core/ui.mjs';
import { toDelimited } from '../../calc/csv.mjs';
import { dueText,status,plants,records,getPlant } from './data.mjs';
import { act,actions,guide,profile,week } from './model.mjs';
import { editPlant,batchCare,logCare,identify,sensor } from './form.mjs';
import { PlantArt,Picture,saveDrawing } from './art.mjs';
import { draftExpense,opt,showImage,error } from '../living/common.mjs';
import { openTag } from '../living/tag.mjs';
import { Album } from './album.mjs';

const TABS=[['plants','plant','我的植物'],['care','drop','待檢查'],['week','chart-line','週報'],['space','cube','3D 花園']];
const plantLink=id=>'#/garden/'+id;
const route=tab=>tab==='plants'?'#/garden':'#/garden?view='+tab;
function PlantCard({x,open}){
  const {p}=x;
  return html`<article class=${'gd-plant'+(x.ready?' is-due':'')}>
    <button type="button" onClick=${()=>open(p.id)} aria-label=${'查看'+p.title}>
      <div class="gd-pic"><${Picture} p=${p}/></div>
      <b>${p.title}</b><small>${[p.species||profile(p.type).name,p.location].filter(Boolean).join(' · ')}</small>
    </button>
    <div class="lv-row"><small>${dueText(x)}</small><span class="sp"/>
      <${IconBtn} size="s" n="plus" label=${'記錄'+p.title+'的照護'} onClick=${()=>logCare(p,x.ready?'check':'observe')}/></div>
  </article>`;
}

function Queue({all,open}){
  const due=all.filter(x=>x.ready), planned=all.filter(x=>!x.ready&&x.due), none=all.filter(x=>!x.due);
  return html`<div class="lv-stack">
    <section class="lv-card"><header><h2>需要檢查 · ${due.length}</h2><${Btn} icon="check" onClick=${batchCare} size="s">批量照護</${Btn}></header>
      ${due.length?html`<div class="lv-list">${due.map(x=>html`<div key=${x.p.id} class="lv-line">
        <button type="button" class="lv-open" onClick=${()=>open(x.p.id)}><${Icon} n="drop"/>
          <span><b>${x.p.title}</b><small>${[x.p.location,dueText(x),x.water&&fmtShort(x.water.date)+' 澆水'].filter(Boolean).join(' · ')}</small></span></button>
        <${Btn} size="s" onClick=${()=>logCare(x.p,'check')}>檢查</${Btn}>
        <${Btn} size="s" onClick=${()=>logCare(x.p,'water')}>已澆水</${Btn}></div>`)}</div>`:html`<p>目前沒有待檢查的盆栽。</p>`}
      <small>檢查日只是提醒。先確認盆土和葉片狀況，再決定是否需要澆水。</small>
    </section>
    ${[...planned,...none].length>0&&html`<section class="lv-card"><h2>接下來</h2>
      <div class="lv-list">${[...planned,...none].map(x=>html`<button type="button" class="lv-open" key=${x.p.id} onClick=${()=>open(x.p.id)}>
        <${Icon} n="plant"/><span><b>${x.p.title}</b></span><small>${dueText(x)}</small></button>`)}</div>
    </section>`}
  </div>`;
}
const values=e=>[e.soil&&e.soil!=='未檢查'&&e.soil,e.pot,e.medium,e.feed,e.height!=null&&e.height+' cm',
  e.moisture!=null&&'土壤 '+e.moisture+'%',e.humidity!=null&&'空氣 '+e.humidity+'%',e.temperature!=null&&e.temperature+'°C'].filter(Boolean).join(' · ');
function History({list,limit=12,weekly=false}){
  const [more,n]=useState(limit);
  return list.length?html`<div class="lv-list">
    ${list.slice(0,more).map(e=>{
      const p=getPlant(e.plantId);
      return html`<div class="lv-line" key=${e.id}><button type="button" class="lv-open" onClick=${()=>logCare(p,e.action,e)}>
        ${e.cover?html`<${Img} class="lv-thumb" id=${e.cover} alt=""/>`:html`<${Icon} n=${act(e.action)?.icon||'leaf'}/>`}
        <span><b>${act(e.action)?.name}${weekly?' · '+p.title:''}</b><small>${[fmtDate(e.date),values(e)].filter(Boolean).join(' · ')}</small>
          ${e.note&&html`<span class="gd-note">${e.note}</span>`}</span><${Icon} n="caret-right"/>
      </button></div>`;})}
    ${list.length>more&&html`<${Btn} kind="plain" onClick=${()=>n(more+48)}>再看更多</${Btn}>`}
  </div>`:html`<small>還沒有照護紀錄。</small>`;
}
function exportLogs(list,name){
  const rows=[['日期','植物','項目','土壤狀態','花盆','介質','肥料','高度(cm)','土壤濕度','空氣濕度','溫度','觀察'],...list.map(e=>[e.date,getPlant(e.plantId).title,act(e.action)?.name,e.soil,e.pot,e.medium,e.feed,e.height,e.moisture,e.humidity,e.temperature,e.note].map(x=>x??''))];
  download('\uFEFF'+toDelimited(rows,',',{guard:true}),name+'.csv','text/csv;charset=utf-8');
}
function Week({log,open}){
  const {from,list,plants:n,counts}=week(log,today(),settings.get('week.first',1)), photos=list.filter(x=>x.cover);
  return html`<div class="lv-grid">
    <section class="lv-card"><header><h2>${fmtShort(from)} – ${fmtShort(today())}</h2>
      ${!!list.length&&html`<${IconBtn} n="download" label="匯出週報" onClick=${()=>exportLogs(list,'花園週報-'+from)}/>`}</header>
      <div class="lv-stat"><span><strong>${n}</strong>盆植物</span><span><strong>${list.length}</strong>筆紀錄</span><span><strong>${photos.length}</strong>張照片</span></div>
      ${counts.map(x=>html`<div key=${x.id} class="gd-count"><span>${x.name}</span><i style=${{width:(x.n/list.length*100)+'%'}}/><b>${x.n}</b></div>`)}
      ${photos.length>0&&html`<div class="gd-mini-photos">${photos.slice(0,12).map(e=>html`<button key=${e.id} type="button" onClick=${()=>open(e.plantId)}><${Img} id=${e.cover} alt=${getPlant(e.plantId).title}/></button>`)}</div>`}
    </section>
    <section class="lv-card"><h2>這週的照護</h2><${History} list=${list} weekly/></section>
  </div>`;
}
function Family({all,p,open}){
  const ancestors=[],seen=new Set([p.id]);
  let parent=p.parentId;
  while(parent&&!seen.has(parent)){
    const found=all.find(x=>x.id===parent);if(!found)break;
    ancestors.unshift(found);seen.add(parent);parent=found.parentId;
  }
  function descend(root,depth){
    if(depth>30)return null;
    const children=all.filter(x=>x.parentId===root.id&&!seen.has(x.id));
    children.forEach(x=>seen.add(x.id));
    return children.map(x=>html`<li key=${x.id}><button type="button" onClick=${()=>open(x.id)}>${x.title}</button>
      ${all.some(y=>y.parentId===x.id)&&html`<ul>${descend(x,depth+1)}</ul>`}</li>`);
  }
  return html`<section class="lv-card"><header><h2>繁殖樹</h2>
    <${Btn} size="s" icon="plus" onClick=${()=>editPlant({parent:p,open})}>登記子株</${Btn}></header>
    ${ancestors.length>0&&html`<div class="lv-row">${ancestors.map(x=>html`<${Btn} size="s" kind="plain" key=${x.id} onClick=${()=>open(x.id)}>${x.title}</${Btn}><${Icon} n="caret-right"/>`)}</div>`}
    <div class="gd-tree"><b>${p.title}</b><ul>${descend(p,0)}</ul></div>
    ${!p.parentId&&!all.some(x=>x.parentId===p.id)&&html`<small>可登記這盆植物的子株，或在植物檔案裡選擇母株。</small>`}
  </section>`;
}

function Detail({x,all,open}){
  const {p,logs}=x,[filter,set]=useState(''),art=useRef();
  const [tab,choose]=useState('records');
  const age=p.ageMonths==null?null:p.ageMonths+Math.floor(Math.max(0,diffDays(p.since,today()))/30.44);
  const cur=logs.find(e=>e.action==='repot');
  const chart=logs.filter(e=>e.height!=null);
  const quick=actions.filter(a=>a.id!=='sensor');
  const parts=[['records','紀錄'],['album','相冊'],['family','繁殖樹'],['guide','照護']];
  return html`<div class="lv-body gd-home">
    <section class="gd-hero">
      <button type="button" class="gd-poster" onClick=${()=>p.cover?showImage(p.cover,p.title):choose('guide')}><${Picture} p=${p}/></button>
      <div class="lv-stack"><h2>${p.title}</h2><p>${[p.species||profile(p.type).name,p.location].filter(Boolean).join(' · ')}</p>
        <small>${fmtDate(p.since)} 入手${age!=null?' · 約 '+age+' 個月大':''}</small>
        <b class="gd-pill">${dueText(x)}</b>
      </div>
    </section>
    <div class="gd-quick">${quick.map(a=>html`<button type="button" key=${a.id} onClick=${()=>logCare(p,a.id)}>
      <${Icon} n=${a.icon}/><span>${a.name}</span></button>`)}</div>
    <nav class="lv-nav" aria-label="植物檔案">${parts.map(([k,label])=>html`<button type="button" key=${k} aria-current=${tab===k?'page':undefined} onClick=${()=>choose(k)}>${label}</button>`)}</nav>
    ${tab==='album'?html`<${Album} p=${p} log=${logs}/>`:tab==='family'?html`<${Family} p=${p} all=${all} open=${open}/>`:
      tab==='guide'?html`<div class="lv-grid">
        <section class="lv-card"><h2>${profile(p.type).name} · 照護方向</h2>
          <small>${p.light} · ${p.interval?'每 '+p.interval+' 天查看一次':'依實際狀況檢查'}</small>
          ${guide(p,x).map((t,i)=>html`<p class="gd-note" key=${i}>${t}</p>`)}
          ${p.note&&html`<h3>照護筆記</h3><p class="gd-note">${p.note}</p>`}
          <small>依植物類型與環境整理，仍需核對實際品種。</small></section>
        <section class="lv-card gd-drawing"><${PlantArt} p=${p} svgRef=${art}/>
          <${Btn} icon="download" onClick=${()=>saveDrawing(p,art.current)}>下載植物插畫</${Btn}></section>
      </div>`:html`<div class="lv-grid">
        <section class="lv-card"><header><h2>照護紀錄</h2><${Select} label="照護篩選" size="s" value=${filter} onChange=${set}
          options=${[{v:'',label:'全部'},...actions.map(a=>({v:a.id,label:a.name}))]}/></header>
          <${History} list=${logs.filter(e=>!filter||e.action===filter)}/>
          ${logs.length>0&&html`<${Btn} kind="plain" icon="download" onClick=${()=>exportLogs(logs,'照護紀錄-'+p.title)}>匯出紀錄</${Btn}>`}
        </section>
        <div class="lv-stack"><section class="lv-card">
          <h2>最近狀況</h2>
          <small>上次澆水 · ${x.water?fmtDate(x.water.date):'還沒記錄'}</small>
          ${cur&&html`<small>上次換盆 · ${[fmtShort(cur.date),cur.pot,cur.medium].filter(Boolean).join(' · ')}</small>`}
          ${x.sensor&&html`<small>土壤濕度 · ${x.sensor.moisture}% （${fmtShort(x.sensor.date)}）</small>`}
          ${chart.length>0&&html`<small>高度 · ${chart[0].height} cm ${chart.length>1&&'（前次 '+chart[1].height+' cm）'}</small>`}
          <div class="lv-row"><${Btn} size="s" onClick=${()=>logCare(p,'sensor')}>輸入讀值</${Btn}><${Btn} size="s" icon="upload" onClick=${()=>sensor(p)}>匯入感測紀錄</${Btn}></div>
        </section><section class="lv-card">
          <${Btn} icon="nfc" kind="plain" onClick=${()=>openTag(plantLink(p.id),'植物標籤',()=>plants().some(o=>o.id===p.id))}>NFC 植物標籤</${Btn}>
          <${Btn} icon="wallet" kind="plain" onClick=${()=>draftExpense(p.title+' · 園藝用品','plants',today())}>記一筆園藝支出</${Btn}>
        </section></div></div>`}
  </div>`;
}

function Space({all,open}){
  const [component,load]=useState(null);
  useEffect(()=>{
    let current=true;
    import('./space.mjs').then(m=>{if(current)load(()=>m.default);}).catch(()=>{if(current)load(()=>()=>html`<p>這台裝置暫時無法開啟 3D 花園。</p>`);});
    return()=>{current=false;};
  },[]);
  return component?html`<${component} all=${all} open=${open}/>`:html`<p role="status">準備花園中…</p>`;
}

export default function Garden({path=[],query={}}) {
  const pane=usePane(),[q,search]=useState(''),[where,locate]=useState('');
  const open=id=>pane.go(id?plantLink(id):'#/garden');
  const selected=TABS.some(x=>x[0]===query.view)?query.view:'plants';
  const create=()=>editPlant({open});
  useEffect(()=>{if(query.new==='1'){pane.go('#/garden',{replace:true});create();}},[query.new]);
  const all=status(), chosen=all.find(x=>x.p.id===path[0]);
  const plants=all.map(x=>x.p);
  if(path[0])return html`<${Page} title="植物檔案" back=${()=>open('')} actions=${chosen&&html`<${IconBtn} n="pencil-simple" label="編輯植物" onClick=${()=>editPlant({old:chosen.p,open})}/>`}>
    ${chosen?html`<${Detail} key=${chosen.p.id} x=${chosen} open=${open} all=${plants}/>`:html`<${Empty} title="找不到這盆植物" icon="plant" action=${html`<${Btn} onClick=${()=>open('')}>回花園</${Btn}>`}/>`}
  </${Page}>`;
  const matches=all.filter(({p})=>(!where||p.location===where)&&[p.title,p.species,p.location,p.note].join(' ').toLowerCase().includes(q.trim().toLowerCase()));
  const places=[...new Set(plants.map(x=>x.location).filter(Boolean))];
  const actions=html`<${IconBtn} n="camera" label="拍照辨識植物" onClick=${()=>identify(open)}/><${IconBtn} n="plus" label="新增植物" onClick=${create}/>`;
  const ready=all.filter(x=>x.ready).length;
  const nav=html`<nav class="lv-nav gd-nav" aria-label="花園選單">${TABS.map(([key,icon,label])=>html`<button type="button" key=${key} onClick=${()=>pane.go(route(key),{replace:true})} aria-current=${key===selected?'page':undefined}>
    <${Icon} n=${icon}/>${label}</button>`)}</nav>`;
  return html`<${Page} title="花園" actions=${actions} class="gd-page">
    <div class="lv-body gd-home">
      ${!all.length?html`<section class="gd-start">
        <div class="gd-still">${['cactus','leaf','flower'].map((type,i)=>html`<${PlantArt} key=${type} p=${{type,id:'art'+i}}/>`)}</div>
        <h2>從一盆植物開始</h2>
        <p>記下它的名字和位置，慢慢收集每片新葉的照片。</p>
        <div class="lv-row"><${Btn} icon="plus" kind="primary" onClick=${create}>加入第一盆植物</${Btn}>
          <${Btn} icon="camera" onClick=${()=>identify(open)}>拍照辨識</${Btn}></div>
      </section>`:html`${nav}
      ${selected==='week'?html`<${Week} log=${records()} open=${open}/>`:selected==='care'?html`<${Queue} all=${all} open=${open}/>`:
        selected==='space'?html`<${Space} all=${plants} open=${open}/>`:html`
        <section class="gd-summary">
          <div><small>${fmtDate(today())}</small>
          <h2>${ready?ready+' 盆需要檢查土壤':'花園裡的 '+all.length+' 盆植物'}</h2>
          <small>${ready?'先檢查濕度，再決定是否澆水。':all[0].due?'下次檢查 · '+fmtShort(all[0].due)+' '+all[0].p.title:'依每盆植物的需要設定檢查間隔。'}</small></div>
          <div class="lv-row"><${Btn} size="s" icon="drop" onClick=${batchCare}>批量照護</${Btn}>
          <${Btn} kind="primary" size="s" icon="plus" onClick=${create}>新增</${Btn}></div>
        </section>
        <div class="lv-search">
          <${Search} value=${q} onInput=${search} placeholder="搜尋植物、品種或筆記"/>
          ${(places.length>1||where)&&html`<${Select} label="位置" value=${where} options=${opt(places,'所有位置')} onChange=${locate}/>`}
        </div>
        ${matches.length?html`<div class="gd-shelf">${matches.map(x=>html`<${PlantCard} key=${x.p.id} x=${x} open=${open}/>`)}</div>`:
          html`<p>沒有符合的植物。<${Btn} kind="plain" onClick=${()=>{search('');locate('');}}>清除篩選</${Btn}></p>`}`}`}
    </div>
  </${Page}>`;
}
