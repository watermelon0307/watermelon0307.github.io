// 離線單檔，不讀寫 localStorage、IndexedDB 或其他網頁，也不接收外部程式。
const id=s=>document.getElementById(s);
const host=document.querySelector('.le-proof-stage');
const desk=host.parentElement;
const status=s=>id('status').textContent=s;
const scheme=matchMedia('(prefers-color-scheme:dark)');
function setMode(){document.documentElement.dataset.mode=scheme.matches?'dark':'light';}
setMode();scheme.addEventListener('change',setMode);

async function library(){
  const {sources,notice}=JSON.parse(id('materials').textContent);
  id('materials').remove();id('notice').textContent=notice;
  const urls=new Map();
  for(const [key,source,deps=[]] of sources){
    let code=source;
    for(const path of deps){
      const url=urls.get(path);
      for(const q of ["'",'"'])code=code.replaceAll(q+path+q,JSON.stringify(url));
    }
    urls.set(key,URL.createObjectURL(new Blob([code],{type:'text/javascript'})));
  }
  // 立體預覽在有 WebGL 2 時才載入繪圖引擎。
  return Promise.all(['frame','image','print','stage','glb','history'].map(name=>import(urls.get('./card-'+name+'.mjs'))));
}

const titles=['夜梟','潮汐','花影','雪峰','零錢包','薄荷船','花瓣夢','月光'];
const tones={cheese:'起司黃',caramel:'焦糖',matcha:'薄荷綠',sea:'海藍',taro:'芋紫',strawberry:'草莓粉',cocoa:'可可',gray:'霧灰'};
const surfaces={gloss:'亮面',foil:'珠光',matte:'霧面'};
const ready=()=>({art:4,tint:'cheese',finish:'gloss'});
function pressed(group,key){
  for(const button of id(group).querySelectorAll('button')){
    button.setAttribute('aria-pressed',String(button.dataset.key===String(key)));
  }
}
function buttons(group,select){
  id(group).onclick=e=>{
    const b=e.target.closest('button');
    if(b&&!b.disabled)select(b.dataset.key);
  };
}

