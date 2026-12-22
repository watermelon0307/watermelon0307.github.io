// Optional private rehearsal panel. Local media has exactly one owner and
// one lifetime: this modal under its current desk membership and grant.
import {h,set} from '../shared/markup.mjs';
import {t,lang} from './strings.mjs';
import {fields} from './document.mjs';
import {fault} from './session.mjs';
import {notes,seconds,encode,decode,sizeOf} from './tape.mjs';
import {record,importMedia} from './take-source.mjs';
import {transport} from './take-player.mjs';

const modes=k=>({off:t('未開放'),audio:t('只交換聲音'),video:t('交換聲音與短片')})[k];
const label=k=>({keep:t('保留這裡'),pause:t('停頓一下'),slower:t('放慢一點'),faster:t('加快一點'),
  repeat:t('再試一次'),clearer:t('再清楚一些'),framing:t('調整取景')})[k];
const act=(key,name,id='',cls='')=>h`<button type="button" data-take="${key}" data-id="${id}" class="${cls}">${name}</button>`;
const peer=doc=>doc.remark?doc.remark+' · '+doc.peer:doc.peer;
const duration=clip=>seconds(clip.frames)+' s';
const bytes=clip=>Math.ceil(sizeOf(clip)/1024)+' KiB';
const fmt=clip=>clip.shape==='audio'?t('試音'):clip.sound?t('有聲短片'):t('無聲短片');
const date=value=>new Intl.DateTimeFormat(lang(),{dateStyle:'medium',timeStyle:'short'}).format(new Date(value));
const person=(doc,mine)=>mine?t('我'):peer(doc);
const display=f=>f.section+' · '+f.label;
const heading=doc=>h`<div class="spread"><bdi>${doc.title}</bdi><small>v${doc.revision}</small></div>
  <small>${t('合作對象')}　<bdi>${peer(doc)}</bdi></small>`;
const policy=()=>h`<p class="hint">${t('限這份合作，最長 24 小時。只開放雙方共同同意的範圍。試錄不會加入劇本、另存副本或公開展演。')}</p>
  <small>${t('任一方可關閉試錄並清除雙方片段與標記。已聽見、看過或另行錄製的內容無法收回。')}</small>`;

