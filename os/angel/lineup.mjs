// A listener explicitly starts one finite run. Items are re-read through
// the profile's local router; no network catalogue or speech fallback.
const clock=ms=>{
  const s=Math.ceil(ms/1000);
  return Math.floor(s/60)+':'+String(s%60).padStart(2,'0');
};
export function mountLineup({AN,c,current,visible,unlock,release,play,clear}){
  const box=c.box,esc=AN.esc;
  const panel=box.querySelector('[data-lineup-panel]');
  const strip=box.querySelector('[data-lineup-strip]');
  const path='/api/an/rooms/'+encodeURIComponent(c.id)+'/fm/lineup';
  let plan=null,run=null,busy=false,serial=0,closed=false;
  const alive=()=>!closed&&current()&&box.contains(panel);
  const canPlay=()=>alive()&&visible()&&(!c.sleep?.at||Date.now()<c.sleep.at);
  const btn=(op,label,attr='')=>'<button type="button" data-lineup="'+op+'" '+attr+'>'+esc(label)+'</button>';
  function display(html){
    panel.innerHTML=html;
    panel.setAttribute('aria-busy',String(busy));
    panel.hidden=!html;
  }
  function banner(text,controls=''){
    strip.innerHTML=text?'<p role="status" data-run-status>'+esc(text)+'</p>'+
      (controls?'<div class="fm-actions">'+controls+'</div>':''):'';
    strip.hidden=!text;
  }
  function hide(){
    plan=null;
    display('');
  }
  function stop(message=''){
    ++serial;
    const was=!!run;
    run=null;busy=false;hide();
    if(was)release();
    banner(message);
    c.listen?.tools();
  }
  function info(){
    const {index,list}=run;
    const next=list.items[index+1];
    const text='原創連播 '+(index+1)+' / '+list.items.length+(next?' · 下一集「'+next.title+'」':' · 最後一集');
    banner(text,(index>0?btn('previous','上一集'):'')+(next?btn('next','下一集'):'')+btn('stop','停止連播'));
  }
  function draw(){
    const {items,total,skipped,offset,limit}=plan;
    const duration=items.reduce((sum,item)=>sum+item.ms,0);
    const summary=items.length?'第 '+(offset+1)+'–'+(offset+items.length)+' 集，共 '+total+' 集可播。這一輪約 '+clock(duration)+'。':'還沒有可連播的自編節目或原創配樂特輯。';
    const rows=items.map(item=>'<li><b>'+esc(item.title)+'</b><small>'+
      (item.kind==='special'?'AI 特輯':'我自編')+' · '+item.songs+' 首 · '+clock(item.ms)+'</small></li>').join('');
    display('<h4>原創連播</h4><p>'+esc(summary)+'</p>'+
      '<p>只播本機的字幕與原創曲，不使用模型、朗讀或外部搜歌。這一輪結束就停，稍後播放的清單會保留。</p>'+
      (skipped?'<p>略過 '+skipped+' 集。其餘類型請手動播放。</p>':'')+
      (rows?'<ol start="'+(offset+1)+'">'+rows+'</ol>':'')+
      '<div class="fm-actions">'+(offset?btn('before','上一組'):'')+
      (offset+items.length<total?btn('after','下一組'):'')+btn('cancel','收起預覽')+
      (items.length?btn('start','開始連播 '+items.length+' 集','class="fm-lineup-start"'):'')+'</div>');
  }
  async function preview(offset=0){
    if(!alive()||busy)return;
    if(run){strip.scrollIntoView({block:'nearest'});return;}
    const key=++serial;
    plan=null;busy=true;banner('');
    display('<p role="status">正在核對稍後播放…</p>'+btn('cancel','取消'));
    try{
      const next=await AN.api(path,{v:1,op:'preview',offset});
      if(!alive()||serial!==key)return;
      if(next.v!==1||!Array.isArray(next.items)||next.items.length>12||next.offset!==offset)throw Error('請重新打開電台。');
      plan=next;busy=false;draw();
      if(panel.getClientRects().length)panel.scrollIntoView({block:'nearest'});
    }catch(e){
      if(alive()&&serial===key){
        busy=false;
        display('<p role="alert">'+esc(AN.why(e))+'</p>'+btn('retry','重新預覽')+btn('cancel','收起預覽'));
      }
    }
  }
  async function open(index,manual){
    if(!run||busy||!canPlay())return;
    const list=run.list,expected=list.items[index];
    if(!expected)return;
    const key=++serial;
    busy=true;hide();
    banner('正在讀取第 '+(index+1)+' 集…',btn('stop','停止連播'));
    try{
      // Unlock the same AudioContext during a gesture, even when the first
      // item is text only and a later episode contains music.
      if(manual)unlock(list.items.slice(index).some(item=>item.songs));
      const turn=c.tok;
      const value=await AN.api(path,{v:1,op:'episode',token:list.token,index});
      if(serial!==key||!alive())return;
      if(!canPlay()||c.tok!==turn){stop();return;}
      const sh=value.show;
      if(value.v!==1||value.index!==index||!sh||sh.id!==expected.id||sh.at!==expected.at||
          sh.room!==c.id||sh.deleted||sh.title!==expected.title||sh.segs.length!==expected.parts||
          !(expected.kind==='studio'&&sh.gen==='user'||expected.kind==='special'&&sh.gen==='ai'&&sh.kind==='special')||
          sh.segs.some(p=>typeof p.text!=='string'||p.song&&p.song.from!=='original'))
        throw Error('這一集有更新，請重新預覽。');
      run.index=index;busy=false;info();
      play(sh,manual);
    }catch(e){
      if(serial===key&&alive()){
        stop('連播已停止。'+AN.why(e));
        AN.toast('請在稍後播放重新預覽。');
        c.listen?.refresh();
      }
    }
  }
  function finished(sh){
    if(!run||busy||run.list.items[run.index]?.id!==sh.id)return false;
    if(!canPlay()){stop();return true;}
    if(run.index+1===run.list.items.length){
      stop('已播完這一輪，清單已保留。');
      return true;
    }
    open(run.index+1,false);
    return true;
  }
  function click(e){
    const button=e.target.closest('[data-lineup]');
    if(!button||!alive())return;
    const op=button.dataset.lineup;
    if(op==='cancel'&&!run){++serial;busy=false;hide();return;}
    if(op==='stop'&&run){stop();clear();return;}
    if(busy)return;
    if(op==='retry')return preview();
    if(plan&&op==='before')return preview(plan.offset-plan.limit);
    if(plan&&op==='after')return preview(plan.offset+plan.limit);
    if(plan&&op==='start'&&plan.items.length&&canPlay()){
      run={index:-1,list:plan};
      return open(0,true);
    }
    if(run&&op==='next')return open(run.index+1,true);
    if(run&&op==='previous')return open(run.index-1,true);
  }
  panel.addEventListener('click',click);
  strip.addEventListener('click',click);
  return {preview,stop,finished,running:()=>!!run,
    needsAudio:()=>!!run&&run.list.items.slice(run.index+1).some(item=>item.songs),
    dispose(){
      stop();closed=true;
      panel.removeEventListener('click',click);
      strip.removeEventListener('click',click);
    }};
}
