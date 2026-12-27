'use strict';
IC.album='<g transform="rotate(-8 12 12)" stroke-width="1.45"><path d="M4 18.5V5a2.5 2.5 0 0 1 2.5-2.5H19a1 1 0 0 1 1 1V20H6a2 2 0 0 1-2-1.5" fill="#82b9e9" stroke="#548abb"/><path d="M19 16.6H6a2 2 0 0 0 0 4h14" stroke="#548abb" fill="#fffae7"/><path d="M14 17.5V22l1.7-1.2 1.7 1.2v-4.5" stroke="#eaa578" fill="#ffcf9f"/><path d="M7 3v13" stroke="#cde5ff"/><g fill="white" stroke="none"><circle cx="10.7" cy="8.3" r="1"/><circle cx="13.1" cy="7.1" r="1"/><circle cx="15.5" cy="8.3" r="1"/><path d="M10.6 11.4Q13.1 7.4 15.7 11.4C17.1 14.4 13.7 13 13.2 13S9.1 14.5 10.6 11.4"/></g></g>';
IC.repeat='<path d="M3 11V9a3 3 0 0 1 3-3h14m-3-3 3 3-3 3M21 13v2a3 3 0 0 1-3 3H4m3 3-3-3 3-3"/>';
IC.share='<path d="M5 10H4v10h16V10h-1M12 15V3m-4 4 4-4 4 4"/>';
IC.rewind='<path d="M3 10a9 9 0 1 1 1 7M3 4v6h6"/>';
const toySrc=id=>bluuAsset(window.TableToys?.art(id)||'img/toys/'+id+'.webp');
const toyImg=(id,alt='',cls='')=>h`<img class="${cls}" draggable="false" loading="lazy" src="${toySrc(id)}" alt="${alt}">`;
const shelfTab=(a,label,yes,i)=>h`<button data-a="${a}" aria-pressed="${String(!!yes)}">${i?ic(i):''}${label}</button>`;
const shelfNav=(act,i,n,yes)=>h`<button data-a="${act}" ${yes?new Raw('aria-current="page"'):''}>${ic(i)}<span>${n}</span></button>`;
const shelfTitle=(n,act='',see='查看全部')=>h`<div class="shelfTitle"><h2>${n}</h2>${act?h`<button data-a="${act}">${see}${ic('right')}</button>`:''}</div>`;
const albumStamp=t=>new Date(t).toLocaleDateString('zh-TW',{month:'numeric',day:'numeric',year:'numeric'});
const Album=window.Album={
 get book(){return BluuBook},
 group:'',search:'',limit:24,sort:'order',filter:'all',subcat:'全部',quick:false,from:'',ref:'',offset:0,showCategories:false,
 get items(){return this.book.list},
 get view(){return this.book.byId.get(UI.arg)||this.book.list[0]},
 get fav(){return new Set([...DB.pref('bookFav',[]),...DB.pref('favoritePose',[]).map(id=>'move_'+id)])},
 get all(){return this.items.filter(e=>this.has(e))},
 has(e){return !!(e&&(e.start||DB.get('collect',e.id)||(e.ingredient&&DB.get('produce',e.ingredient)?.fav)||(e.theater&&DB.pref('theaterFav',[]).includes(e.theater))))},
 at(e){return DB.get('collect',e.id)?.at||0},
 recent(){return this.all.slice().sort((a,b)=>this.at(b)-this.at(a))},
 count(list){return list.filter(e=>this.has(e)).length},
 get anonymous(){return DB.pref('bookSecret',false)},
 init(){
  this.book.init();this.gesture();
  const wrap=(name,after)=>{
    const original=ACTS[name];if(!original)return;
    ACTS[name]=(...args)=>{const res=original(...args);after(...args);return res}
  };
  wrap('hp',id=>{if(Stage.ok)this.moment(id)});
  wrap('hs',id=>{if(Stage.ok)this.furniture(id)});
  wrap('hz',id=>{if(Stage.ok)this.visit(id)});
  wrap('he',id=>{if(Stage.ok)this.earn('emo_'+id,'混合表情')});
  wrap('hw',(part,id)=>{if(typeof id==='string')this.earn('wear_'+id,'小屋換裝')});
  wrap('hy',id=>{if(id==='snow'||id==='rain')this.moment('w_'+id);if(id==='rain')this.earn('rainBoots','雨天小屋',true)});
  wrap('favr',id=>{const r=getRecipe(id);if(r&&DB.pref('favr',[]).includes(id)){const prop=dishProp(r);this.earn(prop,'廚房食譜');if(['d_pudding','d_cake','d_pancake'].includes(prop))this.earn('berryMacaron','點心食譜')}});
  wrap('favc',id=>{if(DB.pref('favc',[]).includes(id))this.earn('course_'+id,'課程收藏')});
  ACTS.hphoto=()=>this.capture();
  DB.subs.push(key=>{if(['sync','pref/decor2','pref/ribbons2','pref/shelfIdle'].includes(key))this.restore()});
  this.restore()
 },
 restore(){
  const colors=DB.pref('decor2',{});
  W.decor=Object.fromEntries(Object.entries(colors).filter(([k,c])=>/^#[0-9a-f]{6}$/i.test(c)&&Object.hasOwn(BluuBook.rooms,k)).map(([k,c])=>[k,[...hex(c),.54]]));
  BluuStudio.ribbons={...DB.pref('ribbons2',{})};
  Brain.chosenIdle=DB.pref('shelfIdle',[]).filter(id=>CLIPS[id]?.cat==='待機')
 },
 earn(id,via='自由收藏',notify=false){
  const item=this.book.byId.get(id);
  if(!item||item.start||DB.get('collect',id))return false;
  if(!Health.save('collect',id,{at:Date.now(),via}))return false;
  if(notify)this.award(item);
  return true
 },
 award(item){
  const b=document.createElement('button');b.className='bookPrize';b.dataset.a='bookView:'+item.id;
  b.innerHTML=val(h`${toyImg(item.art)}<span>新收藏<b>${item.name}</b></span>${ic('paw')}`);
  $('.bookPrize')?.remove();document.body.append(b);
  const timer=setTimeout(()=>b.remove(),2900);
  b.addEventListener('click',()=>{clearTimeout(timer);b.remove()});
  Snd.play('shine')
 },
 moment(id,via='小屋演出'){
  this.earn('move_'+id,via);
  const event=this.items.find(x=>x.sig===id&&['travel','event','sleep','memory','festival','ingredient'].includes(x.cat));
  if(event)this.earn(event.id,via,UI.tab==='house');
  if(id.startsWith('emo_'))this.earn(id,via);
  if(id.startsWith('using_'))this.earn('room_'+id.slice(6),via);
  for(const x of this.book.cats.festival)if(x.clip===id)this.earn(x.id,via)
 },
 observe(){
  if(UI.tab!=='house'||!Stage.ok||BluuStudio.active||!Brain.cur)return;
  const c=W.A?.clip;
  if(c?.id&&c.cat&&this.previous!==c.id){
   this.previous=c.id;this.moment(c.id,'小屋相遇')
  }
 },
 furniture(id){
  if(this.book.byId.has('room_'+id))this.earn('room_'+id,'探索小屋',UI.tab==='house');
  if(id==='picnic')this.earn('basket','花園野餐',true)
 },
 visit(zone){
  this.earn('zone_'+zone,'自由探索',UI.tab==='house');
  if(zone==='bed')this.earn('sproutLamp','月光臥室');
  if(zone==='kitchen')this.earn('cheeseMug','芝芝小廚房');
  if(zone==='park'){
   this.earn('islandGlobe','花園小旅行');
   const reward=['daisy','fallLeaf','rotor','shell','paperPlane','umbrella'].find(k=>!this.has(this.book.byId.get(k)));
   if(reward)this.earn(reward,'花園小旅行',true)
  }
 },
 includeParts(w,via){
  if(w?.coat)this.earn('coat_'+w.coat,via);
  for(const s of ['hat','neck','back','face'])if(w?.[s])this.earn('wear_'+w[s],via)
 },
 keep(item){
  const ok=this.earn(item.id,'自由收藏',true);
  if(!ok&&!this.has(item))return false;
  if(item.cat==='looks')this.includeParts(item.wear,'造型套裝');
  return true
 },
 wantsStage(){return UI.tab==='collection'&&['view','closet'].includes(UI.sub)},
 nav(){
   const sub=UI.sub,key=sub==='view'?this.from:sub;
   $('#nav').setAttribute('aria-label','布嚕收藏冊');
   $('#nav').innerHTML=val([
    shelfNav('go:collection','album','圖鑑',!key||key==='shelf'&&this.group!=='fav'),
    shelfNav('books:fav','heart','收藏',key==='shelf'&&this.group==='fav'),
    shelfNav('go:collection:memory','photo','回憶',key==='memory'),
    shelfNav('go:collection:closet','shirt','衣帽間',key==='closet')
   ])
 },
 heading(title,en='BLUU COLLECTION',go='go:house',txt='小屋'){
   return h`<div class="bookTop"><button data-a="${go}" aria-label="返回${txt}">${ic('left')}<span>${txt}</span></button><div><small>${en}</small><h1>${title}</h1></div><button data-a="bookPrefs" aria-label="圖鑑選項">${ic('tune')}</button></div>`
 },
 front(){
  const n=this.all.length,total=this.items.length,recent=this.recent().filter(e=>this.at(e));
  const ids=['looks','coat','wear','move','emo','sound','room','zone','food','ingredient','travel','plant','sleep','course','event','festival','friend','memory'];
  return h`<div class="albumWrap albumOpen">
   ${this.heading('布嚕收藏冊')}
   <div class="bookCols"><div class="frontLeft">
   <button class="bookHero" data-a="books:all">
    <i class="bookCloud"></i><i class="bookCloud tiny"></i>
    <div><small>MY LITTLE WORLD</small><h2>小藍狗的寶藏</h2><strong>${n}<span> / ${total}</span></strong>
    <div class="bookProgress"><i style="width:${100*n/total}%"></i></div><span>已收藏 ${n} 件小小回憶</span></div>
    <span class="heroPup">${toyImg('title','布嚕在看小藍書')}<i>✦</i><i>✦</i><i>✦</i></span>
   </button>
   <div class="albumCategories">
   ${shelfTitle('收藏分類','books:all','全部圖鑑')}
   <div class="catShelf">${ids.slice(0,this.showCategories?18:9).map(id=>{
    const [n,,art]=this.book.groups[id],list=this.book.cats[id];
    return h`<button data-a="books:${id}">${toyImg(art)}<b>${n}</b><small>${this.count(list)} / ${list.length}</small></button>`
   })}</div>
   <button class="moreCats" aria-expanded="${String(this.showCategories)}" data-a="bookCats">${ic(this.showCategories?'up':'down')}${this.showCategories?'收合分類':'其他 9 個分類'}</button></div></div>
   <div class="frontRight">
   <div>${shelfTitle(recent.length?'最近收藏':'初次見面',recent.length?'books:recent':'books:looks')}
    <div class="bookLatest">${(recent.length?recent:this.book.cats.looks.filter(e=>e.start).slice(1)).slice(0,3).map(e=>this.card(e,true))}</div></div>
   <div>${shelfTitle('主題系列','books:set-cloud','逛系列')}
    <div class="seriesShelf">${Object.entries(this.book.sets).map(([k,[n,en,img,bg]])=>{
      const list=this.book.series[k];
      return h`<button style="--tint:${bg}" data-a="books:set-${k}">${toyImg(img)}<div><b>${n}</b><small>${this.count(list)} / ${list.length}</small></div>${ic('right')}</button>`
    })}</div></div>
   <button class="albumMemory" data-a="go:collection:memory">${toyImg('camera')}<div>小屋相簿<small>${DB.all('souvenir').length?DB.all('souvenir').length+' 張照片':'留一張布嚕的照片'}</small></div>${ic('right')}</button>
   </div></div></div>`
 },
 card(e,mini=false){
   const known=this.has(e),hide=!known&&this.anonymous,full=!!(e.zone||e.dreamScene),liked=this.fav.has(e.id);
   return h`<article class="bookCard${known?'':' shadowToy'}${full?' fullToy':''}" data-card="${e.id}" style="--tint:${this.book.sets[e.set][3]}">
    <button data-a="bookView:${e.id}" aria-label="${hide?e.code:e.name}${known?'，已收藏':'，未收藏'}">
    <div class="toyFrame">${toyImg(e.art)}${full&&!known?ic('house'):''}
    ${mini?'':h`<span class="rank rank${e.rank}">${e.rank}</span>`}</div>
    <b>${hide?'神祕收藏':e.name}</b>${mini?'':h`<small>${e.code}${known?'':' · 待發現'}</small>`}</button>
    ${mini?'':h`<button class="bookLike" data-a="bookHeart:${e.id}" aria-label="最愛${hide?e.code:e.name}" aria-pressed="${String(liked)}">${ic('heart')}</button>`}
   </article>`
 },
 rows(){
   const g=this.group;
   const src=g==='recent'?this.recent():g==='fav'?Array.from(this.fav,id=>this.book.byId.get(id)).filter(Boolean):g.startsWith('set-')?this.book.series[g.slice(4)]:this.book.cats[g]||this.items;
   const q=this.search.trim().toLowerCase();
   const list=(src||[]).filter(e=>{
    if(this.filter!=='all'&&this.has(e)!==(this.filter==='got'))return false;
    if(this.subcat!=='全部'&&!(g==='move'?e.groups.includes(this.subcat):g==='ingredient'||g==='food'?(e.section||'點心與家常菜')===this.subcat:e.cat===this.subcat))return false;
    return !q||[e.name,e.code,e.keywords,e.label,this.book.groups[e.cat][0],this.book.sets[e.set][0]].join(' ').toLowerCase().includes(q)
   });
   if(this.sort==='new')list.sort((a,b)=>this.at(b)-this.at(a));
   if(this.sort==='rank')list.sort((a,b)=>Object.keys(this.book.ranks).indexOf(b.rank)-Object.keys(this.book.ranks).indexOf(a.rank));
   return list
 },
 fill(){
   const list=this.rows(),large=['looks','move','course','zone','friend','sound'].includes(this.group);
   return h`<div class="shelfTitle shelfCount"><span>${list.length?'顯示 '+list.length+' 件':this.group==='fav'?'喜歡的收藏會出現在這裡':'找不到符合的收藏'}</span>
   <button data-a="bookSort">${{order:'圖鑑順序',new:'最近收藏',rank:'美術稀有度'}[this.sort]}${ic('swap')}</button></div>
   ${list.length?h`<div class="toyGrid ${large?'largeGrid':''}">${list.slice(0,this.limit).map(e=>this.card(e))}</div>
   ${this.limit<list.length?btn('moreBook','再看 '+Math.min(list.length-this.limit,24)+' 件','s moreCats','down'):''}`:h`<div class="bookEmpty">${toyImg('look_classic')}<p>${this.group==='fav'?'按一下卡片上的愛心，收進最愛。':'換一個關鍵字或分類試試。'}</p>${btn(this.group==='fav'?'books:all':'resetBook','查看全部','s')}</div>`}`
 },
 shelf(k){
   k=typeof k==='string'&&Object.hasOwn(this.book.cats,k)||['recent','all','fav'].includes(k)||Object.hasOwn(this.book.series,k?.slice?.(4))&&k.startsWith('set-')?k:'all';
   if(k!==this.group){this.group=k;this.reset()}
   const E=this.book.cats[k],set=k.startsWith('set-')?k.slice(4):'';
   const list=E||this.book.series[set]||this.items,shuffle=k==='fav'||k==='recent',motion=k==='move',table=k==='ingredient'||k==='food';
   const name=({looks:'布嚕造型',move:'動作收藏冊',all:'全部圖鑑',fav:'我的最愛',recent:'最近收藏'})[k]||(set?this.book.sets[set][0]+'系列':this.book.groups[k][0]+'圖鑑');
   const subgroups=table?['全部',...new Set(E.map(e=>e.section||'點心與家常菜'))]:motion?['全部','日常','互動','睡眠','舞蹈','運動','搞怪',...new Set(E.map(e=>e.label))].filter((x,i,a)=>a.indexOf(x)===i):!E?['全部',...Object.keys(this.book.groups)]:[];
   return h`<div class="albumWrap bookListing">
    ${this.heading(name,shuffle?'BLUU COLLECTION':(set?this.book.sets[set][1]:'BLUU COLLECTION')+'  ·  '+this.count(list)+' / '+list.length,'go:collection','圖鑑')}
    ${set?h`<div class="shelfRail themes">${Object.entries(this.book.sets).map(([key,[n]])=>shelfTab('books:set-'+key,n,key===set))}</div>`:''}
    ${E?h`<div class="shelfRail bookKinds">${Object.entries(this.book.groups).map(([key,[n]])=>shelfTab('books:'+key,n,key===k))}</div>`:''}
    ${k==='move'?h`<button class="takeEntry" data-a="openTouchBook">${ic('paw')}觸摸圖鑑<span>${BluuTakes.library.length} 種互動</span>${ic('right')}</button>`:''}
    <div class="bookFilters">
     <label class="bookQuery">${ic('search')}<input type="search" name="bookSearch" data-i="bookSearch" value="${this.search}" aria-label="搜尋圖鑑" placeholder="${motion?'動作名稱、編號或情境':k==='ingredient'?'中文、英文、日韓文或別名':k==='food'?'菜名、編號或食材':'搜尋名稱、編號或系列'}"></label>
     ${k==='recent'?'':h`<div class="ownership">${[['all','全部'],['got','已收藏'],['new','未收藏']].map(([a,n])=>shelfTab('bookFilter:'+a,n,this.filter===a))}</div>`}
    </div>
    ${subgroups.length?h`<div class="shelfRail subby">${subgroups.map(key=>shelfTab('bookTag:'+key,motion||table||key==='全部'?key:this.book.groups[key][0],key===this.subcat))}</div>`:''}
    <div id="bookList" class="${set?'seriesTurn':''}">${this.fill()}</div>
   </div>`
 },
 reset(){this.limit=24;this.search='';this.subcat='全部';this.filter='all';this.sort=this.group==='recent'?'new':'order'},
 refreshList(){
  if(!$('#bookList'))return;
  $('#bookList').innerHTML=val(this.fill());
  for(const el of $$('[data-a^="bookTag:"],[data-a^="bookFilter:"]'))el.setAttribute('aria-pressed',String(['bookTag:'+this.subcat,'bookFilter:'+this.filter].includes(el.dataset.a)))
 },
 alignRail(rail){
  if(!rail)return;
  const selected=rail.querySelector('[aria-pressed=true]');
  if(!selected)return;
  const item=selected.getBoundingClientRect(),box=rail.getBoundingClientRect();
  rail.scrollTo({left:rail.scrollLeft+(item.left+item.right-box.left-box.right)*.5,behavior:'instant'})
 },
 align(){
  for(const rail of $$('.shelfRail'))this.alignRail(rail);
  if(this.focusCard&&UI.sub!=='view'){
   const c=$('[data-card="'+this.focusCard+'"]');c?.classList.add('returnToy');this.focusCard=''
  }
 }
};

PAGES.collection=()=>Album.front();
PAGES['collection-shelf']=arg=>Album.shelf(arg);
PAGES['collection-view']=()=>Album.detail();
PAGES['collection-closet']=()=>Album.closet();
PAGES['collection-memory']=()=>Album.memories();
ACTS.books=k=>{Album.group='';UI.go('collection','shelf',k,{top:true})};
ACTS.bookCats=()=>{Album.showCategories=!Album.showCategories;UI.render()};
ACTS.bookPrefs=()=>Sheet.open({title:'收藏冊選項',body:()=>h`
 ${sw('bookSecrets',Album.anonymous,'隱藏剪影名稱','未收藏的卡片只顯示編號。點開可以自由預覽。')}
 ${sw('bookSyncVoice',DB.pref('syncVoice',false),'演出時朗讀','使用裝置的中文語音。安靜模式下不朗讀。')}
 <div class="bookFine"><h3>美術稀有度</h3><div class="shelfRail">${Object.entries(BluuBook.ranks).map(([a,n])=>h`<span><b class="rank rank${a}">${a}</b> ${n}</span>`)}</div>
 <p>圖鑑的等級只用來區分美術細節。每件作品都可以自由預覽、免費收藏，無需抽取或健康打卡。</p>
 <p>在小屋探索家具、走進花園或是拍張照片，也能遇到新的收藏。愛心會把你想再看的物件加入「收藏」。</p></div>
 ${jump('books:move','play','動作收藏冊')}${jump('go:collection:closet','shirt','進入衣帽間')}`});
ACTS.bookSecrets=()=>{DB.setPref('bookSecret',!Album.anonymous);Sheet.refresh()};
ACTS.bookSyncVoice=()=>{DB.setPref('syncVoice',!DB.pref('syncVoice',false));Sheet.refresh()};
ACTS.bookHeart=(id,node)=>{
 const e=BluuBook.byId.get(id);if(!e)return;
 const motion=e.cat==='move',key=motion?'favoritePose':'bookFav',t=motion?e.clip:id;
 const f=DB.pref(key,[]),added=!f.includes(t);
 if(added&&!Album.keep(e))return;
 DB.setPref(key,added?[t,...f]:f.filter(x=>x!==t));
 if(added)node?.querySelector?.('svg')?.classList.add('spring');
 node?.setAttribute?.('aria-pressed',String(added));
 if(UI.sub==='view')Life.scene();if(Sheet.st.length)Sheet.refresh()
};
ACTS.bookSort=()=>{Album.sort=({order:'new',new:'rank',rank:'order'})[Album.sort];Album.refreshList()};
ACTS.bookSearch=v=>{Album.search=v;Album.limit=24;Album.refreshList()};
ACTS.bookFilter=k=>{Album.filter=k;Album.limit=24;Album.refreshList()};
ACTS.bookTag=k=>{Album.subcat=k;Album.limit=24;Album.refreshList()};
ACTS.moreBook=()=>{Album.limit+=24;Album.refreshList()};
ACTS.resetBook=()=>{Album.reset();UI.render()};
ACTS.bookView=(id,el)=>{
 if(!BluuBook.byId.has(id))return;
 if(UI.tab==='collection'&&UI.sub!=='view'){
  Album.from=UI.sub;Album.ref=UI.arg;Album.offset=scrollY
 }else if(UI.tab!=='collection'){Album.from='';Album.ref='';Album.offset=0}
 const fly=el?.closest?.('.bookCard')?.getBoundingClientRect();
 if(fly)Album.entry={x:fly.x+fly.width/2,y:fly.y+fly.height/2};
 UI.go('collection','view',id,{top:true});
 Snd.play('page')
};
ACTS.bookReturn=()=>{
 if(UI.sub==='view'&&window.TableToys?.returnToDish())return;
 const isView=UI.sub==='view',old=Album.view.id,top=Album.offset,ref=Album.ref;
 Album.focusCard=old;
 UI.go('collection',isView?Album.from||'':'',isView?ref:'',{top:true});
 if(isView)scrollTo(0,top);
};
ACTS.bookKeep=()=>{Album.keep(Album.view);UI.render()};
