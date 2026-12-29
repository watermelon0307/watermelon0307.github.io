'use strict';
Object.assign(IC,{
 hmBox:'<path d="M4 9h16v10a1.7 1.7 0 0 1-1.7 1.7H5.7A1.7 1.7 0 0 1 4 19Zm-1-4a1 1 0 0 1 1-1h16a1 1 0 0 1 1 1v4H3Zm6.5 8.2h5"/>',
 hmRoom:'<path d="m3 10 9-7 9 7v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2ZM3 12h8v9m0-6h10m-5-8v8"/>',
 hmRack:'<rect x="4" y="3.5" width="16" height="16" rx="2"/><path d="M4 12h16m-8-8v15m-4-9V7m0 14v-2m8 2v-2m-1-4h2"/>',
 hmTag:'<path d="M5 4h8l8 8-9 9-9-9V6a2 2 0 0 1 2-2Z"/><circle cx="8" cy="9" r="1.45"/>',
 hmLoan:'<path d="m7.5 10-4-3.5 4-3.5M4 6.5h15.5m-3 7.5 4 3.5-4 3.5M20 17.5H4"/>',
 hmDue:'<rect x="3.5" y="5" width="17" height="15.5" rx="3"/><path d="M7.5 3v4m9-4v4M4 10h16M12 13v2m0 2.5h.01"/>',
 hmRuler:'<path d="m3 16 13-13 5 5-13 13Zm4-4 2 2m1-5 1 1m2-4 2 2"/>'
});
const BluuHomeUI=window.BluuHomeUI=(()=>{
 const K=BluuKit,H=BluuHome,D=BluuGoods,C=BluuCodes,T=BluuTravel;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link}=K;
 const {text,get,all,matches,sort,path,location,kids,stamp,fmt}=H;
 const labels={item:'物品',box:'收納箱',date:'文件',size:'尺寸',stock:'用品',shop:'採買',brand:'品牌'};
 const states={},renderers={},openers={},editors={},addons={};
 const slots={
  '':['item','東西在哪裡','FIND','key','hmBox'],room:['room','房間地圖','ROOMS','plant','hmRoom'],box:['box','箱子與搬家','BOXES','carton','hmBox'],
  stock:['stock','生活用品櫃','SUPPLIES','brush','hmRack'],shopping:['shop','回購清單','REFILL','tissues','pantryBag'],
  dates:['date','文件效期','EXPIRY','folder','hmDue'],size:['size','我的尺寸庫','SIZES','luggage','hmRuler'],fit:['fit','空間比一比','FIT','case','compare']
 };
 const subOf=k=>Object.keys(slots).find(s=>slots[s][0]===k)||'';
 const safe=x=>T.validId(x)?x:'';
 const scope=(sub=UI.sub)=>states[sub]??={q:'',filter:'',page:0,focus:'',room:'',area:'',box:'',kind:'',active:0};
 const jumpTo=sub=>'go:storage'+(sub?':'+sub:'');
 const main=()=>UI.tab==='storage';
 const identity=k=>'hm_'+(D.goods.includes(k)?k:'case');
 const artwork=(x,alt='')=>img(identity(x?.design),alt,'hmIcon');
 function tiny(x,photo=true){
   return h`<i class="hmThumb">${photo&&K.isPhoto(x?.ph)?K.photo(x.ph):artwork(x)}</i>`
 }
 const tabs=(list,active,action,css='')=>h`<div class="hmTabs ${css}">${list.map(([k,n,icon])=>h`<button type="button" data-a="${action}:${k}" aria-pressed="${active===k}">${icon?ic(icon):''}${n}</button>`)}</div>`;
 const mode=(sub=UI.sub)=>sub==='room'?'room':sub==='fit'?'size':'shelf';
 const title=(sub=UI.sub)=>{
    const [k,n,en,,icon]=slots[sub],back=k==='fit'||k==='shop',emptyBox=['item','box'].includes(k)&&!all(k).length;
    return h`<header class="hmTitle">
      ${back?icoBtn(k==='fit'?jumpTo('size'):jumpTo('stock'),'left',k==='fit'?'回尺寸庫':'回生活用品櫃'):icoBtn('bk:apps','left','回到應用','vwBack')}
      <div><small>BLUU ${en}</small><h1>${n}</h1></div>
      ${emptyBox?'':k==='room'?icoBtn('hmNew:item','plus','新增物品'):k==='fit'?icoBtn('hmMeasure','hmRuler','比較設定'):btn('hmNew:'+k,'新增','sm','plus')}
      ${icoBtn('hmKit','more','收納工具')}
    </header>`
 };
 function menu(){
   const active=UI.sub==='fit'?'size':UI.sub==='shopping'?'stock':UI.sub;
   return h`<div class="hmMenu" role="group" aria-label="切換收納工具">
    ${[['','找東西'],['room','房間'],['box','箱子'],['stock','用品'],['dates','效期'],['size','尺寸']].map(([s,n])=>h`<button data-a="${jumpTo(s)}" aria-pressed="${s===active}">${img(s==='box'?'dy_storebox':identity(slots[s][3]))}<span>${n}</span></button>`)}
   </div>`
 }
 function finder(st,ph,scan=true){
   return h`<div class="hmFind">${ic('search')}<input type="search" data-i="hmSearch" aria-label="${ph}" value="${st.q}" placeholder="${ph}" autocomplete="off" maxlength="100">${scan?icoBtn('hmReader','scan','掃描標籤'):''}</div>`
 }
 const searchTitle=(k,v)=>k==='item'?location(v):k==='box'?text(v.code,H.address(v)):k==='size'?H.sizeText(v):k==='date'?text(v.cat,v.due):k==='stock'?text(v.brand,v.cat,fmt(v.q)+(v.unit||''),H.expires(v)):v.brand||v.note;
 const labelOf=(k,x)=>k==='item'?(x.status==='in'&&x.box?'裝箱':H.stat[x.status]):k==='box'?kids(x).length+' 件':k==='date'?H.dueLabel(x.due):k==='size'?x.cat:k==='stock'?x.closed?'已用完':+x.q<=+x.low?'待補充':H.days(H.expires(x))<=+x.notice?'查看期限':x.open?'已開封':'庫存':k==='shop'?x.done?'已購買':'待採買':'';
 const alert=(k,x)=>k==='item'?x.status==='lost'||x.status==='loan'&&H.days(x.due)<=2:k==='date'?H.days(x.due)<=+x.notice:k==='stock'?!x.closed&&(+x.q<=+x.low||H.days(H.expires(x))<=+x.notice):false;
 const entry=(k,x,opts={})=>h`<button class="hmEntry ${opts.active?'hmSelected':''}" data-a="${opts.act||'hmView:'+k+':'+x.id}">
   ${tiny(x)}<span><strong>${opts.name||x.n}</strong>
   <small>${opts.desc??searchTitle(k,x)}</small></span>
   ${opts.pill!==false?h`<em class="${alert(k,x)?'hmWarn':''}">${opts.pill||labelOf(k,x)}</em>`:''}${ic('right')}</button>`;
 const selectItem=(x,alt='',name='item',label='連結物品')=>select(name,label,[['',alt||'不連結'],...all('item').map(o=>[o.id,text(o.n,path(o))])],x?.item);
 function highlight(k,x){
   const html=addons[k]?.(x);
   return h`<section class="hmFocus"><button data-a="hmView:${k}:${x.id}">${tiny(x)}
     <span><strong>${x.n}</strong><small>${searchTitle(k,x)}</small></span>${ic('right')}</button>${html||''}</section>`
 }
 function history(x,n='變動紀錄'){
    const events=H.listEvents(x);
    return events.length?h`<details class="hmCollapse"><summary>${n} · ${events.length}</summary><ol class="hmHistory">${events.slice().reverse().map(v=>h`<li><b>${v.what}</b><time>${stamp(v.time)}</time>${v.why?h`<p>${v.why}</p>`:''}${v.where?h`<small>${v.where}</small>`:''}</li>`)}</ol></details>`:''
 }
 const line=(title,val)=>val!==''&&val!=null?h`<div class="hmKV"><dt>${title}</dt><dd>${val}</dd></div>`:'';
 const detailTop=(k,x,desc=searchTitle(k,x))=>h`<button data-a="hmEdit:${k}:${x.id}" class="hmMain">${artwork(x)}<span><b>${x.n}</b><small>${desc}</small></span>${ic('edit')}</button>`;
 const details=(title,body,open=false)=>h`<details class="hmCollapse"${attr('open',open)}><summary>${title}</summary>${body}</details>`;
 const trash=(k,x)=>btn('hmDelete:'+k+':'+x.id,'刪除這筆'+labels[k],'sm s hmDelete','trash');
 const editFoot=(k,x)=>h`${btn('hmEdit:'+k+':'+x.id,'編輯','s','edit')}${btn('close','完成','wide','check')}`;
 function pics(k,x){
   return h`<div class="hmShots">${['ph','wherePh'].filter(m=>K.isPhoto(x[m])).map(m=>h`<button data-a="hmPhoto:${k}:${x.id}:${m}">${K.photo(x[m])}<small>${m==='ph'?x.n:'放置位置'}</small></button>`)}</div>`
 }
 ACTS.hmPhoto=(k,id,m)=>{
   const x=get(k,id);if(!K.isPhoto(x?.[m]))return;
   Sheet.open({title:m==='ph'?x.n:'放置位置',protected:true,body:()=>h`<div class="hmFullImage">${K.photo(x[m],m==='ph'?x.n:'位置')}</div><p>${m==='ph'?x.n:path(x)}</p>`})
 };
 const picker=(x,list,guess='',id='design',color='color')=>{
   const d=x?.[id]||'',tone=x?.[color];
   return h`<div class="hmPicker">
    <div class="hmPickerTop">${artwork({design:d||D.guess(guess)})}
      ${select(id,'櫃內造型',[['','依名稱搭配'],...K.uniq([...list,...D.goods]).map(k=>[k,D.labels[k]])],d,'hmStyle')}
    </div>
    <div class="hmDots" role="group" aria-label="造型配色">${D.themes.map((t,i)=>h`<label aria-label="${D.swatches[i]}" style="--hmTone:${t[0]}"><input type="radio" name="${color}" value="${i}" ${attr('checked',tone!=null&&tone!==''&&+tone===i)}><i>${ic('check')}</i></label>`)}
     <label class="hmAuto"><input type="radio" name="${color}" value="" ${attr('checked',tone==null||tone==='')}><span>原色</span></label></div></div>`
 };
 const chosen=(v,base='case')=>{
   const design=D.goods.includes(v.design)?v.design:D.guess(v.n,base);
   return {design,color:v.color===''||v.color==null?null:D.colour(design,v.color)}
 };
 ACTS.hmStyle=()=>{
    const f=$('#modal form'),picker=f?.querySelector('.hmPickerTop img');
    if(!f||!picker)return;
    picker.src=imgSrc(identity(f.elements.design.value||D.guess(f.elements.n?.value||'')))
 };
 function save(k,x,old,dlg,also=[]){
    if(dlg?.closed)throw Error('視窗已關閉。');
    const out=H.put(k,x,old,also);
    if(dlg)dlg.files=dlg.files.filter(file=>file!==out.ph&&file!==out.wherePh);
    if(old)for(const f of ['ph','wherePh'])if(old[f]&&old[f]!==out[f]&&K.isPhoto(old[f]))K.drop(old[f]);
    return out
 }
 const result=(msg='',back='close',focus=null)=>{
    if(back==='all')Sheet.closeAll(true);else if(back==='close')Sheet.close();
    if(focus&&main()&&focus.k===slots[UI.sub]?.[0]){
       const st=scope();st.focus=focus.id;st.page=0;
       if(focus.new){st.q='';st.filter='';st.room='';st.box='';st.area=''}
    }
    UI.render();if(msg)toast(msg);
 };
 const attempt=fn=>{try{return fn()}catch(e){toast(e.message||'這次未能儲存。')}};
 const resolveId=v=>typeof v==='string'&&safe(v)||'';
 function view(k,id){const v=get(k,id);if(v)openers[k]?.(v);else toast('找不到這筆資料。')}
 ACTS.hmView=view;
 ACTS.hmNew=(k,from,id)=>editors[k]?.(null,resolveId(from),resolveId(id));
 ACTS.hmEdit=(k,id)=>{const v=get(k,id);if(v)editors[k]?.(v)};
 ACTS.hmDelete=(k,id)=>{
    const x=get(k,id);if(!x)return;
    if(k==='box'&&kids(x).length)return toast('箱內還有物品。請先把它們移出來。');
    ask2('刪除'+labels[k]+'？','將移除「'+x.n+'」與這筆紀錄的附件和歷史。'+(k==='item'?'已連結的文件和尺寸會保留。':''),'刪除',()=>attempt(()=>{H.remove(k,x);result('已刪除這筆'+labels[k],'all')}))
 };
 const pickRoom=(st,items=all('item'),k='item')=>{
   const opts=K.uniq(items.map(H.roomOf)),areas=k==='item'&&st.room?K.uniq(items.filter(x=>H.roomOf(x)===st.room).map(H.areaOf)):[];
   // A box can move while the filter is open. Keep the selected location
   // visibly selected until the person clears or changes it.
   if(st.room&&!opts.includes(st.room))opts.unshift(st.room);
   if(st.area&&!areas.includes(st.area))areas.unshift(st.area);
   return h`<div class="hmRooms"><select aria-label="按房間篩選" data-c="hmRoomFilter">${K.opts([['','全部房間'],...opts],st.room)}</select>
   ${areas.length?h`<select aria-label="按家具篩選" data-c="hmByArea">${K.opts([['','全部家具'],...areas],st.area)}</select>`:''}
   ${st.box?h`<button data-a="hmClearBox">${get('box',st.box)?.n||'清除箱子'} ${ic('x')}</button>`:''}</div>`
 };
 const paginate=(p,w=false)=>p.pages>1?h`<div class="hmPager">${icoBtn('hmSheet:-1','left','上一組')}<span>第 ${p.page+1} 組 · 共 ${p.pages} 組</span>${icoBtn('hmSheet:1','right','下一組')}</div>`:'';
 const visible=(k,list,st=scope(),count=6)=>{
    const pages=Math.max(1,Math.ceil(list.length/count)),focus=list.find(x=>x.id===st.focus);
    let page=clamp(st.page,0,pages-1);
    if(focus)page=Math.floor(list.indexOf(focus)/count);
    const slice=list.slice(page*count,(page+1)*count);
    const rows=slice.map(x=>({id:x.id,design:x.design,color:x.color,select:x===focus,warn:alert(k,x)}));
    return {k,list,rows,focus,slice,page,pages,count,total:list.length}
 };
 const block=(p,k,whenEmpty)=>{
    if(!p.total)return whenEmpty;
    const st=scope();
    return h`${p.focus?highlight(k,p.focus):''}
      <div class="hmStack">${p.slice.map((x,i)=>entry(k,x,{active:x.id===st.focus}))}</div>
      ${paginate(p)}`
 };
 function summary(k='item'){
    const st=scope(),q=st.q;
    if(k==='item'){
      const test=H.matcher('item',H.findWhat(q)||q);
      const list=all(k).filter(x=>(!st.filter||st.filter==='packed'&&!!x.box||st.filter===x.status)&&(!st.room||H.roomOf(x)===st.room)&&(!st.area||H.areaOf(x)===st.area)&&(!st.box||x.box===st.box)
      &&test(x));
      return visible(k,list,st)
    }
    if(k==='box'){
      const test=H.matcher('box',q);
      return visible(k,all(k).filter(x=>(!st.room||st.room===H.roomOf(x))&&(!st.filter||x.sealed)&&test(x)),st)
    }
    if(k==='room'){
      const {items,rooms,room}=H.rooms(st.room);
      if(st.focus&&st.furniture)st.focus=room===st.where?items.find(x=>x.n===st.furniture)?.id||'':'';
      return {...visible('room',items,st),rooms,room}
    }
    return renderers[k].summary(st)
 }
 const more=(k,n,desc,act)=>h`<section class="hmFirst">
   <div><h2>${n}</h2><p>${desc}</p>${btn(act||'hmNew:'+k,'新增'+labels[k],'sm','plus')}</div>
   ${img(k==='box'?'dy_box':'dy_storebox')}
   </section>`;
 const filterEmpty=()=>K.empty('search','找不到符合的紀錄','試試看名稱、別名或存放位置。','hmReset','清除篩選');
 const listView=(k)=>{
   const st=scope(),p=summary(k),items=all(k),box=k==='box';
   return h`${items.length?h`<div class="hmFilters">
      ${pickRoom(st,items,k)}
      ${tabs(box?[['','所有箱子'],['sealed','已封箱']]:[['','全部'],['in','已收好'],['loan','借出'],['lost','尋找中'],['out','隨身'],['packed','裝箱'] ],st.filter,'hmFilter')}
     </div>`:''}
     ${items.length?head2((box?'箱子':'我的物品')+' · '+p.total,box?'hmBatch':'hmLocate',box?'批次裝箱':'查找標籤'):''}
     ${block(p,k,items.length?filterEmpty():more(k,box?'先建立一個收納箱':'先記下第一件物品',box?'設定箱號，一次移入多件物品':'拍下位置，下次直接問布嚕'))}
     ${box?row(btn('hmBoxesCSV','裝箱明細','s sm','paper'),btn('hmReader','掃描箱號','s sm','scan')):row(btn('hmNew:box','新增收納箱','s sm','hmBox'),btn('hmBulk','批次登記','s sm','layers'))}
    `
 };
 function inside(group){
    const limit=scope().inside||16,total=group.items.length+group.boxes.length;
    return h`${group.boxes.slice(0,limit).map(x=>entry('box',x))}${group.items.slice(0,Math.max(0,limit-group.boxes.length)).map(x=>entry('item',x))}
      ${total>limit?btn('hmMoreInside','顯示更多 · '+(total-limit),'s sm wide','down'):''}`
 }
 function roomView(){
   const p=summary('room');
   if(!p.rooms.length)return K.empty('hmRoom','讓布嚕畫出你的房間','登記物品和位置，建立收納地圖','hmNew:item','新增物品');
   return h`${K.label('目前房間',h`<select class="in" data-c="hmRoomFilter">${K.opts(p.rooms,p.room)}</select>`)}
    <div class="leTagRoom"><p class="hmCaption">點家具查看物品</p>
     ${BluuLabel.permit('room')?btn('leTagRoom','房間標籤','s sm','hmTag'):''}</div>
    <div class="hmPlaces">${p.slice.map((u,i)=>h`<button data-a="hmPlace:${u.id}" aria-pressed="${p.focus===u}"><b>${i+1}</b><span>${u.n}<small>${u.items.length} 件 · ${u.boxes.length} 箱</small></span></button>`)}</div>
    ${paginate(p)}
    ${p.focus?h`${head2(p.focus.n,'hmNewFor','加入這裡')}<section class="hmStack">
      ${inside(p.focus)}</section>`:row(btn('hmNewFor','加入這間房','s sm','plus'))}
    `
 }
 const plan=()=>{
   const sub=UI.sub,k=slots[sub]?.[0],size=k==='fit',p=size?renderers.fit.summary(scope()):summary(k);
   return {kind:mode(),home:sub?sub==='fit'?jumpTo('size'):jumpTo(''):'go:apps',back:sub?sub==='fit'?'回尺寸庫':'回到找東西':'全部應用',theme:k==='stock'?1:0,...p}
 };
 function choose(i,d){
   const s=scope(),k=slots[UI.sub]?.[0];
   if(k==='room')return d?ACTS.hmPlace(d.id):ACTS.hmNewFor();
   if(!d)return ACTS.hmNew(k);
   if(s.focus===d.id)return view(k,d.id);
   s.focus=d.id;refresh();Snd.play('tick')
 }
 function turn(n){
   const p=plan();scope().page=(p.page+p.pages+n)%p.pages;scope().focus='';refresh()
 }
 const board=BluuShelf.create({name:()=>mode()==='room'?'房間示意，點家具看物品，拖曳旋轉':'收納櫃，點選架上物品，拖曳旋轉或雙指縮放',get:plan,click:choose,page:turn});
 board.available=()=>UI.sub!=='fit'||!!renderers.fit?.available();
 for(const s of ['','room','box','stock','fit'])BluuShowcase.pages.set('storage-'+s,board);
 const results=k=>k==='item'||k==='box'?listView(k):k==='room'?roomView():renderers[k]?.body(scope())||'';
 function refresh(){
    if(!main())return;
    const region=$('#hmResults');
    if(!region)return UI.render();
    const node=document.activeElement,inside=region.contains(node);
    const key=inside?node.dataset.a||node.dataset.c:'',tabs=$$('.hmTabs',region).map(list=>list.scrollLeft);
    region.innerHTML=val(results(slots[UI.sub][0]));fillPhotos();
    $$('.hmTabs',region).forEach((el,i)=>{if(tabs[i])el.scrollLeft=tabs[i]});
    if(key)$$('[data-a],[data-c]',region).find(el=>(el.dataset.a||el.dataset.c)===key)?.focus({preventScroll:true});
    if(board.active)board.sync();
    if(BluuShowcase.page()===board)BluuShowcase.overlay()
 }
 function change(p){
    Object.assign(scope(),{focus:'',page:0},p);refresh()
 }
 ACTS.hmRoomFilter=q=>change({room:q,area:'',box:''});
 ACTS.hmByArea=q=>change({area:q,box:''});
 ACTS.hmMoreInside=()=>{const s=scope();s.inside=(s.inside||16)+16;refresh()};
 ACTS.hmClearBox=()=>change({box:''});
 ACTS.hmSheet=n=>turn(+n);
 ACTS.hmPlace=id=>{const p=summary('room'),x=p.list.find(x=>x.id===id);if(!x)return;Object.assign(scope(),{focus:id,furniture:x.n,where:p.room,inside:16});refresh()};
 ACTS.hmNewFor=()=>{const p=summary('room');editors.item(null,'','',{room:p.room,at:p.focus?.n})};
 ACTS.hmSearch=s=>change({q:s});
 ACTS.hmFilter=k=>change({filter:k});
 ACTS.hmReset=()=>{states[UI.sub]=undefined;UI.render()};
 const footer=k=>k==='item'&&!all('item').length?jump('hmReader','scan','讀取物品標籤','掃描條碼或輸入箱號'):'';
 const prompts={item:'物品、別名或位置',box:'搜尋箱號、物品或位置',stock:'用品、品牌、存放位置',shop:'購物項目或品牌',date:'文件、發行單位或期限',size:'名稱、類別或型號'};
 const html=sub=>{
   const k=slots[sub][0];
   if(k==='fit'&&!renderers.fit?.available())return h`<section class="hmPage">${title()}${menu()}${K.empty('hmRuler','需要完整的寬、深、高','先記下物品與空間尺寸。','hmNew:size','新增尺寸')}</section>`;
   return h`<section class="hmPage">${title(sub)}${['fit','shopping'].includes(sub)?'':menu()}
      ${prompts[k]&&all(k).length?finder(scope(),prompts[k],['item','box','stock'].includes(k)):''}
      <div id="hmResults">${results(k)}</div>
      ${footer(k)}</section>`
 };
 for(const s of Object.keys(slots))PAGES['storage'+(s?'-'+s:'')]=()=>html(s);
 function alertRow(){
    const due=H.dueList(),listed=new Set(due.map(y=>y.id)),low=all('stock').filter(x=>!x.closed&&+x.q<=+x.low&&!listed.has(x.id));
    if(!due.length&&!low.length)return '';
    return jump('hmAlerts','hmDue','借還、效期與補充',text(due.length?due.length+' 筆期限':'',low.length?low.length+' 項用品待補':''))
 }
 ACTS.hmAlerts=()=>Sheet.open({title:'收納提醒',protected:true,body:()=>h`
   ${H.dueList().map(y=>entry(y.k,get(y.k,y.id),{desc:text(y.what,y.d),pill:y.more}))}
   ${head2('庫存提醒','go:storage:stock','生活用品櫃')}
   ${all('stock').filter(x=>!x.closed&&+x.q<=+x.low).map(x=>entry('stock',x))}
   ${jump('go:storage:dates','hmDue','查看全部期限')}`});
 function alerts(){
    const list=H.dueList();
    return h`${head2('收納提醒','go:storage:dates','全部效期')}
    ${list.length?h`<div class="hmStack">${list.slice(0,3).map(v=>entry(v.k,get(v.k,v.id),{desc:text(v.what,v.d),pill:v.more}))}</div>`:jump('go:storage','hmBox','找東西','登記物品與收納位置')}`
 }
 ACTS.hmKit=()=>Sheet.open({title:'收納工具',protected:true,body:()=>h`
    ${menu()}${jump('hmReader','scan','掃描標籤','QR Code、條碼、箱號與 NFC')}
    ${jump('hmBatch','hmBox','批次裝箱','依房間、家具或名稱選取物品')}
    ${jump('go:storage:shopping','pantryBag','回購清單','用品採買與補貨')}
    ${jump('go:storage:size','hmRuler','我的尺寸庫','單位換算與 3D 比對')}
    ${jump('hmExport','paper','匯出資料','選擇要匯出的類別')}
    ${alerts()}
    ${quiet('資料只在本機，換裝置前請加密備份','lock')}`});
 ACTS.hmExport=()=>Sheet.open({title:'匯出收納明細',body:()=>h`${quiet('CSV 含物品和位置，檔案未加密')}
    ${['item','box','date','size','stock','shop'].map(k=>jump('hmCSV:'+k,slots[subOf(k)][4],slots[subOf(k)][1],all(k).length+' 筆'))}
    ${jump('backup','lock','整份布嚕備份','可加密並包含本機相片')}`});
 ACTS.hmCSV=k=>{
    const c=all(k);if(!c.length)return toast('這個分類還沒有紀錄。');
    const spec={item:[['位置','狀態','數量','箱號','借給','歸還期限','別名'],x=>[path(x),H.stat[x.status],x.q,get('box',x.box)?.code,x.who,x.due,x.alias]],
      box:[['箱號','位置','封箱','內容'],x=>[x.code,path(x),x.sealed?'已封箱':'未封箱',kids(x).map(v=>v.n).join('、')]],
      date:[['類別','到期日','提前天數','發行單位','待辦'],x=>[x.cat,x.due,x.notice,x.org,x.tasks?.filter(a=>!a.done).map(a=>a.n).join('、')]],
      size:[['類別','單位','寬','深','高','其他尺寸'],x=>[x.cat,x.unit,x.a,x.b,x.c,x.extra]],
      stock:[['類別','品牌','規格','剩餘','單位','開封','期限','下次更換'],x=>[x.cat,x.brand,x.spec,x.q,x.unit,x.open,x.exp,x.next]],
      shop:[['品牌','數量','單位','狀態'],x=>[x.brand,x.q,x.unit,x.done?'已買':'待買']]}[k];
    if(spec)K.saveCSV('BLUU-'+k+'-'+today(),[['名稱',...spec[0],'備註'],...c.map(x=>[x.n,...spec[1](x),x.note])])
 };
 ACTS.hmBoxesCSV=()=>ACTS.hmCSV('box');
 for(const [id,n,icon,k,hint,pic,short] of [
  ['storage','東西在哪裡','hmBox','','物品位置、借出和遺失、掃描標籤','key','找東西'],
  ['storageRoom','房間地圖','hmRoom','room','依房間與家具瀏覽','plant','房間'],
  ['storageBox','收納箱','hmBox','box','搬家、箱號與標籤','carton','箱子'],
  ['supplies','生活用品櫃','hmRack','stock','庫存、替換與回購','brush','用品'],
  ['expires','文件效期','hmDue','dates','到期日曆、提醒與續約','folder','效期'],
  ['sizes','我的尺寸庫','hmRuler','size','空間、家具、行李與換算','luggage','尺寸']
 ])BluuApps.add(id,n,icon,jumpTo(k),2,hint,identity(pic),short);
 lifeParts.storage='收納提醒';BluuApps.cards.storage=alerts;
 const ask=q=>{
   if(!/(放哪|放在|放到|在哪|收哪|收在|找不到|丟了|不見|找一下|幫我找|東西在哪)/.test(q))return;
   if(!BluuApps.allowed('storage')||BluuSpace.privateView())return ['收納資料已隱藏', [['管理工具','dsManage']]];
   const t=H.findWhat(q),a=H.finder(q);
   if(!a.length&&!/(物品|護照|證件|耳機|手機|行李|背包|鑰匙|東西|錢包|充電器|收納箱|充電線|雨傘|卡片|書本)/.test(q))return;
   return a.length?[a.slice(0,4).map(x=>x.n+' · '+location(x)).join('\n'),a.slice(0,4).map(x=>[x.n,'hmView:item:'+x.id]),'emo_confused']:
    [t?'在這台裝置上沒有找到相符的物品。':'想找哪件物品呢？',[['找東西','go:storage'],['新增物品','hmNew:item']],'emo_confused']
 };
 BluuFind.stream('storage','收納',function*(terms){
   const keys={item:'storage',box:'storageBox',date:'expires',size:'sizes',stock:'supplies',shop:'supplies'};
   const lookups=terms.map(t=>[t,H.findWhat(t)]).filter(([,key])=>key);
   for(const [k,tool] of Object.entries(keys)){
      if(!BluuApps.allowed(tool))continue;
      const lock=k==='stock'&&Vault.locked('skin');
      for(const x of all(k)){
         if(lock&&(x.cat==='護膚'||x.beauty||BluuSkin.isBeauty(x)))continue;
         const hint=k==='item'?lookups.filter(([,q])=>matches(q,x.n,x.alias)).map(([t])=>t).join(' '):'';
         yield BluuFind.result(labels[k],slots[subOf(k)][4],x.n,searchTitle(k,x),()=>view(k,x.id),
             text(x.alias,x.note,x.code,x.barcode,k==='item'?path(x):'',hint))
      }
   }
 });
 return {scope,states,labels,slots,subOf,main,jumpTo,safe,get,all,renderers,editors,openers,addons,identity,artwork,tiny,tabs,title,menu,finder,entry,selectItem,highlight,history,line,detailTop,details,trash,editFoot,pics,picker,chosen,save,result,attempt,view,paginate,visible,block,filterEmpty,board,refresh,change,summary,ask,alerts,alertRow,safeId:resolveId}
})();
