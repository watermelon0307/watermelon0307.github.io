// The studio uses the active profile's local FM drafts. Copies to the
// virtual file system require an explicit review and confirmation.
import {ScorePlayer,trackNames,lengthMs} from '../air/music.mjs';

import {packet,serialize,filename,validPacket,programme,subtitles,listPrograms,readProgram,prepareCopy,saveCopy} from '../air/program-file.mjs';
const blank=()=>({text:'',score:''});
const first=()=>({title:'',parts:[blank()]});
const clone=value=>JSON.parse(JSON.stringify(value));
const same=(a,b)=>JSON.stringify(a)===JSON.stringify(b);
const size=s=>Array.from(s).length;
const time=ms=>Math.floor(ms/60000)+':'+String(Math.floor(ms/1000)%60).padStart(2,'0');

export async function openStudio({AN,box,id,current,timeFor,finish,copyId}) {
  const esc=AN.esc;
  const base='/api/an/rooms/'+encodeURIComponent(id)+'/fm/';
  const request=data=>AN.api(base+'studio',data);
  const visible=()=>current()&&box.isConnected&&AN.sheetOpen()&&AN.sheetEl.contains(box);
  const initial=await request();
  if(!visible())return;
  if(!same(initial.scores,trackNames))throw Error('電台曲目有更新。請先重新開啟餘溫。');
  box.innerHTML='<section class="fm-editor" data-no-press aria-label="自編節目">'+
    '<div class="fm-e-head"><strong data-desk-title></strong><span data-status role="status"></span></div>'+
    '<p class="an-hint" data-explain></p><p data-issue role="alert"></p>'+
    '<div data-resolution></div><div data-air-start hidden><p class="an-hint">副本已儲存。前往群組電台只會打開節目單，開播後仍需逐段確認。</p>'+
    '<div class="fm-e-tools"><button type="button" data-edit="open-air">前往群組電台 ↗</button></div></div><div data-body></div>'+
    '<input type="file" accept=".json,application/json" hidden data-source aria-label="匯入稿件"></section>';
  const root=box.firstElementChild;
  const $=q=>root.querySelector(q);
  const btn=(key,label,attr='')=>'<button type="button" data-edit="'+key+'" '+attr+'>'+esc(label)+'</button>';
  const body=$('[data-body]'),status=$('[data-status]'),issue=$('[data-issue]');
  const source=$('[data-source]'),resolution=$('[data-resolution]');
  const airStart=$('[data-air-start]');
  const {limits}=initial;
  let state=initial,doc=clone(initial.draft||first()),saved=clone(doc);
  let screen='edit',incoming=null,erase=-1,conflict=false,processing=false;
  let closed=false,writing=null,saveTimer,prepared=null;
  let reference=null,copy=null,files=null;
  const duration=part=>part.score?lengthMs:timeFor(part.text.trim());
  const length=()=>doc.parts.reduce((total,p)=>total+duration(p),0);
  const api=(op,extra={})=>request({op,v:1,rev:state.rev,stationAt:state.stationAt,...extra});
  const trial=new ScorePlayer(step,2.5);
  let testing=-1,sequence=0,timer=0,probe=0,playAll=false;

  function note(text){status.textContent=text;}
  function problem(text){issue.textContent=text;}
  function markPlay(){
    for(const b of body.querySelectorAll('[data-edit=test]')){
      const active=Number(b.dataset.part)===testing;
      b.setAttribute('aria-pressed',String(active));
      b.textContent=active?'停止試播':'試播這段';
    }
    const all=$('[data-edit=all]');
    if(all)all.textContent=testing>=0?'停止試播':'從頭試播';
    const label=$('[data-test-status]');
    if(label)label.textContent=testing<0?'':'試播第 '+(testing+1)+' 段 · '+(trackNames[doc.parts[testing].score]||'字幕');
  }
  function stop(){
    sequence++;
    clearTimeout(timer);clearTimeout(probe);
    trial.release();
    testing=-1;markPlay();
  }
  function step(){
    if(testing<0)return;
    if(!visible()||document.hidden||!playAll||testing+1>=doc.parts.length){stop();return;}
    playPart(testing+1,true);
  }
  async function playPart(i,all){
    if(!visible()||document.hidden||i<0||i>=doc.parts.length)return;
    const p=doc.parts[i];
    if(!p.score&&!p.text.trim()){problem('先寫字幕或選曲，再試播。');return;}
    const token=++sequence;
    clearTimeout(timer);clearTimeout(probe);
    trial.stop();
    testing=i;playAll=all;
    markPlay();problem('');
    const fail=()=>{
      if(token!==sequence)return;
      stop();problem('目前無法播放原創曲。請重試或換支援 Web Audio 的瀏覽器。');
    };
    // Request audio on the initiating tap, including when the opening
    // chapter is text and the first score starts later in the programme.
    if(p.score||all&&doc.parts.slice(i+1).some(x=>x.score)){
      probe=setTimeout(fail,4500);
      try{
        AN.W?.host?.music?.stopRadio?.();
        if(!await trial.enable()||token!==sequence)return;
        clearTimeout(probe);
        if(document.hidden||!visible()){stop();return;}
        trial.volume(48);
        if(p.score){
          trial.sync({track:p.score,seq:token,cue:new Date(0).toISOString(),lengthMs},0);
          return;
        }
      }catch{fail();return;}
    }
    timer=setTimeout(step,duration(p));
  }
  function counter(){
    const total=$('[data-length]');
    if(total)total.textContent=doc.parts.length+' 段 · 約 '+time(length());
    const t=$('[data-title-count]');
    if(t)t.textContent=size(doc.title)+' / '+limits.title;
    body.querySelectorAll('[data-text-count]').forEach(el=>{
      el.textContent=size(doc.parts[+el.dataset.textCount].text)+' / '+limits.text;
    });
  }
  function guard(){
    if(size(doc.title)>limits.title)return '標題最多 '+limits.title+' 字，請縮短後再存。';
    const i=doc.parts.findIndex(p=>size(p.text)>limits.text);
    if(i>=0)return '第 '+(i+1)+' 段超過 '+limits.text+' 字，請分成兩段。';
    return '';
  }
  function blocked(e){
    if(e?.status===409||e?.status===404||e?.status===403){
      conflict=true;
      resolution.innerHTML='<p>這一份還在畫面上，請先匯出保存。讀取最新稿會取代畫面上的內容。</p>'+
        '<div class="fm-e-tools">'+btn('export','匯出這份')+btn('reload','讀取最新稿')+'</div>';
    }
    problem(AN.why(e));
    note('尚未更新');
  }
  function flush(){
    clearTimeout(saveTimer);
    if(writing)return writing;
    if(!state.open||conflict||!current())return Promise.resolve(false);
    if(same(saved,doc)){note(state.draft?'草稿已儲存':'尚未輸入');return Promise.resolve(true);}
    const err=guard();
    if(err){note('未儲存');problem(err);return Promise.resolve(false);}
    writing=(async()=>{
      try{
        while(current()&&!conflict&&!same(saved,doc)){
          const copy=clone(doc);
          note('儲存草稿中…');
          const value=await api('save',{draft:copy});
          if(!current())return false;
          state=value;saved=clone(value.draft);
          if(!same(copy,saved))throw Error('草稿內容有變動，請重開電台確認。');
        }
        note('草稿已儲存');
        return same(saved,doc);
      }catch(e){blocked(e);return false;}
    })().finally(()=>{writing=null;});
    return writing;
  }
  function modified(){
    airStart.hidden=true;
    prepared=null;
    stop();counter();clearTimeout(saveTimer);
    if(conflict||!state.open)return;
    problem(guard());note('待儲存');
    saveTimer=setTimeout(flush,480);
  }
  function disable(on){
    processing=on;
    root.setAttribute('aria-busy',String(on));
    for(const b of root.querySelectorAll('button,textarea,input,select')){
      if(on&&!b.disabled){b.dataset.hold='1';b.disabled=true;}
      else if(!on&&b.dataset.hold){b.disabled=false;delete b.dataset.hold;}
    }
  }
  async function perform(work){
    if(processing)return;
    disable(true);
    try{await work();}
    catch(e){if(visible())blocked(e);}
    finally{disable(false);}
  }

  function exportFile(asSrt=false){
    if(!current())return;
    const program=asSrt?programme(doc):null;
    if(asSrt&&!program)return;
    const type=asSrt?'application/x-subrip;charset=utf-8':'application/json;charset=utf-8';
    const href=URL.createObjectURL(new Blob([asSrt?subtitles(program):serialize(doc)],{type}));
    const link=document.createElement('a');
    link.href=href;
    const name=filename(doc.title);
    link.download=asSrt?name.slice(0,-8)+'.srt':name;
    root.appendChild(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(href),30000);
  }
  function display(packet,canTest){
    return '<h3>'+esc(packet.title||'未命名草稿')+'</h3><ol>'+packet.parts.map((p,i)=>
      '<li><span>第 '+(i+1)+' 段 · '+time(duration(p))+'</span>'+
      (p.text?'<p>'+esc(p.text)+'</p>':'')+(p.score?'<b>♫ '+esc(trackNames[p.score])+'</b>':'')+
      (canTest?btn('test','試播這段','data-part="'+i+'"'):'')+'</li>').join('')+'</ol>';
  }
  function part(p,i){
    const number=i+1;
    const choices=Object.entries(trackNames).map(([key,label])=>'<option value="'+key+'"'+(key===p.score?' selected':'')+'>'+esc(label)+'</option>').join('');
    return '<fieldset data-row="'+i+'"><legend>第 '+number+' 段</legend>'+
      '<label>字幕 <small data-text-count="'+i+'"></small>'+
      '<textarea rows="3" autocomplete="off" placeholder="可以只選曲，或只寫字幕" aria-label="第 '+number+' 段字幕"></textarea></label>'+
      '<label>配樂<select aria-label="第 '+number+' 段配樂"><option value="">不放音樂</option>'+choices+'</select></label>'+
      '<div class="fm-e-tools">'+btn('test','試播這段','data-part="'+i+'"')+
        (i>0?btn('up','往前'):'')+(i+1<doc.parts.length?btn('down','往後'):'')+
        (doc.parts.length>1?btn('remove','移除'):'')+'</div>'+
      (erase===i?'<div class="fm-e-tools">'+btn('keep','保留')+btn('erase','確定移除第 '+number+' 段')+'</div>':'')+'</fieldset>';
  }
  function fileError(e) {
    const messages={
      name_conflict:'已有同名檔案，請換一個檔名。原檔不會被取代。',
      out_of_space:'虛擬檔案空間不足。可先匯出節目檔。',
      bad_filename:'請換一個較短、不含斜線的檔名。',
      missing_file:'這份檔案已移除。請重新選擇。',
      file_changed:'這份檔案已有變動。請重新選擇並核對。',
      invalid_program:'這份檔案不符合節目檔格式。請先核對內容和字數。'
    };
    show(messages[e?.message]||'無法處理虛擬檔案。請檢查檔名、剩餘空間和目前身分。');
  }
  function fileAction(work){
    return perform(async()=>{
      try{await work();}catch(e){if(visible())fileError(e);}
    });
  }
  function fileList(cursor){
    fileAction(async()=>{
      const result=await listPrograms(AN.W,cursor);
      if(!visible())return;
      files=result;screen='files';draw();box.scrollTop=0;
    });
  }
  function draw(){
    airStart.hidden=true;
    stop();problem('');
    $('[data-desk-title]').textContent=screen==='review'?'核對成品':screen==='incoming'?'匯入前核對':screen==='discard'?'清除草稿？':'自編節目';
    $('[data-explain]').textContent=!state.open?'已停播，保留的草稿可以匯出。':
      '輸入後自動儲存在目前身分。每段可寫字幕或選一首 48 秒原創曲。只有字幕時會按字數停留，不使用模型或朗讀。';
    let html='';
    if(screen==='text'){
      $('[data-desk-title]').textContent='節目稿文字';
      html='<p>手機無法選檔時，可在這裡貼上完整的 .fm.json 文字。按「預覽」核對後再決定是否取代草稿。</p>'+
        '<label>要匯入的節目稿<textarea data-pasted rows="5" autocomplete="off" autocapitalize="none" spellcheck="false"></textarea></label>'+
        '<div class="fm-e-tools">'+btn('edit','回去修改')+btn('paste','預覽貼上的稿')+'</div>'+
        '<label>目前稿件，可選取複製<textarea data-copy rows="6" readonly></textarea></label>'+
        '<div class="fm-e-tools">'+btn('select','選取目前稿件')+'</div>';
    }else if(screen==='files'){
      $('[data-desk-title]').textContent='從虛擬檔案匯入';
      html='<p>這裡只列出目前身分可讀取、檔名以 .fm.json 結尾的文字檔。選擇後可先預覽。</p>'+
        '<div class="fm-e-files">'+files.items.map((file,i)=>btn('read-file',file.title+' · 第 '+file.rev+' 版','data-file="'+i+'"')).join('')+'</div>'+
        (files.items.length?'':'<p>這一頁沒有可匯入的節目檔。</p>')+
        '<div class="fm-e-tools">'+btn('edit','返回')+(files.cursor?btn('prev-files','上一頁'):'')+
        (files.next===null?'':btn('next-files','下一頁'))+'</div>';
    }else if(screen==='file'){
      $('[data-desk-title]').textContent='另存到虛擬檔案';
      html='<p>會在「工作空間 → 虛擬檔案」新增獨立副本，只包含節目名稱、字幕和選曲。若已開啟雲端備份，副本可能一併保存。清除草稿不會移除此檔。</p>'+
        '<label>檔名（自動加上 .fm.json）<input data-filename maxlength="92" type="text" autocomplete="off"></label>'+
        display(doc,false)+'<div class="fm-e-tools">'+btn('edit','取消')+btn('write-file','確認另存','class="is-main"')+'</div>';
    }else if(screen==='incoming'){
      html='<p>取代後只會更換這台的草稿，節目單會保留。可先匯出目前的草稿。</p>'+
        display(incoming,false)+'<div class="fm-e-tools">'+btn('export','匯出目前稿')+btn('edit','取消')+
        btn('replace','確認取代草稿','class="is-main"')+'</div>';
    }else if(screen==='discard'){
      html='<p>這台的草稿將清除，已加入節目單的成品會保留。</p>'+
        '<div class="fm-e-tools">'+btn('edit','取消')+btn('export','匯出這份')+btn('confirm','確定清除')+'</div>';
    }else if(screen==='review'){
      html='<p>共 <b data-length></b>。按下確認會把這份稿存成新的一集，標示「我自編」。只在自己的電台收聽，不會發到群組或公開動態。</p>'+
        '<div class="fm-e-tools">'+btn('all','從頭試播')+btn('edit','回去修改')+btn('export','匯出節目檔')+
        (doc.parts.some(p=>p.text.trim())?btn('srt','匯出字幕 SRT'):'')+'</div>'+
        '<div data-test-status role="status"></div>'+display(doc,true)+
        '<div class="fm-e-tools">'+btn('finish','確認加入節目單','class="is-main"')+'</div>';
    }else if(!state.open){
      html=(state.draft?display(doc,false):'<p>沒有保留草稿。</p>')+
        (state.draft?'<div class="fm-e-tools">'+btn('export','匯出節目檔')+btn('discard','清除草稿')+'</div>':'');
    }else{
      html='<label>節目名稱 <small data-title-count></small><input type="text" data-title autocomplete="off" placeholder="幫這一集取名"></label>'+
        '<div class="fm-e-tools">'+btn('import','匯入節目檔')+btn('export','匯出節目檔')+
         btn('files','從虛擬檔案匯入')+btn('file','另存到虛擬檔案')+btn('text','貼上或複製稿件')+'</div>'+
        '<div data-test-status role="status"></div>'+doc.parts.map(part).join('')+
        '<div class="fm-e-tools">'+btn('add','＋ 加一段',doc.parts.length>=limits.parts?'disabled':'')+
        '<span data-length></span></div><p class="an-hint">每集最多 '+limits.parts+' 段。稿件使用 ANGEL FM 的 JSON 格式，只包含節目名稱、字幕和選曲。完整資料庫備份可能包含草稿。</p>'+
        '<div class="fm-e-tools">'+btn('save','儲存草稿')+btn('discard','清除草稿')+
          btn('review','預覽節目','class="is-main"')+'</div>';
    }
    body.innerHTML=html;
    if($('[data-copy]'))$('[data-copy]').value=serialize(doc);
    if($('[data-filename]'))$('[data-filename]').value=filename(doc.title).slice(0,-8);
    if($('[data-title]'))$('[data-title]').value=doc.title;
    for(const row of body.querySelectorAll('[data-row]'))row.querySelector('textarea').value=doc.parts[+row.dataset.row].text;
    counter();
  }
  function focusRow(index){
    const field=$('[data-row="'+index+'"] textarea');
    if(field){field.focus({preventScroll:true});field.closest('fieldset').scrollIntoView({block:'nearest'});}
  }
  function replaceDraft(snapshot){
    state=snapshot;doc=clone(snapshot.draft||first());saved=clone(doc);
    conflict=false;resolution.replaceChildren();screen='edit';incoming=prepared=null;erase=-1;draw();
    note(snapshot.draft?'草稿已儲存':'尚未輸入');
  }
  function show(text){
    problem(text);
    issue.scrollIntoView({block:'nearest'});
  }
  function review(){
    const err=guard();
    if(err){show(err);return;}
    if(!doc.title.trim()){show('請先填節目名稱。');$('[data-title]').focus();return;}
    const missing=doc.parts.findIndex(p=>!p.text.trim()&&!p.score);
    if(missing>=0){show('第 '+(missing+1)+' 段還沒有字幕或配樂。');focusRow(missing);return;}
    return perform(async()=>{
      if(!await flush()||!visible())return;
      prepared=state.rev;
      screen='review';draw();box.scrollTop=0;
    });
  }
  function importPreview(data,row=null){
    const parsed=validPacket(data,limits);
    if(!parsed){show('內容不符合 ANGEL FM 節目檔格式，已保留原稿。');return;}
    incoming=parsed;reference=row;screen='incoming';draw();box.scrollTop=0;
  }
  source.addEventListener('change',()=>{
    const file=source.files[0];
    source.value='';
    if(!file||!visible()||!state.open||processing)return;
    stop();
    perform(async()=>{
      try{
        if(!file.size||file.size>65536)throw Error('size');
        const data=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()));
        if(visible())importPreview(data);
      }catch{show('請選擇不超過 64 KiB 的 ANGEL FM 節目檔，或用「貼上或複製稿件」匯入。已保留原稿。');}
    });
  });
  body.addEventListener('input',e=>{
    if(processing||!state.open||screen!=='edit'||!current())return;
    const t=e.target;
    if(t.matches('[data-title]'))doc.title=t.value;
    else if(t.matches('textarea'))doc.parts[+t.closest('fieldset').dataset.row].text=t.value;
    else return;
    modified();
  });
  body.addEventListener('change',e=>{
    if(processing||!state.open||screen!=='edit'||!current()||!e.target.matches('select'))return;
    const i=+e.target.closest('fieldset').dataset.row;
    doc.parts[i].score=e.target.value;
    modified();
  });
  root.addEventListener('click',e=>{
    const b=e.target.closest('[data-edit]');
    if(!b||b.disabled||processing||!visible())return;
    const key=b.dataset.edit,row=b.closest('fieldset'),i=row?+row.dataset.row:-1;
    if(key==='open-air'&&!airStart.hidden&&screen==='edit'&&AN.LIVE&&AN.W?.go){
      if(navigator.onLine===false){show('群組電台需要網路。副本已另存，連網後再前往。');return;}
      stop();
      perform(async()=>{
        if(!await flush()||!visible()||airStart.hidden)return;
        AN.room?.stopAll('leave');
        AN.W.go('Air.html',b);
      });
      return;
    }
    if(key==='export'){exportFile();return;}
    if(key==='reload'){
      resolution.innerHTML='<p>尚未儲存的修改會被取代。確定讀取最新稿？</p><div class="fm-e-tools">'+
        btn('export','匯出這份')+btn('replaceRemote','確認讀取')+'</div>';
      return;
    }
    if(key==='replaceRemote'){
      perform(async()=>{
        const fresh=await request();
        if(visible())replaceDraft(fresh);
      });
      return;
    }
    if(key==='test'){
      const n=+b.dataset.part;
      if(testing===n)stop();else playPart(n,false);
      return;
    }
    if(key==='all'){
      if(testing>=0)stop();else playPart(0,true);
      return;
    }
    stop();
    if(key==='edit'){screen='edit';incoming=prepared=null;erase=-1;draw();return;}
    if(conflict){resolution.scrollIntoView({block:'nearest'});return;}
    if(key==='discard'){screen='discard';draw();box.scrollTop=0;return;}
    if(key==='confirm'&&screen==='discard'){
      perform(async()=>{
        clearTimeout(saveTimer);
        if(writing&&!await writing)return;
        if(!visible())return;
        const next=await api('discard',{confirm:true});
        replaceDraft(next);note('草稿已清除');
      });
      return;
    }
    if(!state.open)return;
    if(key==='finish'&&screen==='review'&&prepared!==null&&prepared===state.rev){
      perform(async()=>{
        const value=await api('finish');
        if(!value.episode)throw Error('沒有收到節目編號，請核對節目單。');
        const showing=visible();
        state=value;
        saved=clone(doc);
        prepared=null;
        if(showing){
          AN.closeSheet(true);
          finish(value.episode);
        }
      });
      return;
    }
    if(key==='review'){review();return;}
    if(key==='srt'&&screen==='review'){exportFile(true);return;}
    if(key==='text'&&state.open){screen='text';draw();box.scrollTop=0;return;}
    if(key==='select'&&screen==='text'){
      const field=$('[data-copy]');
      field.focus();field.select();return;
    }
    if(key==='paste'&&screen==='text'&&state.open){
      const value=$('[data-pasted]').value;
      if(value.length>65536||new TextEncoder().encode(value).length>65536){
        show('節目稿須在 64 KiB 以內。已保留原稿。');return;
      }
      try{importPreview(JSON.parse(value));}
      catch{show('請貼上完整的 JSON 稿件。已保留原稿。');}
      return;
    }
    if(key==='save'){perform(flush);return;}
    if(key==='file'){
      if(guard()){show(guard());return;}
      try{copy=prepareCopy(doc);}catch(e){fileError(e);return;}
      screen='file';draw();box.scrollTop=0;return;
    }
    if(key==='write-file'&&copy&&screen==='file'){
      const name=$('[data-filename]').value;
      fileAction(async()=>{
        const r=await saveCopy(AN.W,copy,name);
        if(!visible())return;
        copy=null;screen='edit';draw();box.scrollTop=0;
        note('已另存 '+r.title);AN.toast('已另存到虛擬檔案');
        airStart.hidden=!(AN.LIVE&&AN.W?.go);
      });
      return;
    }
    if(key==='files'){fileList(0);return;}
    if(key==='prev-files'&&files){fileList(Math.max(0,files.cursor-50));return;}
    if(key==='next-files'&&files?.next!=null){fileList(files.next);return;}
    if(key==='read-file'&&screen==='files'){
      const item=files.items[+b.dataset.file];
      fileAction(async()=>{
        const value=await readProgram(AN.W,item);
        if(visible())importPreview(packet(value),item);
      });
      return;
    }
    if(key==='import'){source.click();return;}
    if(key==='replace'&&screen==='incoming'&&incoming){
      fileAction(async()=>{
        if(reference){
          const latest=await readProgram(AN.W,reference);
          if(!same(latest,incoming))throw Error('file_changed');
        }
        if(!visible()||conflict)return;
        doc=incoming;incoming=reference=null;screen='edit';erase=-1;draw();modified();box.scrollTop=0;
        await flush();
      });
      return;
    }
    if(key==='add'&&doc.parts.length<limits.parts){
      doc.parts.push(blank());erase=-1;draw();modified();focusRow(doc.parts.length-1);return;
    }
    if(i<0)return;
    let focus=i;
    if(key==='up'&&i>0)focus--;
    else if(key==='down'&&i+1<doc.parts.length)focus++;
    else if(key==='erase'&&erase===i&&doc.parts.length>1)doc.parts.splice(i,1);
    else if(key==='remove'||key==='keep'){
      erase=key==='remove'?i:-1;draw();$('[data-row="'+i+'"]').scrollIntoView({block:'nearest'});return;
    }else return;
    if(focus!==i)[doc.parts[i],doc.parts[focus]]=[doc.parts[focus],doc.parts[i]];
    erase=-1;draw();modified();focusRow(Math.min(focus,doc.parts.length-1));
  });

  const events=new AbortController();
  const suspend=()=>{
    stop();
    if(state.open&&!same(saved,doc)&&!conflict&&current())flush();
  };
  const observer=new MutationObserver(()=>{
    if(visible()||closed)return;
    closed=true;
    observer.disconnect();events.abort();clearTimeout(saveTimer);
    suspend();
  });
  observer.observe(AN.sheetEl,{childList:true,attributes:true,attributeFilter:['class']});
  for(const type of ['wos:covered','wos:hidden'])document.addEventListener(type,suspend,{signal:events.signal});
  document.addEventListener('visibilitychange',()=>{if(document.hidden)suspend();},{signal:events.signal});
  window.addEventListener('pagehide',suspend,{signal:events.signal});
  draw();note(state.draft?'已載入草稿':'尚未輸入');
  if(copyId&&state.open){
    try{
      const episode=await AN.api(base+'episode/'+encodeURIComponent(copyId));
      if(visible()&&episode.gen==='user'&&episode.room===id){
        importPreview(packet({title:episode.title,parts:episode.segs.map(p=>({text:p.text,score:p.song?.score||''}))}));
      }
    }catch(e){if(visible())show('讀取原節目失敗。'+AN.why(e));}
  }
}
