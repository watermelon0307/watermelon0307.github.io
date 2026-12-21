// Private station relay. The editor has no speaker, network provider,
// publisher or timer that can generate a line. Each tap approves one turn.
import {trackNames} from '../air/music.mjs';

export function openRelay({AN,box,id,current,visible,finish}){
  const base='/api/an/rooms/'+encodeURIComponent(id);
  const endpoint=base+'/fm/relay',partners=base+'/band/partners';
  const esc=AN.esc,events=new AbortController();
  let active=null,status=null,draft=null,groups=null,phase='load',closed=false;
  const fields={title:'',cast:[],tracks:['rain','paper','orbit','garden']};
  const live=()=>!closed&&current()&&box.isConnected&&AN.sheetEl.contains(box)&&AN.sheetOpen();
  const btn=(op,text,main=false,disabled=false)=>'<button type="button" data-relay="'+op+'"'+
    (main?' class="is-main"':'')+(disabled?' disabled':'')+'>'+esc(text)+'</button>';
  const choice=(value,label,on,off=false)=>'<option value="'+esc(value)+'"'+
    (on?' selected':'')+(off?' disabled':'')+'>'+esc(label)+'</option>';
  const text=s=>'<bdi>'+esc(s)+'</bdi>';
  const note=s=>'<p class="an-hint">'+esc(s)+'</p>';
  const tools=s=>'<div class="fm-e-tools">'+s+'</div>';
  box.innerHTML='<section class="fm-editor fm-relay" aria-label="角色接力特輯" data-no-press>'+
    '<div class="fm-e-head"><strong data-step>選擇主持人</strong><span role="status" data-status></span></div>'+
    '<p data-issue role="alert"></p><div data-body></div></section>';
  const root=box.firstElementChild,q=s=>root.querySelector(s);
  const body=q('[data-body]'),hint=q('[data-status]'),issue=q('[data-issue]');
  const error=msg=>{issue.textContent=msg;if(msg)box.scrollTop=0;};
  const person=id=>status?.members.find(a=>a.id===id);
  const action=(token,op)=>({v:1,token,op,confirm:true});
  const count=d=>'今日電台已用 '+d.used+' / '+d.cap+' 次';
  const memberLabel=m=>m.name+(m.why?' · '+m.why:'');
  const lead=()=>person(status.host);
  function reset(heading,caption,html){
    error('');q('[data-step]').textContent=heading;
    hint.textContent=caption;
    body.innerHTML=html;
    box.scrollTop=0;
  }
  function forget(){
    const token=draft?.token;
    draft=null;
    if(token&&current())AN.api(endpoint,action(token,'discard')).catch(()=>{});
  }
  function stop(){
    if(active){active.abort();active=null;}
    body.removeAttribute('aria-busy');
  }
  function suspend(){
    if(closed)return;
    const pending=phase==='line'||phase==='save'||!!draft;
    stop();forget();phase='load';groups=null;status=null;
    reset('接力已暫停','',note(pending?'請先回到節目單確認結果。未完成的稿件已關閉，已送出的請求可能計費。':
      '重新核對電台與主持人後即可繼續。')+tools(btn('reload','重新讀取')));
  }
  function close(){
    if(closed)return;
    stop();forget();closed=true;events.abort();observer.disconnect();
  }
  const observer=new MutationObserver(()=>{
    if(live())return;
    // A stacked sheet temporarily parks this panel in a fragment. Clear
    // the review and pending request, but keep its reload button usable.
    if(current()&&AN.sheetOpen()&&box.getRootNode()?.nodeType===11){suspend();return;}
    close();
  });
  observer.observe(AN.sheetEl,{childList:true,attributes:true,attributeFilter:['class','hidden']});
  for(const type of ['wos:covered','wos:hidden'])document.addEventListener(type,suspend,{signal:events.signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();},{signal:events.signal});
  window.addEventListener('pagehide',suspend,{signal:events.signal});

  function form(){
    forget();phase='edit';
    if(!status){
      reset('接力特輯','',tools(btn('reload','重新讀取')));
      return;
    }
    const day=status.day;
    if(status.why||!lead()||lead().why){
      const why=status.notice?.text||lead()?.why||'請確認這個電台的主持人有權限接力。';
      reset(status.notice?.title||'主持人目前無法接力',count(day),note(why)+tools(btn('reload','重新核對')));
      return;
    }
    fields.cast[0]=status.host;
    const ready=status.members.filter(a=>a.id!==status.host&&!a.why);
    if(!ready.length||day.cap-day.used<2){
      reset('接力需要兩位主持人',count(day),note(!ready.length?
        '還沒有其他可以接棒的角色。請確認角色作息和 ANGEL.NET 的活動設定。':
        '每位主持人生成一段，至少需要兩次電台額度。')+tools(btn('reload','重新核對')));
      return;
    }
    const group=!groups?tools(btn('groups','從常用搭檔選人')):
      groups.rows.length?'<label>常用搭檔<select data-team>'+choice('','選一組',true)+groups.rows.map((r,i)=>
        choice(String(i+1),r.ok?r.names.join('、'):'第 '+(i+1)+' 組 · 目前無法選用',false,!r.ok)).join('')+
        '</select></label>'+tools(btn('apply','帶入人選'))+note('本站主持人固定開場，其他人依原本順序接棒。'):
        note('還沒有常用搭檔。在「和角色一起聽」可以先存一組。');
    reset('安排接力順序',count(day),
      note('你選主題和配樂，2 到 4 位自己的角色輪流寫字幕。每一棒都會等你確認，聽到的音樂是站內原創曲。')+
      '<label>節目主題，也是集名<input data-relay-title maxlength="36" autocomplete="off" placeholder="例如，沿著河岸收集聲音"></label>'+
      group+Array.from({length:4},(_,i)=>{
        const who=fields.cast[i]||'',track=fields.tracks[i];
        const select=i?'<label>接棒角色<select data-host="'+i+'">'+choice('',i===1?'請選一位':'不加入',!who)+
          status.members.filter(m=>!m.lead).map(a=>choice(a.id,memberLabel(a),a.id===who,!!a.why)).join('')+'</select></label>':
          '<p>主持人　'+text(lead().name)+'</p>';
        return '<fieldset><legend>第 '+(i+1)+' 棒'+(i===0?' · 開場':i>1?' · 選填':'')+'</legend>'+select+
          '<label>配樂<select data-score="'+i+'">'+Object.keys(status.scores).map(k=>choice(k,trackNames[k]+' · 0:48',k===track)).join('')+
          '</select></label><small data-mood="'+i+'">'+esc(status.cues[track])+'</small></fieldset>';
      }).join('')+
      note('每位使用一次自己的模型，失敗或中途停止也可能計費。先核對，不會自動送出。')+
      tools(btn('preview','核對人選與第一棒',true)+btn('reload','更新名單')));
    q('[data-relay-title]').value=fields.title;
  }

  function review(data){
    if(!data?.order||!data.token)throw Error(data?.notice?.text||'請重新讀取電台。');
    draft=data;phase='review';
    const next=data.next,total=data.order.length,i=data.lines.length;
    const correction=i?btn('rewrite','修改第 '+i+' 棒字幕'):'';
    const order='<ol data-order>'+data.order.map(({name,score},index)=>
      '<li><span>第 '+(index+1)+' 棒 · '+esc(trackNames[score])+(data.edits?.includes(index)?' · 已修稿':'')+'</span><b>'+text(name)+'</b>'+
      '<p>'+(index<i?text(data.lines[index]):next&&index===i?'這次核對':'等候接棒')+'</p></li>').join('')+'</ol>';
    const title='<strong>'+text(data.title)+'</strong>';
    const caption=count(data.day);
    if(!next){
      reset('核對整集 · '+total+' 段',caption,title+order+
        note('確認後才加入本台的個人節目單。使用 AI 字幕與站內配樂，不會自動朗讀、播放、發文或寫入角色記憶。')+
        tools(btn('save','確認儲存這一集',true)+correction+btn('edit','放棄稿件')));
      return;
    }
    const {name,model,score}=data.order[i],p=next.profile;
    const info=[['簡介',p.bio],['說話習慣',p.style],['語氣',p.tone],['興趣',p.interests?.join('、')]]
      .filter(([,s])=>s).map(([what,s])=>'<p>'+what+'　'+text(s)+'</p>').join('');
    const label=[model.mode==='official'?'官方模型':'自訂模型',model.provider,model.model].filter(Boolean).join(' · ');
    reset('核對第 '+(i+1)+' / '+total+' 棒',caption,title+
      '<div class="an-card" data-review><strong>'+text(name)+' · '+esc(trackNames[score])+'</strong>'+
      '<p>'+esc(status.cues[score])+'</p>'+info+
      (i?'<p>也會送出上一句　'+text(data.lines[i-1])+'</p>':'')+'</div>'+
      note('請確認這位角色的簡介和語氣可以交給所列模型。一次只送一棒，不附上其他角色設定、聊天、日程或私人歌單。')+
      '<details data-request><summary>查看這一棒的提示與資料</summary><p>'+text(next.system)+'</p><p>'+text(next.message)+'</p></details>'+
      (model.fallback?note('指定模型暫時無法使用，這一棒會改用以下模型。'):'')+
      '<p>'+text(label)+'</p>'+
      note('按一次使用 1 次，每集最多額外重試兩次。失敗或取消也可能計費。整輪核對有效 15 分鐘。關閉頁面不保留未儲存的稿件。')+
      tools(btn('line',data.reason?'再試這一棒 · 1 次':'確認生成這一棒 · 1 次',true)+correction+btn('edit',i?'放棄稿件':'回去調整'))+
      '<h3>接力順序</h3>'+order);
    if(data.reason)error(data.reason+' 上一個請求可能已計費。');
  }
  function rewrite(text){
    const i=draft.lines.length-1;
    if(i<0)return;
    phase='rewrite';
    reset('修改第 '+(i+1)+' 棒字幕',count(draft.day),
      '<label>'+esc(draft.order[i].name)+' · '+esc(trackNames[draft.order[i].score])+
      '<textarea rows="4" data-correction maxlength="180" autocomplete="off"></textarea></label>'+
      note('保留一行 6 到 90 字，不要寫入聯絡方式、私事或連結。修改不會呼叫模型。')+
      note(draft.next?'再次核對後，下一位只會收到修過的這一句。已經交給下一位的稿件不能回頭修改。':
        '這是最後一棒。整集會標記「已修稿」，核對後再儲存。')+
      tools(btn('revise','套用修改，回到核對',true)+btn('keep','維持原句')));
    q('[data-correction]').value=text??draft.lines[i];
  }
  function edit(){
    if(!draft?.lines.length){form();return;}
    phase='discard';
    reset('放棄未儲存的稿件？','',note('這一輪已寫好的字幕會消失。已送出的模型請求仍可能計費。')+
      tools(btn('keep','繼續核對',true)+btn('discard','確定放棄')));
  }
  function loadSelection(data){
    const leadId=status.host;
    const cast=[leadId,...data.cast.filter(k=>k!==leadId)];
    if(cast.length>4)throw Error('這組加上本站主持人超過 4 位，請手動選擇。');
    const selected=data.rows.find(row=>row.key===groups.rows[Number(q('[data-team]')?.value)-1]?.key);
    if(!selected?.ok||selected.names.length!==data.cast.length||
      !data.cast.every((k,i)=>person(k)?.name===selected.names[i])||cast.some(k=>!person(k)||person(k).why))
      throw Error('有人現在無法接力。請更新名單再選。');
    fields.cast=cast;form();hint.textContent='已帶入 '+cast.length+' 人，請核對順序和配樂。';
  }

  async function request(op,data){
    if(active||!live()||!visible())return;
    error('');
    const ctl=active=new AbortController();
    phase=op;
    if(op==='line'){
      const lead=draft.order[draft.lines.length];
      reset('正在寫第 '+(draft.lines.length+1)+' 棒',lead.name,
        note('只有這次核對的資料會交給模型。不會自動接下一棒。')+tools(btn('stop','停止這次生成')));
    }else{
      hint.textContent=op==='load'?'正在讀取主持人…':op==='save'?'正在儲存…':'正在核對…';
      for(const el of body.querySelectorAll('input,button,select'))el.disabled=true;
    }
    body.setAttribute('aria-busy','true');
    try{
      const res=await AN.api(op==='groups'||op==='apply'?partners:endpoint,data,undefined,ctl.signal);
      if(!live()||active!==ctl)return;
      if(!visible()){suspend();return;}
      if(res.help){form();AN.help(res.help);return;}
      if(op==='load'){
        if(res?.v!==1||!res.cues||!Array.isArray(res.members)||
          Object.entries(trackNames).some(([k,v])=>res.scores?.[k]!==v))throw Error('曲庫版本不一致。請先更新餘溫。');
        status=res;
        groups=null;
        fields.cast=fields.cast.map(who=>person(who)&&!person(who).why?who:'');
        form();
      }else if(op==='groups'){
        groups=res;form();
        q('[data-team]')?.focus();
      }else if(op==='apply')loadSelection(res);
      else if(op==='save'){
        if(!res?.made||res.show?.kind!=='special')throw Error('請先查看節目單。');
        draft=null;
        close();
        AN.closeSheet(true);finish(res.show);
      }else{
        if(res.why)throw Error(res.notice?.text||'這次沒有完成，請核對電台及角色狀態。');
        review(res);
      }
    }catch(e){
      if(active!==ctl||!live())return;
      if(!visible()){suspend();return;}
      if(op==='revise'&&draft&&e.status===400){
        rewrite(data.text);error(AN.why(e));
      }else if(op==='save'&&draft&&(!e.status||e.status>=500)){
        review(draft);
        error('沒有收到儲存結果。可用同一份核對再按儲存，不會重複加入。');
      }else{
        if(op==='groups'||op==='apply')groups=null;
        if(op==='load'||op==='line'||op==='save'||op==='revise')status=null;
        form();error(AN.why(e)+(op==='line'?' 已送出的模型請求可能計費。':''));
      }
    }finally{
      if(active===ctl){active=null;body.removeAttribute('aria-busy');}
    }
  }
  function preview(){
    const title=fields.title.trim(),cast=[],tracks=[];
    for(let i=0;i<4;i++){
      const who=fields.cast[i];
      if(!who)continue;
      if(!person(who)||person(who).why){error('請更新名單再選擇。');return;}
      cast.push(who);tracks.push(fields.tracks[i]);
    }
    if(!title){error('請先填寫節目主題。');q('[data-relay-title]').focus();return;}
    if(cast.length<2||cast[0]!==status.host||new Set(cast).size!==cast.length){
      error('請選 2 到 4 位不同的角色，由本站主持人開場。');return;
    }
    if(cast.some((who,i)=>fields.cast[i]!==who)){
      error('請從第 2 棒開始依序選人，中間不要留空。');return;
    }
    if(new Set(tracks).size!==tracks.length){error('請為每位主持人選不同的配樂。');return;}
    request('preview',{v:1,op:'preview',cast,tracks,title,stationAt:status.stationAt});
  }
  body.addEventListener('input',e=>{
    if(e.target.hasAttribute('data-relay-title'))fields.title=e.target.value;
  },{signal:events.signal});
  body.addEventListener('change',e=>{
    const el=e.target;
    if(el.hasAttribute('data-host'))fields.cast[+el.dataset.host]=el.value;
    if(el.hasAttribute('data-score')){
      const i=+el.dataset.score;fields.tracks[i]=el.value;
      q('[data-mood="'+i+'"]').textContent=status.cues[el.value];
    }
  },{signal:events.signal});
  body.addEventListener('click',e=>{
    const b=e.target.closest('button[data-relay]');
    if(!b||b.disabled||!live()||!visible())return;
    const op=b.dataset.relay;
    if(op==='stop'&&active&&phase==='line'){suspend();return;}
    if(active)return;
    if(op==='reload'){request('load');return;}
    if(phase==='edit'){
      if(op==='groups')request('groups');
      if(op==='apply'){
        const row=groups?.rows[Number(q('[data-team]')?.value)-1];
        if(!row?.ok){error('請先選擇一組目前可用的搭檔。');return;}
        request('apply',{v:1,op:'use',rev:groups.rev,key:row.key});
      }
      if(op==='preview')preview();
    }
    if(phase==='review'&&draft){
      if(op==='line'&&draft.next||op==='save'&&!draft.next)request(op,action(draft.token,op));
      else if(op==='edit')edit();
      else if(op==='rewrite')rewrite();
    }
    if(phase==='rewrite'&&draft){
      if(op==='keep')review(draft);
      if(op==='revise'){
        const text=q('[data-correction]').value.trim();
        if(Array.from(text).length<6||Array.from(text).length>90||/[\r\n\t]/u.test(text)){
          error('請輸入 6 到 90 字的單行字幕。');return;
        }
        request('revise',{...action(draft.token,'revise'),text});
      }
    }
    if(phase==='discard'&&draft){
      if(op==='keep')review(draft);
      else if(op==='discard')form();
    }
  },{signal:events.signal});
  if(visible())request('load');else suspend();
}
