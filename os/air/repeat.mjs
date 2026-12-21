// Practice public, time-coded dialogue on the existing audio element. No
// recording, transcription, additional player, or persistent settings.
export function repeatSpan(cues,first,last,count,gap){
  const a=cues[first],b=cues[last];
  if(!Number.isInteger(first)||!Number.isInteger(last)||first<0||last<first||
      !Number.isFinite(a?.from)||!Number.isFinite(b?.to)||b.to<=a.from||
      ![1,2,3,5].includes(count)||![0,2,5].includes(gap))return null;
  return {from:a.from,to:b.to,count,gap:gap*1000};
}
export function markedSpans(cues,marks,count,gap){
  if(!Array.isArray(marks)||!marks.length||marks.length>cues.length)return null;
  const parts=marks.map(i=>repeatSpan(cues,i,i,count,gap));
  return parts.every((s,i)=>s&&(!i||s.from>=parts[i-1].to))?parts:null;
}
export function nearestLine(cues,ms){
  const next=cues.findIndex(c=>c.to>ms);
  if(next<0)return cues.length-1;
  const line=cues[next];
  if(!next||ms>=line.from)return next;
  return ms-cues[next-1].to<line.from-ms?next-1:next;
}

export function mountRepeat(panel,{cues,on,visible,format,position,reading,begin,hold}){
  panel.innerHTML=`
    <summary>選段重聽<small>單句或對話</small></summary>
    <div class="af-drill">
      <button type="button" data-picks hidden aria-pressed="false"></button>
      <div class="af-pair" data-bounds>
        <label>從<select data-first aria-label="開始句"></select></label>
        <label>到<select data-last aria-label="結束句"></select></label>
      </div>
      <small data-interval></small>
      <div data-lines></div>
      <button type="button" data-current-line>選播放位置附近的一句</button>
      <div class="af-pair">
        <label>播放<select data-times aria-label="播放次數">
          <option value="1">1 次</option><option value="2" selected>2 次</option>
          <option value="3">3 次</option><option value="5">5 次</option>
        </select></label>
        <label>間隔<select data-gap aria-label="每次之間的跟讀時間">
          <option value="0">不停頓</option><option value="2">2 秒</option><option value="5">5 秒</option>
        </select></label>
      </div>
      <small>間隔時可自己跟讀，不會錄音。重聽會取消跨集連播，暫停或跳轉會結束重聽。</small>
      <button type="button" data-run-repeat>播放選段</button>
      <span role="status" data-progress></span>
    </div>`;
  const get=key=>panel.querySelector('[data-'+key+']');
  const first=get('first'),last=get('last'),times=get('times'),gap=get('gap');
  const control=get('run-repeat'),info=get('progress'),lines=get('lines'),interval=get('interval');
  for(const [i] of cues.entries()){
    for(const list of [first,last])list.add(new Option('第 '+(i+1)+' 句',String(i)));
  }
  const picks=get('picks');
  let batch=null,timer,opened=false,marks=[],marked=false;
  function selection(){
    const count=Number(times.value),each=Number(gap.value);
    if(marked)return markedSpans(cues,marks,count,each);
    const span=repeatSpan(cues,Number(first.value),Number(last.value),count,each);
    return span?[span]:null;
  }
  function preview(){
    const parts=selection();
    if(!parts)return;
    const [span]=parts;
    get('bounds').hidden=marked;
    get('current-line').hidden=marked;
    picks.setAttribute('aria-pressed',String(marked));
    picks.textContent=marked?'回到選段':'逐句重聽星號標記（'+marks.length+'）';
    interval.textContent=marked?'依原順序逐句播放，每句各播 '+span.count+' 次。':
      format(span.from)+' – '+format(span.to)+'　·　每次 '+((span.to-span.from)/1000).toFixed(1)+' 秒（原速）';
    lines.replaceChildren();
    const selected=marked?marks.map(i=>cues[i]):cues.slice(Number(first.value),Number(last.value)+1);
    for(const cue of selected){
      const p=document.createElement('p');
      p.textContent=cue.text;
      lines.append(p);
    }
    lines.scrollTop=0;
    info.textContent='';
  }
  function here(){
    const i=nearestLine(cues,position());
    first.value=last.value=String(i);
    preview();
  }
  function cancel(label=''){
    clearTimeout(timer);
    if(!batch)return;
    batch=null;
    lines.querySelector('[aria-current]')?.removeAttribute('aria-current');
    control.textContent='播放選段';
    info.textContent=label;
  }
  function end(){
    if(!batch)return;
    cancel('已停止重聽');
    hold('已暫停');
  }
  function run(){
    if(!batch)return;
    if(!visible()){end();return;}
    const b=batch,part=b.parts[b.index];
    b.step++;
    b.waiting=false;
    if(marked){
      const p=lines.children[b.index];
      lines.querySelector('[aria-current]')?.removeAttribute('aria-current');
      p.setAttribute('aria-current','true');
      const target=p.getBoundingClientRect(),view=lines.getBoundingClientRect();
      if(target.top<view.top||target.bottom>view.bottom)lines.scrollTop+=target.top-view.top-10;
    }
    info.textContent=(marked?'標記 '+(b.index+1)+' / '+b.parts.length+'　·　':'')+'第 '+b.step+' / '+part.count+' 次';
    begin(part.from);
    if(batch)timer=setTimeout(check,80);
  }
  function boundary(){
    const b=batch;
    clearTimeout(timer);
    b.waiting=true;
    const part=b.parts[b.index];
    if(b.step>=part.count){
      if(b.index===b.parts.length-1){
        cancel(marked?'已完成 '+b.parts.length+' 句標記':'已播放 '+part.count+' 次');
        hold('選段播完',part.to);
        return;
      }
      b.index++;b.step=0;
    }
    if(!part.gap){run();return;}
    hold('跟讀中',part.to);
    info.textContent='留 '+part.gap/1000+' 秒跟讀，'+(b.step?'接著是第 '+(b.step+1)+' 次':'接著播放下一句');
    timer=setTimeout(()=>{if(batch===b)run();},part.gap);
  }
  function check(){
    if(!batch||batch.waiting)return;
    if(!visible()){end();return;}
    clearTimeout(timer);
    // Buffering and seeks do not count as playback. Read actual media
    // time, even on browsers whose timeupdate is several frames late.
    const state=reading();
    const remaining=state?(batch.parts[batch.index].to-state.ms)/state.speed:null;
    if(remaining!=null&&remaining<=0){boundary();return;}
    timer=setTimeout(check,Math.max(8,Math.min(300,(remaining??100)-8)));
  }
  on(panel,'toggle',()=>{
    if(!panel.open){end();return;}
    if(!opened){here();opened=true;}
  });
  on(picks,'click',()=>{
    if(!marks.length)return;
    end();marked=!marked;preview();
  });
  on(get('current-line'),'click',()=>{end();here();});
  for(const field of [first,last,times,gap])on(field,'change',()=>{
    end();
    if(first.selectedIndex>last.selectedIndex){
      if(field===last)first.value=last.value;
      else last.value=first.value;
    }
    preview();
  });
  on(control,'click',()=>{
    if(batch){end();return;}
    const parts=selection();
    if(!visible()||!parts)return;
    batch={parts,index:0,step:0,waiting:false};
    control.textContent='停止重聽';
    run();
  });
  function update(saved){
    if(marks.length===saved.length&&marks.every((m,i)=>m===saved[i]))return;
    if(marked)end();
    marks=saved.slice();
    picks.hidden=!marks.length;
    if(!marks.length)marked=false;
    if(!batch)preview();
    else picks.textContent='逐句重聽星號標記（'+marks.length+'）';
  }
  preview();
  return {update,check,cancel,end,get active(){return !!batch;}};
}