export function home(doc,lines){
  const room=doc.samples,can=room.mode!=='off',mine=room.items.some(c=>c.mine);
  return h`${heading(doc)}
    <div class="take-info">
      <div class="spread">${t('我的選擇')}<strong>${modes(room.own)}</strong></div>
      <div class="spread">${t('對方的選擇')}<strong>${modes(room.peer)}</strong></div>
      ${room.until&&h`<small>${t('有效至')}　${date(room.until)}</small>`}
    </div>
    ${!can&&policy()}
    ${room.own==='off'?h`<div class="row">${act('offer',modes('audio'),'audio','ink')}${act('offer',modes('video'),'video')}</div>`:
      !can&&h`<p>${t('等待對方選擇。尚未開放上傳或播放。')}</p>`}
    ${can&&h`<h3>${modes(room.mode)}</h3>
      ${room.items.map(clip=>{
        const line=lines.get(clip.path);
        return h`<article class="take-info">
          <div class="spread"><bdi>${person(doc,clip.mine)}</bdi><small>v${clip.revision} · ${line&&display(line)}</small></div>
          ${clip.revision===doc.revision&&line?h`<p class="quote">${line.value}</p>`:h`<p class="accent">${t('這是較早稿件的試錄。')}</p>`}
          <small>${fmt(clip)} · ${duration(clip)} · ${bytes(clip)} · ${clip.marks.length} ${t('時間標記')}</small>
          <div class="row">${act('load',t('讀取試錄'),clip.id,'ink')}
            ${clip.mine&&act('remove',t('撤回片段'),clip.id,'danger')}</div>
        </article>`;
      })}
      ${!mine&&act('new',t('準備試錄'),'','ink')}
      <small>${t('每人每份稿件同時一段，每日最多送出八段。關閉視窗或切到背景會清除未送出的試錄。')}</small>`}
    ${room.until&&act('revoke',t('關閉並清除試錄'),'','danger')}`;
}
function choose(doc,lines,path){
  const options=[...lines.values()].filter(f=>f.value.trim());
  if(!options.length)return h`<p>${t('先在共同稿寫下一句台詞或文字。')}</p>${act('home',t('返回'))}`;
  const field=lines.get(path);
  return h`${heading(doc)}
    <label>${t('對照文字')}<select data-take-field>${options.map(f=>h`<option value="${f.path}" ${f.path===path?'selected':''}>${display(f)} · ${f.value.slice(0,30)}</option>`)}</select></label>
    <p class="quote">${field?.value}</p>
    <small>${t('按錄製才要求裝置權限。最長六秒，先在這裡預覽。')}</small>
    <div class="row">${act('record',t('錄製聲音'),'audio','ink')}
      ${doc.samples.mode==='video'&&h`${act('record',t('拍攝無聲短片'),'silent')}${act('record',t('拍攝有聲短片'),'both')}`}</div>
    <div class="row">
      <label class="take-file">${t('選擇音訊檔')}<input type="file" data-take-file="audio" accept=".wav,audio/wav,audio/x-wav,audio/wave,audio/vnd.wave,audio/ogg,audio/webm,audio/mp4,audio/mpeg,audio/aac"></label>
      ${doc.samples.mode==='video'&&h`<label class="take-file">${t('匯入影片畫面')}<input type="file" data-take-file="video" accept="video/mp4,video/webm,video/quicktime"></label>`}
    </div>
    <small>${t('檔案限一分鐘、12 MiB 內，取開頭最多六秒。影片只匯入畫面。請不要錄下私人資訊。')}</small>
    ${act('home',t('返回'))}`;
}
const checkBtn=(op,name,key='',danger=false)=>h`<div class="row">${act('home',t('取消'))}${act(op,name,key,danger?'danger':'ink')}</div>`;
function confirm(doc,key,id){
  if(key==='offer')return h`${heading(doc)}<h3>${modes(id)}</h3>${policy()}
    ${checkBtn('grant',t('確認分享範圍'),id)}`;
  if(key==='revoke')return h`${heading(doc)}<p>${t('確定清除雙方的全部試錄、標記和授權？共同稿會保留。')}</p>
    ${checkBtn('clear',t('確認清除'),'',true)}`;
  return h`${heading(doc)}<p>${t('撤回會刪除這個片段及雙方的時間標記。')}</p>${checkBtn('erase',t('確認撤回'),id,true)}`;
}
function player(clip){
  return h`<canvas aria-label="${fmt(clip)}" class="take-media" data-shape="${clip.shape}"></canvas>
    <div class="spread">${act('play',t('播放'),'','ink')}<output></output></div>
    <input type="range" aria-label="${t('時間位置')}" min="0" max="${clip.frames-1}" value="0" step="1">
    <small>${fmt(clip)} · ${duration(clip)} · ${bytes(clip)}</small>`;
}
function inspect(doc,field,clip,item){
  return h`${heading(doc)}
    <small>${display(field)}</small>${(!item||item.revision===doc.revision)?h`<p class="quote">${field.value}</p>`:h`<p class="accent">${t('這是較早稿件的試錄。')}</p>`}
    ${player(clip)}
    ${item?h`<div data-mark></div>
      <div class="take-marks">${item.marks.map((p,i)=>h`<div class="spread">
        ${act('seek',seconds(p.frame)+' s · '+person(doc,p.mine)+' · '+label(p.note),String(i))}
        ${p.mine&&act('unmark',t('移除標記'),String(i),'danger')}
      </div>`)}</div>${act('home',t('返回'))}`:
      h`<div class="take-info"><small>${t('有效至')}　${date(doc.samples.until)}</small>
        <p>${t('請確認片段與收件人。只送出這段試錄，沒有原始檔名。')}</p>
        <label class="take-check"><input type="checkbox" data-rights>${t('我有分享權，已取得錄製同意並確認不含私人資訊。')}</label></div>
        <div class="row">${act('discard',t('捨棄這段'))}${act('post',t('確認送出試錄'),'','ink')}</div>`}`;
}

