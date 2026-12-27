'use strict';
// 共用健康紀錄欄位與報告。所有值都是本人填寫或明確匯入。
const CARE_FIELDS={
 med:[['reaction','身體感受'],['place','保存位置或相關醫囑']],
 sleep:[['rating','醒來的感受',['','精神不錯','普通','仍有點累','想再休息']],['awake','夜間醒來次數','count'],['temperature','室溫（°C）'],['humidity','濕度（%）']],
 mood:[['cause','觸發事件'],['stress','感受到的壓力',['','很低','較低','一般','較高','很高']]],
 period:[['flow','流量',['','很少','偏少','普通','偏多','很多']],['pain','疼痛感受',['','沒有','輕微','中等','明顯']],['place','不適位置']],
 symptom:[['where','身體部位',['','頭部','頸部','肩部','胸部','手臂','手部','腹部','腰部','背部','臀部','腿部','腳部','全身','其他']],['span','持續時間'],['pain','不適程度',['','輕微','中等','明顯']],['cause','發生情境']],
 vital:[['source','資料來源',['','手動量測','穿戴裝置讀值','檢驗報告','其他']],['unit','單位'],['place','量測情境']],
 visit:[['place','科別與醫療院所'],['question','下次想問醫師的問題'],['amount','費用（NT$）','count']],
 gut:[['stool','布里斯托分類（選填）',['','1 顆粒狀','2 結塊狀','3 表面裂紋','4 平滑長條','5 柔軟團塊','6 糊狀','7 水狀']],['span','持續時間'],['meal','同日餐點']],
 eyes:[['span','持續時間'],['cause','用眼情境或檢查項目']],
 oral:[['where','牙齒或口腔位置'],['place','診所或照護用品']],
 skin:[['where','部位'],['sensations','感受'],['product','產品與成分'],['angle','拍攝角度'],['date2','產品效期','date']],
 habit:[['span','持續時間'],['cause','時間或地點']],
 relax:[['rating','結束後的感受'],['place','場景或音景']],
 dream:[['where','夢裡的地方'],['rating','醒來的感覺']],
 journal:[['cause','當時的情境'],['thanks','想收藏的一件小事']]
};
const CareViews={
 day:'',medId:'',month:'',medWeek:'',
 fields(kind,r){
  const inputs=CARE_FIELDS[kind]||[];
  return inputs.length?h`<details class="extras" ${inputs.some(([k])=>r[k])?new Raw('open'):''}>
   <summary>更多細節（選填）${ic('down')}</summary>
   ${inputs.map(([k,n,t])=>Array.isArray(t)?h`<label class="fld"><span>${n}</span><select name="${k}" class="in"><option value="">不指定</option>${opts(t.slice(1),r[k])}</select></label>`:
    field2(k,n,r[k]||'',t==='count'?'number':t==='date'?'date':'text',t==='count'?'min="0" step="1"':'maxlength="160"'))}
  </details>`:''
 },
 extra(r){if(r.kind==='water'&&window.BluuDrinks)return BluuDrinks.extra(r);if(r.kind==='period'&&window.BluuTide)return BluuTide.extra(r);if(window.BluuBodyLog?.keys.includes(r.kind))return window.BluuBodyLog.extra(r);if(r.kind==='environment'&&window.BluuAir)return BluuAir.extra(r);if(window.BluuDaily?.kinds.includes(r.kind))return window.BluuDaily.extra(r);if(r.kind==='visit'&&window.BluuDossier?.extra)return BluuDossier.extra(r);return (CARE_FIELDS[r.kind]||[]).filter(([k])=>r[k]!==''&&r[k]!=null).map(([k,n])=>n+' '+r[k]).join(' · ')},
 check(kind,r){
   if(kind==='water'&&Number(r.value)>99999){toast('請核對輸入的 mL 數值');return false}
   if(kind==='med'&&r.tag==='已服用'&&!r.value){toast('請核對名稱');return false}
   return true
 },
 applyDraft(){
  const o=Sheet.top(),form=$('#careForm');if(!o||!form||!o.draft)return;
  for(const [k,v] of Object.entries(o.draft)){
   const el=form.elements.namedItem(k);if(el&&'value' in el&&typeof v==='string')el.value=v
  }
  o.capture=()=>{o.draft=Object.fromEntries(new FormData(form))};
 },
 header(k,latest,rows){
  const cal=jump('careCal:'+k,'cal','紀錄日曆',rows.length?'累計 '+rows.length+' 筆':'依日期瀏覽與補登');
  let hero='';
  if(k==='skin'&&window.BluuSkin)hero=jump('go:skin','cosmetic','肌膚研究所','照護日曆、私人相冊與 3D 梳妝台');
  else if(k==='med')hero=this.box(rows);
  else if(k==='mood'||k==='dream'){
   const recent=rows.filter(r=>r.d>=addDay(today(),-6)&&r.d<=today());
   hero=h`<section class="miniWorld bloom"><div class="modelBox">${this.canvas(k==='dream'?'stars':'flowers',k==='dream'?'夢境星空':'心情花園')}</div><div><small>最近七天</small><h2>${k==='dream'?'夢境星空':'心情花園'}</h2><p>${recent.length?recent.length+(k==='dream'?' 個夢境':' 則心情'):k==='dream'?'寫下夢裡的風景':'留下一朵心情小花'}</p></div></section>`
  }else if(k==='symptom'){
   hero=h`<section class="miniWorld bodyMap"><div class="modelBox">${this.canvas('figure','穿著衣服的身體部位示意')}</div><div><h3>哪裡不舒服？</h3><p class="note">點選位置，拖曳可旋轉</p>
    <div class="chips">${chip('turnModel:front','正面',true)}${chip('turnModel:back','背面',false)}</div>
    <button class="more" data-a="bodyParts">部位清單 ${ic('right')}</button></div></section>`
  }else if(k==='oral'||k==='habit'||k==='eyes'){
   const sub=k==='habit'?'plan':k;
   hero=h`${jump('go:routine:'+sub,'dailyCare',k==='oral'?'牙齒圖譜':k==='habit'?'我的日常照護清單':'用眼與鏡片紀錄',k==='oral'?'查看牙位、日誌與清潔用品':'時間、用品與紀錄日曆')}${jump('focusTimer:'+k,'timer',k==='oral'?'刷牙計時器':k==='habit'?'專注番茄鐘':'用眼休息計時','自行設定時間')}`
  }else if(k==='visit'){
   hero=h`${jump('go:dossier','careCase','健康檔案','就醫日曆、檢驗比較、疫苗、醫療費用與緊急卡')}${jump('visitSummary','list','就醫摘要','選擇日期並整理就醫、症狀與用藥')}${jump('logVisit','plus','預約與回診提醒')}`
  }
  return h`${hero}${cal}`
 },
 canvas(name,title){
  return h`<canvas data-model="${name}" width="460" height="${name==='figure'?578:340}" aria-label="${title}，拖曳以旋轉" role="img"></canvas>`
 },
 mount(){
   const canvas=$('canvas[data-model]');if(canvas&&typeof HealthScene!=='undefined')HealthScene.mount(canvas);
 },
 box(rows){
   const plans=DB.all('remind').filter(r=>r.kind==='med').sort((a,b)=>a.time.localeCompare(b.time));
   if(!plans.length)return jump('remindNew:med','pill','建立我的藥盒','依藥袋或醫囑登記提醒');
   const chosen=plans.find(r=>r.id===this.medId)||plans.find(r=>Health.scheduled(r,today()))||plans[0];
   this.medId=chosen.id;const first=this.medWeek||monday();
   const week=Array.from({length:7},(_,i)=>{
     const d=addDay(first,i),r=rows.find(r=>r.d===d&&r.ref===chosen.id);
     const state=r?.tag||(Health.scheduled(chosen,d)?(d>today()?'已排程':'待核對'):'無安排');
     return {d,r,state}
   });
   this.blisters=week;
   return h`<div class="pillbox">
     <select class="in" aria-label="選擇用藥安排" data-c="pillPlan">${plans.map(r=>h`<option value="${r.id}" ${r.id===chosen.id?new Raw('selected'):''}>${r.time} · ${r.name}</option>`)}</select>
     <div class="rowHead">${icoBtn('pillWeek:-7','left','前一週')}<button class="dateLine" data-a="pillWeek:0">${first} — ${addDay(first,6).slice(5)}</button>${icoBtn('pillWeek:7','right','下一週')}</div>
     <div class="modelBox">${this.canvas('pack','七日紀錄藥板')}</div>
     <div class="blisterLabels">${week.map(({d,r,state},i)=>h`<button data-a="pillDay:${i}" class="${r?'filled':''}" ${!r&&['無安排','已排程'].includes(state)?new Raw('disabled'):''}><span>${WD[(i+1)%7]} ${d.slice(-2)}</span><i>${state}</i></button>`)}</div>
     <small>每格代表該日這項安排的紀錄，不代表劑量或剩餘藥量。</small>
   </div>`
 },
 stats(k,rows){
   if(!rows.length)return '';
   const per=new Map(),days=new Map();
   for(const r of rows){
    const label=r.tag||JOURNALS[r.kind]?.[0]||r.kind;
    per.set(label,(per.get(label)||0)+1);
    days.set(r.d,(days.get(r.d)||0)+(k==='water'?Number(r.value):k==='步數'?parseInt(r.value)||0:1))
   }
   const recent=Array.from(days.entries()).slice(0,14).reverse(),max=Math.max(...recent.map(([d,n])=>n),1);
   const unit=k==='water'?'mL':k==='步數'?'步':'筆';
   return h`<div class="stats">${[...per.entries()].sort((a,b)=>b[1]-a[1]).slice(0,8).map(([n,x])=>h`<div><small>${n}</small><b>${x} 筆</b></div>`)}</div>
   ${k!=='sleep'?h`<h3 class="prompt">最近有紀錄的日期</h3>${recent.map(([d,n])=>h`<div class="bar2">${d.slice(5)}<i style="width:${n/max*53}%"></i>${n.toLocaleString()} ${unit}</div>`)}`:''}`
 }
};
ACTS.pillPlan=id=>{CareViews.medId=id;CareViews.medWeek='';UI.render()};
ACTS.pillWeek=n=>{CareViews.medWeek=+n?addDay(CareViews.medWeek||monday(),+n):'';UI.render()};
ACTS.pillDay=i=>{
 const item=CareViews.blisters[i];if(!item)return;
 if(item.r)return ACTS.log2('med',item.r.id);
 const r=DB.get('remind',CareViews.medId);
 if(r&&item.d<=today()&&Health.scheduled(r,item.d))ACTS.log2('med','',{ref:r.id,value:r.name,d:item.d,t:item.d===today()?nowHM():r.time})
};
ACTS.bodyParts=()=>Sheet.open({title:'選擇部位',body:()=>h`<div class="chips">${CARE_FIELDS.symptom[0][2].slice(1).map(n=>chip('bodyArea:'+n,n,false))}</div>`});
ACTS.bodyArea=n=>ACTS.log2('symptom','',{where:n});
ACTS.turnModel=side=>{HealthScene.turn(side);$$('[data-a^="turnModel:"]').forEach(el=>el.setAttribute('aria-pressed',String(el.dataset.a.endsWith(side))))};
ACTS.logVisit=()=>ACTS.remindNew('visit');


