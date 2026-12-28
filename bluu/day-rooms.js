'use strict';
/* The six original locations stay compatible with the album, courses
   and saved layouts. Each new interior has its own 3D furniture, picking
   volumes, lighting and a free lane in front of the furniture. */
const BluuRooms=window.BluuRooms=(()=>{
 const A=BluuApps,D=BluuDay,K=BluuKit;
 const {enabled,app}=D;
 const places=[
  ['living','客廳','s_sit','ask later','客廳'],
  ['bed','臥室','dy_night','rest h_dream','臥室'],
  ['kitchen','廚房','dy_kitchen','pantry recipes theater','廚房'],
  ['dining','餐廳','g_k_cal','table mealbook drink','餐廳'],
  ['bath','浴室','hm_dropper','washCare dentist supplies','浴室'],
  ['beauty','梳妝室','dy_skin','skin vanity skinPlan','梳妝室'],
  ['closets','衣帽間','dy_wardrobe','outfits closet linenCare','衣帽間'],
  ['study','書房','dy_study','study documents later','書房'],
  ['atelier','工作室','dy_plan','progress ask lists','工作室'],
  ['clinic','藥房','dy_health','h_med h_visit dossierClinic','藥房'],
  ['gym','活動室','dy_move','move walk h_water','活動室'],
  ['park','花園','dy_plant','plants pets','花園'],
  ['stores','儲藏室','dy_box','storage supplies appliances','儲藏室'],
  ['mail','郵局','dy_parcel','parcels card returns','郵局'],
  ['trip','旅行社','dy_travel','travel tripAI trWords','旅行社'],
  ['memo','回憶館','dy_color','colors mem library','回憶館'],
  ['gallery','收藏館','dy_later','collect later wish','收藏館'],
  ['boutique','小商店','dy_shopping','closet collect shopping','小商店']
 ].map(([id,n,pic,keys])=>({id,n,pic,keys:keys.split(' ')}));
 const defs={
   dining:[['早餐桌','餐單','ck_taste'],['拍立得','美食手帳','trip_camera'],['果汁機','飲品工坊','ck_take']],
   bath:[['洗衣機','清潔紀錄','care_towel'],['牙刷杯','口腔照護','care_brush'],['收納車','個人用品','zen_scent']],
   beauty:[['梳妝鏡','肌膚日記','style_cap'],['香水瓶','產品櫃','zen_scent'],['早晚盤','護理計畫','care_towel']],
   closets:[['吊衣架','我的衣物','style_cap'],['穿衣鏡','布嚕換裝','sig_spin'],['洗衣籃','布品照護','learn_tidy']],
   atelier:[['畫架','接續作品','learn_pencil'],['電腦','布嚕 AI','learn_type'],['記事板','待辦','learn_mark']],
   clinic:[['藥品櫃','用藥管理','h_med'],['病歷夾','就醫紀錄','h_report'],['電話','醫療聯絡簿','learn_mark']],
   stores:[['收納架','東西在哪裡','learn_tidy'],['用品櫃','家庭庫存','learn_cards'],['家電箱','家電保固','learn_mark']],
   mail:[['包裹架','物流進度','learn_tidy'],['郵筒','旅行明信片','trip_camera'],['服務鈴','退換貨','learn_mark']],
   trip:[['行李箱','我的旅行','trip_field'],['地球儀','安排行程','trip_atlas'],['站牌','翻譯','learn_cards']],
   memo:[['畫具','色彩日記','learn_pencil'],['相機','布嚕相冊','trip_camera'],['剪貼簿','生活庫','learn_mark']],
   gallery:[['玻璃櫃','布嚕圖鑑','toy_bear'],['收藏冊','稍後收藏','learn_cards'],['紀念瓶','旅行願望','trip_autumn']],
   boutique:[['展示架','試穿造型','style_cap'],['禮物盒','布嚕收藏','sig_wave'],['提袋','購物清單','learn_tidy']]
 };
 const extra=k=>Object.hasOwn(defs,k),here=()=>W.scene==='park'?'park':W.zone;
 const byId=new Map(places.map(p=>[p.id,p]));
 const tools=new Map();
 const tool=(p,i)=>p.keys[i]==='tripAI'?'trAskAI':app(p.keys[i])?.act;
 const access=(p,i)=>enabled(p.keys[i])&&!!tool(p,i);
 const open=(p,i)=>{
    if(!p||!access(p,i))return toast('可在應用中心啟用這個工具');
    const [a,...args]=tool(p,i).split(':');if(!ACTS[a])return;
    Sheet.closeAll(true);ACTS[a](...args)
 };
 for(const [i,id]of Object.keys(defs).entries()){
    const p=byId.get(id),x=35+18*i;
    ZONES[id]={n:p.n,x};
    SPOTS[id]=[];
    for(const [j,[n,title,clip]]of defs[id].entries()){
       const key='lf_'+id+'_'+j;
       tools.set(key,{p,j,n,title,clip});
       SPOTS[id].push([key,n]);
       roomLinks[key]=[n,title,'apps','lrUse:'+key,id];
       const ox=[-1.58,0,1.58][j];
       HOME.furn[key]={id:key,room:id,n,x:x+ox,y:0,z:-1.38,cy:1.06,box:[.74,1.03,.55],spot:[x+ox+(j===0?.34:j===2?-.34:.48),.23,j===2?-.55:.55]};
       B['f_'+key]=function*(f){
          const a=W.A;
          yield* B.at(f);
          Brain.lookAt=[f.x,f.cy+.18,f.z];
          yield* a.turn(0);
          Brain.lookAt=null;
          const c=CLIPS[clip]||CLIPS.sig_tilt;
          if(c?.base&&POSTURE[c.base])yield* a.to(c.base,1.15);
          if(c)yield* a.run(c.id);
          W.shot(SHOT.life)
       }
    }
 }
 ACTS.lrUse=k=>{const t=tools.get(k);if(t)open(t.p,t.j)};
 ACTS.lrOpen=(id,i)=>open(byId.get(id),+i);
 let roomRequest=0;
 ACTS.lrEnter=async id=>{
   const request=++roomRequest;
   const p=byId.get(id);if(!p)return;
   if(!Stage.ok)return ACTS.lrDetail(id);
   if(extra(id)&&!window.BluuInteriors&&window.BluuPacks){
      const caller=Sheet.top(),tab=UI.tab;
      const active=()=>request===roomRequest&&Sheet.top()===caller&&UI.tab===tab;
      const timer=setTimeout(()=>{if(active())toast('正在布置'+p.n+'…')},380);
      try{await BluuPacks.load('rooms')}catch{
        if(active())toast('場景暫時無法載入，可先使用工具');
        return
      }finally{clearTimeout(timer)}
      if(!active()||!window.BluuInteriors)return
   }
   Sheet.closeAll(true);
   if(UI.tab!=='house'||UI.sub)UI.go('house');
   W.zmT=1;Object.assign(W.orbit,{ty:0,tp:0});
   ACTS.hz(id)
 };
 ACTS.lrDetail=id=>{
    const p=byId.get(id);if(!p)return;
    Sheet.open({title:p.n,body:()=>h`<div class="lrDetails">
       <img src="${imgSrc(p.pic)}" alt="">
       ${p.keys.map((k,i)=>access(p,i)?jump('lrOpen:'+id+':'+i,app(k).icon,defs[id]?.[i][0]||app(k).n,defs[id]?.[i][1]||app(k).hint):'')}
       ${!p.keys.some((k,i)=>access(p,i))?jump('dsManage','tune','管理應用'):''}
       ${!Stage.ok?K.quiet(Life.noGL?'可直接使用房間工具':'小屋準備中，工具可以先用'):''}
    </div>`,foot:()=>Stage.ok?btn('lrEnter:'+id,'進入'+p.n,'wide','house'):''})
 };
 function map(){
    const o={title:'生活小屋',detail:!Stage.ok,body:()=>h`
       <div class="lrNav">${Stage.ok?chip('lrTab:0','去房間',!o.detail):''}
        ${chip('lrTab:1','用工具',o.detail)}
        ${btn('roomTools','家具清單','g sm','layers')}</div>
       <div class="lrMap">${places.map(p=>h`<button type="button" data-a="${o.detail?'lrDetail':'lrEnter'}:${p.id}" aria-pressed="${String(here()===p.id)}">
          ${img(p.pic)}<span>${p.n}</span></button>`)}</div>`};
    Sheet.open(o)
 }
 ACTS.lrMap=map;
 ACTS.lrTab=v=>{const o=Sheet.top();if(o?.title==='生活小屋'){o.detail=v==='1'||!Stage.ok;Sheet.refresh()}};
 const tray=(room)=>{
   const p=byId.get(room);
   return p?h`<button data-a="lrDetail:${p.id}" class="lrLocation">${ic('apps')}${p.n}${ic('right')}</button>`:''
 };
 const index=()=>h`<div class="lrList">${places.map(p=>jump('lrDetail:'+p.id,'house',p.n,p.keys.filter(enabled).map(k=>app(k).short||app(k).n).join(' · ')))}</div>`;
 const colors=[['原色',''],['藍莓','#5596cd'],['青芽','#8cd7b1'],['蜜桃','#f99d97'],['布丁','#fecb71'],['紫藤','#b397d9']];
 const roomKey='spaceRooms1',setups={};
 function layout(room){
    const opts=DB.pref(roomKey,{})?.[room],n=opts?.o;
    const o=Array.isArray(n)&&n.length===3&&new Set(n).size===3&&n.every(j=>[0,1,2].includes(j))?n.slice():[0,1,2];
    const safe3=(list,a,b)=>[0,1,2].map(j=>Number.isInteger(list?.[j])?clamp(list[j],a,b):0);
    return {o,y:safe3(opts?.y,-1,1),c:safe3(opts?.c,0,colors.length-1)}
 }
 function position(room){
    const raw=DB.pref(roomKey);
    if(setups[room]&&setups[room].raw===raw)return setups[room].data;
    const data=layout(room);setups[room]={raw,data};
    data.o.forEach((id,slot)=>{
       const f=HOME.furn['lf_'+room+'_'+id],c=colors[data.c[id]][1];
       f.x=ZONES[room].x+(slot-1)*1.50;
       f.yaw=data.y[id]*16*DEG;
       f.tint=c?[...hex(c),.47]:null;
       f.spot=[f.x+(slot===0?.39:slot===2?-.39:.48),.21,slot===2?-.55:.55]
    });
    return data
 }
 for(const room of Object.keys(defs))position(room);
 const shot=()=>({...SHOT.life,w:4.53,h:3.21,off:[0,.986,.06],pitch:13*DEG});
 let editing='',item=0;
 function controls(room){
   const p=byId.get(room);
   const data=position(room);
   const key=i=>'lf_'+room+'_'+i;
   const choose=(act,n,sel,icon)=>h`<button type="button" data-a="${act}" aria-pressed="${String(sel)}">${icon?ic(icon):''}${n}</button>`;
   const action=(act,n,icon)=>h`<button type="button" data-a="${act}">${ic(icon)}${n}</button>`;
   const edit=room===editing;
   const toys=[['go:collection:closet','換裝','shirt'],['housePanel:0','表情','heart'],['go:house:touch','摸摸','petHand'],['housePanel:1','玩耍','paw'],['go:ask','對話','mic']];
   return h`<div class="lrInside">
     <div class="lrTop">
       ${action('lrMap','房間','apps')}
       ${action('lrDetail:'+room,p.n,'right')}
       ${action(edit?'lrDone':'lrDecor',edit?'完成':'布置',edit?'check':'tune')}
     </div>
     <div class="lrRack${edit?' editing':''}">
     ${edit?h`<div class="lrPick">${data.o.map(i=>choose('lrSelect:'+i,defs[room][i][0],item===i))}</div>
        <div class="lrArt">${colors.map(([n,c],i)=>h`<button type="button" aria-label="${n}" aria-pressed="${String(i===data.c[item])}" data-a="lrAdjust:c:${i}"><i style="background:${c||'var(--bg)'}">${i===0?'原':i===data.c[item]?ic('check'):''}</i></button>`)}</div>
        <div class="lrPick">
         ${action('lrAdjust:o:-1','左移','left')}
         ${choose('lrAdjust:y:-1','左轉',data.y[item]===-1)}
         ${choose('lrAdjust:y:0','正面',data.y[item]===0)}
         ${choose('lrAdjust:y:1','右轉',data.y[item]===1)}
         ${action('lrAdjust:o:1','右移','right')}
        </div>`:h`
       ${Life.tray?h`<div class="lrPick">${data.o.map(i=>action('hs:'+key(i),defs[room][i][0],'paw'))}</div>`:''}
       <div class="lrToys">
        ${action('tray',Life.tray?'收合':'家具',Life.tray?'down':'layers')}
        ${toys.map(a=>action(...a))}
        ${action('vwZen','沉浸','expand')}
       </div>`}
     </div></div>`
 }
 ACTS.lrDecor=()=>{
   if(!extra(here())||UI.tab!=='house')return;
   if(Life.tray)ACTS.tray();
   editing=here();item=position(editing).o[0];
   W.zmT=1;Object.assign(W.orbit,{ty:0,tp:0});
   W.shot({...shot(),lock:[ZONES[editing].x,.98,.33]});Life.scene()
 };
 ACTS.lrDone=()=>{
    editing='';if(extra(here()))W.shot(shot());Life.scene()
 };
 ACTS.lrSelect=k=>{if(editing===here()&&[0,1,2].includes(+k)){item=+k;Life.scene()}};
 ACTS.lrAdjust=(part,s)=>{
    if(editing!==here()||!extra(editing))return;
    const n=+s,c=layout(editing);
    if(part==='o'&&Math.abs(n)===1){
       const i=c.o.indexOf(item),to=(i+n+3)%3;
       [c.o[i],c.o[to]]=[c.o[to],c.o[i]]
    }else if(part==='c'&&colors[n])c.c[item]=n;
    else if(part==='y'&&[-1,0,1].includes(n))c.y[item]=n;
    else return;
    const v={...DB.pref(roomKey,{}),[editing]:c};
    if(!DB.commit([['pref/'+roomKey,{id:roomKey,v}]]))return toast('沒有儲存，請檢查空間');
    position(editing);Life.scene()
 };
 const leave=()=>{if(editing!==here()||UI.tab!=='house'||UI.sub)editing=''};
 return {places,tools,extra,here,byId,shot,tray,index,access,position,layout,controls,leave}
})();
