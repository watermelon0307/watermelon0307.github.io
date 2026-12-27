import { html,useState } from '../../core/lib.mjs';
import { blobs } from '../../core/blobs.mjs';
import { store } from '../../core/store.mjs';
import { today } from '../../core/time.mjs';
import { Btn,Field,Input,Img,IconBtn,DateField,Area,download,pickFiles,sheet,toast } from '../../core/ui.mjs';
import { Form,Actions,Line,showImage,error } from './common.mjs';
import { visible } from './util.mjs';

// 只在本機展示影像和存取原始檔案，其他格式不載入網頁或 iframe。
const formats={'application/pdf':'.pdf','image/jpeg':'.jpg','image/png':'.png','image/webp':'.webp','image/heic':'.heic'};
export function localDocuments(kind,belongs){
  return store.all(kind,{archived:false}).filter(x=>visible(x)&&belongs(x)).sort((a,b)=>(a.date||'').localeCompare(b.date||''));
}
async function getFile(v){
  const record=await blobs.get(v.blobId);
  if(!record?.blob||!formats[record.blob.type])throw Error('找不到這份文件的原始檔案。');
  return record.blob;
}
async function saveCopy(v){
  try{
    const file=await getFile(v);
    download(file,v.title.replace(/[/\\:*?"<>|\n]/g,'-')+formats[file.type]);
  }catch(e){error(e);}
}
function DocForm({old,config,close}){
  const [v,set]=useState(()=>old||{title:'',note:'',date:config.date||today()});
  const [file,choose]=useState(null),[busy,wait]=useState(false);
  const patch=p=>set(x=>({...x,...p}));
  async function pick(){
    wait(true);
    try{
      const [f]=await pickFiles({accept:Object.keys(formats).join(',')});
      if(!f)return;
      if(!Object.hasOwn(formats,f.type))throw Error('請選取 PDF、JPEG、PNG、WebP 或 HEIC。');
      if(!f.size||f.size>16*1024*1024)throw Error('請選取 16 MB 以內的非空白檔案。');
      choose(f);
      if(!v.title.trim())patch({title:f.name.replace(/\.[^.]+$/,'').slice(0,90)});
    }catch(e){error(e);}finally{wait(false);}
  }
  function check(){
    config.guard?.();
    if(old){
      const d=store.peek(old.id);
      if(!visible(d)||old.version!==d.version)throw Error('檔案已變動，請重新開啟。');
    }
  }
  const commit=async()=>{
    if(!v.title.trim()||!file&&!old?.blobId)throw Error('請填寫名稱及選擇檔案。');
    check();
    const blobId=file?await blobs.put(file,{private:true}):old.blobId;
    try{
      check();
      const x={...config.props,title:v.title.trim(),note:v.note.trim().slice(0,600),date:v.date||null,blobId,
        mime:file?.type||old?.mime,size:file?.size||old?.size};
      if(old)store.update(old.id,x,{label:'編輯文件'});else store.create(config.kind,x,{label:'加入文件'});
    }catch(e){if(file)await blobs.remove(blobId);throw e;}
    close();toast('已保存文件',{undo:true});
  };
  return html`<${Form} commit=${commit}>
    ${old&&previewable(old)&&html`<button type="button" aria-label="放大檢視" onClick=${()=>showImage(old.blobId,old.title)}><${Img} class="lv-figure" id=${old.blobId} alt=${old.title}/></button>`}
    <div class="lv-row"><${Btn} busy=${busy} icon="file-plus" onClick=${pick}>${old||file?'換檔案':'選擇檔案'}</${Btn}>
      ${old&&html`<${Btn} icon="download" onClick=${()=>saveCopy(old)}>另存原檔</${Btn}>`}
      <small>${file?.name||'圖片、PDF · 最多 16 MB'}</small>
    </div>
    <${Field} label="文件名稱"><${Input} value=${v.title} maxlength="90" aria-label="文件名稱" onInput=${title=>patch({title})}/></${Field}>
    <${Field} row label=${config.dateLabel||'日期'}><${DateField} value=${v.date} onChange=${date=>patch({date})}/></${Field}>
    <${Field} label="備註"><${Area} value=${v.note} maxlength="600" onInput=${note=>patch({note})}/></${Field}>
    <small>保存在芝芝的本機資料中。文件不列入 AI 查詢。備份時請妥善保管，避免上傳證件或完整卡號。</small>
    <${Actions} old=${old} close=${close} valid=${!!v.title.trim()&&!!(file||old?.blobId)&&!busy}/>
  </${Form}>`;
}
const previewable=x=>/^image\/(?:jpeg|webp|png|heic)$/.test(x.mime)&&/^blob_[0-9A-Z]{26}$/.test(x.blobId);
export const editDocument=(config,old)=>sheet(({close})=>html`<${DocForm} config=${config} old=${old} close=${close}/>`,
  {title:old?'檢視文件':config.label,icon:'file',size:'m'}).done;
export function Files({config,docs}){
  return html`<section class="lv-card">
    <header><h2>${config.name}</h2><${Btn} kind="primary" size="s" icon="plus" onClick=${()=>editDocument(config)}>${config.label}</${Btn}></header>
    ${docs.length?html`<div class="lv-list">${docs.map(x=>html`<${Line} key=${x.id} title=${x.title} sub=${[x.date,Math.ceil(x.size/1024)+' KB'].filter(Boolean).join(' · ')}
      cover=${previewable(x)&&x.blobId} icon="file-pdf" onClick=${()=>editDocument(config,x)}>
      <${IconBtn} n="download" label=${'下載'+x.title} onClick=${()=>saveCopy(x)}/>
    </${Line}>`)}</div>`:html`<small>${config.empty}</small>`}
  </section>`;
}
