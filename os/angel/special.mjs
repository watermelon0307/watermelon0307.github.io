// A host receives the approved brief only. All tracks are local and every
// model call needs a fresh preview. Closing the sheet cancels an active call.
import {ScorePlayer,trackNames,lengthMs} from '../air/music.mjs';

export function openSpecial({AN,box,id,current,finish}){
  const path='/api/an/rooms/'+encodeURIComponent(id)+'/fm/special';
  const esc=AN.esc;
  const alive=()=>current()&&box.isConnected&&AN.sheetEl.contains(box)&&AN.sheetOpen();
  const events=new AbortController();
  let busy=null,token='',options=null,phase='load',audition=-1,serial=0,timer;
  const fields={format:'walk',topic:'',tracks:['rain','','']};
  const btn=(op,title,attr='')=>'<button type="button" data-special="'+op+'" '+attr+'>'+esc(title)+'</button>';
  box.innerHTML='<section class="fm-editor" aria-label="原創配樂特輯" data-no-press>'+
    '<div class="fm-e-head"><strong data-step>曲目與主題</strong><span role="status" data-status></span></div>'+
    '<p data-issue role="alert"></p><div data-body></div></section>';
  const root=box.firstElementChild,q=s=>root.querySelector(s);
  const body=q('[data-body]'),hint=q('[data-status]'),error=q('[data-issue]');
  const audio=new ScorePlayer(stop,2.5);
  function stop(){
    ++serial;clearTimeout(timer);audio.release();
    audition=-1;
    for(const b of body.querySelectorAll('[data-sample][aria-pressed="true"]')){
      b.setAttribute('aria-pressed','false');b.textContent='試聽 8 秒';
    }
  }
  function issue(msg){
    error.textContent=msg;
    if(msg)box.scrollTop=0;
  }
  function suspend(){
    stop();
    if(busy){
      const sending=phase==='make';
      busy.abort();busy=null;token='';
      body.setAttribute('aria-busy','false');
      if(alive()){
        form();
        issue(sending?'已中斷，請先查看節目單。已送出的模型請求可能計入用量。':'已停止讀取，沒有送往模型。');
      }
    }
  }
  const observer=new MutationObserver(()=>{
    if(alive())return;
    observer.disconnect();events.abort();suspend();
  });
  observer.observe(AN.sheetEl,{childList:true,attributes:true,attributeFilter:['class','hidden']});
  for(const type of ['wos:covered','wos:hidden'])document.addEventListener(type,suspend,{signal:events.signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();},{signal:events.signal});
  window.addEventListener('pagehide',suspend,{signal:events.signal});

  async function listen(b){
    const i=Number(b.dataset.sample),track=fields.tracks[i],was=audition;
    stop();issue('');
    if(!track||was===i)return;
    const ticket=serial;
    audition=i;
    b.setAttribute('aria-pressed','true');b.textContent='停止試聽';
    const failed=()=>{
      if(ticket!==serial)return;
      stop();issue('無法在此裝置試聽。請檢查瀏覽器播放權限。');
    };
    timer=setTimeout(failed,4500);
    try{
      AN.W?.host?.music?.stopRadio?.();
      if(!await audio.enable()){failed();return;}
      if(ticket!==serial||!alive())return;
      clearTimeout(timer);
      audio.volume(45);
      audio.sync({track,seq:ticket,cue:new Date(0).toISOString(),lengthMs},0);
      timer=setTimeout(stop,8000);
    }catch{failed();}
  }
  function form(){
    stop();issue('');token='';phase='edit';box.scrollTop=0;
    q('[data-step]').textContent='曲目與主題';
    if(!options?.formats){
      phase='load';hint.textContent='';
      body.innerHTML='<div class="fm-e-tools">'+btn('refresh','重新讀取')+'</div>';
      return;
    }
    hint.textContent='主持 · '+options.host;
    const choices=(items,selected)=>Object.entries(items).map(([k,v])=>
      '<option value="'+esc(k)+'"'+(k===selected?' selected':'')+'>'+esc(v)+'</option>').join('');
    body.innerHTML='<p class="an-hint">選一至三首原創曲，讓角色依曲序寫串場字幕。試聽、核對都不使用模型。節目不會自動分享到群組。</p>'+
      '<label>節目形式<select data-format>'+choices(options.formats,fields.format)+'</select></label>'+
      '<label>主題（選填）<input data-topic maxlength="60" autocomplete="off" placeholder="例如，沿著退潮後的河岸"></label>'+
      fields.tracks.map((key,i)=>'<fieldset><legend>第 '+(i+1)+' 首</legend><label>曲目<select data-track="'+i+'">'+
        (i?'<option value="">不加入</option>':'')+choices(trackNames,key)+'</select></label>'+
        '<div class="fm-e-tools">'+btn('sample','試聽 8 秒','aria-pressed="false" data-sample="'+i+'" '+(!key?'disabled':''))+'</div></fieldset>').join('')+
      '<div class="fm-e-tools">'+btn('review','核對特輯內容','class="is-main"')+'</div>';
    q('[data-topic]').value=fields.topic;
  }
  function review(data){
    const p=data.preview,h=p.host,route=p.model;
    token=data.token;phase='review';box.scrollTop=0;
    hint.textContent='確認前不會送往模型';
    q('[data-step]').textContent='核對主持資料';
    const profile=[['角色簡介',h.bio],['說話習慣',h.style],['語氣',h.tone],['興趣',h.interests.join('、')]]
      .filter(([,text])=>text).map(([label,text])=>'<p>'+label+'　<bdi>'+esc(text)+'</bdi></p>').join('');
    const label=[route.mode==='official'?'官方模型':'自訂模型',route.provider,route.model].filter(Boolean).join(' · ');
    body.innerHTML='<strong>'+esc(options.formats[p.format])+' · '+esc(h.name)+'</strong>'+
      '<p class="an-hint">請查看將送給模型的資料。簡介和說話習慣可能取自角色設定，若含有私人資訊請返回。</p>'+
      '<div class="an-card" data-preview>'+profile+
      '<p>主題　<bdi>'+esc(p.topic||'由角色發揮')+'</bdi></p><ol>'+
      p.tracks.map((k,i)=>'<li>'+esc(trackNames[k])+' · 0:48<br><span class="an-hint">'+esc(p.cues[i])+'</span></li>').join('')+'</ol></div>'+
      '<p class="an-hint">不附上聊天、行程、記憶或聽歌紀錄。使用字幕與原創配樂，不會呼叫朗讀服務。</p>'+
      (route.fallback?'<p>角色指定的模型目前無法使用，這次會改用下列模型。</p>':'')+
      '<p>'+esc(label)+'</p><p class="an-hint">使用 1 次模型。今日電台已用 '+data.day.used+' / '+data.day.cap+
      ' 次。失敗或取消也可能計入用量。確認有效 10 分鐘。</p>'+
      '<div class="fm-e-tools">'+btn('edit','回去調整')+btn('make','確認生成 1 集','class="is-main"')+'</div>';
  }
  function writing(){
    body.innerHTML='<p class="an-hint">正在為這組曲目寫串場字幕。完成後可從私人節目單播放。</p>'+
      '<div class="fm-e-tools">'+btn('cancel','取消這次生成')+'</div>';
    q('[data-step]').textContent='製作特輯';
    hint.textContent='正在寫稿…';box.scrollTop=0;
  }
  async function request(op,payload){
    if(!alive()||busy)return;
    stop();issue('');
    const ctl=busy=new AbortController();
    phase=op;token='';
    if(op==='make')writing();
    else{
      hint.textContent=op==='load'?'讀取主持設定…':'正在核對…';
      for(const el of body.querySelectorAll('input,button,select'))el.disabled=true;
    }
    body.setAttribute('aria-busy','true');
    try{
      const result=await AN.api(path,payload,payload?'POST':'GET',ctl.signal);
      if(busy!==ctl||!alive())return;
      if(op==='load'){
        if(!result.formats||Object.entries(trackNames).some(([k,v])=>result.scores?.[k]!==v))throw Error('曲庫版本不一致，請重新打開餘溫。');
        options=result;
      }
      if(result.help){form();AN.help(result.help);return;}
      if(result.why){
        form();
        const info=result.notice;
        issue([info?.title,info?.text||info?.hint].filter(Boolean).join(' ')||'這次沒有做成節目。請核對模型設定與今日額度。');
      }else if(op==='load')form();
      else if(op==='preview'&&result.token&&result.preview)review(result);
      else if(op==='make'&&result.made&&result.show?.kind==='special'){
        busy=null;
        AN.closeSheet(true);finish(result.show);
      }else throw Error('請先查看節目單，再決定是否重新製作。');
    }catch(e){
      if(busy!==ctl||!alive())return;
      form();issue(AN.why(e)+(op==='make'?' 請先核對節目單與用量。':''));
    }finally{
      if(busy===ctl){busy=null;body.setAttribute('aria-busy','false');}
    }
  }
  body.addEventListener('input',e=>{
    if(phase==='edit'&&!busy&&e.target.matches('[data-topic]'))fields.topic=e.target.value;
  });
  body.addEventListener('change',e=>{
    // A topic field emits change on blur during a tap. Replacing the
    // button text at this point cancels the click on mobile WebKit.
    if(phase!=='edit'||busy||!e.target.matches('[data-track],[data-format]'))return;
    stop();issue('');
    if(e.target.matches('[data-format]'))fields.format=e.target.value;
    if(e.target.matches('[data-track]')){
      const i=+e.target.dataset.track;
      fields.tracks[i]=e.target.value;
      q('[data-sample="'+i+'"]').disabled=!fields.tracks[i];
    }
  });
  body.addEventListener('click',e=>{
    const b=e.target.closest('[data-special]');
    if(!b||b.disabled||!alive())return;
    const op=b.dataset.special;
    if(op==='cancel'&&phase==='make'){suspend();return;}
    if(busy)return;
    if(op==='refresh')request('load');
    if(op==='sample'&&phase==='edit')listen(b);
    if(op==='edit'&&phase==='review')form();
    if(op==='review'&&phase==='edit'){
      stop();
      const tracks=fields.tracks.filter(Boolean);
      if(new Set(tracks).size!==tracks.length){issue('曲目重複了，請換一首。');return;}
      request('preview',{v:1,op:'preview',format:fields.format,tracks,topic:fields.topic.trim()});
    }
    if(op==='make'&&phase==='review'&&token)request('make',{v:1,op:'make',token});
  });
  request('load');
}
