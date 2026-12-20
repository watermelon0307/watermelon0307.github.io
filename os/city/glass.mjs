import {h} from '../shared/markup.mjs';
import {chip,mark} from './controls.mjs';
import {areas} from './grid.mjs';
import {t} from './strings.mjs';
import {pixels,doneRows,proposal,reason,five,dailyStop,shownDay} from './glass-grid.mjs';

const station=(v,i)=>i===6?dailyStop(v.day):i;
const title=(v,i)=>t(areas[station(v,i)].sites[0])+(i===6?' · '+t('每日窗'):'');
const tone=i=>['#315aa1','#c74433','#7142a5','#944370','#176948','#9f551c'][i];
const pos=k=>t('橫列')+' '+(Math.floor(k/5)+1)+' · '+t('直行')+' '+(k%5+1);
const text=v=>t(['未決定','留白','上色'][v+1]);
const clue=(hints,i)=>h`<span class="gw-clue" aria-hidden="true" data-line="${i}">${hints[i].map(n=>h`<span>${n}</span>`)}</span>`;
const status=(message,bad=false)=>message?h`<p class="gw-msg" data-bad="${String(bad)}" role="${bad?'alert':'status'}">${t(message)}</p>`:'';
const modeName=row=>doneRows(row)===5?t('已點亮'):doneRows(row)+' / 5';
function pane(area,rows,small=false){
  return h`<span class="gw-pane" style="--ink:${tone(area)}" data-thumb="${String(small)}"
    role="img" aria-label="${modeName(rows)}">${pixels(rows).map(v=>h`<i data-value="${v}"></i>`)}</span>`;
}
export function frameAt(gallery,id){
  const a=id/8;
  if(!gallery||!Number.isInteger(a))return '';
  return [a,6].map(k=>gallery[k]&&(k!==6||a===dailyStop(gallery.day))?
    h`<div class="ct-row gw-known" data-glass="${k}">
      ${pane(a,gallery[k])}<b class="grow">${t(k===6?'每日窗':'車站光窗')}</b>
      <small>${modeName(gallery[k])}</small></div>`:'');
}
function home(v,message){
  const active=v.active;
  const total=active?v.panels.slice(0,6).reduce((n,p)=>n+doneRows(p.rows),0):0;
  return {title:'車站光窗',body:h`<div class="gw-sign">
    <div><span>NEON CITY　/　03</span><h3><bdi>${v.name}</bdi></h3>
    <p>${active?t('常駐街區')+' · '+total+' / 30':t(v.created?'街區已暫停':'等群主開啟街區')}</p></div>
    ${active?pane(dailyStop(v.day),v.panels[6].rows):mark('rail')}</div>
    ${status(message)}
    ${active?h`<p>${t('選一扇窗。每人拼一列也能完成，拼好的圖案會出現在同行的車站。')}</p>
      <div class="gw-choices">${[6,0,1,2,3,4,5].map(i=>h`<button class="gw-stop" data-city="gw-pick" data-key="${i}">
        ${pane(station(v,i),v.panels[i].rows,true)}
        <span><b>${title(v,i)}</b><small>${i===6?shownDay(v.day)+' · ':''}${modeName(v.panels[i].rows)}</small></span>
        ${mark('next')}</button>`)}</div>
        <small>${t('每日窗在臺灣時間午夜換題。固定六站持續保留。')}</small>
        <div class="ct-actions">${chip('gw-shelf','近七天') }${v.host?chip('gw-pause','暫停街區','','plain'):''}</div>`:
      h`<p>${t('在六座車站一起拼光窗。無須同時上線，不會進入同行或分享位置。')}</p>`}
    <small>${t('群內現在和以後的成員都能看見成品，不顯示作者。個人手帳不受影響。')}</small>`,
    actions:!active&&v.host?chip('gw-start',v.created?'恢復街區':'開啟街區','','strong','lamp'):''};
}
function board(v,i,values,hint,issue){
  const {clues,rows}=v.panels[i];
  return h`<div class="gw-board" role="group" aria-label="${title(v,i)}" style="--ink:${tone(station(v,i))}"
      data-issue="${issue}">
    <span class="gw-corner">5 × 5</span>${five(x=>clue(clues,x+5))}
    ${five(y=>[clue(clues,y),...five(x=>{
      const k=5*y+x,value=values[k],locked=rows[y]!==-1;
      const label=t('橫列')+' '+(y+1)+' ('+clues[y].join(' · ')+') '+t('直行')+' '+(x+1)+' ('+
        clues[5+x].join(' · ')+') '+text(value)+(locked?' · '+t('已安裝'):'');
      return h`<button type="button" class="gw-cell" aria-label="${label}"
        data-city="gw-cell" data-key="${k}" data-value="${value}" data-hint="${String(hint?.at===k)}"
        data-bad="${String(issue===y||issue===5+x)}" ${locked?h`disabled`:''}>
        ${locked?h`<span aria-hidden="true">✓</span>`:value===0?'×':''}</button>`;
    })])}</div>`;
}
function edit(g){
  const {v,i,values,message,hint}=g,p=v.panels[i],n=doneRows(p.rows);
  if(n===5)return {title:title(v,i),body:h`<div class="gw-finished">${pane(station(v,i),p.rows)}
    <h3>${t('已點亮')}</h3><p>${t(i===6?'在今天的同行地圖，這扇窗會和車站的固定窗一起展出。':'下次一起走到這座車站，就能看見光窗。')}</p></div>
    ${status(message)}`,actions:chip('gw-back','回到街區','','strong','done')};
  const {error}=reason(p.clues,values);
  const ready=doneRows(proposal(values,p.rows)),bad=error!==-1;
  const detail=bad?t('提示有衝突，請檢查亮起邊框的行列。'):hint?
    pos(hint.at)+' · '+text(hint.v)+'　'+t(hint.line<5?'橫列':'直行')+' '+(hint.line%5+1)+' · '+t('符合的排法')+' '+hint.n:
    (message||t('點格子切換上色、留白和未決定。打勾的橫列已由群組裝好。'));
  return {title:title(v,i),body:h`<div class="ct-row">
    <span class="gw-tally">${t('已安裝')} ${n}/5</span>
    ${chip('gw-help','讀提示','','plain','help')}</div>
    ${board(v,i,values,hint,error)}
    ${status(detail,bad)}
    <div class="ct-actions gw-tools">${chip('gw-undo','復原','','','',!g.undo.length)}
      ${chip('gw-hint','提示','','','',bad||!values.includes(-1))}
      ${chip('gw-clear','重排','','plain','',!g.dirty())}</div>
      <small>${t('完成至少一橫列再預覽。未送出的格子只留在這個視窗。')}</small>`,
    actions:chip('gw-review',t('預覽安裝')+' · '+ready,'','strong','next',bad||ready===0)};
}
function instruction(g){
  const {v,i,review,mode}=g;
  if(mode==='help')return {title:'讀提示',body:h`<h3>${t('數字是連續上色的格數。')}</h3>
      <ol class="gw-guide"><li>${t('左邊從左到右，上方從上到下。兩段之間至少留一格空白。')}</li>
      <li>${t('例如 2 和 1 代表兩格連在一起，隔開後再上一格顏色。0 代表整行留白。')}</li>
      <li>${t('留白也要標記。按提示會指出一個由目前線索可確定的格子。')}</li></ol>
      <div class="gw-example"><b>2　1</b>${[1,1,0,0,1].map(x=>h`<i data-value="${x}">${x?'':'×'}</i>`)}</div>`,
      actions:chip('gw-back','繼續拼','','strong','done')};
  if(mode==='shelf')return {title:'近七天',body:h`<p>${t('這裡只收錄有人安裝過的每日窗。')}</p>
    ${v.archive.length?v.archive.map(a=>h`<div class="ct-row">
      ${pane(dailyStop(a.day),a.rows,true)}
      <b class="grow">${shownDay(a.day)} · ${t(areas[dailyStop(a.day)].sites[0])}</b>
      <small>${modeName(a.rows)}</small></div>`):h`<small>${t('目前沒有紀錄。')}</small>`}`};
  if(mode==='discard')return {title:'離開這扇窗',body:h`<p>${t('這次尚未送出的格子會清除，已安裝的橫列會保留。')}</p>`,
    actions:[chip('gw-back','繼續拼'),chip('gw-discard','放棄草稿','','strong')]};
  if(mode==='review')return {title:'預覽安裝',body:h`<bdi>${v.name}</bdi>
    <div class="gw-finished">${pane(station(v,i),review.rows.map((x,y)=>x<0?v.panels[i].rows[y]:x))}
      <h3>${title(v,i)}</h3>
      <p>${t('橫列')} ${review.rows.flatMap((x,y)=>x<0?[]:[y+1]).join('、')}</p>
    </div>
    <p>${t('只安裝上列完成的橫列。確認後無法取下。')}</p>
    <small>${t('群內現在和以後的成員都能看見成品，不顯示作者。個人手帳不受影響。')}</small>`,
    actions:chip('gw-commit','確認安裝','','strong','done')};
  const start=mode==='start';
  return {title:start?(v.created?'恢復街區':'開啟街區'):'暫停街區',body:h`<h3><bdi>${v.name}</bdi></h3>
    <p>${t(start?'開啟後，成員可以隨時到大廳拼窗。同行結束後，群組進度仍會保留。':'所有車站光窗會暫時隱藏，其他人的草稿可能會清除。恢復後可以接著拼。')}</p>
    <p>${t('群內現在和以後的成員都能看見成品，不顯示作者。個人手帳不受影響。')}</p>
    <small>${t('更換群主時會暫停。解散群組後會移除作品。')}</small>`,
    actions:chip('gw-commit',start?'確認開啟':'確認暫停','','strong','done')};
}

