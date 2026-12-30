'use strict';
/* A digital wardrobe for the person's own possessions (separate from
   Bluu's costume rack), home checklists, documents and care logs. */
const BluuHousehold=window.BluuHousehold=(()=>{
 const A=BluuApps,D=BluuDay,J=BluuAgenda,K=BluuKit,T=BluuTravel,H=BluuHome;
 const {input,area,num,select,check,group,row,form,photo,attr,quiet,ensure,uniq}=K;
 const {words,text,dayName,get,app,item,enabled,assert,history,done,fields}=D;
 const nav=['outfits','chores','outdoor','plants','pets','appliances','documents'];
 const homeNav=(k,body,en,extras={})=>D.shell(k,body,{en,nav,...extras});
 const strings=J.basicStrings;
 const handoff=x=>A.allowed('handoff')?jump('agHandoff:'+x.id,'stampMail','加入交接手冊','可編輯後再儲存'):'';
 ACTS.agHandoff=id=>{
    const x=get(id);
    if(!x||!enabled(x.kind)||!A.allowed('handoff'))return;
    const names={chores:'家務',plants:'植物',parcels:'包裹',pets:'寵物照護',appliances:'其他'};
    if(!Object.hasOwn(names,x.kind))return;
    BluuLife.guard(()=>BluuLife.editPass('',{
       book:{group:names[x.kind],area:x.place||'',who:x.who||'',due:D.when(x)||x.d},
       value:x.n,note:words([x.care,x.steps?.join('\n'),x.note],'\n').slice(0,1600)
    }))
 };
 const go=(k,cmd,ico,n,m)=>A.allowed(k)?jump(cmd,ico,n,m):'';
 D.page('chores',()=>J.taskList('chores',{nav,en:'HOUSEWORK',actions:h`
   ${go('linenCare','go:routine:linen','cloud','寢具清潔')}
   ${go('supplies','go:storage:stock','hmRack','用品與補貨')}
   ${go('last','go:days:last','time','家務歷史')}
   ${go('handoff','lifeList:handoff','stampMail','交接手冊')}`}));
 function bring(d){
   if(!enabled('agenda'))return [];
   return D.onDay(d).filter(x=>x.kind==='agenda'&&x.bring&&!done(x,d)).sort(D.dateSort)
 }
 const packing=d=>uniq(bring(d).flatMap(x=>D.lines(x.bring)));
 ACTS.dyBring=d=>{
   if(!T.date(d)||!enabled('agenda'))return;
   const rows=packing(d);if(!rows.length)return toast('沒有要帶的物品');
   D.edit('outdoor','',{d,n:dayName(d)+'出門',steps:rows.slice(0,80)},{notice:rows.length>80?'帶入前 80 項，請核對':'已合併重複物品'})
 };
 function tripLists(){
   if(!A.allowed('travel')||BluuSpace.privateView())return '';
   const next=T.list().filter(p=>!p.archived&&p.end>=today()).sort((a,b)=>a.start.localeCompare(b.start))[0];
   return next?jump('go:travel:pack:'+next.id,'suitcase','旅行行李箱',next.name):''
 }
 D.page('outdoor',()=>J.taskList('outdoor',{nav,en:'ON THE GO',ph:'建立每天都能用的清單',actions:h`
    ${BluuSpace.privateView()?'':jump('outPrep:'+today(),'suitcase','出門準備','整合行程、衣物和行李')}
    ${window.BluuLiving?.shortcuts()||''}
    ${BluuSpace.privateView()?'':[today(),T.shift(today(),1)].map(d=>{
        const rows=bring(d);if(!rows.length)return '';
        return h`${head2(dayName(d)+'要帶的物品',rows.length>1?'dyBring:'+d:'','合併清單')}
           ${rows.map(x=>jump('agPack:'+x.id+':'+d,'check',x.n,D.lines(x.bring).join('、')))}`
    })}
    ${go('agenda','go:days:agenda','cal','日程','把日程的物品帶進清單')}
    ${tripLists()}`}));
 const photoTile=(x,more='')=>h`<button class="dyTile" data-a="dyView:${x.id}"><i>${D.art(x)}</i><b>${x.n}</b>${more?h`<small>${more}</small>`:''}</button>`;
 const gallery=(k,test,caption,empty,sort=(a,b)=>b.updated-a.updated)=>{
   const s=D.state(k);
   return D.list(k,()=>{
     const rows=D.choose(k,{filter:x=>test(x,s.filter),q:s.q,order:sort});
     return D.limited(k,rows,list=>list.length?h`<div class="dyGallery">${list.map(x=>photoTile(x,caption(x)))}</div>`:empty())
   })
 };
 // Flood only from border colours resembling the selected corner. Separated
 // whites (prints, labels, lace) remain in the garment. Never send a file.
 function clearEdge(raw,w,h,threshold,start=0){
   const a=new Uint8ClampedArray(raw),seen=new Uint8Array(w*h),queue=new Uint32Array(w*h);
   let read=0,tail=0;
   const at=4*start,r=a[at],g=a[at+1],b=a[at+2],tol=threshold*threshold*3;
   const probe=i=>{
      if(seen[i])return;
      seen[i]=1;
      const p=i*4,dist=(a[p]-r)**2+(a[p+1]-g)**2+(a[p+2]-b)**2;
      if(a[p+3]>5&&dist>tol)return;
      if(dist<=tol*.6||a[p+3]<=5)a[p+3]=0;
      else a[p+3]=Math.round(a[p+3]*(dist/tol-.6)*2.5);
      queue[tail++]=i
   };
   for(let x=0;x<w;x++){probe(x);probe((h-1)*w+x)}
   for(let y=1;y<h-1;y++){probe(y*w);probe(y*w+w-1)}
   while(read<tail){
     const i=queue[read++],x=i%w;
     if(x)probe(i-1);if(x<w-1)probe(i+1);
     if(i>=w)probe(i-w);if(i<w*(h-1))probe(i+w)
   }
   return a
 }
 const cutField=()=>h`<div class="dhCut" hidden>
   ${check('cut','純色背景去背')}
   <div class="dhKnobs" hidden><label>容許色差<input type="range" min="5" max="110" name="strength" value="37"></label>
   ${select('corner','背景取色',[['0','左上'],['1','右上'],['2','左下'],['3','右下']],'0')}</div>
   <canvas width="1" height="1" aria-label="衣物去背預覽"></canvas>
   <small role="status">建議使用純色背景</small></div>`;
 function cutSetup(f,o){
   const box=f.querySelector('.dhCut'),canvas=box.querySelector('canvas'),knobs=box.querySelector('.dhKnobs'),msg=box.querySelector('small');
   const ctx=canvas.getContext('2d',{willReadFrequently:true}),el=f.elements;
   let raw=null,frame=0,request=0;
   const draw=()=>{
      cancelAnimationFrame(frame);
      if(!raw||o.closed)return;
      const {width:w,height:h}=canvas;
      knobs.hidden=!el.cut.checked;
      if(el.cut.checked){
        const from=[0,w-1,w*(h-1),w*h-1][+el.corner.value];
        const data=clearEdge(raw.data,w,h,+el.strength.value,from);
        const visible=data.some((v,i)=>i%4===3&&v>210);
        msg.textContent=visible?'儲存前先核對邊緣':'請降低色差或更換取色角落';
        o.emptyMask=!visible;
        ctx.putImageData(new ImageData(data,w,h),0,0)
      }else{
        ctx.putImageData(raw,0,0);msg.textContent='純色背景效果更好';o.emptyMask=false
      }
   };
   o.draw=draw;
   const load=async()=>{
      const file=el.ph.files?.[0],token=++request;
      raw=null;o.image=null;box.hidden=!file;
      if(!file)return;
      canvas.hidden=true;el.cut.disabled=true;msg.textContent='載入圖片中…';
      if(!/^image\/(?:png|jpeg|avif|webp|gif)$/i.test(file.type)||file.size>25*1024*1024){msg.textContent='請選 25 MB 內的常見圖片';return}
      const url=URL.createObjectURL(file);
      try{
         const im=await loadImg(url);if(o.closed||request!==token)return;
         const scale=Math.min(1,1200/Math.max(im.width,im.height));
         canvas.width=Math.max(1,Math.round(im.width*scale));canvas.height=Math.max(1,Math.round(im.height*scale));
         ctx.drawImage(im,0,0,canvas.width,canvas.height);
         raw=ctx.getImageData(0,0,canvas.width,canvas.height);
         el.cut.disabled=false;canvas.hidden=false;o.image=file;draw()
      }catch{msg.textContent='無法預覽，請換一張圖片'}finally{URL.revokeObjectURL(url)}
   };
   el.ph.addEventListener('change',load);
   for(const el2 of [el.cut,el.corner,el.strength])el2.addEventListener('input',()=>{cancelAnimationFrame(frame);frame=requestAnimationFrame(draw)});
   o.release=()=>{request++;cancelAnimationFrame(frame);canvas.width=canvas.height=1;raw=null;o.image=null}
 }
 async function upload(f,o,x){
   const file=f.elements.ph.files[0];
   if(!file)return f.elements.phRemove?.checked?'':x.photo;
   if(!f.elements.cut.checked)return K.upload(f,o,x.photo);
   assert(o.image===file,'請等候去背預覽');o.draw();assert(!o.emptyMask,'請調整去背範圍');
   const blob=await new Promise(resolve=>f.querySelector('.dhCut canvas').toBlob(resolve,'image/png'));
   assert(blob&&file===f.elements.ph.files[0]&&!o.closed,'請重新確認預覽');
   const key=await K.putBlob(blob);
   if(o.closed||file!==f.elements.ph.files[0]){K.drop(key);D.fail('請重新確認預覽')}
   o.files.push(key);return key
 }
 const clothes=['上衣','下身','外套','連身','鞋子','包包','配件','其他'],laundry=['乾淨','待洗','清洗中','待晾乾','收起來'];
 const outfitSets=()=>D.all('ensemble');
 const datesFor=x=>D.index().past.get(x.id)?.find(e=>e.op==='wear')?.d||'';
 const wardrobeIcon='jumper jeans duffle dress sneaker satchel sunhat folded'.split(' ');
 D.define('outfits',{title:'衣物',art:x=>img('dy_'+(wardrobeIcon[clothes.indexOf(x.category)]||'wardrobe')),name:'衣物名稱',date:'入櫃日期',example:'例　天空藍襯衫',photo:true,showImage:true,
   first:x=>group(select('category','類別',clothes,x.category),select('wash','狀態',laundry,x.wash)),
   body:x=>h`${group(input('brand','品牌',x.brand),input('size','尺寸',x.size))}
     ${group(input('color','顏色',x.color),select('season','季節',['四季','春秋','夏天','冬天'],x.season))}
     ${input('place','收納位置',x.place)}${input('label','洗標',x.label,'text',{ph:'請以衣物標示為準'})}`,
   imageEdit:cutField,upload,bind:cutSetup,
   read:v=>({brand:text(v.brand),category:v.category,wash:v.wash,size:text(v.size),season:v.season,color:text(v.color),place:text(v.place),label:text(v.label,120)}),
   valid:x=>clothes.includes(x.category)&&laundry.includes(x.wash)&&strings(x,['brand','size','season','color','place','label']),
   caption:x=>words([x.category,x.color,x.wash]),blocked:x=>outfitSets().some(a=>a.parts.includes(x.id))?'請先從穿搭中移除這件衣物':'',
   details:x=>[['品牌',x.brand],['尺寸',x.size],['季節',x.season],['位置',x.place],['洗標',x.label],['上次穿著',datesFor(x)]],
   actions:x=>h`${row(btn('dhWear:'+x.id,'今天穿過','s sm','shirt'),btn('dhMatch:'+x.id,'加入穿搭','s sm','plus'))}
      ${head2('洗衣狀態')}<div class="chips">${laundry.map((n,i)=>chip('dhWash:'+x.id+':'+i,n,x.wash===n))}</div>`
 });
 const clothesBy=id=>get(id)?.kind==='outfits'?get(id):null;
 const setPieces=x=>x.parts.map(clothesBy).filter(Boolean);
 // The draft owns the complete selection. The rack is a filtered, paged
 // viewport. Only explicit save can link the garments to a date.
 const rackDrafts=new WeakMap();
 const rackTools=()=>h`<div class="wbDay">${['今天','明天'].map((n,i)=>h`<button type="button" data-weave="day" data-key="${i}">${n}</button>`)}</div>`;
 const board=()=>h`<section class="wbBoard" aria-label="搭配單品">
    <div class="wbBar"><b>挑選單品</b><output aria-live="polite"></output>
      <button type="button" data-weave="undo" hidden>還原</button>
      <button type="button" data-weave="suggest">${ic('spark')}<span>幫我搭</span></button></div>
    <div class="wbPinned"></div>
    <div class="wbFind">
      <label>${ic('search')}<input type="search" placeholder="衣物、顏色、季節" maxlength="120" aria-label="找單品" autocomplete="off"></label>
      <button type="button" data-weave="clean" aria-pressed="false">可以穿</button>
    </div>
    <div class="wbKinds" role="group" aria-label="單品分類"></div>
    <div class="dhPick"></div>
    <button type="button" data-weave="more" class="btn s sm" hidden>更多單品</button>
   </section>`;
 function bindBoard(f,o,x){
   const el=f.querySelector('.wbBoard'),rack=el.querySelector('.dhPick'),pin=el.querySelector('.wbPinned');
   const kind=el.querySelector('.wbKinds'),q=el.querySelector('input[type=search]'),dt=f.elements.d;
   const more=el.querySelector('[data-weave=more]'),now=el.querySelector('output'),sug=el.querySelector('[data-weave=suggest]');
   const all=D.all('outfits'),byId=new Map(all.map(v=>[v.id,v])),parts=new Set(x.parts||[]);
   const cats=clothes.filter(k=>all.some(a=>a.category===k)),terms=new Map();
   const valid=g=>byId.has(g)&&byId.get(g)===clothesBy(g);
   let tab='',clean=false,limit=18,before=null,rotation=0,frame=0;
   rackDrafts.set(f,()=>{
      const selected=[...parts];
      assert(selected.length&&selected.length<=32,'選擇 1 到 32 件衣物');
      assert(selected.every(valid),'單品已更新，請重新選擇');
      return selected
   });
   const update=()=>{
      const entries=[...parts].map(id=>byId.get(id)),date=dt.value;
      const concern=entries.filter(g=>g&&T.date(date)&&!readyCloth(g,date)).length;
      now.textContent=words([entries.length+' 件',concern?concern+' 件待確認':'']);
      pin.hidden=!entries.length;
      pin.innerHTML=val(h`${entries.map((g,i)=>{
         const name=g?.n||'單品已移除';
         const wait=g&&T.date(date)&&!readyCloth(g,date);
         return h`<button type="button" data-weave="unpin" data-key="${i}" aria-label="移除${name}">
            ${g?D.art(g):ic('shirt')}<b>${ic('x')}</b>
            <span>${name}</span>${wait?h`<small>${g.d>date?'尚未入櫃':g.wash}</small>`:''}
         </button>`
      })}`);
      el.querySelector('[data-weave=undo]').hidden=!before;
      sug.querySelector('span').textContent=before?'換一套':parts.size?'補單品':'幫我搭';
      for(const b of f.querySelectorAll('.wbDay button'))b.setAttribute('aria-pressed',String(T.shift(today(),+b.dataset.key)===date));
      for(const b of kind.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.key===tab));
      for(const chk of rack.querySelectorAll('input'))chk.checked=parts.has(chk.value);
      fillPhotos()
   };
   function list(){
      cancelAnimationFrame(frame);
      const chunks=BluuFind.terms(q.value),d=dt.value;
      const filtered=all.filter(g=>{
        if(tab&&g.category!==tab||clean&&(!T.date(d)||!readyCloth(g,d)))return false;
        if(!chunks.length)return true;
        if(!terms.has(g))terms.set(g,{title:g.n,detail:D.findText(g)});
        return BluuFind.match(terms.get(g),chunks)
      });
      rack.innerHTML=val(h`${filtered.length?filtered.slice(0,limit).map(g=>h`<label><input type="checkbox" name="pieces" value="${g.id}"${attr('checked',parts.has(g.id))}>
        ${D.art(g)}<span>${g.n}<small>${words([g.color,g.wash])}</small></span></label>`):h`<p class="agNone">沒有相符的單品</p>`}`);
      more.hidden=filtered.length<=limit;
      update()
   }
   kind.innerHTML=val(h`${['',...cats].map(k=>h`<button type="button" data-weave="tab" data-key="${k}">${k||'全部'}</button>`)}`);
   function manual(){
      before=null;rotation=0;
      update()
   }
   function redate(){
      manual();
      if(clean)list()
   }
   function suggest(){
      if(!T.date(dt.value))return toast('請先選好日期');
      if(BluuSpace.privateView()||!enabled('outfits'))return toast('請先確認隱私設定');
      const base=before||new Set(parts),locked=new Set([...base].map(id=>byId.get(id)?.category));
      const alt=BluuOuting.closet(dt.value,null,'',rotation,locked);
      const rows=alt.parts.filter(v=>valid(v.id));
      if(!rows.length)return toast(alt.count?'保留你選好的單品':'沒有可搭配的乾淨衣物');
      if(base.size+rows.length>32)return toast('一套最多 32 件');
      if(before&&rows.length+base.size===parts.size&&rows.every(v=>parts.has(v.id))){
        return toast('目前只有這組搭配')
      }
      if(!before)before=base;
      rotation++;
      parts.clear();for(const key of base)parts.add(key);
      for(const g of rows)parts.add(g.id);
      update()
   }
   f.addEventListener('click',e=>{
     const b=e.target.closest('[data-weave]');if(!b||o.closed||Sheet.top()!==o)return;
     const a=b.dataset.weave,k=b.dataset.key;
     if(a==='day'){dt.value=T.shift(today(),+k);redate()}
     if(a==='tab'){
        tab=k;limit=18;list();
        const rail=kind.getBoundingClientRect(),r=b.getBoundingClientRect();
        if(r.left<rail.left+3||r.right>rail.right-3)
          kind.scrollLeft+=(r.left+r.right-rail.left-rail.right)/2
     }
     if(a==='clean'){clean=!clean;b.setAttribute('aria-pressed',String(clean));limit=18;list()}
     if(a==='more'){
        const offset=limit;limit+=18;list();
        rack.querySelectorAll('input')[offset]?.focus()
     }
     if(a==='suggest')suggest();
     if(a==='undo'&&before){
        parts.clear();for(const key of before)parts.add(key);
        manual();sug.focus({preventScroll:true})
     }
     if(a==='unpin'){
        const next=+k;
        parts.delete([...parts][next]);manual();
        (pin.children[Math.min(next,parts.size-1)]||sug).focus({preventScroll:true})
     }
   });
   rack.addEventListener('change',e=>{
     const b=e.target;
     if(b.name!=='pieces')return;
     if(b.checked&&parts.size>=32){b.checked=false;toast('一套最多 32 件');return}
     if(b.checked)parts.add(b.value);else parts.delete(b.value);
     manual()
   });
   dt.addEventListener('input',redate);
   q.addEventListener('input',()=>{limit=18;cancelAnimationFrame(frame);frame=requestAnimationFrame(list)});
   q.addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.isComposing){e.preventDefault();list();q.blur()}});
   o.release=()=>{cancelAnimationFrame(frame);rackDrafts.delete(f)};
   list()
 }
 D.define('ensemble',{title:'穿搭',app:'outfits',name:'穿搭名稱',date:'穿搭日期',example:'例　雨天出門',agenda:true,reminders:true,
   beside:rackTools,body:board,bind:bindBoard,
   saved:x=>{if(canPlan()&&D.state('outfits').wearDay)rackSaved(x)},
   read:(v,f)=>({parts:rackDrafts.get(f)()}),
   valid:x=>Array.isArray(x.parts)&&x.parts.length>0&&x.parts.length<=32&&new Set(x.parts).size===x.parts.length&&x.parts.every(T.validId),
   caption:x=>words([dayName(x.d),x.parts.length+' 件']),
   content:x=>h`<div class="dyStack">${setPieces(x).map(y=>item(y))}</div>`,
   complete:(x,d)=>history(x,'wear').some(e=>e.d===d),
   actions:x=>btn('wbAgain:'+x.id,'排到別天','s wide','cal'),
   foot:x=>btn('dhWear:'+x.id,'今天穿過','wide','shirt')
 });
 ACTS.dhMatch=id=>{
   if(!D.all('outfits').length)return D.edit('outfits','',{}, {notice:'先加入第一件衣物',show:true});
   D.edit('ensemble','',{parts:T.validId(id)?[id]:[]},{saved:rackSaved})
 };
 ACTS.dhWash=(id,i)=>{
   const x=clothesBy(id),wash=laundry[i];if(!x||!wash||x.wash===wash)return;
   D.mark(x,'wash','衣物'+wash,{},{wash})
 };
 ACTS.dhWear=id=>{
    const x=get(id);if(!enabled('outfits')||!['outfits','ensemble'].includes(x?.kind))return;
    const rows=x.kind==='ensemble'?[x,...setPieces(x)]:[x];
    if(x.parts&&rows.length!==x.parts.length+1)return toast('請先更新穿搭');
    const writes=rows.filter(z=>datesFor(z)!==today()).map(z=>{
      const a=D.event(z,'wear','穿過了');return [D.evtKey(a),a]
    });
    if(!writes.length)return toast('今天已經記過了');
    if(DB.commit(writes,{title:'記下今日穿搭',toast:'已記下穿搭'}))D.update();else toast('無法儲存')
 };
 // Keep laundry separate from wearing and from actual planned outfits.
 // Select across local filters; a single commit updates statuses and events.
 const inWash=x=>laundry.slice(1,4).includes(x.wash);
 const readyCloth=(x,d)=>x.wash===laundry[0]&&x.d<=d;
 const clothesSort={
     newest:['最近更新',(a,b)=>b.updated-a.updated],
     older:['較久沒穿',(a,b)=>datesFor(a).localeCompare(datesFor(b))||a.d.localeCompare(b.d)],
     name:['名稱',(a,b)=>a.n.localeCompare(b.n,'zh-Hant')]
 };
 ACTS.dhBatch=()=>{
   if(!enabled('outfits'))return;
   const all=D.all('outfits').sort(clothesSort.newest[1]),picked=new Map();
   if(!all.length)return D.edit('outfits');
   const box=()=>$('#modal .dhLaundry');
   let state=inWashCount()?'dirty':'',q='',limit=24;
   function inWashCount(){return all.filter(inWash).length}
   function show(){
     const terms=BluuFind.terms(q);
     const rows=all.filter(x=>(state===''||state==='dirty'&&inWash(x)||state==='picked'&&picked.has(x.id)||x.wash===state)&&
       (!terms.length||BluuFind.match({title:x.n,detail:D.findText(x)},terms)));
     return h`<div class="dhBunch">${rows.slice(0,limit).map(x=>h`<button type="button" aria-pressed="${picked.has(x.id)}" data-a="dhTake:${x.id}">${D.art(x)}<span>${x.n}<small>${words([x.color,x.wash])}</small></span><i>${ic('check')}</i></button>`)}
       ${rows.length>limit?h`<button type="button" class="btn s sm wide" data-a="dhExtend">更多衣物 · ${rows.length-limit}</button>`:rows.length?'':h`<p class="agNone">${state==='picked'?'還沒選衣物':'沒有符合的衣物'}</p>`}
      </div>`
   }
   const filters=()=>h`<div class="chips dhWashTabs">${[['','全部'],['picked','已選'],['dirty','需處理'],...laundry.map(t=>[t,t])].map(([v,n])=>chip('dhShowWash:'+v,n,state===v))}</div>`;
   const o={title:'整理衣物',protected:true,dyWash:true,
     body:()=>h`<section class="dhLaundry"><label class="apFind">${ic('search')}<input type="search" data-i="dhWashFind" value="${q}" placeholder="找衣物、顏色或季節" aria-label="搜尋衣物"></label>
       ${filters()}${show()}</section>`,
     foot:()=>h`<button class="btn wide" data-a="dhReview" ${attr('disabled',!picked.size)}>查看選取 · ${picked.size} 件</button>`,
     after:fillPhotos,
     redraw(){
       const host=box();if(!host)return;
       const before=document.activeElement?.dataset?.a;
       $('.dhBunch',host).outerHTML=val(show());
       const next=$('#modal [data-a=dhReview]');next.disabled=!picked.size;next.textContent='查看選取 · '+picked.size+' 件';
       if(before)$$('button',host).find(b=>b.dataset.a===before)?.focus({preventScroll:true});
       fillPhotos()
     },
     more(){limit+=24;this.redraw()},
     find(v){q=v;limit=24;this.redraw()},
     group(v){
        if(!['','picked','dirty',...laundry].includes(v))return;
        state=v;limit=24;
        for(const b of $$('.dhWashTabs button',box()))b.setAttribute('aria-pressed',b.dataset.a==='dhShowWash:'+v);
        this.redraw()
     },
     choose(id){
        const x=clothesBy(id);if(!x||!enabled('outfits'))return toast('找不到這件衣物');
        if(picked.has(id))picked.delete(id);
        else if(picked.size>=48)return toast('一次最多 48 件');
        else picked.set(id,x);
        if(state==='picked')return this.redraw();
        const b=$$('.dhBunch button',box()).find(n=>n.dataset.a==='dhTake:'+id);
        if(b)b.setAttribute('aria-pressed',picked.has(id));
        const next=$('#modal [data-a=dhReview]');next.disabled=!picked.size;next.textContent='查看選取 · '+picked.size+' 件'
     },
     review(){
        const selected=[...picked.values()];if(!selected.length)return;
        const base=selected.every(x=>x.wash===selected[0].wash)?laundry.indexOf(selected[0].wash):-1;
        const target=base<0?'':laundry[base>=3?0:base+1];
        form('更新 '+selected.length+' 件衣物',()=>h`<div class="dhMove">
          ${img('dy_laundry')}${select('wash','改為',[['','選擇狀態'],...laundry],target)}
          </div><div class="dhCheck">${selected.map(x=>h`<div>${D.art(x)}<span>${x.n}</span><small>${x.wash}</small></div>`)}</div>`,
          v=>{
            assert(enabled('outfits')&&selected.every(x=>x===clothesBy(x.id)),'衣物有更新，請重新選取');
            assert(laundry.includes(v.wash),'請選擇狀態');
            const changes=[];
            for(const x of selected){
               if(x.wash===v.wash)continue;
               const next={...x,wash:v.wash,updated:Date.now()},ev=D.event(x,'wash','衣物'+v.wash);
               assert(D.valid('lifeEntry',next.id,next)&&D.valid('lifeEvent',ev.id,ev),'請重新檢查衣物');
               changes.push(['lifeEntry/'+x.id,next],[D.evtKey(ev),ev])
            }
            assert(changes.length,'衣物已經是這個狀態');
            assert(DB.commit(changes,{title:'更新洗衣狀態',toast:'更新了 '+changes.length/2+' 件衣物'}),'沒有儲存，請檢查空間');
            Sheet.close();if(Sheet.top()===o)Sheet.close();D.update()
          },{button:'確認更新',protected:true})
     }
   };
   Sheet.open(o)
 };
 const washing=()=>Sheet.top()?.dyWash?Sheet.top():null;
 ACTS.dhWashFind=q=>washing()?.find(q);
 ACTS.dhTake=id=>washing()?.choose(id);
 ACTS.dhReview=()=>washing()?.review();
 ACTS.dhExtend=()=>washing()?.more();
 ACTS.dhShowWash=k=>washing()?.group(k);
 ACTS.dhSort=v=>{
    if(!Object.hasOwn(clothesSort,v))return;
    Object.assign(D.state('outfits'),{sort:v,limit:32});D.redraw('outfits')
 };
 // Use the same local dates as the agenda. A planned look is never a
 // wear record. Day changes never consume, move or mark a garment as washed.
 const wardrobeOpen=()=>UI.tab==='days'&&UI.sub==='outfits'&&enabled('outfits')&&!BluuSpace.privateView();
 const canPlan=()=>wardrobeOpen()&&D.state('outfits').filter==='sets';
 const setDay=d=>{
   if(!canPlan()||d&&!T.date(d))return;
   const s=D.state('outfits');s.wearDay=d;s.limit=32;
   D.redraw('outfits');
   ($('.wbStrip [aria-pressed=true]')||$('.wbRail [data-a=wbCalendar]'))?.focus({preventScroll:true})
 };
 ACTS.wbDay=d=>setDay(typeof d==='string'?d:'');
 ACTS.wbSlide=n=>{
   if(!canPlan()||![-1,1].includes(+n))return;
   setDay(T.shift(D.state('outfits').wearDay||today(),7*n))
 };
 ACTS.wbCalendar=()=>{
   if(!canPlan())return;
   const focus=D.state('outfits').wearDay||today();
   form('穿搭日曆',()=>h`<div class="brMonth"></div>${input('d','日期',focus,'date',{req:true})}`,v=>{
      assert(T.date(v.d)&&canPlan(),'請檢查日期');
      Sheet.close();setDay(v.d)
   },{button:'查看',protected:true,after:f=>BluuBreeze.month(f,{scope:'穿搭安排',read:(a,b)=>D.range(a,b).filter(x=>x.kind==='ensemble'&&a<=x.d&&x.d<=b).map(x=>x.d)})})
 };
 const rackSaved=x=>Object.assign(D.state('outfits'),{filter:'sets',wearDay:x.d,q:'',limit:32});
 ACTS.wbAgain=id=>{
    if(!enabled('outfits'))return;
    const x=get(id);if(x?.kind!=='ensemble'||x.parts.some(key=>!clothesBy(key)))return toast('請先確認單品');
    // Preserve the original look. Its note, reminders and history are private
    // to the old date and aren't a starting point for a new entry.
    const d=T.shift(x.d>=today()?x.d:today(),1);
    D.edit('ensemble','',{parts:x.parts.slice(),n:x.n,d:T.date(d)?d:today()},{
       notice:'另存穿搭，保留原本安排',closeAll:true,show:true,saved:rackSaved})
 };
 ACTS.wbPlan=d=>{
    if(!canPlan()||!T.date(d))return;
    D.edit('ensemble','',{n:dayName(d)+'的穿搭',d},{saved:rackSaved})
 };
 function wearDays(s){
   const selected=s.wearDay||'',d=selected||today(),idx=D.index();
   const day=T.shift(d,-((new Date(d+'T12:00:00Z').getUTCDay()+6)%7));
   const end=T.shift(day,6),short=t=>Number(t.slice(5,7))+'/'+Number(t.slice(8));
   const seen=new Set();
   for(const x of idx.eventDates.get(d)||[])if(x.kind==='outfits'&&x.op==='wear'&&clothesBy(x.ref))seen.add(x.ref);
   const when=selected?dayName(d):'全部穿搭';
   return h`<section class="wbRail">
     <div class="wbTop"><button data-a="wbCalendar" aria-label="穿搭日曆">${ic('cal')}${short(day)} – ${short(end)}${ic('vCaret')}</button>
       ${selected?h`<button data-a="wbDay">全部</button>`:''}
       ${icoBtn('wbSlide:-1','left','上一週')}${icoBtn('wbSlide:1','right','下一週')}</div>
     <div class="wbStrip" role="group" aria-label="本週穿搭">
       ${Array.from({length:7},(_,i)=>{
          const at=T.shift(day,i),w='一二三四五六日'[i];
          const plans=(idx.dates.get(at)||[]).filter(x=>x.kind==='ensemble'),g=plans.length&&clothesBy(plans[0].parts[0]);
          return h`<button data-a="wbDay:${at}"${attr('aria-current',at===today()?'date':null)}
            aria-label="${at} 星期${w}，${plans.length} 套" aria-pressed="${at===selected}"${attr('disabled',!T.date(at))}>
            <span>${at===today()?'今':w}</span><b>${+at.slice(8)}</b>
            <i>${g?D.art(g):'·'}</i>
          </button>`
       })}
     </div>
     <div class="wbFoot"><b>${when}</b>${selected&&seen.size?h`<small>穿過 ${seen.size} 件</small>`:''}
       ${btn('wbPlan:'+d,selected?'安排穿搭':'安排今天','s sm','plus')}</div>
   </section>`
 }
 D.page('outfits',()=>{
   const k='outfits',cl=D.all(k),s=D.state(k),hide=BluuSpace.privateView();
   const d=today(),dirty=cl.filter(inWash).length,ready=cl.filter(x=>readyCloth(x,d)).length,sets=outfitSets();
   const panel=(v,n,count)=>h`<button data-a="dyFilter:outfits:${v}" aria-pressed="${(s.filter||'')===v}"><b>${count}</b><small>${n}</small></button>`;
   return homeNav(k,h`<div class="dhWard">
    <div class="dhDisplay">
     <section class="dyHero">${img('dy_hangers')}<div>
       <small>我的衣櫃</small><strong>${cl.length?cl.length+' 件衣物':'收好喜歡的衣服'}</strong>
       ${cl.length?btn('dhMatch','搭一套','sm','shirt'):btn('dyNew:outfits','放入衣櫃','sm','plus')}
      </div></section>
     ${cl.length?h`<div class="dhSteps">${panel('ready','可以穿',ready)}${panel('dirty','洗衣',dirty)}${panel('sets','穿搭',sets.length)}</div>`:''}
    </div>
    <div class="dhBar">
     ${cl.length?h`<button data-a="dhBatch">${img('dy_laundry')}洗衣籃</button>`:''}
     ${cl.length&&!hide?h`<button data-a="outPrep:${d}:outfits">${img('dy_wardrobe')}穿搭提案</button>`:''}
     ${A.allowed('sizes')?h`<button data-a="go:storage:size">${img('dy_jeans')}尺寸庫</button>`:''}
    </div>
    ${cl.length&&s.filter==='sets'?h`<div class="wbSearch">${btn('dyFilter:outfits:','單品','s sm','left')}${D.filter(k,[],true,'找穿搭或單品')}</div>`:
       cl.length?D.filter(k,[['','全部'],['today','今天穿過'],...clothes],true,'找顏色、季節或單品'):quiet('拍下衣服，試試純色去背','camera')}
    ${cl.length&&s.filter!=='sets'?h`<div class="dhDirection">
      ${select('sort','排序',Object.entries(clothesSort).map(([key,[label]])=>[key,label]),s.sort||'newest','dhSort')}</div>`:''}
    ${D.list(k,()=>{
       if(!cl.length)return '';
       if(s.filter==='sets'){
         const terms=BluuFind.terms(s.q);
         const date=hide||terms.length?'':s.wearDay;
         const match=sets.filter(x=>(!date||date===x.d)&&(!terms.length||BluuFind.match({title:x.n,detail:[D.findText(x),...setPieces(x).map(D.findText)].join(' ')},terms))).sort(D.recent);
         return h`${hide||terms.length?'':wearDays(s)}${D.limited(k,match,list=>list.length?h`<div class="dhSets">${list.map(x=>{
            const p=setPieces(x),worn=p.filter(piece=>!readyCloth(piece,x.d)).length;
            return h`<button data-a="dyView:${x.id}"><span>${p.slice(0,4).map(D.art)}</span><b>${x.n}</b><small>${dayName(x.d)} · ${x.parts.length} 件${worn?' · '+worn+' 件待確認':''}</small></button>`
         })}</div>`:date||terms.length?h`<p class="agNone">${date?'這天還沒安排穿搭':'沒有相符的穿搭'}</p>`:D.empty('ensemble','還沒有穿搭','勾選衣物，存成一套','dhMatch'))}`
       }
       const f=s.filter,rows=D.choose(k,{q:s.q,filter:x=>!f||(f==='dirty'?inWash(x):f==='ready'?readyCloth(x,d):f==='today'?datesFor(x)===d:f===x.category),order:(clothesSort[s.sort]||clothesSort.newest)[1]});
       return h`<small class="dhResult" role="status">${rows.length} 件單品</small>${D.limited(k,rows,list=>list.length?h`<div class="dyGallery">${list.map(x=>photoTile(x,words([x.category,x.wash,s.sort==='older'?(datesFor(x)||'無穿著紀錄'):''])))}</div>`:h`<p class="agNone">${s.q?'沒有相符的單品':f==='dirty'?'沒有待處理的衣物':f==='today'?'今天還沒記下穿搭':'這裡還沒有衣物'}</p>`)}`
    })}</div>`,'WARDROBE',{add:cl.length?'dyNew:outfits':false})
 });
 const careActions={plants:['澆水','換盆','修剪','觀察','其他'],pets:['餵食','換水','散步','清潔','就診','其他'],appliances:['檢查','清潔','送修','維修完畢','其他']};
 const due=(x,d)=>!!x.active&&D.occurs(x,d);
 const logFor=(x,d)=>history(x,'care').find(e=>x.repeat==='once'?e.on===x.d:e.on===d);
 const nextDate=(x,d=today())=>{
   if(!x.active)return '';
   const first=D.when(x,d);
   if(first&&!logFor(x,first))return first;
   if(x.repeat==='once')return logFor(x,x.d)?'':x.d;
   return D.when(x,T.shift(d,1))
 };
 const careLine=x=>{
   const when=nextDate(x);
   return words([x.species,x.place,when?words([x.care||'照護',dayName(when)],' '):'',x.warranty?'保固 '+x.warranty:''])
 };
 ACTS.dhRecord=(id,on,mode)=>{
   const x=get(id);if(!x||!enabled(x.kind)||!careActions[x.kind])return;
   const d=T.date(on)&&on<=today()&&due(x,on)?on:today();
   // A care note and completion of a scheduled chore are separate decisions.
   // Recompute the linked date when backdating or changing the action.
   const target=(date,action)=>{
      if(!x.active||action!==x.care||!T.date(date)||date>today())return '';
      const t=x.repeat==='once'?x.d:date;
      return t<=date&&due(x,t)&&!logFor(x,t)?t:''
   };
   const choices=uniq([x.care,...careActions[x.kind]].filter(Boolean));
   const album=x.kind==='plants'&&enabled('gardenAlbum')&&!BluuSpace.privateView();
   const photoFirst=album&&mode==='photo';
   form(x.n,()=>h`${group(input('d','日期',d,'date',{max:today(),req:true}),input('time','時間',nowHM(),'time',{req:true}))}
      ${select('action','做了什麼',choices,photoFirst?'觀察':x.care)}
      ${input('who','負責人',x.who)}
      ${area('note','紀錄','','選填',1500,3)}
      ${album?K.pick('ph','成長照片'+(photoFirst?'':'（選填）')):''}
      ${x.active?check('finish','同時完成日曆事項'):''}`,async(v,f,o)=>{
       assert(T.date(v.d)&&T.time(v.time)&&v.d+'T'+v.time<=today()+'T'+nowHM(),'請確認日期和時間');
       assert(choices.includes(v.action)&&enabled(x.kind));
       if(photoFirst)assert(f.elements.ph.files[0],'請加入成長照片');
       const photo=album?await K.upload(f,o):'';
       if(o.closed||Sheet.top()!==o)return;
       assert(get(id)===x&&enabled(x.kind)&&(!photo||enabled('gardenAlbum')&&!BluuSpace.privateView()),'資料已變更，請重新開啟');
       const match=target(v.d,v.action);
       assert(!v.finish||match&&match===v.finish,'日曆已變更，請重新核對');
       const ev=D.event(x,'care',v.action,{d:v.d,time:v.time,on:v.finish?match:'',note:words([text(v.who),D.clip(v.note,1500)],'\n')});
       if(photo)ev.photo=photo;
       D.record(x,{}, {event:ev,title:'新增'+D.title(x.kind)+'紀錄',toast:'已記下'});
       Sheet.close();if(Sheet.top()?.plantPicker)Sheet.close();D.update()
   },{button:'儲存紀錄',protected:true,after(f,o){
       o.keepDraft=true;
       const e=f.elements,c=e.finish;
       if(!c||o.bound)return;
       const update=()=>{
         const link=target(e.d.value,e.action.value);
         if(c.value!==link)c.checked=false;
         c.value=link;c.closest('label').hidden=!link;c.disabled=!link;
         c.nextElementSibling.textContent='完成 '+dayName(link)+' 的'+x.care
       };
       o.bound=true;
       e.d.addEventListener('input',update);e.d.addEventListener('change',update);
       e.action.addEventListener('change',update);update()
   }})
 };
 for(const [k,kind,en,ex] of [['plants','植物','GARDEN','陽台的薄荷'],['pets','寵物','PETS','小雪球'],['appliances','家電','APPLIANCES','客廳冷氣']]){
    const garden=k==='plants',unit=k==='appliances';
    const thing=unit?'品牌與型號':garden?'品種':'動物與品種';
    const activity=garden?'照護事項':unit?'保養項目':'照護事項';
    D.define(k,{title:kind,name:kind+'名稱',date:'預定日期',photo:true,time:true,repeat:true,reminders:true,agenda:due,complete:logFor,example:ex,
       initial:()=>({active:false,repeat:'once'}),
       first:x=>h`${group(input('species',thing,x.species),input('place',unit?'擺放位置':garden?'花盆位置':'常去的地方',x.place))}
          ${unit?group(input('purchase','購買日期',x.purchase,'date'),input('warranty','保固到期',x.warranty,'date')):''}
          ${unit?input('url','說明書連結',x.url,'url',{ph:'https://',maxlength:900}):''}
          ${group(input('info',garden?'日照環境':unit?'維修聯絡':'動物醫院',x.info),input('who','負責人',x.who))}
          ${input('care',activity,x.care,'text',{ph:careActions[k][0]})}
          ${check('active','加入生活日曆',x.active)}`,
       bind(f){
         const toggle=()=>{
            const on=f.elements.active.checked;
            for(const key of ['d','repeat','remind']){
              const label=f.elements[key].closest('label'),el=key==='remind'?label:label.parentElement;
              el.hidden=!on
            }
            if(!on)f.elements.remind.checked=false
         };
         f.elements.active.addEventListener('change',toggle);toggle()
       },
       read:v=>{
          assert(!v.active||text(v.care),'請填入'+activity);
          const common={species:text(v.species),place:text(v.place),info:text(v.info),who:text(v.who),care:text(v.care),active:!!v.active};
          if(!v.active)Object.assign(common,{repeat:'once',until:'',time:'',remind:false});
          if(!unit)return common;
          assert(!v.purchase||!v.warranty||v.warranty>=v.purchase,'保固日需晚於購買日期');
          return {...common,purchase:v.purchase,warranty:v.warranty,url:v.url?J.ensureURL(v.url):''}
       },
       valid:x=>strings(x,['species','place','info','who','care'])&&typeof x.active==='boolean'&&(!unit||(!x.warranty||T.date(x.warranty))&&(!x.purchase||T.date(x.purchase))),
       details:x=>[[thing,x.species],['地點',x.place],['負責人',x.who],[garden?'日照環境':unit?'維修聯絡':'動物醫院',x.info],[activity,x.care],['購買日期',x.purchase],['保固',x.warranty&&words([x.warranty,H.dueLabel(x.warranty)])]],
       showDate:x=>x.active,caption:careLine,
       art:x=>{const fallback=garden&&window.BluuPlants?.asset(x)||careArt(k,x);return fallback?img('dy_'+fallback):A.art(app(k))},
       actions:x=>h`${garden?BluuPlants.actions(x):''}${unit&&!BluuSpace.privateView()&&enabled('h_environment')?jump('scSensor:'+x.id,'leaf','這個房間的溫濕度'):''}${handoff(x)}${unit?go('waiting','dhRepair:'+x.id,'time','追蹤維修'):''}`,
       foot:(x,d)=>btn('dhRecord:'+x.id+':'+d,unit?'記下保養或送修':'新增照護紀錄','wide','plus')
    });
    D.page(k,()=>homeNav(k,careShelf(k,kind),en,garden?{nav:BluuPlants.nav}:{}))
 }
 const careArt=(k,x)=>{
    const title=(x.species+' '+x.n).toLowerCase();
    if(k==='plants')return /仙人|多肉|蘆薈|cactus|succulent/.test(title)?'cactus':
        /花|蘭|菊|薔薇|玫瑰|rose|lily|orchid/.test(title)?'blossom':
        /薄荷|羅勒|香草|迷迭香|紫蘇|mint|basil/.test(title)?'mentha':'plant';
    if(k==='pets')return /貓|猫|喵|cat|kitten|ねこ/.test(title)?'tabby':
        /兔|rabbit|bunny/.test(title)?'bunny':/魚|鱼|fish/.test(title)?'goldfish':
        /犬|狗|柴柴|貴賓|柴犬|柯基|拉布拉多|比熊|黃金獵|dog|puppy/.test(title)?'puppy':'pet';
    return /洗衣|乾衣|洗脫|洗烘|washer/.test(title)?'washer':
        /風扇|電扇|涼扇|風機|fan/.test(title)?'fan':/烤箱|微波|氣炸|爐|oven/.test(title)?'oven':''
 };
 function careShelf(k,kind){
    const s=D.state(k),rows=D.all(k),unit=k==='appliances',garden=k==='plants';
    let now=today(),through=T.shift(now,6),blind=BluuSpace.privateView(),cache=D.index();
    const stats=new Map(),task=unit?'保養':'照護';
    const info=x=>{
       if(stats.has(x))return stats.get(x);
       const next=nextDate(x,now),last=history(x,'care')[0],active=!!next&&next<=now,
         soon=!!next&&next>=now&&next<=through,warranty=H.days(x.warranty,now)<=30;
       const result={next,last,active,soon,warranty};
       stats.set(x,result);
       return result
    };
    let current=0,week=0;
    for(const x of rows){
       const {active,soon}=info(x);
       if(active)current++;
       if(soon)week++
    }
    const hero=unit?['fan','washer','oven']:garden?['cactus','mentha','blossom']:['puppy','tabby','bunny'];
    const empty=!rows.length;
    const heading=unit?'家電保養':garden?'我的小花園':'動物夥伴';
    const headingNote=empty?(unit?'把保固和維修單放一起':garden?'替第一盆植物取個名字':'留下相處的小事'):
        blind?'隱私模式':current?'有 '+current+' 項待辦':week?'未來七天有 '+week+' 項安排':'今天沒有待辦';
    function render(){
       if(cache!==D.index()||today()!==now){
          cache=D.index();now=today();through=T.shift(now,6);stats.clear()
       }
       blind=BluuSpace.privateView();
       const f=s.filter;
       const list=D.choose(k,{q:s.q,filter:x=>{
          const a=info(x);
          return f==='active'?a.active:f==='week'?a.soon:f==='has'?a.last:f==='soon'?a.warranty:true
       },order:(a,b)=>{
          if(f==='soon')return a.warranty.localeCompare(b.warranty);
          const x=stats.get(a),y=stats.get(b);
          if(f==='has')return y.last.d.localeCompare(x.last.d)||y.last.time.localeCompare(x.last.time);
          return (x.next||'z').localeCompare(y.next||'z')||b.updated-a.updated
       }});
       if(!list.length)return h`<div class="vwCareBlank">
           <b>${s.q?'找不到符合的'+kind:'這裡還沒有項目'}</b>
           ${btn('vwCareClear:'+k,'顯示全部','sm s','rewind')}</div>`;
       return h`<p class="vwCareCount" role="status">${list.length} ${unit?'台':garden?'盆':'隻'}${f==='has'?' · 最近紀錄優先':f==='soon'?' · 依到期日':' · 依下次安排'}</p>
          ${D.limited(k,list,chunk=>h`<div class="vwCareList">${chunk.map(x=>{
           const {next,last,active,warranty}=stats.get(x),a=words([x.species,x.place,x.who]);
           const note=words([next<now?'原訂':'下次',dayName(next),x.time,x.care],' ');
           const exp=x.warranty&&'保固'+(x.warranty<now?'已過期':'至 '+dayName(x.warranty));
           return h`<article class="${active?'vwHasTask':''}">
             <button class="vwCareLook" data-a="dyView:${x.id}">
              <i>${blind?img('dy_'+hero[0]):D.art(x)}</i>
              <span><b>${blind?kind:x.n}</b>
               ${a&&!blind?h`<small>${a}</small>`:''}
               ${blind?'':next?h`<strong>${ic('cal')}<span>${note}</span></strong>`:
                     unit&&exp?h`<small>${exp}</small>`:h`<small>尚未排程</small>`}
               ${unit&&warranty&&next&&!blind?h`<small>${exp}</small>`:''}
              </span>${ic('right')}
             </button>
             <div>${blind?'':last?h`<span>${words(['上次',dayName(last.d),last.label],' ')}</span>`:h`<span>尚無${task}紀錄</span>`}
               <button class="btn sm s" data-a="dhRecord:${x.id}:${now}" aria-label="${blind?task+'紀錄':x.n+'・'+task+'紀錄'}">${ic('plus')}記一筆</button>
             </div>
           </article>`
          })}</div>`)}`
    }
    const links=h`<div class="vwCareLinks">
        ${unit?h`${blind?'':go('appliances','go:days:scenes','home','智慧家庭')}
            ${go('expires','go:storage:dates','cal','保固日曆')}`:
          !garden&&BluuChizu.hosted&&A.allowed('chizu')?h`
            ${blind?'':jump('czPet','paw','從 Mofutopia 帶回')}
            ${jump('czOpen:pets','right','開啟 Mofutopia')}`:''}
        ${go('handoff','lifeList:handoff','stampMail','生活交接')}
        ${empty?go('agenda','go:days:agenda','cal','生活日曆'):''}
        ${unit?go('sizes','go:storage:size','tapeMeasure','尺寸資料'):go('supplies','go:storage:stock','hmRack','生活用品櫃')}
      </div>`;
    return h`<div class="vwCareShelf" data-room="${k}"><section class="vwCareTop">
      <div><h2>${heading}</h2><p>${headingNote}</p>
      ${empty?h`${btn('dyNew:'+k,'新增'+kind,'sm','plus')}${garden&&enabled('gardenBook')?btn('go:days:gardenBook','選品種','s sm','book'):''}`:
          enabled('agenda')?btn('go:days:agenda','生活日曆','s sm','cal'):''}</div>
      <figure aria-hidden="true">${hero.map(icon=>img('dy_'+icon))}</figure>
    </section>
    ${empty?'':h`<div class="vwCareFind">
      ${D.filter(k,[['','全部'],['active','待辦'],['week','未來七天'],['has',task+'紀錄'],...(unit?[['soon','保固到期']]:[])],true,'名稱、地點或負責人')}
    </div>`}
    ${empty?links:h`<div class="vwCareCols">${D.list(k,render)}<aside><h3>常用工具</h3>${links}</aside></div>`}
    </div>`
 }
 ACTS.vwCareClear=k=>{
   if(!careActions[k]||!enabled(k))return;
   Object.assign(D.state(k),{q:'',filter:'',limit:32});UI.render()
 };
 ACTS.dhRepair=id=>{
    const x=get(id);if(x?.kind==='appliances'&&enabled(x.kind))D.edit('waiting','',{n:x.n+'維修',category:'維修',who:x.info,note:x.species})
 };
 const documentLinks=()=>{
   const stored=A.allowed('expires'),inbox=A.allowed('inbox'),plain=A.allowed('plain');
   const blind=BluuSpace.privateView(),locked=Vault.locked('journal'),sealed=blind||locked;
   const dates=stored&&!blind?H.all('date').filter(x=>!x.closed):[];
   const pending=dates.filter(x=>H.days(x.due)<=(x.notice??30)).sort((x,y)=>x.due.localeCompare(y.due));
   const recent=inbox&&!sealed?BluuLife.records('inbox'):[];
   const notes=plain&&!sealed?BluuLife.records('plain'):[];
   const tools=[
      inbox&&['lifeSave:inbox','新增收件','dy_inbox'],
      stored&&['hmNew:date','新增期限','dy_folders'],
      plain&&['lifePlain','白話整理','dy_pad'],
      inbox&&['lifeScan','掃描文字','hf_lens']
   ].filter(Boolean);
   const open=(key,title,desc,cmd,picture)=>h`<button class="vwDocOpen" data-a="${cmd}" data-kind="${key}">
      <span><b>${title}${ic('right')}</b><small>${desc}</small></span>${img(picture)}
   </button>`;
   let view=D.state('documents');
   const tabs=[
     stored&&['date','近期到期',pending,'go:storage:dates','目前沒有到期提醒','文件效期'],
     inbox&&['inbox','最近收件',recent,'lifeList:inbox','收下照片和文件','收件箱'],
     plain&&['plain','白話筆記',notes,'lifeList:plain','保留通知裡的重點','所有筆記']
   ].filter(Boolean);
   const chosen=tabs.find(t=>t[0]===view.filter)||tabs.find(t=>t[2].length)||tabs[0];
   function section(){
      if(!chosen)return '';
      const [key,,items,cmd,tip,action]=chosen;
      const date=key==='date',hidden=blind||!date&&locked;
      return h`<div class="chips x" role="group" aria-label="顯示項目">
        ${tabs.map(([k,n])=>chip('vwDocument:'+k,n,k===key))}
       </div>
       ${items.length?h`<div class="vwFiles">${items.slice(0,5).map(x=>{
          const t=date?x.n:x.value;
          const extra=date?words([x.cat,x.due,H.dueLabel(x.due)]):words([x.book.group||x.book.dates||'白話筆記',dayName(x.d)]);
          return h`<article><button class="vwFileRow" data-a="${date?'hmView:date:':'lifeItem:'}${x.id}">
             <i>${img(date?'dy_folders':key==='plain'?'dy_pad':'dy_inbox')}</i>
             <span><b>${t}</b><small>${extra}</small></span>${ic('right')}
          </button></article>`
       })}</div>
       ${btn(cmd,'查看'+action,'wide s sm','right')}`:
       h`<div class="vwDocEmpty"><p>${hidden?blind?'隱私模式已隱藏內容':'手帳已上鎖':tip}</p>
          ${btn(cmd,action,'sm s',hidden?'lock':'right')}</div>`}`
   }
   return h`<div class="vwDocs">
     <div class="vwDocLead">
      ${inbox?open('inbox','收件箱',sealed||!recent.length?'截圖、文件和通知':recent.length+' 個項目','lifeList:inbox','dy_inbox'):''}
      ${stored?open('date','文件效期',blind||!dates.length?'追蹤保固和續約':pending.length?pending.length+' 件待查看':dates.length+' 份文件','go:storage:dates','dy_folders'):''}
     </div>
     <div class="vwDocCols"><div>
       <div class="vwDocBar">${tools.map(([a,n,p])=>h`<button data-a="${a}">${img(p)}<span>${n}</span></button>`)}</div>
       ${section()}
     </div><aside>
        ${head2('文件工具')}
        ${go('expires','hmReadExp','scan','辨識文件日期')}
        ${go('projects','lifeList:task','check','生活任務')}
        ${go('handoff','lifeList:handoff','stampMail','生活交接')}
        ${go('safe','go:safe','safePin','個人資料保險庫')}
        ${go('dossier','go:dossier','careCase','醫療檔案')}
     </aside></div></div>`
 };
 ACTS.vwDocument=k=>{
    if(!['date','inbox','plain'].includes(k))return;
    D.state('documents').filter=k;UI.render();
    $('.vwDocs [aria-pressed=true]')?.focus({preventScroll:true})
 };
 D.page('documents',()=>homeNav('documents',documentLinks(),'DOCUMENTS',{add:enabled('expires')?'hmNew:date':A.allowed('inbox')?'lifeSave:inbox':false}));
 return {nav,bring,packing,clearEdge,gallery,photoTile,due,nextDate,handoff}
})();
