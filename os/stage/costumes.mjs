// Per-session wardrobe. Keep File references in this closure only; neither
// stage documents nor model requests include paths, names, or media URLs.
import {h} from '../shared/markup.mjs';
import {lang,t} from './strings.mjs';

const words={
  title:['本機立繪','本机立绘','端末の立ち絵','기기 스프라이트','Local sprites'],
  guide:['先設定「平常」，再加入不同表情。圖片與影片只留在本次演出，不上傳、不存檔。','先设置「平常」，再添加不同表情。图片与视频仅用于本次演出，不上传、不存档。','まず「通常」の画像を選びます。画像と動画はこの上演でのみ使用し、送信・保存しません。','먼저 기본 표정을 선택하세요. 이미지와 영상은 이번 공연에서만 사용하며 전송하거나 저장하지 않습니다.','Add a neutral sprite first, then expressions. Media stays on this device for the session only.'],
  add:['新增造型','新增造型','衣装を追加','의상 추가','Add outfit'],
  name:['造型名稱','造型名称','衣装名','의상 이름','Outfit name'],
  remove:['移除造型','移除造型','衣装を削除','의상 삭제','Remove outfit'],
  clear:['移除這個表情','移除此表情','この表情を削除','표정 삭제','Remove expression'],
  sync:['依表情自動切換','根据表情自动切换','表情に合わせて変更','표정에 맞게 변경','Match expressions'],
  fixed:['固定平常立繪','固定平常立绘','通常に固定','기본 표정 고정','Lock neutral sprite'],
  apply:['套用造型','应用造型','衣装を適用','의상 적용','Use outfit'],
  off:['使用原本演員','使用原演员','元の役者を使う','원래 배우 사용','Use original actor'],
  need:['請填寫不同的名稱，並設定平常立繪。','请填写不同的名称并设置平常立绘。','別々の衣装名と通常の立ち絵が必要です。','서로 다른 이름과 기본 이미지가 필요합니다.','Choose distinct outfit names and add a neutral sprite.'],
  invalid:['無法播放或格式、大小不符。','无法播放或格式、大小不符。','再生できないか、形式・サイズが無効です。','재생할 수 없거나 형식 또는 크기가 잘못되었습니다.','Unsupported format, size or playback.'],
  file:['選擇檔案','选择文件','ファイルを選択','파일 선택','Choose file'],
  none:['尚未指定','尚未指定','未設定','미지정','Not set']
};
const msg=k=>words[k][['zh-Hant','zh-Hans','ja','ko','en'].indexOf(lang())]||words[k][0];
const moods={neutral:'平常',happy:'開心',angry:'生氣',sad:'難過',surprised:'驚訝',shy:'害羞',relaxed:'放鬆',think:'思考'};
const formats='image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm';
const mb=1024*1024;
const video=file=>file.type.startsWith('video/');
function render(surface,file,label,onerror){
  const motion=video(file),el=document.createElement(motion?'video':'img');
  const src=URL.createObjectURL(file);
  if(motion){
    el.muted=true;el.loop=true;el.playsInline=true;el.autoplay=true;
    el.setAttribute('aria-label',label);
  }else el.alt=label;
  el.style.cssText='width:100%;height:100%;min-height:0;object-fit:contain;display:block;pointer-events:none';
  el.onerror=onerror;
  el.src=src;
  surface.replaceChildren(el);
  return ()=>{
    el.onerror=null;
    if(motion)el.pause();
    el.removeAttribute('src');
    if(motion)el.load();
    el.remove();URL.revokeObjectURL(src);
  };
}

