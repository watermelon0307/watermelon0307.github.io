import { html,useState } from '../../core/lib.mjs';
import { today,addDays,localTz,diffDays,fmtDate } from '../../core/time.mjs';
import { Btn,Field,Input,Area,DateField,TimeField,Toggle,Check,Select,sheet,toast,confirm } from '../../core/ui.mjs';
import { timeZones,tzLabel } from '../../cal/tz.mjs';
import { Actions,Form,select } from '../living/common.mjs';
import { revise,types,stopInfo,gaps,packItem,kit,lists,clock } from './model.mjs';
import { saveTrip,archiveTrip,putStops,drop,putPack,addEvents,eventRows } from './data.mjs';

const field=(label,key,v,patch,placeholder='',max=80)=>html`<${Field} label=${label}><${Input} aria-label=${label} value=${v[key]||''} placeholder=${placeholder} maxlength=${max} onInput=${q=>patch({[key]:q})}/></${Field}>`;
const notes=(v,patch)=>html`<${Field} label="備註"><${Area} rows=${2} aria-label="備註" value=${v.note||''} maxlength="1200" onInput=${note=>patch({note})}/></${Field}>`;
const near=['Asia/Taipei','Asia/Tokyo','Asia/Seoul','Asia/Hong_Kong','Asia/Shanghai','Asia/Singapore','Asia/Bangkok','Europe/Paris','Europe/London','America/Los_Angeles','America/New_York','UTC'];
const zones=[...new Set([localTz(),...near,...timeZones()])].map(v=>({v,label:near.includes(v)?tzLabel(v)+' · '+v:v}));
const tz=(label,value,set)=>html`<${Field} label=${label}><${Select} label=${label} value=${value} options=${zones} onChange=${set}/></${Field}>`;
function Dates({first,last,a,b,from,to,start,end}){
  return html`<div class="lv-pair">
    <${Field} label=${first}><${DateField} clear=${false} min=${from} max=${to} value=${a} onChange=${start}/></${Field}>
    <${Field} label=${last}><${DateField} clear=${false} min=${from} max=${to} value=${b} onChange=${end}/></${Field}>
  </div>`;
}
function TripForm({old,close,open}){
  const [v,set]=useState(()=>old||{from:today(),to:addDays(today(),2),timezone:localTz()});
  const [shift,move]=useState(false),patch=p=>set(x=>({...x,...p}));
  const changed=old?.stops.length>0&&v.from!==old.from;
  function start(from){
    const delta=diffDays(v.from,from);
    patch({from,to:!old||shift?addDays(v.to,delta):v.to<from?from:v.to});
  }
  let message='',valid=true;
  if(old&&old.stops.length){
    try{
      const proposed=revise(old,v,changed&&shift);
      if(changed&&shift){
        const first=proposed.stops[0];
        message='調整後第一站為 '+first.date+' '+first.start+' · '+first.title;
      }
    }catch{message='請確認新日期包含所有行程，或選擇一起平移。';valid=false;}
  }
  function submit(){
    const next=saveTrip(old,v,changed&&shift);
    close(next.id);if(!old)open(next.id);
    toast(old?'已更新這趟旅程':'已建立旅程',{undo:true});
  }
  return html`<${Form} commit=${submit}>
    ${field('旅行名稱','title',v,patch,'例如，京都散步')}
    ${field('目的地','destination',v,patch,'城市或地區',120)}
    <${Dates} first="出發日" last="回程日" a=${v.from} b=${v.to} start=${start} end=${to=>patch({to})}/>
    ${changed&&html`<${Field} row label="行程一起平移" hint="保留各站的當地時間。已複製的日程和記帳不會改動。">
      <${Toggle} label="行程一起平移" on=${shift} onChange=${q=>{move(q);patch({to:q?addDays(v.from,diffDays(old.from,old.to)):old.to});}}/>
    </${Field}>`}
    ${message&&html`<small class=${!valid?'lv-warn':''}>${message}</small>`}
    ${tz('預設時區',v.timezone,timezone=>patch({timezone}))}
    ${notes(v,patch)}
    <${Actions} old=${old} valid=${valid&&!!v.title?.trim()} close=${close} ok=${old?'儲存':'建立旅程'} remove=${()=>{archiveTrip(old);open('');}}/>
  </${Form}>`;
}
export const editTrip=(open,old)=>sheet(({close})=>html`<${TripForm} open=${open} old=${old} close=${close}/>`,
  {title:old?'編輯旅行':'新增旅程',icon:'plane',size:'m'}).done;