ACTS.careCal=k=>{
 const page={selected:today(),month:today().slice(0,7),kind:k};CareViews.calendar=page;
 Sheet.open({privatePage:true,title:JOURNALS[k][0]+'日曆',body:()=>{
  const m=page.month,first=m+'-01',offset=(new Date(first+'T12:00:00').getDay()+6)%7;
  const start=addDay(first,-offset),rows=Health.records(k),selected=rows.filter(r=>r.d===page.selected);
  const count=new Map();rows.forEach(v=>count.set(v.d,(count.get(v.d)||0)+1));
  const days=Array.from({length:42},(_,i)=>addDay(start,i)).filter((d,i)=>i<35||addDay(start,35).startsWith(m));
  return h`<div class="rowHead monthNav">${icoBtn('shiftMonth:-1','left','上個月')}<button class="dateLine" data-a="shiftMonth:0">${m} · 今天</button>${icoBtn('shiftMonth:1','right','下個月')}</div>
   <div class="monthly">${[...'一二三四五六日'].map(n=>h`<small>${n}</small>`)}${days.map(d=>h`<button data-a="pickDate:${d}" ${d>today()&&k!=='visit'?new Raw('disabled'):''} aria-label="${d}，${count.get(d)||0} 筆" class="${d.startsWith(m)?'':'muted'}" aria-pressed="${String(d===page.selected)}">${+d.slice(-2)}${count.has(d)?h`<i></i>`:''}</button>`)}</div>
   ${head2(page.selected)}${Health.list(selected)}
  `},foot:()=>btn('calRecord','新增當日紀錄','wide','plus')})
};
ACTS.pickDate=d=>{const c=CareViews.calendar;c.month=d.slice(0,7);c.selected=d;Sheet.refresh()};
ACTS.shiftMonth=n=>{
 const c=CareViews.calendar;if(+n===0){ACTS.pickDate(today());return}
 const d=new Date(c.month+'-01T12:00:00');d.setMonth(d.getMonth()+(+n));
 if(c.kind!=='visit'&&ymd(d)>today())return toast('目前只顯示已經過的月份');
 ACTS.pickDate(ymd(d))
};
ACTS.calRecord=()=>{const c=CareViews.calendar;ACTS.log2(c.kind,'',{d:c.selected})};
ACTS.visitSummary=()=>Sheet.open({title:'準備就醫摘要',body:()=>h`<form id="visitForm" data-s="summarize">
 <div class="g2">${field2('a','開始日期',addDay(today(),-29),'date','required')}${field2('b','結束日期',today(),'date','required')}</div>
 <p class="note">只加入以下勾選的紀錄，完成後可列印或另存 PDF。</p>
 ${Vault.banner()}<div class="pickSources">${['visit','med','symptom','vital','period','gut','sleep','mood','skin','eyes','oral','water','environment'].map(k=>h`<label><input type="checkbox" name="${k}" ${Vault.locked(k)?new Raw('disabled'):''} ${['visit','med','symptom'].includes(k)?new Raw('checked'):''}>${JOURNALS[k][0]}</label>`)}</div></form>`,foot:()=>btn('sub:visitForm','整理紀錄','wide')});
