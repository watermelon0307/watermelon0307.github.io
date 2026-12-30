import {html,useEffect,useRef,useState,useLayoutEffect} from '../../../core/lib.mjs';
import {Btn,IconBtn,Input,Field,Check,confirm,download} from '../../../core/ui.mjs';
import {usePreviewImage} from '../../../core/blobs.mjs';
import {locale} from '../../../core/lang.mjs';
import {blank,FRAMES,dimensions} from './layout.mjs';
import {versions,save,read,remove,cutsFor,reviseCuts} from './library.mjs';
import {defaults,plan,readerPlan,render} from './output.mjs';
import {Preview} from './viewport.mjs';
import {prepare} from './reader.mjs';

const styles=[['#ffffff','白色'],['#fff5d9','奶油'],['#dbe9e4','薄荷'],['#e6e6fb','薰衣草'],['#2a2a30','石墨']];
const frameNames=['無','手機','平板','桌面'];
const Pick=({values,index,select,busy,label})=>html`<div class="ls-choices" aria-label=${label} role="group">
  ${values.map((v,i)=>html`<button type="button" key=${v} disabled=${busy} aria-pressed=${i===index}
    onClick=${()=>select(i)}>${v}</button>`)}
</div>`;

export function Style({doc,commit,close,live}){
  const [s,set]=useState(doc.style),[error,warn]=useState('');
  const art=dimensions({...doc,style:s});
  const range=(key,label,max)=>html`<label class="ls-range"><span>${label}</span>
    <input type="range" min="0" max=${max} step="1" value=${s[key]} disabled=${key==='gap'&&doc.mode==='free'}
      aria-label=${label} onInput=${e=>set({...s,[key]:+e.currentTarget.value})}/>
    <output>${s[key]}</output></label>`;
  return html`<div class="ls-form">
    <div class="ls-sample"><${Preview} doc=${doc} art=${art} busy live=${live} tool="sample" warn=${warn}/></div>
    <div class="ls-colors">
      ${styles.map(([v,name])=>html`<button type="button" aria-label=${name} aria-pressed=${s.bg===v}
        style=${{background:v}} onClick=${()=>set({...s,bg:v})}></button>`)}
      <input type="color" aria-label="背景色" value=${s.bg} onInput=${e=>set({...s,bg:e.currentTarget.value})}/>
    </div>
    <${Pick} label="裝置外框" values=${frameNames} index=${FRAMES.indexOf(s.frame)} select=${i=>set({...s,frame:FRAMES[i]})}/>
    <div class="ls-ranges">
      ${range('pad','留白',240)}
      ${doc.mode!=='free'&&range('gap','間距',160)}
      ${range('radius','圓角',160)}
    </div>
    <div class="ls-line">
      <button class="ls-option" type="button" aria-pressed=${s.shadow} onClick=${()=>set({...s,shadow:!s.shadow})}>陰影</button>
      <button class="ls-option" type="button" aria-pressed=${s.sharp} onClick=${()=>set({...s,sharp:!s.sharp})}>文字銳化</button>
    </div>
    ${error&&html`<small role="alert">${error}</small>`}
    <footer class="ls-line">
      <${Btn} kind="ghost" onClick=${()=>set(blank().style)}>重設</${Btn}>
      <span class="ls-fill"></span>
      <${Btn} onClick=${()=>close()}>取消</${Btn}>
      <${Btn} kind="primary" onClick=${()=>{if(s!==doc.style)commit({...doc,style:s});close();}}>套用</${Btn}>
    </footer>
  </div>`;
}
export function Import({choose,close}){
  const items=[['image','images','匯入圖片'],['video','film-strip','滾動錄影轉長圖'],['camera','camera','拍照']];
  return html`<div class="ls-form">
    ${items.map(([kind,icon,label])=>html`<${Btn} icon=${icon} onClick=${()=>{close();choose(kind);}}>${label}</${Btn}>`)}
  </div>`;
}
const formats=['png','jpg','webp','pdf'],qualities=['original','hd','small'];
function supportsWebp(){
  try{return document.createElement('canvas').toDataURL('image/webp').startsWith('data:image/webp');}
  catch{return false;}
}
const size=n=>n>=1000000?(n/1000000).toFixed(1)+' MB':Math.ceil(n/1000)+' KB';
const attachment=file=>({files:[file]});
function shareable(file){
  try{return !!navigator.share&&!!navigator.canShare?.(attachment(file));}
  catch{return false;}
}
// WebKit 要求在點擊的同一輪授權剪貼簿，將尚未完成的 PNG 作為 Promise 交給 ClipboardItem。
// 瀏覽器只接受 Blob 時改用已完成的結果，這時可再次點擊直接複製。
async function copyPng(ready,cached){
  const write=value=>navigator.clipboard.write([new ClipboardItem({'image/png':value})]);
  if(cached)return write(cached);
  const data=ready.then(f=>f.slice(0,f.size,'image/png'));
  let pending;
  try{pending=write(data);}
  catch(e){
    const blob=await data;
    if(e.name!=='TypeError')throw e;
    return write(blob);
  }
  const [image,copy]=await Promise.allSettled([data,pending]);
  if(image.status==='rejected')throw image.reason;
  if(copy.status==='rejected'){
    if(copy.reason?.name==='TypeError')return write(image.value);
    throw copy.reason;
  }
}
export function Save({room,doc,art,live,close,inspect}){
  const [webp]=useState(supportsWebp);
  const [config,set]=useState(()=>{
    const saved=cutsFor(doc);
    if(saved){
      try{
        const value=saved.format==='webp'&&!webp?{...saved,format:'png'}:saved;
        if(qualities.includes(value.quality)){plan(art,value);return value;}
      }catch{} // 草稿即使含有已不支援的輸出設定，仍可取回原件重新編輯。
    }
    return defaults();
  }),[error,warn]=useState(''),[state,status]=useState(''),[msg,show]=useState('');
  const [file,hold]=useState(null),[name,label]=useState(room.data.peek().name||'');
  const partition=useRef(null);
  const mounted=useRef(true),operation=useRef(0);
  useLayoutEffect(()=>()=>{mounted.current=false;operation.current++;partition.current?.close();},[]);
  let out,issue,pages,pageIssue;
  try{out=plan(art,config);}catch(e){issue=e.message;}
  const edition=useRef(doc);
  useLayoutEffect(()=>{
    if(live()&&(out||!config.grid))edition.current=reviseCuts(room,doc,edition.current,config);
  },[doc,config]);
  if(out)try{pages=readerPlan(art,config);}catch(e){pageIssue=e.message;}
  const ready=!!out&&out.parts.length===1&&out.format!=='pdf',busy=!!state;
  function change(patch){
    if(busy)return;
    const next={...config,...patch};
    set(next);hold(null);warn('');show('');
  }
  const allowed=formats.filter(f=>f!=='webp'||webp);
  const input=(key,title,value)=>html`<${Field} label=${title}>
    <${Input} type="number" inputmode="numeric" min="1" step="1" disabled=${busy} aria-label=${title}
      placeholder=${value} value=${config[key]} onInput=${v=>change({[key]:v})}/>
  </${Field}>`;
  const cancel=()=>{operation.current++;partition.current?.close();status('');};
  async function execute(action){
    if(busy||!live()||!mounted.current||!out&&action!=='draft')return;
    const n=++operation.current;
    const ok=()=>n===operation.current&&mounted.current&&live()&&room.data.peek().doc===edition.current;
    const progress=s=>{if(ok())status(s);};
    warn('');show('');
    try{
      if(action==='divide'){
        progress('準備預覽');
        const {divide}=await import('./dividers.mjs');
        if(!ok())return;
        const grid=await divide(art,out,ok,progress,panel=>{partition.current=panel;});
        if(grid&&ok())change({grid,flow:false,split:''});
        return;
      }
      if(action==='inspect'){
        progress('製作圖片');
        if(!pages)throw Error(pageIssue);
        const prepared=await prepare(room,art,pages,ok,progress);
        if(ok()&&prepared){close();inspect();}
        return;
      }
      if(action==='draft'){
        progress('儲存草稿');
        const confirmed=await confirm({title:'儲存可編輯草稿？',text:'草稿會在這台裝置保留未裁切、未遮蔽的原圖。',ok:'儲存草稿'});
        if(!ok()||!confirmed)return;
        await save(room,{name,doc:edition.current,width:art.width,height:art.height},ok);
        if(ok()){
          room.update({saved:edition.current,dirty:false,name:name.trim()});
          show('已儲存草稿');
        }
        return;
      }
      progress('製作圖片');
      const ready=(async()=>{
        const result=file||await render(art,out,ok,progress);
        if(!ok())throw new DOMException('操作已停止','AbortError');
        hold(result);
        return result;
      })();
      if(action==='copy'){
        if(out.mime!=='image/png'||out.parts.length!==1)throw Error('複製圖片請選擇單張 PNG。');
        await copyPng(ready,file);
        if(ok())show('已複製圖片');
        return;
      }
      const result=await ready;
      if(!ok())return;
      if(action==='download')download(result,result.name);
      if(action==='album'){
        await save(room,{name,file:result,width:out.width,height:out.height},ok);
        if(ok())show('已存到本機相簿');
      }
      if(action==='share'){
        if(!shareable(result))throw Error('此裝置無法直接分享這個檔案，請先下載。');
        await navigator.share(attachment(result));
      }
    }catch(e){
      if(ok()&&e.name!=='AbortError')warn(e.name==='NotAllowedError'?'請允許存取剪貼簿，或改用下載。':e.message);
    }finally{if(ok())status('');}
  }
  return html`<div class="ls-form ls-output">
    <${Pick} values=${allowed.map(k=>k==='webp'?'WebP':k.toUpperCase())} label="檔案格式"
      index=${allowed.indexOf(config.format)} busy=${busy} select=${i=>change({format:allowed[i]})}/>
    <${Pick} values=${['原始畫質','高清','壓縮']} label="畫質"
      index=${qualities.indexOf(config.quality)} busy=${busy} select=${i=>change({quality:qualities[i],width:''})}/>
    <div class="ls-two">
      ${input('width','圖片寬度',String(out?.width||art.width))}
      ${config.grid?html`<${Btn} disabled=${busy} onClick=${()=>change({grid:null,flow:true,split:''})}>重設分段</${Btn}>`:
        input('split','分段高度','自動')}
    </div>
    ${out&&html`<div class="ls-line"><b translate="no">${out.width} × ${out.height} px</b>
      ${out.parts.length>1&&html`<small>${out.parts.length} 段 · ${out.ext.toUpperCase()}</small>`}
      ${file&&html`<small translate="no">${size(file.size)}</small>`}
      <span class="ls-fill"></span>
      <${Btn} size="s" disabled=${busy} onClick=${()=>execute('divide')}>分段預覽</${Btn}>
    </div>`}
    ${!config.grid&&config.split===''&&out&&(out.rows>1&&out.cols===1||pages?.rows>1)&&html`<div class="ls-line">
      <${Check} label="優先沿留白分段" disabled=${busy} on=${config.flow!==false} onChange=${flow=>change({flow})}/>
      <span>優先沿留白分段</span>
    </div>`}
    ${(issue||error)&&html`<small role="alert">${issue||error}</small>`}
    ${busy&&html`<div class="ls-line" role="status"><span>${state}</span>
      ${state!=='儲存草稿'&&html`<${Btn} size="s" onClick=${cancel}>停止</${Btn}>`}</div>`}
    ${msg&&html`<b role="status">${msg}</b>`}
    <${Btn} icon="download" kind="primary" disabled=${busy||!out} onClick=${()=>execute('download')}>
      下載 ${out?.ext?.toUpperCase()||''}
    </${Btn}>
    <div class="ls-line">
      ${ready&&html`<${Btn} disabled=${busy} icon="images" onClick=${()=>execute('album')}>存至本機相簿</${Btn}>`}
      ${ready&&config.format==='png'&&!!navigator.clipboard?.write&&!!globalThis.ClipboardItem&&html`
        <${Btn} disabled=${busy} icon="copy" onClick=${()=>execute('copy')}>複製圖片</${Btn}>`}
      ${!!navigator.share&&html`<${Btn} disabled=${busy||!out} icon="share" onClick=${()=>execute(file?'share':'prepare')}>
        ${file?'系統分享':'準備分享'}
      </${Btn}>`}
    </div>
    <div class="ls-rule"></div>
    <div class="ls-line">
      <${Btn} disabled=${busy||!out} icon="scan" onClick=${()=>execute('inspect')}>在影像工具開啟</${Btn}>
      ${pages&&html`<small>${pages.parts.length} 張 · ${pages.width} px</small>`}
    </div>
    <div class="ls-line ls-draft-name">
      <${Input} disabled=${busy} placeholder="草稿名稱" aria-label="草稿名稱" maxlength="96" value=${name} onInput=${label}/>
      <${Btn} disabled=${busy} icon="save" onClick=${()=>execute('draft')}>儲存草稿</${Btn}>
    </div>
  </div>`;
}

