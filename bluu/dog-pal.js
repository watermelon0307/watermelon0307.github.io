'use strict';
/* The companion has a persistent look, independent of a single costume or
   outfit photograph. Dressing it never edits the saved health profile. */
const BluuPal=window.BluuPal=(()=>{
 const key='palProfile';
 // Numeric model IDs are only for the shader. Storage and actions use names.
 const shapes={
    bluu:['布嚕','#b5d9f1','#568fbe',0],
    shiba:['柴犬','#eea15c','#b66535',1],
    bichon:['比熊','#fff9ed','#cfae94',2],
    maltese:['馬爾濟斯','#fffdfa','#d89173',3]
 };
 const colours={
    natural:['原色'],
    mist:['晴空','#b0d8f7','#538abb'],
    mint:['薄荷','#bfe9d5','#508f84'],
    peach:['杏桃','#ffd9bb','#cb8277'],
    lilac:['紫藤','#e1d7ff','#9988c9']
 };
 const traits={
    bluu:['原味','今天想做點什麼？',[]],
    lively:['活潑','尾巴準備好了，出發！',['wag','pawshift','earshake','stretch']],
    calm:['安靜','慢慢來，一次一件。',['breathe','blink','yawn','bored']],
    merry:['幽默','我的耳朵也有在聽。',['earshake','tilt','sniffair','lookaround']],
    dry:['吐槽','待辦可以排隊，休息不用。',['bored','tilt','yawn','lookaround']]
 };
 const lists={look:shapes,hue:colours,temper:traits};
 const safe=(k,v)=>Object.hasOwn(lists,k)&&typeof v==='string'&&Object.hasOwn(lists[k],v);
 const clean=v=>({look:safe('look',v?.look)?v.look:'bluu',hue:safe('hue',v?.hue)?v.hue:'natural',
                  temper:safe('temper',v?.temper)?v.temper:'bluu'});
 const same=(a,b)=>a.look===b.look&&a.hue===b.hue&&a.temper===b.temper;
 let current=clean(),draft=null;
 function coat(v){
   if(v.look==='bluu'&&v.hue==='natural')return null;
   const native=shapes[v.look],ink=v.hue==='natural'?native:colours[v.hue];
   return {coat:hex(ink[1]),mark:[...hex(ink[2]),native[3]]}
 }
 // Use the original room until a verified local poster is available.
 // A saved coat must not require WebGL, wardrobe preview, or an unselected
 // download. Late images (including single-file resources) are disposable.
 let requested='';
 function backdrop(){
   const stage=document.getElementById('stage');
   if(!stage)return;
   const home=UI.tab==='home',house=UI.tab==='house'&&!UI.sub;
   const still=Life.noGL||home&&document.body.classList.contains('roomStill');
   const enabled=still&&(home||house)&&!(current.look==='bluu'&&current.hue==='natural');
   const portrait=picture(current.look,current.hue);
   const suffix=portrait.slice('dy_pup'.length);
   const id=enabled?'dy_nook'+(document.body.classList.contains('roomDark')?'night':'day')+suffix:'';
   if(requested===id)return;
   requested=id;
   if(!id||stage.dataset.pal!==suffix){
      stage.style.removeProperty('--pl-room');
      delete stage.dataset.pal;delete stage.dataset.portrait
   }
   if(!id)return;
   const fetchImage=()=>{
      if(requested!==id)return;
      const im=new Image();
      im.decoding='async';
      im.onload=()=>{
         if(requested!==id||im.naturalWidth<2)return;
         stage.style.setProperty('--pl-room','url("'+im.src+'")');
         stage.dataset.pal=suffix;
         if(fallback)stage.dataset.portrait='';else delete stage.dataset.portrait
      };
      // A device may only have downloaded the small wardrobe pictures.
      // Never retry a missing backdrop on every render while offline.
      let fallback=false;
      im.onerror=()=>{
         if(requested!==id||fallback||stage.dataset.pal===suffix)return;
         fallback=true;
         im.src=imgSrc(portrait)
      };
      im.src=imgSrc(id)
   };
   if(window.BluuPacks&&!BluuPacks.ready('art/icons'))BluuPacks.load('art/icons').then(fetchImage,()=>{if(requested===id)requested=''});
   else fetchImage()
 }
 function show(v){
   W.pelt=coat(v);
   if(Stage.ok){Stage.openFrame=W.frames;Stage.schedule()}
 }
 const read=()=>clean(DB.pref(key));
 const sync=()=>{
    const next=read();
    if(same(next,current))return;
    current=next;
    if(!draft)show(next);
    backdrop()
 };
 const init=()=>{
    current=read();
    show(current);
    addEventListener('online',()=>{requested='';backdrop()});
    DB.subs.push(k=>{if(k==='*'||k==='pref/'+key)sync()})
 };
 // A change of temperament affects optional, low-priority motions only.
 // No pet interaction, alarm, wardrobe, class or sleep is interrupted.
 function idle(){
    if(current.temper==='bluu'||Brain.cur||Brain.place||Brain.calm||Brain.reduce||
      Brain.mode!=='life'||W.scene!=='home'||W.A?.sleep>.1||Math.random()>.57)return false;
    const choices=traits[current.temper][2].filter(id=>CLIPS[id]?.cat==='待機'&&!CLIPS[id].act&&CLIPS[id].n!==Brain.label);
    if(!choices.length)return false;
    const id=pick(choices);
    Brain.start(1,CLIPS[id].n,B.idle(id));
    return true
 }
 const picture=(look,hue)=>'dy_pup'+look+(hue==='natural'?'':hue);
 function panel(){
   const {look,hue,temper}=draft.value;
   const row=(k,b)=>Object.entries(lists[k]).map(([id,entry])=>h`<button data-a="palPick:${k}:${id}" aria-pressed="${String(draft.value[k]===id)}">${b(id,entry)}<span>${entry[0]}</span></button>`);
   return h`<div class="plPage">
    <div class="plDogs" role="group" aria-label="外觀">
     ${row('look',id=>img(picture(id,hue)))}
    </div>
    <h3>毛色</h3>
    <div class="plDyes" role="group" aria-label="毛色">
     ${row('hue',(id,ink)=>h`<i style="--pl-tone:${ink[1]||shapes[look][1]};--pl-tip:${ink[2]||shapes[look][2]}">${id===hue?ic('check'):''}</i>`)}
    </div>
    <h3>個性</h3>
    <div class="plTemper" role="group" aria-label="個性">${row('temper',()=>'')}</div>
    <div class="plReply" aria-live="polite">${ic('paw')}<span>${traits[temper][1]}</span></div>
    ${Life.noGL||DB.pref('stillWorld',false)||BluuBudget.poster()?h`<p class="note">靜態小屋顯示外觀與毛色</p>`:''}
   </div>`
 }
 const allowed=()=>BluuApps.allowed('pal');
 ACTS.palEdit=()=>{
    if(draft||!allowed())return;
    draft={base:read(),value:read()};
    const dialog=draft;
    Sheet.open({title:'我的布嚕',pal:dialog,
      body:panel,
      foot:()=>h`${btn('palDefault','恢復原版','s')}${btn('palApply','套用','', 'check')}`,
      onClose(){draft=null;current=read();show(current);backdrop()}
    })
 };
 const editing=()=>draft&&Sheet.top()?.pal===draft;
 ACTS.palPick=(k,value)=>{
    if(!editing()||!safe(k,value)||draft.value[k]===value)return;
    draft.value[k]=value;
    if(k!=='temper')show(draft.value);
    Sheet.refresh()
 };
 ACTS.palDefault=()=>{
    if(!editing())return;
    draft.value=clean();
    show(draft.value);Sheet.refresh()
 };
 ACTS.palApply=()=>{
    if(!editing())return;
    if(DB.outdated()||!allowed()||!same(draft.base,read()))return toast('設定已更新，請重新開啟');
    if(!same(draft.base,draft.value)&&!DB.commit([['pref/'+key,{id:key,v:{...draft.value}}]]))return toast('尚未儲存，請再試一次');
    Sheet.close();toast('已套用')
 };
 return {init,idle,backdrop,coat,picture,shapes,colours,greeting:()=>traits[current.temper][1]}
})();
