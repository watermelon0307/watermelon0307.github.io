'use strict';
/* Shared form and navigation controls. Actions remain in BLUU's single
   dispatcher, so keyboard, back, screen readers and sheet gestures match. */
Object.assign(IC,{
 time:'<circle cx="12" cy="12" r="9.1"/><path d="M12 6.7V12l3.7 2.2"/>',
 cloud:'<path d="M7.4 18.5h10a4 4 0 0 0 .5-8 6.2 6.2 0 0 0-11.8-2 5.1 5.1 0 0 0 1.3 10Z"/>',
 compare:'<rect x="2.8" y="5" width="7.3" height="14" rx="2.5"/><rect x="13.9" y="5" width="7.3" height="14" rx="2.5"/><path d="M5.4 9h2.1m8.9 0h2.1M5.4 12.5h2.1m8.9 0h2.1"/>',
 star:'<path d="m12 3 3 5.7 6.3.9-4.6 4.6 1.1 6.4-5.8-3-5.8 3 1-6.4-4.5-4.6L9 8.7Z"/>',
 note:'<path d="M9 17V6l11-2v11M9 9l11-2"/><ellipse cx="6" cy="17.6" rx="3" ry="2.6"/><ellipse cx="17" cy="15.6" rx="3" ry="2.6"/>',
 z:'<path d="M4 14h6l-6 6h6M11 4h9l-9 9h9"/>',
 ask:'<path d="M9 9a3 3 0 1 1 4.6 2.5c-.9.6-1.6.8-1.6 2.5M12 17v.2"/><circle cx="12" cy="12" r="9.5"/>',
 bang:'<circle cx="12" cy="12" r="9.5"/><path d="M12 6.6v6.5M12 16v.8"/>',
 petal:'<path d="M5 19C1 7 10 5 20 3c-1 13-5 18-15 16Zm-1 1 11-11"/>',
 flake:'<path d="M12 2v20M3 7l18 10M3 17 21 7M9 4l3 3 3-3M9 20l3-3 3 3M3 11l4-2-1-4m12 0-1 4 4 2M3 13l4 2-1 4m12 0-1-4 4-2"/>',
 plane:'<path d="M3 9.5 9.7 11l6.8-6.7c1.2-1.2 3-1.6 3.9-.7s.5 2.7-.7 3.9L13 14.3 14.5 21l-1.9.5L9.4 16l-4 2.1L3 17l1-3-2-3z"/>',
 suitcase:'<rect x="4" y="6" width="16" height="14" rx="3.5"/><path d="M9 6V3h6v3M8 10v6m8-6v6M8 20v1m8-1v1"/>',
 tripMap:'<path d="m2.8 6 6-2.5 6.4 2.5 6-2.5v14.7l-6 2.3L8.8 18l-6 2.5V6Zm6-2.5V18m6.4-12v14.5"/>',
 pin:'<path d="M19 10c0 4.4-7 11-7 11s-7-6.6-7-11a7 7 0 1 1 14 0z"/><circle cx="12" cy="10" r="2.5"/>',
 wallet:'<rect x="3" y="6.5" width="18" height="14" rx="3"/><path d="M4 7 16 3q2-.5 2 1v2.5m3 5h-5a2 2 0 0 0 0 4h5m-4-2h.01"/>',
 pass:'<path d="M3 13.9a2 2 0 0 0 0-4V6q0-1 1-1h16q1 0 1 1v3.9a2 2 0 0 0 0 4V18q0 1-1 1H4q-1 0-1-1Zm12-8v2m0 3v2m0 3v2M7 10h4m-4 4h2"/>',
 lodge:'<path d="M3 4v16m18 0v-8q0-3-3-3h-6v6M3 15h18"/><circle cx="7.5" cy="10" r="2.2"/>',
 pals:'<circle cx="9" cy="8" r="3.5"/><path d="M2 20c0-8 14-8 14 0m-.5-15a3.5 3.5 0 0 1 0 6.5m1 3q5 0 5 5.5"/>',
 globe:'<circle cx="12" cy="12" r="9"/><ellipse cx="12" cy="12" rx="4" ry="9"/><path d="M3 12h18"/>',
 transit:'<rect x="5" y="3" width="14" height="15.5" rx="4"/><path d="M5 12h14m-11 6-2 3m10-3 2 3M9 15h.1m5.9 0h.1M10 6h4"/>',
 route:'<circle cx="6" cy="17" r="3"/><circle cx="18" cy="6" r="3"/><path d="M9 17h8a2.7 2.7 0 1 0 0-5.4H7A2.7 2.7 0 1 1 7 6h8"/>',
 stampMail:'<rect x="2.5" y="5" width="19" height="14" rx="3"/><path d="m3 7 9 6 9-6"/>',
 stack:'<rect x="3" y="4" width="18" height="16" rx="3"/><path d="M3 12h18m-11-4h4m-4 8h4"/>',
 tapeMeasure:'<path d="m2.5 15.6 13-13 6 6-13 13zM6 12l2 2m1-5 3 3m0-6 2 2"/>',
 careCase:'<rect x="3" y="6.5" width="18" height="14" rx="4"/><path d="M8 6V5q0-2 2-2h4q2 0 2 2v1m-6.8 7.5h5.6M12 10.7v5.6"/>',
 cosmetic:'<path d="M9 6V3h7m-4 0v3M9 9h6q3 0 3 4v5q0 3-3 3H9q-3 0-3-3v-5q0-4 3-4zm0 0V6h6v3M10 15h4"/>',
 flowers:'<path d="M12 13.5V22m0-1q-6 0-6-4 5 0 6 4Zm0-1q6 0 6-4-5 0-6 4ZM9.3 6.5a2.75 2.75 0 1 1 5.4 0c6.6-2 6.6 7.3 0 5a2.75 2.75 0 1 1-5.4 0c-6.6 2.3-6.6-7 0-5"/><circle cx="12" cy="9" r="1.6"/>',
 apps:'<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>',
 game:'<path d="M8 6c-3 0-4.5 3-5.6 10Q2 23 8 17l1-1h6l1 1q6 6 5.6-1C20.5 9 19 6 16 6ZM6 11h4m-2-2v4m7-1h.1m2-2h.1"/>',
 ribbon:'<circle cx="12" cy="9" r="6.5"/><path d="m8 14-2 7 6-3 6 3-2-7M10 9l1.5 1.5L14 7.7"/>',
 cards:'<path d="M14 6 7 4l-4 13 4 1"/><rect x="9" y="6" width="11" height="15" rx="2"/><path d="M12 10h5m-5 4h3"/>',
 safePin:'<path d="M12 2 4 5v6q0 6 8 11 8-5 8-11V5zM8.5 12l2.5 2.5 5-5"/>',
 sunrise:'<path d="M2 17h20M5 20h14M7 17a5 5 0 0 1 10 0M3 10l2 2m14 0 2-2m-9-2V2m-3 3 3-3 3 3"/>',
 download:'<path d="M4 15v4q0 2 2 2h12q2 0 2-2v-4M12 3v12m-5-5 5 5 5-5"/>'
});
const BluuKit=window.BluuKit=(()=>{
 const attr=(name,v=true)=>v===false||v==null?'':v===true?new Raw(' '+name):h` ${new Raw(name)}="${v}"`;
 const label=(n,x,note='')=>h`<label class="fld bkField"><span>${n}</span>${x}${note?h`<small>${note}</small>`:''}</label>`;
 function input(k,n,v='',type='text',o={}){
  return label(n,h`<input type="${type}" class="in" name="${k}" value="${v??''}" autocomplete="off" maxlength="${o.maxlength||120}" placeholder="${o.ph||''}"${attr('min',o.min)}${attr('max',o.max)}${attr('step',o.step)}${attr('data-c',o.change)}${attr('data-i',o.input)}${attr('readonly',!!o.readonly)}${attr('required',!!o.req)}>`,o.note)
 }
 const area=(k,n,v='',ph='',max=1200,rows=3,req=false)=>label(n,h`<textarea class="in" rows="${rows}" name="${k}" placeholder="${ph}" maxlength="${max}"${attr('required',req)}>${v||''}</textarea>`);
 const opts=(arr,current)=>arr.map(a=>{
   const [v,n]=Array.isArray(a)?a:[a,a];
   return h`<option value="${v}"${attr('selected',String(v)===String(current))}>${n}</option>`
 });
 const select=(k,n,arr,current,change='',note='')=>label(n,h`<select class="in" name="${k}"${attr('data-c',change||null)}>${opts(arr,current)}</select>`,note);
 const check=(k,n,yes=false,v='1',change='')=>h`<label class="bkCheck"><input name="${k}" type="checkbox" value="${v}"${attr('checked',!!yes)}${attr('data-c',change||null)}><span>${n}</span></label>`;
 const group=(...fields)=>h`<div class="bkFields">${fields}</div>`;
 const tag=(t,icon='')=>h`<span class="bkTag">${icon?ic(icon):''}${t}</span>`;
 const quiet=(txt,icon='info')=>h`<div class="bkQuiet">${ic(icon)}<span>${txt}</span></div>`;
 const row=(...actions)=>h`<div class="bkRow">${actions}</div>`;
 const empty=(icon,n,tip,act,label)=>h`<div class="bkEmpty"><i>${ic(icon)}</i><h3>${n}</h3><p>${tip}</p>${act?btn(act,label,'s sm','plus'):''}</div>`;
 const validLink=url=>{try{const u=new URL(url);return u.protocol==='https:'&&!u.username&&!u.password&&u.href.length<1500?u.href:''}catch{return ''}};
 const link=(url,name)=>validLink(url)?h`<a href="${validLink(url)}" class="bkLink" target="_blank" rel="noreferrer noopener">${name}${ic('right')}</a>`:'';
 const photo=(s,alt='')=>/^l:p[a-z0-9]+$/.test(s||'')?pimg(s,alt):'';
 const progress=(n,total,label='')=>h`<div class="bkMeter" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuenow="${n}" aria-valuemax="${total||1}"><i style="width:${Math.max(0,Math.min(100,total?n*100/total:0))}%"></i></div>`;
 const update=(msg,close=true)=>{if(close&&Sheet.st.length)Sheet.close();UI.render();if(msg)toast(msg)};
 // Capture the actual DOM for nested confirms to preserve unsaved fields,
 // selected file, scroll position and focus without persisting any draft.
 function form(title,fields,save,opt={}){
  const id=uid('form'),dialog={title,protected:!!opt.protected,context:opt.context,files:[],id,save,
   body:()=>h`<form class="bkForm" id="${id}" data-s="bkSave">${typeof fields==='function'?fields(dialog):fields}<p role="alert" class="bkError"></p></form>`,
   foot:()=>h`${opt.extra?opt.extra(dialog):''}${btn('sub:'+id,opt.button||'儲存','wide',opt.icon||'check')}`,
   capture(){
    const owner=document.getElementById(id);if(owner){dialog.copy=owner;dialog.sc=owner.closest('.body')?.scrollTop||0}
   },
   after(box){
    if(dialog.copy){document.getElementById(id)?.replaceWith(dialog.copy);dialog.copy=null}
    const f=document.getElementById(id);opt.after?.(f,dialog);
    if(dialog.sc)box.querySelector('.body').scrollTop=dialog.sc;
    fillPhotos()
   },
   onClose(){dialog.closed=true;opt.onClose?.(dialog);for(const key of dialog.files)drop(key)}
  };
  Sheet.open(dialog);return dialog
 }
 ACTS.bkSave=async(v,f)=>{
  const dlg=Sheet.top();if(!dlg||dlg.id!==f.getAttribute('id')||dlg.busy)return;
  const m=f.querySelector('.bkError'),button=$('#modal footer button[data-a="sub:'+dlg.id+'"]');
  if(button)button.disabled=true;dlg.busy=true;m.textContent='';
  try{await dlg.save(v,f,dlg)}catch(e){
    if(!dlg.closed){m.textContent=e.name==='AbortError'?'已取消操作。':e.message||'這次沒有儲存，請再試一次。';m.scrollIntoView({block:'nearest'})}
  }finally{dlg.busy=false;if(button)button.disabled=false}
 };
 const uniq=a=>[...new Set(a.filter(Boolean))];
 const ensure=(text,msg='請填寫名稱。')=>{const n=String(text??'').trim();if(!n)throw Error(msg);return n};
 const save=(t,obj)=>{if(!Health.save(t,obj.id,obj))throw Error('本機空間不足，尚未儲存。');return obj};
 const amount=(v,max=1e9,min=0)=>{const n=Number(v);if(!Number.isFinite(n)||n<min||n>max)throw Error('請檢查數值範圍。');return n};
 const num=(key,n,v='',o={})=>input(key,n,v,'number',{min:0,max:1e9,step:'any',...o});
 async function putBlob(blob){
  if(!blob||blob.size>12582912)throw Error('請選擇 12 MB 以內的檔案。');
  const db=await Photo.open();if(!db)throw Error('裝置未開放檔案儲存。');
  const id='l:'+uid('p');
  try{await Photo.store(db,[[id,blob]])}catch{throw Error('無法儲存檔案，請檢查本機空間。')}
  return id
 }
 async function putImage(file,limit=1500){
  if(!file?.type?.startsWith('image/')||file.size>25*1024*1024)throw Error('請選擇 25 MB 以內的圖片。');
  return putBlob(await Photo.shrink(file,limit))
 }
 async function getBlob(id){
  if(!/^l:p[a-z0-9]+$/.test(id||''))return null;
  const db=await Photo.open();if(!db)return null;
  return new Promise(ok=>{const q=db.transaction('p').objectStore('p').get(id);q.onerror=()=>ok(null);q.onsuccess=()=>ok(Photo.unpack(q.result))})
 }
 const pick=(name='ph',text='相片',types='image/*',capture=false)=>label(text,h`<span class="bkPick"><input type="file" name="${name}" accept="${types}"${attr('capture',capture?'environment':null)}><i>${ic(types==='image/*'?'camera':'paper')}</i><b>${types==='image/*'?'拍照或選擇照片':'選擇檔案'}</b><em aria-live="polite"></em></span>`);
 document.addEventListener('change',e=>{
   const el=e.target,host=el?.closest?.('.bkPick');if(!host||el.type!=='file')return;
   const file=el.files?.[0],b=host.querySelector('b'),msg=host.querySelector('em');
   host.classList.toggle('selected',!!file);
   b.textContent=file?'重新選擇':el.accept==='image/*'?'拍照或選擇照片':'選擇檔案';
   msg.textContent=file?file.name:'';
   const prev=host.querySelector('img');if(prev)prev.remove();
   if(file?.type?.match(/^image\/(?:png|gif|jpeg|webp|avif)$/i)&&file.size<20*1024*1024){
     const im=new Image(),url=URL.createObjectURL(file);
     im.alt='';im.decoding='async';
     im.onload=()=>{URL.revokeObjectURL(url);if(host.isConnected&&el.files?.[0]===file)host.querySelector('i')?.append(im)};
     im.onerror=()=>URL.revokeObjectURL(url);im.src=url
   }
 });
 const isPhoto=id=>/^l:p[a-z0-9]+$/.test(id||'');
 function dropMany(ids){
   const files=new Set(ids.filter(isPhoto));
   if(!files.size)return;
   // Scan once, including references in records restored from a backup.
   const matches=JSON.stringify(DB.m).matchAll(/"(l:p[a-z0-9]+)"/g);
   for(const [,id] of matches)files.delete(id);
   for(const id of files)Photo.del(id)
 }
 function drop(id){
  if(isPhoto(id)&&!JSON.stringify(DB.m).includes('"'+id+'"'))Photo.del(id)
 }
 const offline=()=>!navigator.onLine;
 const read=async(url,opt={},ms=15000)=>{
  const ab=new AbortController(),tm=setTimeout(()=>ab.abort(),ms);
  try{
   const response=await fetch(url,{...opt,signal:ab.signal,referrerPolicy:'no-referrer',credentials:'omit',cache:'no-store'});
   if(!response.ok)throw Error();return await response.json()
  }catch{throw Error('無法取得資料，請檢查連線或稍後重試。')}finally{clearTimeout(tm)}
 };
 const csv=rows=>'\ufeff'+rows.map(row=>row.map(v=>{
   let t=String(v??'');if(typeof v!=='number'&&/^[\s]*[=+@-]/.test(t))t="'"+t;
   return '"'+t.replaceAll('"','""')+'"'
 }).join(',')).join('\r\n');
 const saveCSV=(filename,rows)=>saveLocal(filename+'.csv',csv(rows),'text/csv;charset=utf-8');
 const filePick=(current,name='ph',n='加入照片',doc=false)=>h`${current?h`<div class="bkKeep">${photo(current)}${check(name+'Remove','移除原有附件')}</div>`:''}${pick(name,current?'替換附件':n,doc?'image/*,application/pdf':'image/*')}`;
 async function upload(f,o,prev='',key='ph',pdf=false){
  const entry=f.elements[key],file=entry.files[0];
  if(!file)return f.elements[key+'Remove']?.checked?'':prev;
  if(o.closed)throw Error('已關閉');
  if(pdf&&file.type==='application/pdf'&&await file.slice(0,5).text()!=='%PDF-')throw Error('請確認 PDF 檔。');
  const next=pdf&&file.type==='application/pdf'?await putBlob(file):await putImage(file);
  if(o.closed){drop(next);throw Error('已關閉')}
  o.files.push(next);return next
 }
 const fmtDay=(ms=Date.now())=>new Date(ms).toLocaleDateString('zh-TW');
 const balance=(x,d=1)=>Number((+x).toFixed(d));
 const keyOf=(o,k,def='')=>o&&typeof k==='string'&&Object.hasOwn(o,k)?o[k]:def;
 // Keep whole labels visible, even with expanded text or a resized split view.
 let sectionObserver,lastRack;
 // Do not retain table content. Only reuse the most recent geometry when
 // the label widths, viewport, type scale and active section correspond.
 const layoutKey=()=>[UI.tab,innerWidth,document.documentElement.classList.contains('largeText')].join('/');
 function fitSections(){
   if(sectionObserver){sectionObserver.disconnect();sectionObserver=null}
   if(UI.tab!=='travel'&&UI.tab!=='dossier')return;
   const box=$('#page .bkRack'),row=box?.children[1];if(!row?.firstElementChild)return;
   const buttons=[...row.children];
   const chars=Math.max(3,...buttons.map(el=>Array.from(el.textContent.trim()).length));
   const pos=buttons.findIndex(el=>el.getAttribute('aria-pressed')==='true');
   let lastWidth=0,lastEm=0;
   const key=[layoutKey(),buttons.length,chars].join('/');
   const previous=lastRack?.key===key?lastRack:null;
   const mark=()=>{
     const left=row.scrollLeft,begin=left<=1,end=left+row.clientWidth>=row.scrollWidth-1;
     if(box.firstElementChild.disabled!==begin)box.firstElementChild.disabled=begin;
     if(box.lastElementChild.disabled!==end)box.lastElementChild.disabled=end
   };
   function apply(width,em){
     if(lastWidth===width&&lastEm===em)return;
     const first=!lastWidth;
     lastWidth=width;lastEm=em;
     lastRack={key,width,em};
     const count=Math.max(1,Math.min(buttons.length,Math.floor((width+5)/((chars+.6)*em+10))));
     row.style.setProperty('--shown',String(count));
     row.classList.toggle('withIcons',(width+5)/count>(chars+1.3)*Math.max(17,em)+27);
     const start=Math.max(0,Math.min(buttons.length-count,pos-Math.floor((count-1)/2)));
     box.firstElementChild.disabled=start===0;
     box.lastElementChild.disabled=start+count>=buttons.length;
     if(start||!first)row.scrollLeft=start*(width+5)/count
   }
   const fit=()=>{
     if(!row.isConnected)return;
     const width=row.clientWidth;if(!width)return;
     apply(width,Math.max(15,parseFloat(getComputedStyle(buttons[0]).fontSize)||16))
   };
   row.addEventListener('scroll',mark,{passive:true});
   if(window.ResizeObserver){sectionObserver=new ResizeObserver(fit);sectionObserver.observe(row)}
   if(previous&&sectionObserver)apply(previous.width,previous.em);
   else fit()
 }
 function stepSections(direction){
   const row=$('#page .bkRack')?.children[1];if(!row)return;
   row.scrollBy({left:Number(direction)*(row.clientWidth+5),behavior:'instant'})
 }
 return {fitSections,stepSections,fmtDay,keyOf,balance,filePick,upload,csv,saveCSV,progress,attr,label,input,num,area,opts,select,check,group,tag,quiet,row,empty,validLink,link,photo,update,form,uniq,ensure,save,amount,pick,putBlob,getBlob,putImage,isPhoto,drop,dropMany,offline,read};
})();