ACTS.summarize=v=>{
 if(v.a>v.b)return toast('請核對日期');
 const kinds=Object.keys(JOURNALS).filter(k=>v[k]&&!Vault.locked(k));if(!kinds.length)return toast('請選擇紀錄');
 CareViews.selection={kinds,from:v.a,to:v.b};UI.go('health','visitSummary')
};
PAGES['health-visitSummary']=()=>{
 const sel=CareViews.selection;if(!sel)return PAGES['health-visit']();
 const {kinds,from,to}=sel,rows=Health.records().filter(r=>r.d>=from&&r.d<=to&&kinds.includes(r.kind));
 return h`${back('go:health:visit','就醫檔案')}${title2('HEALTH','就醫摘要',icoBtn('visitSummary','tune','篩選'))}
  <p>${from} — ${to} · ${rows.length} 筆本人登記</p><p class="note">內容未經醫療人員驗證。分享前請核對選取範圍。</p>
  <div class="btns noPrint">${btn('visitSummary','調整範圍','s')}${btn('printCare','列印 / PDF')}</div>
  ${kinds.map(k=>h`${head2(JOURNALS[k][0])}${Health.list(rows.filter(r=>r.kind===k))}`)}
 `
};
// 共用一個獨立的小型 WebGL2 緩衝區。只有切換內容或拖動才重繪。
// 鏡頭使用正交投影，點選由相同幾何的部位編號緩衝判定。
const HealthScene={
 init(){
  if(this.gl&&!this.gl.isContextLost())return true;
  this.surface=document.createElement('canvas');
  const gl=this.gl=this.surface.getContext('webgl2',{alpha:true,antialias:true,premultipliedAlpha:true,preserveDrawingBuffer:true});if(!gl)return false;
  this.partTarget=null;
  const p=this.program=gl.createProgram();
  const add=(kind,src)=>{
    const sh=gl.createShader(kind);gl.shaderSource(sh,'#version 300 es\nprecision highp float;\n'+src);
    gl.compileShader(sh);if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh));
    gl.attachShader(p,sh);gl.deleteShader(sh)
  };
  add(gl.VERTEX_SHADER,`layout(location=0) in vec3 aPos;
   layout(location=1) in vec3 aN;
   layout(location=2) in vec4 aC;
   layout(location=3) in float aPart;
   uniform vec4 uFrame;uniform float uPivot;
   out vec3 vNormal;out vec4 vColor;flat out float vPart;
   vec3 spin(vec3 p){float y=uFrame.z, x=uFrame.w;vec3 q=vec3(p.x*cos(y)+p.z*sin(y),p.y,p.z*cos(y)-p.x*sin(y));return vec3(q.x,q.y*cos(x)-q.z*sin(x),q.y*sin(x)+q.z*cos(x));}
   void main(){vec3 p=spin(aPos-vec3(0.,uPivot,0.));vNormal=spin(aN);vColor=aC;vPart=aPart;gl_Position=vec4(p.xy*uFrame.xy,-p.z*.15,1.);}`);
  add(gl.FRAGMENT_SHADER,`in vec3 vNormal;in vec4 vColor;flat in float vPart;uniform bool uPick;uniform float uZone;out vec4 result;
   void main(){
    if(uPick){result=vec4(vPart/255.,0.,0.,1.);return;}
    vec3 n=normalize(vNormal);vec3 L=normalize(vec3(-.45,.8,.60));float d=max(dot(n,L),0.);
    vec3 c=vColor.rgb*(.83+.23*d+.06*n.y)+vec3(.010,.022,.044)*(1.-d);
    c+=vec3(.8,.9,1.)*(.05+vColor.a*.34)*pow(max(dot(n,normalize(L+vec3(0.,0.,1.))),0.),26.);
    if(uZone>0.&&abs(vPart-uZone)<.25)c=mix(c,vec3(1.,.64,.30)*(.87+.19*d),.68)+vec3(.06,.04,.02);
    result=vec4(c,1.);
   }`);
  gl.linkProgram(p);if(!gl.getProgramParameter(p,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(p));
  gl.useProgram(p);gl.enable(gl.DEPTH_TEST);
  this.buffers=Array.from({length:5},()=>gl.createBuffer());
  this.frameLoc=gl.getUniformLocation(p,'uFrame');this.pickLoc=gl.getUniformLocation(p,'uPick');
  this.pivotLoc=gl.getUniformLocation(p,'uPivot');this.zoneLoc=gl.getUniformLocation(p,'uZone');
  return true
 },
 bind(g,ids){
  const gl=this.gl;
  [g.p,g.n,g.c,ids].forEach((a,i)=>{
   gl.bindBuffer(gl.ARRAY_BUFFER,this.buffers[i]);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(a),gl.STATIC_DRAW);
   gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,[3,3,4,1][i],gl.FLOAT,false,0,0)
  });
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,this.buffers[4]);gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint32Array(g.i),gl.STATIC_DRAW);this.count=g.i.length
 },
 // Multi-sample coverage may average neighbouring IDs into a third ID.
 // Keep smooth edges in the visible buffer, read discrete IDs from a
 // single-sample colour+depth render target in exactly the same pose.
 target(w,h){
   const gl=this.gl;
   if(!this.partTarget){
      const f=gl.createFramebuffer(),rgb=gl.createRenderbuffer(),depth=gl.createRenderbuffer();
      this.partTarget={f,rgb,depth,w:0,h:0};
   }
   const t=this.partTarget;
   gl.bindFramebuffer(gl.FRAMEBUFFER,t.f);
   if(w!==t.w||h!==t.h){
      const attach=(buf,a,format)=>{
          gl.bindRenderbuffer(gl.RENDERBUFFER,buf);
          gl.renderbufferStorage(gl.RENDERBUFFER,format,w,h);
          gl.framebufferRenderbuffer(gl.FRAMEBUFFER,a,gl.RENDERBUFFER,buf)
      };
      attach(t.rgb,gl.COLOR_ATTACHMENT0,gl.RGBA8);
      attach(t.depth,gl.DEPTH_ATTACHMENT,gl.DEPTH_COMPONENT16);
      gl.bindRenderbuffer(gl.RENDERBUFFER,null);
      if(gl.checkFramebufferStatus(gl.FRAMEBUFFER)!==gl.FRAMEBUFFER_COMPLETE){
          gl.bindFramebuffer(gl.FRAMEBUFFER,null);return false
      }
      t.w=w;t.h=h
   }
   return true
 },
 draw(pick){
  const c=this.canvas,gl=this.gl;if(!gl||!c||!c.isConnected||!this.count)return;
  if(this.surface.width!==c.width||this.surface.height!==c.height){this.surface.width=c.width;this.surface.height=c.height}
  if(pick){if(!this.target(c.width,c.height))return false;gl.disable(gl.DITHER)}
  else {gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.enable(gl.DITHER)}
  gl.viewport(0,0,c.width,c.height);gl.clearColor(0,0,0,0);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.uniform4f(this.frameLoc,this.scale*c.height/c.width,this.scale,this.yaw,this.pitch);
  gl.uniform1f(this.pivotLoc,this.pivot||0);gl.uniform1f(this.zoneLoc,this.zone||0);
  gl.uniform1i(this.pickLoc,pick?1:0);gl.drawElements(gl.TRIANGLES,this.count,gl.UNSIGNED_INT,0);
  if(!pick){const ctx=c.getContext('2d');ctx.clearRect(0,0,c.width,c.height);ctx.drawImage(this.surface,0,0)}
  return true
 },
 mount(c){
   const type=c.dataset.model;
   const fallback=()=>{
     c.parentNode.classList.add('noGPU');c.parentNode.innerHTML=val(h`${img(({teeth:'hf_tooth',pack:'h_med',figure:'s_sit',stars:'s_sleep',flowers:'s_love',cup:'hf_sip'})[type])}`)
   };
   try{
    if(!this.init())return fallback();
    this.canvas=c;this.type=type;this.count=0;this.zone=0;this.pivot=0;this.yaw=0;this.pitch=.17;this.scale=.98;
    if(type==='pack'){c.width=1008;c.height=220;this.scale=1.22;this.pitch=-.23}
    if(type==='figure'){this.pitch=0;this.scale=.94;c.width=656;c.height=710}
    const g=new Geo(),ids=[];this.names=[''];
    const section=(name,cb)=>{
     const n=g.count;cb();
     if(!this.names.includes(name))this.names.push(name);
     for(let i=n;i<g.count;i++)ids[i]=this.names.indexOf(name)
    };
    this[type](g,section);for(let i=0;i<g.count;i++)ids[i]??=0;
    this.bind(g,ids);if(type==='figure')window.BluuBody?.align(this);this.draw(false);
   }catch(e){console.warn('無法顯示模型',e);return fallback()}
   let start;
   c.onpointerdown=e=>{c.setPointerCapture(e.pointerId);start={x:e.clientX,y:e.clientY,yaw:this.yaw,pitch:this.pitch,id:e.pointerId}};
   c.onpointermove=e=>{
     if(start?.id!==e.pointerId)return;
     const dx=e.clientX-start.x,dy=e.clientY-start.y;
     if(Math.abs(dx)+Math.abs(dy)<4&&!start.moved)return;
     start.moved=true;
     this.yaw=type==='pack'?clamp(start.yaw+dx*.003,-.32,.32):start.yaw+dx*.019;
     this.pitch=clamp(start.pitch+dy*.006,-.38,.58);if(type==='figure')window.BluuBody?.orient(this);this.draw(false)
   };
   c.onpointerup=e=>{
     if(e.pointerId!==start?.id)return;
     const tapped=!start.moved;start=null;if(!tapped)return;
     if(type==='cup'){if(!c.cupPreview)ACTS.cup(BluuDrinks.current().size);return}
     if(!['pack','figure','teeth'].includes(type))return;
     const r=c.getBoundingClientRect(),x=Math.floor((e.clientX-r.left)*c.width/r.width),y=c.height-1-Math.floor((e.clientY-r.top)*c.height/r.height);
     if(x<0||y<0||x>=c.width||y>=c.height)return;
     const gl=this.gl,buf=new Uint8Array(4);
     if(!this.draw(true))return;
     gl.readPixels(x,y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,buf);
     gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.enable(gl.DITHER);
     const name=this.names[buf[0]];if(!name)return;
     if(type==='teeth')return ACTS.dcTooth(name);
     if(type==='pack')return ACTS.pillDay(+name);
     if(type==='figure'&&window.BluuBody)return window.BluuBody.select(name);
     const rear=Math.cos(this.yaw)<0;
     ACTS.bodyArea(rear?({'胸部':'背部','腹部':'腰部','腰部':'臀部'}[name]||name):name)
   };
   c.onpointercancel=()=>{start=null}
 },
 turn(side){this.yaw=side==='back'?Math.PI:0;this.pitch=0;this.draw(false)},
 cup(g){
   const args=this.canvas.cupPreview||BluuDrinks.displayed();
   BluuCupShape.draw(g,this,...args)
 },
 pack(g,section){
   g.box([0,0,0],[6.74,1.29,.117],.053,'#b4cfdd',{gloss:.52});
   for(const [i,d] of CareViews.blisters.entries()){
     const x=(i-3)*.94;
     section(String(i),()=>{
      const taken=d.state==='已服用',skipped=d.state==='未服用',empty=d.state==='無安排';
      g.box([x,0,.058],[.894,1.18,.055],.025,'#eaf0f4',{gloss:.65});
      if(!empty){
       g.torus([x,0,.105],.322,.042,taken?'#68b59c':skipped?'#e1af7a':'#a0c4e3',{rot:[90,0,0],gloss:.44});
       g.ball([x,0,.104],[.30,.30,taken?.025:.193],taken?'#87c8af':skipped?'#ffe6cc':'#bddef5',{gloss:.85});
       if(taken)g.tube([[x-.132,.01,.16],[x-.043,-.095,.16],[x+.144,.119,.16]],.035,'#ffffff',{sm:1});
       if(skipped)g.box([x,0,.301],[.27,.065,.04],.02,'#c28d64')
      }else g.ball([x,0,.105],[.057,.057,.029],'#b5cadc')
     })
   }
 },
 flowers(g){
  this.pitch=.18;
  g.ball([0,-.48,0],[.91,.231,.74],'#85ceaa');
  g.ball([0,-.614,0],[.81,.168,.64],'#edb993');
  const log=Health.records('mood').filter(r=>r.d>=addDay(today(),-6)).slice(0,9);
  const colors=['#ffd663','#acd4ff','#d0a5ed','#86bfe0','#fe967c','#d9b8a7','#f4a7cf','#b296fa'];
  for(let i=0;i<Math.max(1,log.length);i++){
   const angle=i*2.399,r=.23*Math.sqrt(i),x=r*Math.sin(angle),z=r*Math.cos(angle),height=.50-r*.62;
   g.cap([x,-.331,z],[x,height,z],.025,.02,'#489979');
   g.ball([x-.074,height-.197,z],[.104,.041,.049],'#6ac590',{rot:[0,0,-27],seg:12});
   if(!log.length){g.ball([x+.046,height-.067,z],[.081,.046,.051],'#7ece9f',{rot:[0,0,32]});continue}
   const tint=colors[JOURNALS.mood[2].split(' ').indexOf(log[i].tag)]||colors[0];
   for(let j=0;j<5;j++)g.ball([x+Math.sin(TAU*j/5)*.125,height+Math.cos(TAU*j/5)*.125,z],.093,tint,{seg:12});
   g.ball([x,height,z+.055],.083,'#fff6c5',{seg:14})
  }
 },
 stars(g){
  this.yaw=-.22;
  for(const [x,y,z,s] of [[0,-.22,0,.46],[.439,-.31,-.023,.32],[-.412,-.322,-.036,.315]])g.ball([x,y,z],[s,s*.744,s*.86],'#fffafc');
  const n=Health.records('dream').filter(r=>r.d>=addDay(today(),-6)).length;
  for(let i=0;i<Math.min(9,n);i++){
    const a=i*2.399,x=Math.sin(a)*.243*Math.sqrt(i),y=.519+Math.cos(a)*.119*Math.sqrt(i),pts=[];
    for(let j=0;j<=10;j++){const r=j%2?.062:.101;pts.push([x+Math.sin(j*TAU/10)*r,y+Math.cos(j*TAU/10)*r,-i*.12])}
    g.tube(pts,.027,'#fac665',{sm:1,seg:7})
  }
 }
};
