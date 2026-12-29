'use strict';
// The garden is a view over the LIFE plant, agenda and care tables. A
// photograph is attached to an observation. It never implies watering.
// These are short, original summaries, with a species-level source link.
const BluuPlants=window.BluuPlants=(()=>{
 const D=BluuDay,K=BluuKit,F=BluuFind,S=BluuSpace;
 const {words,history,enabled,get,dayName}=D,{quiet,photo,empty}=K;
 const nav=['plants','gardenBook','gardenCare','gardenAlbum'];
 const labels=['香草','觀葉','多肉','觀花'];
 const plants=[
   ['spearmint','綠薄荷','Mentha spicata','留蘭香 薄荷 Spearmint',0,'日照充足，也耐半日照','維持微濕，留意乾燥','莖會沿地生根，適合獨立種一盆'],
   ['basil','甜羅勒','Ocimum basilicum','羅勒 Sweet Basil',0,'充足直射光','保濕並讓多餘水分排出','摘去枝端嫩芽，有助長出側枝'],
   ['rosemary','迷迭香','Salvia rosmarinus','Rosemary',0,'充足直射光','稍乾再澆，土要透水','避免頻繁澆水，留意盆底積水'],
   ['pilea','鏡面草','Pilea peperomioides','圓葉冷水花 Chinese money plant',1,'明亮散射光','讓土壤微濕，排水通暢','別靠近暖氣或冷風口'],
   ['pothos','黃金葛','Epipremnum aureum','綠蘿 绿萝 Pothos',1,'明亮散射光','等介質變乾再澆','耐弱光，明亮處較適合生長'],
   ['sansevieria','虎尾蘭','Dracaena trifasciata','虎皮蘭 Sansevieria Snake plant',1,'半日照，耐弱光','等土乾再澆，冬季減量','盆土太濕容易爛根'],
   ['aloe','庫拉索蘆薈','Aloe vera','蘆薈 Aloe barbadensis',2,'全日照至半日照','等盆土乾透再澆','選有排水孔的盆與多肉介質'],
   ['echeveria','月影','Echeveria elegans','墨西哥雪球 石蓮花 Mexican snowball',2,'全日照至半日照','土要偏乾，避免積水','可用淺盆，留意基部的小芽'],
   ['chin','緋牡丹仙人掌','Gymnocalycium mihanovichii','緋牡丹 仙人球 Moon cactus',2,'明亮散射光','乾透再澆，休眠時減少','避免霜凍，使用排水好的介質'],
   ['daisy','雛菊','Bellis perennis','English Daisy',3,'上午日照，午後遮陰','保持涼爽微濕','夏天留意高溫，別讓盆土太乾'],
   ['tulip','鬱金香','Tulipa','鬱金香屬 Tulip',3,'充足直射光','生長期適度保濕，避免積水','偏好涼爽的冬季與乾燥的夏季'],
   ['violet','非洲紫羅蘭','Streptocarpus ionanthus','非洲菫 African Violet Saintpaulia',3,'明亮過濾光','保濕，使用透水的介質','讓中心生長點露在土面上方']
 ].map(([id,name,latin,alias,group,light,water,tip])=>({
    id,name,latin,alias,group,light,water,tip,title:name,
    detail:[alias,latin,labels[group],light,water,tip].join(' '),
    url:'https://plants.ces.ncsu.edu/plants/'+latin.toLowerCase().replaceAll(' ','-')+'/'
 }));
 const species=id=>plants.find(p=>p.id===id);
 const guess=x=>{
    const s=(x.species||x.n||'').trim().toLowerCase();
    return s&&(plants.find(p=>p.name===s||p.latin.toLowerCase()===s||p.alias.split(' ').includes(s))||
       plants.find(p=>s.includes(p.name)||s.includes(p.latin.toLowerCase())))
 };
 const asset=x=>enabled('gardenBook')&&guess(x)?.id;
 const shade=g=>['green','blue','sun','pink'][g];
 const live=k=>enabled('plants')&&enabled(k)&&!S.privateView();
 const mine=id=>get(id)?.kind==='plants'?get(id):null;
 const blocked=()=>quiet('隱私模式已隱藏私人紀錄','lock');
 const flower=p=>h`<figure class="btPot" data-tint="${shade(p.group)}">${img('dy_'+p.id)}</figure>`;
 const shelfTitle=(label,n)=>h`<div class="btLabel"><h2>${label}</h2><span>${n}</span></div>`;
 const book='gardenBook',care='gardenCare',album='gardenAlbum';
 D.page(book,()=>{
    const s=D.state(book);
    return D.shell(book,h`<div class="btBook">
      ${D.filter(book,[['','全部'],...labels.map((n,i)=>[i+'',n])],true,'找品種、別名或光線')}
      ${D.list(book,()=>{
        const q=F.terms(s.q),list=plants.filter(p=>(!s.filter||s.filter===p.group+'')&&(!q.length||F.match(p,q)));
        return list.length?h`<div class="btGrid">
         ${list.map(p=>h`<button data-a="btGuide:${p.id}">
          ${flower(p)}<b>${p.name}</b><small>${p.light}</small>
         </button>`)}
        </div>`:empty('leaf','沒有符合的品種','可以直接加入自己的植物','dyNew:plants','自行新增')
      })}
      ${quiet('插圖示意，照護依環境調整')}
    </div>`,{en:'PLANT GUIDE',nav,add:'dyNew:plants'})
 });
 ACTS.btGuide=id=>{
    const p=species(id);if(!p||!enabled(book))return;
    const home=()=>$('.btBook [data-a="btGuide:'+p.id+'"] .btPot img');
    const detail=()=>$('#modal .btHead .btPot img');
    const from=home();
    BluuView.lift(from,detail,()=>Sheet.open({title:labels[p.group]+' · 植物圖鑑',
      onClose:()=>{if(from?.isConnected&&from===home()&&UI.tab==='days'&&UI.sub===book)BluuView.lift(detail(),home)},
      body:()=>h`<div class="btDetail">
      <div class="btHead">${flower(p)}
        <div><h2>${p.name}</h2><small lang="la">${p.latin}</small></div></div>
        ${D.fields([['光線',p.light],['澆水',p.water],['小提示',p.tip]])}
        ${K.link(p.url,'北卡州立大學 · 園藝資料')}
      </div>`,foot:()=>h`${btn('btAdopt:'+p.id,'加入我的花園','wide','plus')}`}))
 };
 ACTS.btAdopt=id=>{
    const p=species(id);if(!p||!enabled(book))return;
    D.edit('plants','',{n:p.name,species:p.name,info:p.light,note:p.water,care:'澆水'},
        {closeAll:true,show:true,notice:'可改名並設定照護提醒'})
 };
 F.stream('plantBook','植物圖鑑',function*(){
    if(enabled(book))for(const p of plants)yield F.result('植物圖鑑','leaf',p.name,p.light,()=>ACTS.btGuide(p.id),p.detail)
 });
 const planting=(k,x)=>live(k)&&x?.kind==='plants'&&mine(x.id)===x;
 function actions(x){
   const model=asset(x),privateView=S.privateView();
   return h`${model?jump('btGuide:'+model,'book','查看植物圖鑑'):''}
     ${privateView?'':jump('btWater:'+x.id,'bell',x.active?'調整照護提醒':'設定澆水提醒')}
     ${live(album)?jump('btPhotos:'+x.id,'camera','成長相簿'):''}
     ${BluuLabel.permit('plant')?jump('leTagPlant:'+x.id,'hmTag','植物標籤'):''}`
 }
 ACTS.btWater=id=>{
    const x=mine(id);if(!planting('plants',x))return;
    D.edit('plants',id,{},{
       prepare:v=>v.active?{}:{care:'澆水',active:true,d:today(),remind:true},
       notice:'請核對照護事項與日期'
    })
 };
 const pickable=x=>[x.id,words([x.n,x.place])];
 const listMine=()=>D.all('plants').sort((a,b)=>b.updated-a.updated);
 const narrow=(k,all)=>{
    const s=D.state(k),id=mine(s.plant)?.id||'';
    const list=id?all.filter(x=>x.id===id):all;
    return {list,select:all.length<2?'':K.select('plant','顯示植物',[['','全部植物'],...all.map(pickable)],id,'btFilter:'+k)}
 };
 ACTS.btFilter=(val,k)=>{
   if(![care,album].includes(k)||!live(k)||val&&!mine(val))return;
   Object.assign(D.state(k),{plant:val,limit:32});UI.render()
 };
 ACTS.btPhotos=id=>{
   if(!planting(album,mine(id)))return;
   Object.assign(D.state(album),{plant:id,limit:32});Sheet.closeAll();UI.go('days',album)
 };
 const placeholder=()=>empty('leaf','先把植物帶進花園','之後就能拍照、記下成長','dyNew:plants','新增植物');
 const recent=xs=>xs.flatMap(x=>history(x,'care').map(e=>({e,x}))).sort((a,b)=>D.recent(a.e,b.e));
 function logLink(k,id){
   return 'dhRecord:'+id+':'+today()+(k===album?':photo':'')
 }
 ACTS.btWrite=k=>{
   if(![care,album].includes(k)||!live(k))return;
   const xs=listMine(),id=mine(D.state(k).plant)?.id;
   if(id||xs.length===1)return ACTS.dhRecord(id||xs[0].id,today(),k===album?'photo':'note');
   if(!xs.length)return D.edit('plants');
   const o={title:'為哪一盆記錄？',protected:true,limit:20,body:()=>h`
     ${xs.slice(0,o.limit).map(x=>jump(logLink(k,x.id),'leaf',x.n,x.place))}
     ${xs.length>o.limit?btn('btMore','顯示更多','s sm wide','down'):''}`,
     plantPicker:true};
   Sheet.open(o)
 };
 ACTS.btMore=()=>{const o=Sheet.top();if(o?.plantPicker){o.limit+=20;Sheet.refresh()}};
 function wrap(k,en,render){
    D.page(k,()=>{
       const ready=live(k),all=ready?listMine():[],a=k===album;
       return D.shell(k,ready?all.length?render(narrow(k,all)):placeholder():blocked(),
         {en,nav,add:ready&&all.length?'btWrite:'+k:false,
          tools:!a&&ready&&enabled('agenda')?icoBtn('go:days:agenda','cal','生活日曆'):''})
    })
 }
 wrap(care,'PLANT JOURNAL',({list,select})=>{
    const now=today(),rows=recent(list);
    const top=list.map(x=>({x,d:BluuHousehold.nextDate(x)}))
         .sort((a,b)=>(a.d||'z').localeCompare(b.d||'z'));
    return h`<div class="btLog">${select}
       ${shelfTitle('下次照護',btn('btWrite:'+care,'記一筆','sm','plus'))}
       <div class="btRow">${top.map(({x,d})=>h`<article>
         <button data-a="dyView:${x.id}">${D.art(x)}<span><b>${x.n}</b>
          <small>${d?words([dayName(d),x.time,x.care]):'還沒有安排'}</small></span></button>
          <button data-a="btWater:${x.id}" aria-label="${x.n}的照護提醒">${ic(x.remind?'bell':'cal')}</button>
       </article>`)}</div>
       ${shelfTitle('照護紀錄',rows.length+' 筆')}
       ${D.list(care,()=>D.limited(care,rows,events=>events.length?h`<div class="btEvents">
         ${events.map(({e,x})=>h`<button data-a="${e.photo&&live(album)?'leGrow:'+x.id+':'+e.id:'dyView:'+x.id}">
           <time>${dayName(e.d)}<small>${e.time}</small></time>
           <span><b>${words([x.n,e.label])}</b><small>${e.note}</small></span>
           ${e.photo&&live(album)?photo(e.photo,x.n):ic('right')}
         </button>`)}
       </div>`:quiet('這裡會留下每次照護的紀錄')))}
    </div>`
 });
 const pictures=xs=>recent(xs).filter(({e})=>K.isPhoto(e.photo));
 wrap(album,'GROWTH ALBUM',({list,select})=>{
    const rows=pictures(list);
    return h`<div class="btLog">${select}
      ${shelfTitle(rows.length+' 張成長照片',btn('btWrite:'+album,'加照片','sm','camera'))}
      ${D.list(album,()=>D.limited(album,rows,events=>events.length?h`<div class="btGrid btPhotos">
         ${events.map(({x,e})=>h`<button data-a="leGrow:${x.id}:${e.id}">
           <figure>${photo(e.photo,x.n)}</figure><b>${x.n}</b>
           <small>${words([dayName(e.d),e.label])}</small></button>`)}
       </div>`:empty('camera','還沒有成長照片','拍下新芽或第一朵花','btWrite:'+album,'加入第一張')))}
    </div>`
 });
 const still=(x,e)=>planting(album,x)&&e?.op==='care'&&e.ref===x.id&&K.isPhoto(e.photo)&&DB.get('lifeEvent',e.id)===e;
 ACTS.leGrow=(id,log)=>{
    const x=mine(id),e=DB.get('lifeEvent',log);
    if(!still(x,e))return;
    const rows=pictures([x]),i=rows.findIndex(r=>r.e===e);if(i===-1)return;
    const o={title:x.n,protected:true,compare:false,plantPic:{x,e},after:()=>fillPhotos(),
      tools:()=>icoBtn('btRemove','trash','移除照片'),
      body:()=>{
         if(!still(x,e))return blocked();
         const prev=rows[i+1]?.e;
         const show=v=>h`<figure>${photo(v.photo,x.n)}
           <figcaption>${v.d} · ${v.time}</figcaption><b>${v.label}</b>
           ${v.note?h`<p>${v.note}</p>`:''}</figure>`;
         return h`<div class="btLook">${o.compare&&still(x,prev)?show(prev):''}${show(e)}</div>`
      },
      foot:()=>h`${rows[i+1]?btn('btCompare',o.compare?'單張照片':'與上次對照','s','layers'):''}
          ${btn('dyView:'+x.id,'植物資料','wide','leaf')}`};
    Sheet.open(o)
 };
 ACTS.btCompare=()=>{
   const o=Sheet.top();if(o?.plantPic&&live(album)){o.compare=!o.compare;Sheet.refresh()}
 };
 ACTS.btRemove=()=>{
   const a=Sheet.top()?.plantPic;if(!a||!still(a.x,a.e))return;
   const {x,e}=a;
   ask2('移除這張照片？','保留文字紀錄，照片無法復原','移除',()=>{
      if(Sheet.top()?.plantPic!==a||!still(x,e)||DB.outdated())return toast('資料已更改，請重新開啟');
      const next={...e,photo:'',updated:Date.now()};
      if(!D.valid('lifeEvent',e.id,next)||!DB.commit([[D.evtKey(e),next]],{title:'移除成長照片',toast:'已移除照片'}))return toast('這次沒有移除');
      K.drop(e.photo);Sheet.close();D.update()
   })
 };
 return {nav,asset,actions}
})();
