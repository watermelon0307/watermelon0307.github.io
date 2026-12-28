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
   ${go('last','go:days:last','time','上次完成的家務')}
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
 const datesFor=x=>history(x).find(e=>e.op==='wear')?.d||'';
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
 D.define('ensemble',{title:'穿搭',app:'outfits',name:'穿搭名稱',date:'穿搭日期',example:'例　雨天出門',agenda:true,reminders:true,
   body:x=>h`${head2('挑選單品')}<div class="dhPick">${D.all('outfits').map(g=>h`<label><input type="checkbox" name="pieces" value="${g.id}"${attr('checked',!!x.parts?.includes(g.id))}>
      ${D.art(g)}<span>${g.n}<small>${g.wash}</small></span></label>`)}</div>`,
   read:(v,f)=>{const parts=new FormData(f).getAll('pieces');assert(parts.length&&parts.length<=32&&parts.every(clothesBy),'選擇 1 到 32 件衣物');return {parts}},
   valid:x=>Array.isArray(x.parts)&&x.parts.length>0&&x.parts.length<=32&&new Set(x.parts).size===x.parts.length&&x.parts.every(T.validId),
   caption:x=>words([dayName(x.d),x.parts.length+' 件']),
   content:x=>h`<div class="dyStack">${setPieces(x).map(y=>item(y))}</div>`,
   complete:(x,d)=>history(x,'wear').some(e=>e.d===d),
   foot:x=>btn('dhWear:'+x.id,'今天穿過','wide','shirt')
 });
 ACTS.dhMatch=id=>{
   if(!D.all('outfits').length)return D.edit('outfits','',{}, {notice:'先加入第一件衣物',show:true});
   D.edit('ensemble','',{parts:T.validId(id)?[id]:[]},{saved:()=>{D.state('outfits').filter='sets'}})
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
 D.page('outfits',()=>{
   const k='outfits',cl=D.all(k),s=D.state(k);
   const unavailable=cl.filter(x=>laundry.slice(1,4).includes(x.wash));
   return homeNav(k,h`<div class="dhCloset">
    <section class="dyHero">${A.art(app(k))}<div><small>我的衣櫃</small><strong>${cl.length} 件衣物</strong>
      ${row(btn('dyNew:outfits','放入衣櫃','sm','plus'),cl.length?btn('dhMatch','搭一套','s sm','shirt'):'')}</div></section>
    ${cl.length&&!BluuSpace.privateView()?jump('outPrep:'+today()+':outfits','shirt','穿搭提案','選季節，查看乾淨衣物'):''}
    ${A.allowed('sizes')?jump('go:storage:size','hmRuler','我的尺寸庫'):''}</div>
    ${cl.length?D.filter(k,[['','全部'],['sets','穿搭'],['dirty','洗衣 · '+unavailable.length],...clothes],true,'搜尋顏色、季節或單品'):quiet('拍下衣服，可以試用純色去背','camera')}
    ${D.list(k,()=>{
       if(!cl.length)return '';
       if(s.filter==='sets')return D.limited(k,D.choose('ensemble',{q:s.q,order:D.recent}),list=>list.length?h`<div class="dhSets">${list.map(x=>h`<button data-a="dyView:${x.id}"><span>${setPieces(x).slice(0,4).map(D.art)}</span><b>${x.n}</b><small>${x.d} · ${x.parts.length} 件</small></button>`)}</div>`:D.empty('ensemble','還沒有穿搭','勾選喜歡的衣物，存成一套','dhMatch'));
       const rows=D.choose(k,{q:s.q,filter:x=>!s.filter||(s.filter==='dirty'?unavailable.includes(x):s.filter===x.category),order:(a,b)=>b.updated-a.updated});
       return D.limited(k,rows,list=>list.length?h`<div class="dyGallery">${list.map(x=>photoTile(x,words([x.category,x.wash])))}</div>`:D.empty(k,cl.length?'沒有相符的單品':'還沒有衣物','拍一件衣服，試試純色去背',cl.length?'':'dyNew:outfits'))
    })}`,'WARDROBE',{add:!!cl.length?'dyNew:outfits':false})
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
 ACTS.dhRecord=(id,on)=>{
   const x=get(id);if(!x||!enabled(x.kind)||!careActions[x.kind])return;
   const d=T.date(on)&&on<=today()&&due(x,on)?on:today();
   const target=x.active&&x.repeat==='once'?x.d:d,possible=target<=today()&&due(x,target)&&!logFor(x,target);
   const choices=uniq([x.care,...careActions[x.kind]]);
   form(x.n,()=>h`${group(input('d','日期',d,'date',{max:today(),req:true}),input('time','時間',nowHM(),'time',{req:true}))}
      ${select('action','做了什麼',choices,x.care)}
      ${input('who','負責人',x.who)}
      ${area('note','紀錄','','選填',1500,3)}
      ${possible?check('finish','完成 '+dayName(target)+' 的'+(x.care||'照護'),false):''}`,v=>{
       assert(T.date(v.d)&&T.time(v.time)&&v.d+'T'+v.time<=today()+'T'+nowHM(),'請確認日期和時間');
       assert(choices.includes(v.action));
       assert(!v.finish||possible,'請重新開啟');
       const ev=D.event(x,'care',v.action,{d:v.d,time:v.time,on:v.finish?target:'',note:words([text(v.who),D.clip(v.note,1500)],'\n')});
       D.record(x,{}, {event:ev,title:'新增'+D.title(x.kind)+'紀錄',toast:'已記下'});
       Sheet.close();D.update()
   },{button:'儲存紀錄',protected:true})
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
       actions:x=>h`${unit&&!BluuSpace.privateView()&&enabled('h_environment')?jump('scSensor:'+x.id,'leaf','這個房間的溫濕度'):''}${handoff(x)}${unit?go('waiting','dhRepair:'+x.id,'time','追蹤維修'):''}`,
       foot:(x,d)=>btn('dhRecord:'+x.id+':'+d,unit?'記下保養或送修':'新增照護紀錄','wide','plus')
    });
    D.page(k,()=>{
      const s=D.state(k),rows=D.all(k),wanted=x=>{const when=nextDate(x);return !!when&&when<=today()};
      return homeNav(k,h`<section class="dyHero">${A.art(app(k))}<div><small>${unit?'設備':garden?'我的花園':'我的動物朋友'} · ${rows.length}</small>
         <strong>${rows.length?'今日待辦 '+rows.filter(wanted).length+' 項':unit?'收好保固和維修單':garden?'記住每一盆綠意':'記住相處的小事'}</strong>
         ${btn('dyNew:'+k,'新增'+kind,'sm','plus')}</div></section>
         ${unit?h`${BluuSpace.privateView()?'':jump('go:days:scenes','home','智慧家庭','房間、情境與手動檢查')}${go('expires','go:storage:dates','cal','文件與保固日曆')}`:garden?'':BluuChizu.hosted&&A.allowed('chizu')?h`${BluuSpace.privateView()?'':jump('czPet','paw','從 Mofutopia 帶回','選一隻寵物，核對後儲存')}${jump('czOpen:pets','right','開啟 Mofutopia')}`:''}
         ${rows.length?D.filter(k,[['','全部'],['active','今日待辦'],['has','有照護紀錄'],...(unit?[['soon','保固到期']]:[])],true):''}
         ${rows.length?gallery(k,(x,f)=>f==='active'?wanted(x):f==='has'?history(x,'care').length:f==='soon'?H.days(x.warranty)<=30:true,careLine,()=>D.empty(k,'沒有符合的'+kind,'換個分類試試')):h`<div class="dyStack">
           ${go('handoff','lifeList:handoff','stampMail','生活交接','指定負責人與做法')}
           ${go('agenda','go:days:agenda','cal','生活日曆','依照自己的時間安排')}
           ${unit?go('sizes','go:storage:size','tapeMeasure','尺寸資料'):go('supplies','go:storage:stock','hmRack','生活用品櫃')}</div>`}`,en)
    })
 }
 ACTS.dhRepair=id=>{
    const x=get(id);if(x?.kind==='appliances'&&enabled(x.kind))D.edit('waiting','',{n:x.n+'維修',category:'維修',who:x.info,note:x.species})
 };
 D.page('documents',()=>{
    const dates=A.allowed('expires')?H.all('date').filter(x=>!x.closed):[],due=dates.filter(x=>H.days(x.due)<=(x.notice??30)).sort((a,b)=>a.due.localeCompare(b.due));
    const draft=A.allowed('inbox');
    return homeNav('documents',h`<div class="dySplit">
     <div><section class="dyHero">${A.art(app('documents'))}<div><small>文件與期限</small><strong>${BluuSpace.privateView()?'我的文件':dates.length?'待查看 '+due.length+' 件':'收好重要的日期'}</strong>
       ${enabled('expires')?btn('hmNew:date','新增期限','sm','plus'):''}</div></section>
       ${go('expires','go:storage:dates','cal','文件效期','日曆、更新和續約')}
       ${go('expires','hmReadExp','scan','辨識文件日期','拍照或匯入文件')}
       ${go('safe','go:safe','safePin','個人資料保險庫','私密文件請加密保存')}
     </div><div>${go('inbox','lifeList:inbox','paper','收件箱','圖片、文件與待整理資料')}
       ${draft?jump('lifeScan','scan','掃描文字'):''}
       ${go('plain','lifePlain','spark','原來','用白話整理內容')}
       ${go('dossier','go:dossier','careCase','醫療檔案')}
       ${!BluuSpace.privateView()&&due.length?h`${head2('近期文件','go:storage:dates','全部')}<div class="dyStack">${due.slice(0,8).map(x=>jump('hmView:date:'+x.id,'hmDue',x.n,words([x.due,H.dueLabel(x.due)])))}</div>`:''}
     </div></div>`,'DOCUMENTS',{add:enabled('expires')?'hmNew:date':draft?'lifeSave:inbox':false})
 });
 return {nav,bring,packing,clearEdge,gallery,photoTile,due,nextDate,handoff}
})();