async function start(){
  const [{frame,adjust,orient,dimensions,marginOf,setFramed,alignPhoto},{photoFile},{paintPhoto,printFile,makePrints,palette,artFiles},{stage},{packCard},{framing}]=await library();
  let look=ready(),personal=null,view,prints,angle='angle',version=0,busy=false;
  const choose=key=>{angle=key;pressed('angles',key);};
  const engine=()=>id('engine').textContent=host.dataset.engine==='mesh'?'目前以 WebGL 2 顯示立體模型。':
    '目前以分層卡面預覽，下載的 GLB 仍含完整的立體模型。';
  new MutationObserver(engine).observe(host,{attributes:true,attributeFilter:['data-engine']});
  const sync=()=>{
    desk.dataset.finish=look.finish;
    id('card-name').textContent=titles[look.art]||'我的照片';
    host.setAttribute('aria-description',id('card-name').textContent+' · '+surfaces[look.finish]);
    id('personal').hidden=!personal;
    id('personal').querySelector('span').textContent=look.art===-1?'我的照片':'已選照片';
    id('adjust').textContent=look.art===-1?'調整取景':'用這張照片';
    pressed('gallery',look.art);pressed('colors',look.tint);pressed('finishes',look.finish);
  };
  const lock=v=>{
    busy=v;
    id('png').disabled=id('glb').disabled=id('select').disabled=v;
    host.setAttribute('aria-busy',String(v));
  };
  async function render(next,pose=angle||'angle'){
    const request=++version;
    lock(true);status('');
    id('loading').hidden=!!view;
    try{
      const out=await makePrints(next);
      if(version!==request){out.forEach(c=>c.width=0);return;}
      const last=prints;
      view?.destroy();view=null;
      look=next;prints=out;
      sync();choose(pose);
      view=stage(host,prints,look.finish,choose);
      if(pose!=='angle')view.set(pose);
      last?.forEach(c=>c.width=0);
      id('loading').hidden=true;
    }catch{
      if(version!==request)return;
      id('loading').hidden=true;
      status('這張卡面無法載入。請重選插畫或使用較小的 JPG 照片。');
    }finally{
      if(version===request)lock(!view);
    }
  }
  for(const i of [4,5,6,7,0,1,2,3]){
    const b=document.createElement('button');
    b.type='button';b.title=titles[i];b.setAttribute('aria-label',titles[i]);b.dataset.key=i;
    b.style.backgroundImage='url("'+artFiles[i>=4?1:0]+'")';
    b.style.backgroundPosition=(i%2?'100%':'0')+' '+(i%4>=2?'100%':'0');
    b.innerHTML='<svg aria-hidden="true"><use href="#ok"/></svg>';
    id('gallery').append(b);
  }
  for(const [name,title] of Object.entries(tones)){
    const b=document.createElement('button'),[a,c]=palette(name);
    b.type='button';b.title=title;b.setAttribute('aria-label',title);b.dataset.key=name;
    b.style.background='linear-gradient(140deg,'+a+','+c+' 68%)';
    id('colors').append(b);
  }
  buttons('gallery',s=>render({art:Number(s),finish:look.finish,tint:look.tint},angle==='front'?'front':'angle'));
  buttons('colors',s=>render({...look,tint:s},'back'));
  buttons('finishes',s=>render({...look,finish:s}));
  buttons('angles',s=>view?.set(s));
  const input={pointerdown:'begin',pointermove:'move',pointerup:'end',pointercancel:'end',lostpointercapture:'end',keydown:'key'};
  for(const [event,method] of Object.entries(input))host.addEventListener(event,e=>view?.[method](e));
  id('reset').onclick=()=>{
    personal=null;id('personal').hidden=true;
    render(ready(),'angle');
  };
  id('forget').onclick=()=>{
    personal=null;id('personal').hidden=true;
    if(look.art===-1)render({art:4,finish:look.finish,tint:look.tint},'angle');
    id('select').focus();
  };

  // 先在暫存畫布選擇取景。只有套用後才變更立體卡片。
  const crop=id('crop'),cv=id('frame'),ctx=cv.getContext('2d'),down=new Map();
  const ranges=['zoom','x','y'].map(id);
  let draft,image,fileURL,history;
  function preview(){
    ctx.clearRect(0,0,cv.width,cv.height);paintPhoto(ctx,image,draft);
    const {width,height}=dimensions(draft,cv.width,cv.height);
    const inset=marginOf(draft,cv.width,cv.height);
    id('corner').hidden=!draft.framed;
    id('framed').setAttribute('aria-pressed',String(!!draft.framed));
    for(const range of ranges){
      const key=range.id,v=draft[key];
      range.value=v;
      range.disabled=key==='x'?Math.abs(width-cv.width+2*inset)<.1:key==='y'?Math.abs(height-cv.height+2*inset)<.1:false;
      range.nextElementSibling.value=Math.round(v*(key==='zoom'?100:1))+'%';
    }
    id('flip').setAttribute('aria-pressed',String(!!draft.mirror));
    id('undo').disabled=!history.canUndo;
    id('redo').disabled=!history.canRedo;
  }
  function clear(){
    if(fileURL)URL.revokeObjectURL(fileURL);
    down.clear();fileURL=null;draft=null;image=null;history=null;
    ctx.clearRect(0,0,cv.width,cv.height);
  }
  async function edit(picture){
    const n=++version;
    if(!view)return;
    lock(true);status('');
    try{
      const data=await picture;
      if(n!==version)return;
      const img=new Image(),src=URL.createObjectURL(data.source);
      try{
        img.src=src;await img.decode();
      }catch(e){URL.revokeObjectURL(src);throw e;}
      if(n!==version){URL.revokeObjectURL(src);return;}
      fileURL=src;image=img;draft={...data};history=framing(draft);
      preview();crop.showModal();
    }catch(e){
      if(n!==version)return;
      clear();status(e.message?.startsWith('請選擇')?e.message:'這張照片無法開啟，請選 JPG 或 PNG。');
    }finally{if(n===version)lock(false);}
  }
  id('select').onclick=()=>id('photo').click();
  id('photo').onchange=e=>{
    const file=e.target.files[0];e.target.value='';
    if(file&&!busy)edit(photoFile(file).then(({draft:source,...rest})=>({source,...rest})));
  };
  id('adjust').onclick=()=>{if(personal&&!busy)edit(personal);};
  crop.onclose=clear;
  id('cancel').onclick=()=>crop.close();
  id('apply').onclick=()=>{
    personal={source:draft.source,ratio:draft.ratio,...frame(draft)};
    crop.close();
    render({art:-1,finish:look.finish,tint:look.tint,...personal},'angle');
  };
  function apply(values){
    if(!values)return;
    Object.assign(draft,values);
    preview();
  }
  id('rotate').onclick=()=>apply(history.edit(orient(draft,'left')));
  id('flip').onclick=()=>apply(history.edit(orient(draft,'mirror')));
  id('center').onclick=()=>apply(history.edit({...draft,x:50,y:50}));
  id('corner').onclick=()=>apply(history.edit(alignPhoto(draft)));
  id('framed').onclick=()=>apply(history.edit(setFramed(draft,!draft.framed)));
  id('reframe').onclick=()=>apply(history.edit(frame({framed:draft.framed})));
  const step=redo=>{
    down.clear();
    apply(redo?history.redo():history.undo());
  };
  id('undo').onclick=()=>step(false);
  id('redo').onclick=()=>step(true);
  crop.onkeydown=e=>{
    if(e.isComposing||e.altKey||!(e.ctrlKey||e.metaKey))return;
    const key=e.key.toLowerCase();
    if(key!=='z'&&key!=='y')return;
    e.preventDefault();
    step(key==='y'||e.shiftKey);
  };
  for(const el of ranges){
    el.oninput=()=>{
      const next=el.id==='zoom'?adjust(draft,cv.width,cv.height,0,0,el.valueAsNumber/draft.zoom):
        {...draft,[el.id]:el.valueAsNumber};
      apply(history.edit(next,el.id));
    };
    el.onchange=el.onblur=el.onpointercancel=()=>history?.end();
  }
  function move(dx,dy,scale=1,x,y){
    apply(history.edit(adjust(draft,cv.clientWidth,cv.clientHeight,dx,dy,scale,x,y),down.size?'drag':'key'));
  }
  function point(e){
    const box=cv.getBoundingClientRect();
    return {x:e.clientX-box.left,y:e.clientY-box.top};
  }
  function center(){
    const [p,q=p]=down.values();
    return {x:(p.x+q.x)/2,y:(p.y+q.y)/2,d:Math.hypot(p.x-q.x,p.y-q.y)};
  }
  cv.onpointerdown=e=>{
    if(e.button!==0||down.size>=2)return;
    cv.setPointerCapture(e.pointerId);down.set(e.pointerId,point(e));
  };
  cv.onpointermove=e=>{
    if(!down.has(e.pointerId))return;
    const a=center();down.set(e.pointerId,point(e));const b=center();
    move(b.x-a.x,b.y-a.y,a.d>1?b.d/a.d:1,a.x,a.y);
  };
  cv.onpointercancel=cv.onlostpointercapture=cv.onpointerup=e=>{if(down.delete(e.pointerId)&&!down.size)history?.end();};
  cv.onkeyup=cv.onblur=()=>history?.end();
  cv.onkeydown=e=>{
    if(e.ctrlKey||e.metaKey||e.altKey)return;
    if(e.key==='Home'){e.preventDefault();id('center').click();return;}
    const s=e.shiftKey?20:5;
    const v={ArrowLeft:[-s,0],ArrowRight:[s,0],ArrowDown:[0,s],ArrowUp:[0,-s],'+':[0,0,1.1],'-':[0,0,1/1.1]}[e.key];
    if(v){e.preventDefault();move(...v);}
  };

  // 只匯出重新繪製的設計，來源檔案與照片的其他區域不會出現在輸出裡。
  const confirm=id('confirm'),go=id('download');
  let extension;
  function save(kind){
    if(busy||!prints)return;
    extension=kind;
    id('warning').textContent='';
    id('export-title').textContent=kind==='glb'?'下載立體卡片？':'下載正面卡圖？';
    id('description').textContent=kind==='glb'?'GLB · 含正反面、金邊與立體貓掌，可旋轉檢視。':'PNG · 1,264 × 800，保留圓角，方便匯入小金庫。';
    id('sensitive').hidden=!look.source;
    confirm.showModal();
  }
  id('glb').onclick=()=>save('glb');id('png').onclick=()=>save('png');
  id('back').onclick=()=>confirm.close();
  confirm.oncancel=e=>{if(go.disabled)e.preventDefault();};
  go.onclick=async()=>{
    go.disabled=id('back').disabled=true;
    try{
      const [face,reverse]=prints;
      let out=await printFile(face);
      if(extension==='glb'){
        const [a,b]=await Promise.all([out.arrayBuffer(),printFile(reverse).then(x=>x.arrayBuffer())]);
        out=packCard(new Uint8Array(a),new Uint8Array(b),look.finish);
      }
      const url=URL.createObjectURL(out),link=document.createElement('a');
      link.href=url;link.download='cheese-card.'+extension;link.hidden=true;
      document.body.append(link);link.click();link.remove();confirm.close();
      setTimeout(()=>URL.revokeObjectURL(url),60000);
    }catch{id('warning').textContent='無法建立檔案。請關閉不需要的分頁再試。';}
    finally{go.disabled=id('back').disabled=false;}
  };
  await render(look);
}
start().catch(()=>{
  id('loading').textContent='請使用新版 Safari、Chrome 或 Firefox 開啟原始 HTML 檔案。';
});