// Drafts live in a single foreground dialog. Never store the group,
// permit, hints or an unsent move in the personal voyage database.
export class GlassDesk{
  constructor(v){
    this.v=v;this.home();
  }
  home(message=''){
    this.i=null;this.mode='home';this.message=message;
    this.review=this.hint=this.values=null;this.undo=[];
  }
  receive(v,committed){
    const prev=this.v,i=this.i;
    this.v=v;
    if(prev.permit!==v.permit||!v.active){
      this.home(committed||v.active!==prev.active?(v.active?'街區已開啟':'街區已暫停'):'權限已更新，請重新選窗。');
      return true;
    }
    if(i===6&&v.day!==prev.day){this.home('每日窗已換題，請重新選窗。');return true;}
    if(i==null)return true;
    const rows=v.panels[i].rows;
    if(!committed&&rows.every((r,j)=>r===prev.panels[i].rows[j]))return false;
    const overlay=pixels(rows);
    // Only newly permanent rows win. Preserve unfinished work and
    // filter it into the local undo history as well.
    const merge=before=>before.map((x,y)=>overlay[y]<0?x:overlay[y]);
    this.values=merge(this.values);
    this.undo=this.undo.map(merge).filter(a=>a.some((x,j)=>x!==this.values[j]));
    this.review=this.hint=null;
    this.mode='edit';
    this.message=doneRows(rows)===5?'':(committed?'橫列已安裝。':'群友已安裝新橫列，請再核對。');
    return true;
  }
  dirty(){
    return this.i!=null&&pixels(this.v.panels[this.i].rows).some((x,k)=>x!==this.values[k]);
  }
  render(){
    if(this.mode==='home')return home(this.v,this.message);
    if(this.mode==='edit')return edit(this);
    return instruction(this);
  }
  save(){
    if(this.undo.length>=60)this.undo.shift();
    this.undo.push(this.values.slice());
  }
  command(op,key=''){
    const {v,mode}=this;
    const back=op==='gw-back',k=Number(key);
    this.message='';
    if(back){
      if(mode==='home')return {leave:true};
      if(mode==='edit'&&this.dirty())this.mode='discard';
      else if(this.i!=null&&mode!=='edit'){
        this.review=null;this.mode='edit';
      }else this.home();
      return {};
    }
    if(mode==='home'){
      if(op==='gw-pick'&&v.active&&/^[0-6]$/.test(key)){
        this.i=k;this.mode='edit';this.values=pixels(v.panels[k].rows);
      }
      if(op==='gw-shelf'&&v.active)this.mode='shelf';
      if(op==='gw-start'&&v.host&&!v.active)this.mode='start';
      if(op==='gw-pause'&&v.host&&v.active)this.mode='pause';
      return {};
    }
    if(op==='gw-commit'&&['start','pause','review'].includes(mode)){
      return {submit:[v.permit,mode==='review'?'fit':mode,this.review||{}]};
    }
    if(mode==='discard'&&op==='gw-discard'){this.home();return {};}
    if(mode!=='edit')return {};
    const {rows,clues}=v.panels[this.i];
    if(doneRows(rows)===5)return {};
    if(op==='gw-help'){this.mode='help';return {};}
    this.hint=null;
    if(op==='gw-cell'&&Number.isInteger(k)&&k>=0&&k<25&&rows[Math.floor(k/5)]===-1){
      this.save();
      this.values[k]=this.values[k]===-1?1:this.values[k]-1;
    }
    if(op==='gw-clear'&&this.dirty()){this.save();this.values=pixels(rows);}
    if(op==='gw-undo'&&this.undo.length)this.values=this.undo.pop();
    if(op==='gw-hint')this.hint=reason(clues,this.values).steps[0];
    if(op==='gw-review'){
      const ready=proposal(this.values,rows);
      if(doneRows(ready)&&reason(clues,this.values).error===-1){
        this.review={panel:this.i,rows:ready,day:this.i===6?v.day:0};
        this.mode='review';return {};
      }
    }
    return {keep:true,focus:this.hint?.at};
  }
}