function StopForm({trip,old,day,close}){
  const [v,set]=useState(()=>old||{date:day,endDate:day,start:'09:00',end:'10:00',type:types[0],timezone:trip.timezone,endZone:trip.timezone});
  const patch=p=>set(x=>({...x,...p}));
  const [same,link]=useState(v.timezone===v.endZone);
  let warn='',collision=false;
  try{
    const test=stopInfo(trip,{...v,title:v.title||'行程'},'test');
    collision=gaps(trip.stops.filter(s=>s.id!==v.id).concat(test)).has('test');
  }catch(e){warn=e.message;}
  const submit=async()=>{
    if(collision&&!await confirm({title:'和其他安排重疊',text:'仍要保留這段行程嗎？',ok:'保留行程'}))return;
    putStops(trip,[v]);close(true);toast('已儲存行程',{undo:true});
  };
  return html`<${Form} commit=${submit}>
    ${field('行程名稱','title',v,patch,'例如，從車站到美術館')}
    ${select('類型',types,v.type,type=>patch({type}))}
    ${field('地點','location',v,patch,'景點名稱或地址',180)}
    <${Dates} first="開始日期" last="結束日期" a=${v.date} b=${v.endDate} from=${trip.from} to=${trip.to}
      start=${date=>patch({date,...(v.date===v.endDate&&{endDate:date})})} end=${endDate=>patch({endDate})}/>
    <div class="lv-pair">
      <${Field} label="開始時間"><${TimeField} clear=${false} value=${v.start} onChange=${start=>patch({start})}/></${Field}>
      <${Field} label="結束時間"><${TimeField} clear=${false} value=${v.end} onChange=${end=>patch({end})}/></${Field}>
    </div>
    ${tz('當地時區',v.timezone,timezone=>patch({timezone,...(same&&{endZone:timezone})}))}
    <${Field} row label="抵達時使用另一個時區"><${Toggle} label="跨時區" on=${!same} onChange=${q=>{link(!q);if(!q)patch({endZone:v.timezone});}}/></${Field}>
    ${!same&&tz('抵達時區',v.endZone,endZone=>patch({endZone}))}
    ${(warn||collision)&&html`<p class="lv-warn">${warn||'這段時間與其他安排重疊。'}</p>`}
    ${notes(v,patch)}
    <${Actions} old=${old} valid=${!!v.title?.trim()&&!warn} close=${close} ok=${old?'儲存':'加入行程'} remove=${()=>drop(trip,'stops',old.id)}/>
  </${Form}>`;
}
export const editStop=(trip,day,old)=>sheet(({close})=>html`<${StopForm} trip=${trip} old=${old} day=${day} close=${close}/>`,
  {title:old?'編輯行程':'新增行程',icon:'map-pin',size:'m'}).done;

function PackForm({t,old,close}){
  const [v,set]=useState(()=>old||{title:'',group:'隨身',qty:1});
  const patch=p=>set(x=>({...x,...p}));
  const submit=()=>{
    const list=old?[packItem(v,old.id)]:lists(v.title,v.group);
    putPack(t,list);close(true);toast('已更新行李',{undo:true});
  };
  const known=new Set(t.pack.map(x=>x.title));
  return html`<${Form} commit=${submit}>
    ${old?html`${field('物品','title',v,patch)}
      <${Field} label="數量"><${Input} inputmode="numeric" value=${v.qty} aria-label="數量" onInput=${qty=>patch({qty})}/></${Field}>`:
      html`<${Field} label="行李清單" hint="分行或用頓號分隔。可在物品後面加上 × 數量。">
        <${Area} rows=${4} value=${v.title} aria-label="行李清單" placeholder="毛巾 × 2、雨傘" onInput=${title=>patch({title})}/>
      </${Field}>
      <div class="lv-row">${Object.entries(kit).map(([group,names])=>{
        const list=names.filter(n=>!known.has(n));
        return html`<${Btn} size="s" key=${group} disabled=${!list.length} onClick=${()=>patch({title:list.join('、'),group})}>${group}建議</${Btn}>`;
      })}</div><small>選擇建議可替換上方草稿，已列入的物品會自動略過。</small>`}
    ${field('分組','group',v,patch,'隨身',24)}
    <${Actions} old=${old} valid=${!!v.title.trim()} close=${close} ok=${old?'儲存':'加入行李'} remove=${()=>drop(t,'pack',old.id)}/>
  </${Form}>`;
}
export const packForm=(t,old)=>sheet(({close})=>html`<${PackForm} t=${t} old=${old} close=${close}/>`,
  {title:old?'編輯行李':'新增行李',icon:'backpack'}).done;

function Agenda({t,close}){
  const [rows]=useState(()=>eventRows(t));
  const [selected,set]=useState(()=>rows.filter(x=>x.available&&!x.collision).map(x=>x.s.id));
  const submit=()=>{
    addEvents(t,selected);close(true);toast('已加入 '+selected.length+' 個日程',{undo:true});
  };
  return html`<${Form} commit=${submit}>
    <small>只複製名稱、地點和時間。已複製的日程會獨立保留，之後可到日程修改。</small>
    <div class="lv-list">${rows.map(({s,available,collision,state})=>html`<div class="lv-line" key=${s.id}>
      <${Check} label=${s.title} disabled=${!available} on=${selected.includes(s.id)} onChange=${v=>set(v?[...selected,s.id]:selected.filter(k=>k!==s.id))}/>
      <div class="tr-desc"><b>${s.title}</b>
        <small>${fmtDate(s.date)} · ${clock(s)} · ${s.timezone}</small>
        ${state?html`<small>${({copied:'已加入',changed:'日程已有不同版本，請到日程核對',duplicate:'已有相同行程'})[state]}</small>`:
        collision&&html`<small class="lv-warn">與其他安排重疊</small>`}
      </div></div>`)}</div>
    <${Actions} close=${close} valid=${!!selected.length} ok=${'加入日程（'+selected.length+'）'}/>
  </${Form}>`;
}
export const agenda=t=>sheet(({close})=>html`<${Agenda} t=${t} close=${close}/>`,{title:'核對旅行日程',icon:'calendar-plus',size:'m'}).done;