export function costumes(){
  let groups=[],active=-1,clearActor,editing;
  function clear(){
    editing?.abort();editing=null;
    clearActor?.();clearActor=null;
    groups=[];active=-1;
  }
  function show(surface,feeling){
    clearActor?.();clearActor=null;
    const group=groups[active];
    if(!surface||!group?.files.neutral)return false;
    const fallback=group.files.neutral;
    const paint=file=>{
      clearActor=render(surface,file,group.name,()=>{
        clearActor();clearActor=null;
        if(file!==fallback)paint(fallback);
        else surface.textContent=msg('invalid');
      });
    };
    paint(group.auto&&Object.hasOwn(group.files,feeling)?group.files[feeling]:fallback);
    return true;
  }
  function open(panel,close,modal,changed){
    editing?.abort();
    const controller=new AbortController(),task={kind:'costumes',controller};
    editing=controller;
    let pos=Math.max(0,active),mood='neutral',release;
    const local=groups.map(g=>({...g,files:{...g.files}}));
    function add(){
      let n=1;
      while(local.some(g=>g.name===t('造型')+' '+n))n++;
      pos=local.length;local.push({name:t('造型')+' '+n,auto:true,files:{}});mood='neutral';
    }
    if(!local.length)add();
    const valid=()=>!controller.signal.aborted&&modal()===task;
    controller.signal.addEventListener('abort',()=>{release?.();local.length=0;});
    function draw(){
      release?.();release=null;
      const group=local[pos],file=group?.files[mood];
      const option=(i,name,selected)=>selected?h`<option value="${i}" selected>${name}</option>`:h`<option value="${i}">${name}</option>`;
      const btn=(id,label,style='soft')=>h`<button type="button" id="cw-${id}" class="${style}">${msg(label)}</button>`;
      panel(msg('title'),h`<div class="stack" id="cw-body">
        <p>${msg('guide')}</p>
        <div class="row">${group&&h`<select id="cw-list" aria-label="${t('造型')}">${local.map((g,i)=>option(i,g.name,pos===i))}</select>`}
          ${local.length<8&&btn('add','add')}${group&&btn('remove','remove','quiet')}</div>
        ${group&&h`<div class="pair">
          <label>${msg('name')}<input id="cw-name" maxlength="32" value="${group.name}"></label>
          <label>${t('表情')}<select id="cw-mood">${Object.entries(moods).map(([k,v])=>option(k,t(v)+(group.files[k]?' ✓':''),k===mood))}</select></label>
        </div>
        <div id="cw-preview" style="display:grid;place-items:center;height:136px;grid-template-rows:100%;background:var(--soft);border-radius:14px;overflow:hidden">${msg('none')}</div>
        <label>${msg('file')}<input id="cw-file" type="file" accept="${formats}"></label>
        <small>PNG · JPG · GIF · WebP ≤ 16 MiB　MP4 · WebM ≤ 80 MiB</small>
        ${file&&h`<div class="spread"><small>${file.name}</small>${btn('clear','clear','quiet')}</div>`}
        <select id="cw-sync" aria-label="${msg('sync')}">${option(1,msg('sync'),group.auto)}${option(0,msg('fixed'),!group.auto)}</select>`}
        <p id="cw-error" role="alert" class="bad"></p>
        <div class="row">${group&&btn('apply','apply','primary')}${btn('off','off')}</div>
      </div>`,task);
      const $=id=>document.getElementById('cw-'+id);
      const on=(id,f,evt='click')=>{
        const el=$(id);
        if(el)el.addEventListener(evt,()=>{if(valid()&&el.isConnected)f(el);});
      };
      const error=k=>{$('error').textContent=msg(k);};
      if(file)release=render($('preview'),file,group.name,()=>{if(valid())error('invalid');});
      on('add',()=>{add();draw();});
      on('remove',()=>{local.splice(pos,1);pos=Math.max(0,pos-1);mood='neutral';draw();});
      on('clear',()=>{delete group.files[mood];draw();});
      on('list',el=>{pos=Number(el.value);mood='neutral';draw();},'change');
      on('mood',el=>{mood=el.value;draw();},'change');
      on('name',el=>{group.name=el.value;$('list').options[pos].textContent=el.value;},'input');
      on('sync',el=>{group.auto=el.value==='1';},'change');
      on('file',el=>{
        const v=el.files[0];if(!v)return;
        if(!formats.split(',').includes(v.type)||!v.size||v.size>(video(v)?80:16)*mb){el.value='';error('invalid');return;}
        group.files[mood]=v;draw();
      },'change');
      function use(index){
        const names=local.map(g=>g.name.trim());
        if(names.includes('')||new Set(names).size!==names.length||(index>=0&&!group.files.neutral)){error('need');return;}
        groups=local.map((g,i)=>({...g,name:names[i]}));active=index;
        clearActor?.();clearActor=null;close();changed();
      }
      on('apply',()=>use(pos));on('off',()=>use(-1));
    }
    draw();
  }
  return {open,show,clear,get selected(){return groups[active]?.name||'';}};
}
