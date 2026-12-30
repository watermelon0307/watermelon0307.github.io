import {html,useState} from '../../core/lib.mjs';
import {Area,Btn,Field,Input,confirm,sheet,download} from '../../core/ui.mjs';
import {asCaptions,clock,correctedTime} from '../voice/transcript.mjs';

const seconds=t=>String(Math.round(t*1000)/1000);
function Caption({rows,index,at,end,done}){
  const old=rows[index],start=Math.min(at,Math.max(0,end-.1));
  const [text,change]=useState(old?.text||'');
  const [from,first]=useState(seconds(old?.t??start)),[to,last]=useState(seconds(old?.end??Math.min(end,start+2)));
  let value=null,issue='';
  try{
    // 修改時間後整列重新排序，避免同時移動字幕造成選取到另一列。
    const next=correctedTime([{text:text.trim()}],0,from,to);
    if(next.end>end+.001)issue='字幕超出影片長度。';
    else if(next.text){
      const count=rows.reduce((n,c,i)=>n+(i===index?0:c.text.length+38),next.text.length+38);
      if(count>500000)issue='字幕檔太長，請分段匯入。';else value=next;
    }
  }catch(e){issue=e.message;}
  function time(label,v,set){
    return html`<${Field} label=${label} end=${html`<${Btn} kind="plain" size="s" onClick=${()=>set(seconds(at))}>用播放位置</${Btn}>`}>
      <${Input} aria-label=${label} inputmode="decimal" value=${v} onInput=${set} maxlength="18"/>
    </${Field}>`;
  }
  function remove(){
    confirm({title:'刪除這段字幕？',ok:'刪除',danger:true}).then(yes=>{if(yes)done(rows.filter((_,i)=>i!==index));});
  }
  function apply(){
    if(!value)return;
    const next=rows.slice();
    if(old)next[index]=value;else next.push(value);
    next.sort((a,b)=>a.t-b.t);
    done(next);
  }
  return html`<div class="cz-form im-caption-edit">
    <${Field} label="字幕文字"><${Area} value=${text} onInput=${change} rows=${3} aria-label="字幕文字"/></${Field}>
    ${time('開始秒數',from,first)}
    ${time('結束秒數',to,last)}
    ${issue?html`<span role="alert">${issue}</span>`:value&&html`<small translate="no">${clock(value.t,true)} → ${clock(value.end,true)}</small>`}
    <footer class="cz-out-f">
      ${old&&html`<${Btn} icon="trash" kind="plain" onClick=${remove}>刪除</${Btn}>`}
      <${Btn} onClick=${()=>done()}>取消</${Btn}>
      <${Btn} kind="primary" disabled=${!value} onClick=${apply}>套用字幕</${Btn}>
    </footer>
  </div>`;
}
export async function editCaption({rows,index=-1,at,end,live,signal}){
  const panel=sheet(({close})=>{
    if(!live()){queueMicrotask(()=>close());return null;}
    return html`<${Caption} rows=${rows} index=${index} at=${at} end=${end} done=${close}/>`;
  },{title:index>=0?'編輯字幕':'新增字幕',icon:'subtitles',size:'s',privateArea:'know'});
  const stop=()=>panel.close();
  signal.addEventListener('abort',stop,{once:true});
  try{return await panel.done;}
  finally{signal.removeEventListener('abort',stop);}
}
export function saveCaptions(rows,type){
  const file=asCaptions(rows,type);
  download(file,'captions.'+type,type==='vtt'?'text/vtt;charset=utf-8':'application/x-subrip;charset=utf-8');
}