function Photo({file}){
  const ref=usePreviewImage(file);
  return html`<img class="ls-album-shot" ref=${ref} alt="拼接預覽" data-private/>`;
}
export function Library({room,doc,received,live,close}){
  const [kind,pick]=useState('draft'),[rows,update]=useState(null),[error,warn]=useState('');
  const [photo,peek]=useState(null),[busy,lock]=useState(false),alive=useRef(true);
  useLayoutEffect(()=>()=>{alive.current=false;},[]);
  const ok=()=>alive.current&&live();
  useEffect(()=>{
    let keep=true;
    update(null);peek(null);warn('');
    versions(room,kind).then(r=>{if(keep&&ok())update(r);},e=>{if(keep&&ok())warn(e.message);});
    return ()=>{keep=false;};
  },[kind]);
  async function act(action,item){
    if(!ok()||busy)return;
    warn('');lock(true);
    try{
      if(action==='clear'){
        if(!await confirm({title:'清空拼接？',text:'會清除目前編輯與復原紀錄，已儲存的草稿和圖片會保留。',ok:'清空',danger:true})||!ok())return;
        received(blank());close();return;
      }
      if(action==='remove'){
        if(!await confirm({title:kind==='photo'?'刪除這張圖片？':'刪除這份草稿？',ok:'刪除',danger:true})||!ok())return;
        await remove(room,item);
        if(ok()){update(rows.filter(x=>x.id!==item.id));if(item===photo?.meta)peek(null);}
        return;
      }
      const result=await read(room,item);
      if(!ok())return;
      if(kind==='photo'){
        if(action==='open')peek({file:result,meta:item});
        else download(result,result.name);
      }else{
        if(room.data.peek().dirty&&!await confirm({title:'開啟這份草稿？',text:'目前未儲存的修改會被取代。',ok:'開啟'}))return;
        if(ok()){received(result);room.update({name:item.name});close();}
      }
    }catch(e){if(ok())warn(e.message);}
    finally{if(ok())lock(false);}
  }
  return html`<div class="ls-form">
    <${Pick} label="草稿與相簿" values=${['歷史草稿','本機相簿']} busy=${busy} index=${kind==='draft'?0:1} select=${i=>pick(i?'photo':'draft')}/>
    ${error&&html`<small role="alert">${error}</small>`}
    ${photo&&html`<div class="ls-album">
      <${Photo} file=${photo.file}/>
      <${IconBtn} n="x" label="關閉預覽" onClick=${()=>peek(null)}/>
    </div>`}
    ${!error&&rows&&!rows.length&&html`<small>${kind==='draft'?'還沒有儲存的草稿。':'相簿裡還沒有圖片。'}</small>`}
    ${rows?.map(it=>html`<div class="ls-entry" key=${it.id}>
      <button type="button" disabled=${busy} onClick=${()=>act('open',it)}>
        <b translate="no" dir="auto">${it.name}</b>
        <small translate="no">${new Date(it.at).toLocaleString(locale)} · ${it.width} × ${it.height} · ${size(it.bytes)}</small>
      </button>
      ${kind==='photo'&&html`<${IconBtn} n="download" disabled=${busy} label="下載" onClick=${()=>act('download',it)}/>`}
      <${IconBtn} n="trash" disabled=${busy} label="刪除" onClick=${()=>act('remove',it)}/>
    </div>`)}
    ${(doc.items.length||room.data.peek().past||room.data.peek().future)?html`<${Btn} icon="trash" kind="ghost" disabled=${busy}
      onClick=${()=>act('clear')}>清空拼接</${Btn}>`:null}
  </div>`;
}
