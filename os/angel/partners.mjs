// Per-profile shortcuts. Applying one only changes the checkboxes in the
// station picker. No playback, review, AI generation or recording here.
export function openPartners({AN,box,path,selection,visible,back}){
  const esc=AN.esc;
  let listing=null,room=null,request=null,confirm=0,closed=false,parked=false;
  const root=document.createElement('section');
  root.className='an-partners';
  root.dataset.noPress='';
  root.innerHTML=`<div class="an-sec"><h2>常用搭檔</h2><small data-count></small></div>
    <p class="an-hint">只記住角色和順序。選用後可再調整，短評、額度與紀錄要每場另選。名單會跟著目前身分的備份。</p>
    <div data-current></div>
    <p role="status" data-notice></p>
    <p class="an-sp-err" role="alert" data-failure hidden></p>
    <div data-list></div>
    <div class="an-btns">
      <button type="button" data-team="refresh" class="an-btn ghost an-lv-b">重新整理</button>
      <button type="button" data-team="back" class="an-btn an-lv-b">回到選人</button>
    </div>`;
  box.replaceChildren(root);
  box.scrollTop=0;
  const $=key=>root.querySelector(key),notice=$('[data-notice]'),error=$('[data-failure]');
  const board=$('[data-list]'),draft=$('[data-current]'),refresh=$('[data-team=refresh]');
  const alive=()=>!closed&&!parked&&root.isConnected&&visible();
  const controls=new AbortController();
  const button=(action,label,disabled=false)=>'<button type="button" data-team="'+action+'" class="an-btn an-lv-b'+
    (action==='save'||action==='use'?'':' ghost')+'"'+(disabled?' disabled':'')+'>'+label+'</button>';
  function message(text='',problem=''){
    notice.textContent=text;error.hidden=!problem;error.textContent=problem;
    if(problem)box.scrollTop=0;
  }
  function eligible(source=room){
    const selected=selection.map(who=>source.mine.find(a=>a.id===who&&a.ok&&!a.bandMuted));
    return selected.every(Boolean)?selected:[];
  }
  function draw(){
    if(!listing||!room)return;
    $('[data-count]').textContent=listing.rows.length+' / '+listing.limit+' 組';
    const selected=eligible(),enough=selected.length>=room.max.min&&selected.length<=room.max.cast;
    draft.innerHTML='<div class="an-card"><strong>目前選擇</strong><p>'+
      (enough?esc(selected.map(a=>a.name).join('、')):'請先回到選人，勾選 2 到 4 位可參加的角色。')+
      '</p><div class="an-btns">'+button('save','記住這組',!enough||!!confirm)+'</div></div>';
    board.innerHTML=listing.rows.length?listing.rows.map((row,i)=>{
      const title='第 '+(i+1)+' 組';
      const label=row.ok?row.names.join('、'):'這組目前無法使用';
      return '<section class="an-card" data-key="'+(i+1)+'" aria-label="'+title+'">'+
        '<strong>'+title+'</strong><p>'+esc(label)+'</p>'+
        (confirm===row.key?'<p>移除這組搭檔？角色和以往的合聽紀錄都會保留。</p><div class="an-btns">'+
          button('cancel','保留')+button('confirm','確定移除'):
          '<div class="an-btns">'+button('use','選用這組',!row.ok||!!confirm)+button('remove','移除',!!confirm))+
        '</div></section>';
    }).join(''):'<p class="an-hint">還沒有常用搭檔。選好角色後，按「記住這組」。</p>';
  }
  function clear(){
    listing=null;room=null;confirm=0;
    board.replaceChildren();draft.replaceChildren();$('[data-count]').textContent='';
  }
  function destroy(){
    closed=true;
    controls.abort();request?.abort();request=null;
  }
  function suspend(){
    if(closed||parked)return;
    parked=true;
    request?.abort();request=null;
    clear();message('重新開啟後會核對名單。');
  }
  function finish(cast){
    if(!alive())return;
    destroy();
    back(cast,room);
  }
  async function run(op='list',key){
    if(request||!alive()||(!listing&&op!=='list'))return;
    const ctl=request=new AbortController();
    const body=op==='list'?undefined:{op,v:1,rev:listing.rev,...(op==='save'?{cast:selection}:{key}),
      ...(op==='remove'?{confirm:true}:{})};
    confirm=0;
    root.setAttribute('aria-busy','true');
    refresh.disabled=true;
    root.querySelectorAll('button:not([data-team=back])').forEach(b=>{b.disabled=true;});
    message(op==='list'?'正在讀取常用搭檔…':op==='use'?'正在核對角色…':op==='save'?'正在儲存…':'正在移除…');
    try{
      const station=await AN.api(path,undefined,undefined,ctl.signal);
      if(!alive()||request!==ctl)return;
      if(!station.station.open||station.session.on)throw Error('電台狀態已改變。請關閉後重新進入。');
      if(op==='save'){
        const before=eligible(),now=eligible(station);
        if(!now.length||before.length!==now.length||before.some((a,i)=>a.name!==now[i].name))
          throw Error('人選有變動，尚未儲存。');
      }
      const value=await AN.api(path+'/partners',body,undefined,ctl.signal);
      if(!alive()||request!==ctl)return;
      if(value?.v!==1||!Array.isArray(value.rows))throw Error('請更新餘溫後重新開啟。');
      room=station;listing=value;
      if(op==='use'){
        const selected=value.rows.find(r=>r.key===key&&r.ok);
        if(!selected||!Array.isArray(value.cast)||selected.names.length!==value.cast.length||
          !value.cast.every((who,i)=>room.mine.some(a=>a.id===who&&a.ok&&!a.bandMuted&&a.name===selected.names[i])))
          throw Error('名單有變動。請重新整理後再選。');
        finish(value.cast);
        return;
      }
      draw();
      message(op==='save'?value.duplicate?'這組已經在名單裡了。':'已記住這組搭檔。':op==='remove'?'已移除這組搭檔。':'');
      if(op!=='list')box.scrollTop=0;
    }catch(e){
      if(!alive()||request!==ctl)return;
      clear();
      message('',AN.why(e)+' 請重新整理。');
    }finally{
      if(request===ctl)request=null;
      if(alive()&&!request){refresh.disabled=false;root.removeAttribute('aria-busy');}
    }
  }
  root.addEventListener('click',e=>{
    const b=e.target.closest('button[data-team]');
    if(!b||b.disabled||!alive())return;
    const action=b.dataset.team;
    if(action==='back'){finish(null);return;}
    if(request)return;
    const row=Number(b.closest('[data-key]')?.dataset.key);
    const key=listing?.rows[row-1]?.key;
    if(action==='refresh'){run();return;}
    if(action==='save'||action==='use'){run(action,key);return;}
    if(action==='confirm'&&key===confirm){run('remove',key);return;}
    if(action==='remove'||action==='cancel'){
      confirm=action==='remove'?key:0;
      message();draw();
      const target=$('[data-key="'+row+'"] [data-team="'+(confirm?'cancel':'remove')+'"]');
      target?.focus({preventScroll:true});
      target?.closest('[data-key]').scrollIntoView({block:'nearest'});
    }
  },{signal:controls.signal});
  run();
  return {destroy,suspend,resume(){if(!closed&&parked&&visible()){parked=false;run();}}};
}