export function createDesk(el,first,api){
  const $=q=>el.querySelector(q);
  let doc=first,lines,path,view='',stageKey='',base=null,playing=null,recording=null;
  let operation=null,clip=null,item=null,cursor=0,alive=true,pending=false,deadline,touched=false;
  const controller=new AbortController();
  function check(){
    if(!alive||!el.isConnected||!api.active())throw fault('RETIRED');
    if(doc.due!=null&&performance.now()>=doc.due){expire();throw fault('RETIRED');}
    api.check(doc);
  }
  function expire(){if(alive)api.expire();}
  function arm(){
    clearTimeout(deadline);
    if(doc.due!=null)deadline=setTimeout(expire,Math.max(0,doc.due-performance.now()));
  }
  function release(){
    operation?.abort();operation=null;recording=null;
    playing?.stop();playing=null;
    clip?.data.fill(0);clip=null;item=null;
    cursor=0;touched=false;
  }
  function stop(){
    alive=false;
    controller.abort();clearTimeout(deadline);release();
  }
  function available(){
    lines=new Map([...fields(doc)].filter(([k])=>/^(text|line)\./.test(k)));
    if(!lines.get(path)?.value?.trim())path=[...lines].find(([,f])=>f.value.trim())?.[0];
  }
  function show(name,body,scroll=true){
    check();view=name;stageKey='';
    set(el,body);api.clear();
    if(scroll){
      el.closest('dialog').scrollTop=0;
      el.querySelector('button,select,input')?.focus({preventScroll:true});
    }
  }
  function start(){
    release();available();base=null;
    show('home',home(doc,lines));
  }
  function source(){
    release();available();
    show('choose',choose(doc,lines,path));
  }
  function mark(i){
    cursor=i;
    const panel=$('[data-mark]');
    if(!panel||!item)return;
    const at=seconds(i)+' s';
    const here=item.marks.some(p=>p.mine&&p.frame===i);
    const full=item.marks.filter(p=>p.mine).length>=8;
    let key=here?'here':full?'full':'new';
    if(!here&&!full&&key===stageKey){panel.querySelector('time').textContent=at;return;}
    const saved=panel.querySelector('select')?.value;
    set(panel,here?h`<small>${at} · ${t('這裡已有你的標記。')}</small>`:full?h`<small>${t('每段最多八個標記。')}</small>`:
      h`<div class="spread"><time>${at}</time>${act('mark',t('加入標記'))}</div>
        <select aria-label="${t('標記內容')}">${notes.filter(k=>k!=='framing'||clip.shape!=='audio')
          .map(k=>h`<option value="${k}" ${saved===k?'selected':''}>${label(k)}</option>`)}</select>`);
    stageKey=key;
  }
  function review(data,entry=null){
    check();
    const field=lines.get(entry?.path||path);
    if(!field)throw fault('LINK_STUDIO_FIELD');
    clip=data;item=entry;
    show('preview',inspect(doc,field,clip,item));
    playing=transport(el,clip,mark);
  }
  function track(job){
    const op=operation=new AbortController();
    (async()=>{
      let result;
      try{
        result=await job(op.signal);
        if(!alive||operation!==op||op.signal.aborted){result?.data?.fill(0);return;}
        check();
        review(result);
        recording=null;operation=null;
      }catch(err){
        result?.data?.fill(0);
        if(alive&&operation===op&&!op.signal.aborted){
          try{source();}catch{stop();}
          if(err.code!=='RETIRED')api.fail(err);
        }
      }
    })();
  }
  function preflight(visual){
    check();
    if(view!=='choose'||doc.samples.mode==='off'||(visual&&doc.samples.mode!=='video')||
        !lines.get(path)?.value.trim()||doc.samples.items.some(x=>x.mine))throw fault('LINK_STUDIO_CHANGED');
    base={revision:doc.revision,value:lines.get(path).value};
  }
  function capture(mode){
    const video=mode!=='audio';
    preflight(video);
    show('capture',h`<p role="status">${t('等待裝置授權…')}</p>
      ${video&&h`<video playsinline muted class="take-media"></video>`}
      <progress max="48" value="0"></progress>
      <div class="row">${act('cancel',t('取消'))}${act('finish',t('停止並預覽'),'','ink')}</div>`);
    track(signal=>{
      recording=record({signal,video,sound:mode!=='silent',preview:$('video'),progress:n=>{
        $('p').textContent=t('錄製中')+' · '+seconds(n)+' / 6 s';$('progress').value=n+1;
      }});
      return recording.done;
    });
  }
  function loadFile(file,video){
    preflight(video);
    show('capture',h`<p role="status">${t('正在本機讀取…')}</p><progress></progress>${act('cancel',t('取消'))}`);
    track(signal=>importMedia(file,video,signal,(i,total)=>{$('progress').max=total;$('progress').value=i;}));
  }
  async function load(key){
    const row=doc.samples.items.find(p=>p.id===key);
    if(!row||doc.samples.mode==='off')throw fault('LINK_STUDIO_CHANGED');
    show('reading',h`<p role="status">${t('讀取試錄')}</p><progress></progress>${act('home',t('取消'))}`);
    const op=operation=new AbortController();
    try{
      const incoming=await api.listen(doc,row.id);
      if(operation!==op||op.signal.aborted)return;
      check();
      review(decode(row,incoming,doc),row);operation=null;
    }catch(e){
      if(alive&&operation===op&&!op.signal.aborted){
        try{start();}catch{stop();}
        throw e;
      }
    }
  }
  async function send(op,body={},media=''){
    if(pending)return;
    check();
    pending=true;
    playing?.go(cursor);
    el.setAttribute('aria-busy','true');
    const progress=document.createElement('p');
    progress.setAttribute('role','status');progress.textContent=t('處理中…');
    el.append(progress);
    try{
      const done=await api.publish(doc,op,body,media);
      if(done&&alive)start();
    }finally{
      progress.remove();pending=false;el.removeAttribute('aria-busy');
    }
  }
  async function action(key,id){
    check();
    if(key==='home')return start();
    if(key==='new')return source();
    if(key==='offer'||key==='remove'||key==='revoke'){
      show('decision',confirm(doc,key,id));
      stageKey=key;
      return;
    }
    if(key==='grant'&&stageKey==='offer')return send('grant',{mode:id});
    if(key==='clear'&&stageKey==='revoke')return send('revoke');
    if(key==='erase'&&stageKey==='remove')return send('remove',{id});
    if(key==='load'&&view==='home')return load(id);
    if(key==='record'&&['both','audio','silent'].includes(id))return capture(id);
    if(key==='finish'&&recording)return recording.finish();
    if(key==='cancel'&&view==='capture')return source();
    if(view!=='preview')return;
    if(key==='play'){
      const player=playing;
      await player.toggle();
      if(player===playing)touched=true;
      return;
    }
    if(item){
      if(key==='mark')return send('mark',{id:item.id,frame:cursor,note:$('[data-mark] select').value});
      const p=item.marks[Number(id)];
      if(key==='unmark'&&p?.mine)return send('unmark',{id:item.id,frame:p.frame});
      if(key==='seek'&&p)playing.go(p.frame);
      return;
    }
    if(key==='discard')return source();
    if(key==='post'){
      if(!touched)throw fault('TAKE_REVIEW');
      if(!$('[data-rights]').checked)throw fault('TAKE_RIGHTS');
      const line=lines.get(path);
      if(base.revision!==doc.revision||line?.value!==base.value)throw fault('LINK_STUDIO_CHANGED');
      const {shape,sound,frames}=clip;
      return send('post',{shape,sound,frames,path,rights:true},encode(clip));
    }
  }
  function refresh(next){
    if(!alive||next.phase!=='open'||!next.samples||next.id!==doc.id||next.samples.until!==doc.samples.until||
        next.samples.mode!==doc.samples.mode)return false;
    const changed=next.tick!==doc.tick||next.revision!==doc.revision||next.peer!==doc.peer||next.remark!==doc.remark;
    if(!changed){doc=next;arm();return true;}
    if(pending)return false;
    // Do not drop an unsent clip for an unrelated mark. A new revision or
    // grant always requires re-reading the line and recipient first.
    if((view==='capture'||view==='preview'&&!item)&&next.revision===doc.revision&&
        next.peer===doc.peer&&next.remark===doc.remark&&!next.samples.items.some(p=>p.mine)){
      doc=next;arm();return true;
    }
    return false;
  }
  el.addEventListener('click',e=>{
    const b=e.target.closest('button[data-take]');
    if(!b||!e.isTrusted||pending||!alive)return;
    e.preventDefault();
    api.clear();
    action(b.dataset.take,b.dataset.id).catch(e=>{if(alive)api.fail(e);});
  },{signal:controller.signal});
  el.addEventListener('change',e=>{
    if(!alive||!e.isTrusted||pending)return;
    try{
      check();
      const field=e.target;
      if(field.matches('[data-take-field]')){
        path=field.value;
        const line=lines.get(path);
        if(line)el.querySelector('.quote').textContent=line.value;
      }
      if(field.matches('[data-take-file]')&&field.files?.[0])loadFile(field.files[0],field.dataset.takeFile==='video');
    }catch(e){if(alive)api.fail(e);}
  },{signal:controller.signal});
  el.addEventListener('input',e=>{
    if(e.target.type==='range'&&!pending&&e.isTrusted)playing?.go(+e.target.value);
  },{signal:controller.signal});
  arm();start();
  return {stop,refresh,hasDraft:()=>!!(clip&&!item&&!pending)};
}
