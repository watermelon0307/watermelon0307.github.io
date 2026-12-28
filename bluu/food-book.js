'use strict';
// A single visit holds the filtered shelf. The only saved objects are the
// existing diary entries and the pages that the user explicitly confirms.
(()=>{
 const E=Edit;
 const safe=()=>UI.tab==='kitchen'&&UI.sub==='diary'&&!BluuView.withheld();
 const blank=(n='我的手帳')=>({n,paper:'cream',items:[]});
 const normalize=s=>String(s||'').normalize('NFKC').toLowerCase().trim();
 let state={};
 const render=()=>{
    if(!safe())return;
    const target=$('#fjResults');if(!target)return;
    const {pages,q,photo}=state,words=normalize(q).split(/\s+/).filter(Boolean);
    const matches=row=>!words.length||words.every(w=>normalize(pages?row.n:[row.d,row.time,row.title,row.meal,row.note].join(' ')).includes(w));
    const n=pages?9:12;
    const rows=(pages?DB.all('board'):DB.all('diary')).filter(x=>(pages||!photo||x.ph)&&matches(x));
    if(pages)rows.sort((a,b)=>b.t-a.t);
    else rows.sort((a,b)=>(b.d+b.time).localeCompare(a.d+a.time));
    const count=rows.length,span=Math.max(1,Math.ceil(count/n)),i=state.i=clamp(state.i,0,span-1);
    const sub=rows.slice(n*i,n*(i+1)),by=new Map();
    if(!pages)for(const x of sub){
       if(!by.has(x.d))by.set(x.d,[]);
       by.get(x.d).push(x)
    }
    const result=pages?h`<div class="fjPrints">${sub.map(b=>h`<article>
      <button data-a="bdopen:${b.id}" aria-label="打開${b.n}"><canvas width="324" height="432" data-bd="${b.id}"></canvas><b>${b.n}</b>
       <small>${new Date(b.t).toLocaleDateString('zh-TW')}</small></button>
      ${icoBtn('fjDelete:'+b.id,'trash','刪除'+b.n)}</article>`)}</div>`:
     [...by].map(([d,group])=>h`<section>${head2(mdOf(d)+'・星期'+wdOf(d),'bdauto:'+d,'拼成一頁')}
      <div class="fjMeals">${group.map(x=>h`<button class="fjMeal" data-a="dyopen:${x.id}">
       ${x.ph?pimg(x.ph,''):img(x.img||mealImg(x.title))}
       <span><b>${x.title}</b><small>${x.time} ・ ${x.meal}${DB.isDemo('diary',x.id)?' ・ 示範':''}</small>${x.note?h`<em>${x.note}</em>`:''}</span>${ic('right')}</button>`)}</div></section>`);
    target.innerHTML=val(h`<p class="fjCount" role="status">${count} ${pages?'頁拼貼':'筆餐點'}</p>
      ${count?result:h`<div class="fjEmpty">${img(pages?'dy_platebook':'dy_bento')}<b>${words.length||photo?'沒有符合的內容':pages?'還沒有拼貼':'還沒有餐點'}</b>
       ${words.length||photo?btn('fjReset','清除篩選','s sm'):btn(pages?'fjBlank':'dynew',pages?'從空白頁開始':'記下第一餐','s sm','plus')}</div>`}
      ${span>1?h`<div class="fjPager">${icoBtn('fjFlip:-1','left','上一頁')}<span>${i+1} / ${span}</span>${icoBtn('fjFlip:1','right','下一頁')}</div>`:''}`);
    $$('.fjPager button',target).forEach((el,j)=>el.disabled=j?i===span-1:i===0);
    if(!pages)return fillPhotos();
    $$('canvas[data-bd]',target).forEach(c=>{
      const b=DB.get('board',c.dataset.bd),ctx=c.getContext('2d');
      const repaint=()=>{if(c.isConnected&&safe())Board.paint(ctx,b,c.width/DW,repaint)};
      if(b)repaint()
    })
 };
 function setup(){
    const el=$('#fjQuery');
    if(!el)return;
    const run=()=>{state.q=el.value;state.i=0;render()};
    el.addEventListener('input',e=>{if(!e.isComposing)run()});
    el.addEventListener('compositionend',run);
    render()
 }
 PAGES['kitchen-diary']=()=>{
    if(state.visit!==UI.visit)state={visit:UI.visit,pages:false,q:'',photo:false,i:0};
    const {pages,q,photo}=state;UI.after=setup;
    return h`<div class="fjBook">
     <header class="vwToolHeading">${icoBtn('bk:kitchen','left','回到廚房','vwBack')}${title2('FOOD JOURNAL','美食手帳',btn('dynew','記一餐','sm','plus'))}</header>
     <section class="fjTop"><div><h2>今天吃了什麼？</h2><p>把照片、貼紙和心情拼成一頁</p><div>${btn('bdauto','拼手帳','sm','spark')}${btn('fjBlank','空白頁','s sm','paper')}</div></div>
      <span aria-hidden="true">${img('s_book')}</span></section>
     <div class="fjTabs" role="group" aria-label="手帳內容"><button data-a="fjTab:0" aria-pressed="${!pages}">餐點紀錄</button><button data-a="fjTab:1" aria-pressed="${pages}">拼貼作品</button></div>
     <div class="fjFilter"><label>${ic('search')}<input id="fjQuery" type="search" placeholder="${pages?'找作品名稱':'找餐點、日期或心得'}" aria-label="搜尋手帳" value="${q}" maxlength="80"></label>
     ${pages?'':h`<button data-a="fjPhoto" aria-pressed="${photo}">${ic('photo')}有照片</button>`}</div>
     <div id="fjResults"></div>
     ${pages?'':h`<p class="note fjInfo">僅憑照片無法準確判斷份量和營養</p>`}
    </div>`
 };
 ACTS.fjTab=k=>{
   if(!safe()||state.pages===(k==='1'))return;
   Object.assign(state,{pages:k==='1',photo:false,q:'',i:0});UI.render();
   $('[data-a="fjTab:'+k+'"]')?.focus({preventScroll:true})
 };
 ACTS.fjReset=()=>{Object.assign(state,{photo:false,q:'',i:0});UI.render();$('#fjQuery')?.focus({preventScroll:true})};
 ACTS.fjPhoto=()=>{
   state.i=0;state.photo=!state.photo;$('[data-a=fjPhoto]')?.setAttribute('aria-pressed',state.photo);render()
 };
 ACTS.fjFlip=d=>{
   if(!safe())return;
   state.i+=+d;render();const t=$('#fjResults');t.tabIndex=-1;t.focus({preventScroll:true});t.scrollIntoView({block:'start'})
 };
 ACTS.fjDelete=id=>{
    const saved=DB.get('board',id);if(!saved||!safe())return;
    ask2('刪除這頁拼貼？','原本的餐點紀錄會保留','刪除',()=>{
       if(!safe()||DB.get('board',id)!==saved)return toast('作品有變動，請重新確認');
       if(!DB.commit([['board/'+id,null]],{title:'刪除拼貼',toast:'已刪除拼貼'}))return toast('尚未刪除，請確認空間');
       UI.render()
    })
 };
 ACTS.fjBlank=()=>E.open(blank());


 // The canvas stays mounted while selection changes, so a first tap-drag
 // and a second finger both keep their pointer capture.
 Object.assign(IC,{
    fjUndo:'<path d="M8 5 3 10l5 5M3 10h11a6 6 0 0 1 0 12h-3" transform="translate(1,-1.5)"/>',
    fjRedo:'<path d="M16 5l5 5-5 5m5-5H10a6 6 0 0 0 0 12h3" transform="translate(-1,-1.5)"/>',
    fjCross:'<circle cx="12" cy="12" r="7.5"/><path d="M12 2v5m0 10v5M2 12h5m10 0h5"/><circle cx="12" cy="12" r="1"/>',
    fjTitle:'<path d="m5 14 11-11a2 2 0 0 1 3 0l2 2a2 2 0 0 1 0 3L10 19l-7 2ZM14 5l5 5"/>'
 });
 const label=o=>({text:'文字',img:'貼紙',photo:'照片',stamp:'印章',tape:'紙膠帶'}[o.k]||'圖層');
 const current=()=>E.b?.items[E.sel];
 const actions=(a,i,t,cl='')=>h`<button class="cbtn ${cl}" data-a="${a}">${ic(i)}${t}</button>`;
 const serializer=()=>JSON.stringify({i:E.b.items,p:E.b.paper,n:E.b.n});
 const dirty=()=>E.on&&serializer()!==E.origin;
 const buffer=()=>({data:serializer(),sel:E.sel});
 function historyControls(){
    $('#edit [data-a=edu]').disabled=!E.u.length;
    $('[data-a=edRedo]').disabled=!E.redo.length
 }
 function restore(src,dst){
    if(!E.on||!src.length)return;
    dst.push(buffer());
    const {data,sel}=src.pop(),{n,p,i}=JSON.parse(data);
    Object.assign(E.b,{items:i,paper:p,n});
    E.sel=sel;E.ui()
 }
 function bar(){
    const o=current(),txt=o&&['text','stamp','photo'].includes(o.k);
    const entries=o?h`${txt?actions('edtx','text',o.k==='photo'?'說明':'文字'):''}
       ${actions('edz:1','layers','上移') }${actions('edz:-1','down','下移')}
       ${actions('edr:-15','fjUndo','左轉')}${actions('edr:15','fjRedo','右轉')}
       ${actions('eds:.88','minus','縮小')}${actions('eds:1.14','plus','放大')}
       ${actions('edCenter','fjCross','置中')}${actions('eddup','copy','複製')}${actions('eddel','trash','刪除','fjDanger')}`:
       h`<label class="cbtn">${ic('photo')}照片<input class="sr" aria-label="加入照片" type="file" accept="image/*" data-c="edph"></label>
       ${actions('edfood','pot','料理')}${actions('edst','paw','貼紙')}${actions('edadd','text','文字')}
       ${actions('edtp','tape','膠帶')}${actions('edsp','stamp','印章')}${actions('edpa','paper','紙張')}${actions('edout','down','匯出')}`;
    const dest=$('#fjTools'),saved=dest.querySelector('.fjRow')?.scrollLeft||0;
    const focus=dest.contains(document.activeElement)?document.activeElement.dataset.a:'';
    const prev=dest.dataset.type,type=o?.k||'paper';
    dest.dataset.type=type;
    dest.innerHTML=val(h`<div class="fjStrip">
       <button class="fjSelect" data-a="edLayers">${ic('layers')}圖層 <span>${E.b.items.length}</span></button>
       <span role="status">${o?label(o)+'・第 '+(E.sel+1)+' 層':E.b.items.length?'點選素材來編輯':'加入第一個素材'}</span>
       ${o?btn('edno','完成','sm','check'):icoBtn('edHelp','info','手帳操作說明')}
      </div><div class="fjRow" role="group" aria-label="${o?'調整圖層':'選擇素材'}">${entries}</div>`);
    if(o){
       $('[data-a="edz:-1"]',dest).disabled=E.sel===0;
       $('[data-a="edz:1"]',dest).disabled=E.sel===E.b.items.length-1
    }
    if(prev===type)dest.querySelector('.fjRow').scrollLeft=saved;
    if(focus)($$('button:not(:disabled)',dest).find(b=>b.dataset.a===focus)||E.c).focus({preventScroll:true})
 }
 function paint(){
    if(!E.on||E.paintRequest)return;
    E.paintRequest=requestAnimationFrame(()=>{E.paintRequest=0;if(E.on)E.draw()})
 }
 // Re-cover the canvas as well as its list. Preserve element identity,
 // IME state and pending artwork until the user explicitly returns.
 function shield(){
    if(!E.on||E.covered||!BluuSpace.privateView())return;
    E.covered=true;E.resumeFocus=document.activeElement;
    document.body.classList.add('fjShield');
    const b=document.createElement('div');
    b.id='fjCurtain';
    b.innerHTML=val(h`${img('hf_shield')}<b>已隱藏拼貼</b>${btn('fjReveal','繼續編輯','sm','vOpen')}`);
    document.body.append(b);$('button',b).focus()
 }
 function reveal(){
    if(!E.covered)return;
    E.covered=false;document.body.classList.remove('fjShield');
    $('#fjCurtain')?.remove();
    if(E.resumeFocus?.isConnected)E.resumeFocus.focus({preventScroll:true});
    E.resumeFocus=null
 }
 ACTS.fjReveal=reveal;
 document.addEventListener('visibilitychange',()=>{if(document.hidden)shield()});
 addEventListener('pagehide',shield);
 addEventListener('bluu:covered',shield);
 function dispose(save){
   const keep=save?new Set(E.b.items.map(o=>o.ph).filter(Boolean)):new Set();
   for(const id of E.added)if(!keep.has(id)){delete Board.im[id];Photo.del(id)}
   E.added.clear()
 }
 Object.assign(E,{
  step(){try{history.pushState({edit:1},'')}catch{}},
  open(b,id){
    if(!b||!Array.isArray(b.items))return toast('這頁手帳已移除');
    if(E.on||Player.on||Cook.on)return;
    const copy={n:b.n,paper:b.paper,items:JSON.parse(JSON.stringify(b.items))};
    Object.assign(E,{on:true,b:copy,id,base:id?DB.get('board',id):null,sel:-1,ps:{},g:null,u:[],redo:[],added:new Set(),pending:null,
      from:Sheet.from||Sheet.control||document.activeElement});
    E.origin=!id&&b.items.length?'':serializer();
    Sheet.closeAll(true);
    for(const el of $$('#layout,#nav'))el.inert=true;
    document.body.classList.add('fjEditing');
    const dest=$('#edit');
    dest.className='on';
    dest.innerHTML=val(h`<div class="fjFrame" role="dialog" aria-modal="true" aria-label="拼貼手帳">
      <header>${icoBtn('edx','x','離開編輯')}
       <button data-a="edName" aria-label="修改作品名稱"><b></b>${ic('fjTitle')}</button>
       ${icoBtn('edu','fjUndo','復原上一步')}${icoBtn('edRedo','fjRedo','重做一步')}
       ${btn('edsave','儲存','sm')}</header>
      <div id="cvw"><canvas id="board" tabindex="0" role="img" aria-label="拼貼畫布，使用方向鍵移動素材"></canvas></div>
      <div id="fjTools"></div></div>`);
    E.c=$('#board');E.x=E.c.getContext('2d');
    E.c.onpointerdown=E.down;E.c.onpointermove=E.mv;
    E.c.onpointerup=E.c.onpointercancel=E.c.onlostpointercapture=E.up;
    E.step();E.ui();
    E.c.focus({preventScroll:true});
    E.observer=new ResizeObserver(()=>{if(E.on)E.fit()});
    E.observer.observe($('#cvw'));
    if(document.fonts)Board.ready(copy).then(()=>{if(E.b===copy)paint()});
    if(window.Stage)Stage.hold=true
  },
  ui(){
    if(!E.on)return;
    $('#edit [data-a=edName] b').textContent=E.b.n;
    bar();historyControls();E.fit()
  },
  fit(){
     const w=$('#cvw');if(!w||!E.on)return;
     const k=Math.min((w.clientWidth-24)/DW,(w.clientHeight-24)/DH),d=Math.min(2,devicePixelRatio||1);
     if(k<=0)return;
     E.k=k;
     const c=E.c;
     c.style.width=DW*k+'px';c.style.height=DH*k+'px';
     if(c.width!==Math.round(DW*k*d)||c.height!==Math.round(DH*k*d)){
       c.width=Math.round(DW*k*d);c.height=Math.round(DH*k*d)
     }
     E.draw()
  },
  snap(){
    E.u.push(buffer());if(E.u.length>40)E.u.shift();
    E.redo.length=0;historyControls()
  },
  add(o){
    if(!E.on)return;
    E.snap();E.b.items.push({x:DW/2,y:DH/2,s:1,r:0,...o});
    E.sel=E.b.items.length-1;Sheet.closeAll();E.ui();Snd.play('pop')
  },
  up(e){
    if(!E.ps[e.pointerId])return;
    delete E.ps[e.pointerId];
    const p=Object.values(E.ps)[0];
    E.g=p&&current()?{mode:'move',p,o:{...current()},moved:!!E.g?.moved}:null
  },
  close(saved=false){
    if(!E.on)return;
    const source=E.from||null;
    reveal();E.on=false;
    dispose(saved);
    E.observer?.disconnect();E.observer=null;
    cancelAnimationFrame(E.paintRequest);E.paintRequest=0;
    for(const el of $$('#layout,#nav'))el.inert=false;
    $('#edit').replaceChildren();$('#edit').className='';
    document.body.classList.remove('fjEditing');
    Sheet.closeAll();
    Object.assign(E,{b:null,base:null,id:null,sel:-1,origin:null,c:null,x:null,ps:{},g:null,from:null,pending:null,u:[],redo:[]});
    if(window.Stage)Stage.hold=false;
    if(saved&&UI.tab==='kitchen'&&UI.sub==='diary')Object.assign(state,{pages:true,q:'',photo:false,i:0});
    UI.render();
    const b=source?.isConnected?source:$$('#page button[data-a]').find(x=>x.dataset.a===source?.dataset?.a);
    if(saved&&safe())$('.fjPrints [data-bd]')?.parentElement?.focus({preventScroll:true});
    else b?.focus({preventScroll:true});
    UI.dropPlayerStep('edit')
  }
 });

 Object.assign(E,{
  draw() { if (!Edit.on) return; const k = Edit.c.width / DW, x = Edit.x; Board.paint(x, Edit.b, k, paint); const o = Edit.b.items[Edit.sel]; if (o) { const [w, H] = Board.size(o, x), s = o.s || 1; x.save(); x.setTransform(k, 0, 0, k, 0, 0); x.translate(o.x, o.y); x.rotate(o.r || 0); x.strokeStyle = '#4a8fd0'; x.lineWidth = 4; x.setLineDash([14, 10]); x.strokeRect(-w * s / 2 - 8, -H * s / 2 - 8, w * s + 16, H * s + 16); x.setLineDash([]); x.fillStyle = '#4a8fd0'; x.beginPath(); x.arc(w * s / 2 + 8, H * s / 2 + 8, 26, 0, TAU); x.fill(); x.strokeStyle = '#fff'; x.lineWidth = 5; x.beginPath(); x.arc(w * s / 2 + 8, H * s / 2 + 8, 11, .6, 5.2); x.stroke(); x.restore(); } },
  pt(e) { const r = Edit.c.getBoundingClientRect(); return [(e.clientX - r.left) / Edit.k, (e.clientY - r.top) / Edit.k]; },
  hit(p) { for (let i = Edit.b.items.length - 1; i >= 0; i--) { const o = Edit.b.items[i], [w, H] = Board.size(o, Edit.x), s = o.s || 1, a = -(o.r || 0), dx = p[0] - o.x, dy = p[1] - o.y, X = dx * Math.cos(a) - dy * Math.sin(a), Y = dx * Math.sin(a) + dy * Math.cos(a), m = 14; if (Math.abs(X) < w * s / 2 + m && Math.abs(Y) < H * s / 2 + m) return i; } return -1; },
  down(e) {
    if(!E.on||Sheet.top()||e.button!==0||Object.keys(E.ps).length>=2)return; e.preventDefault(); const c = Edit.c, P = Edit.ps || (Edit.ps = {}); try { c.setPointerCapture(e.pointerId); } catch (x) { } P[e.pointerId] = Edit.pt(e); const ids = Object.keys(P); if (ids.length === 1) { const p = P[e.pointerId], o = Edit.b.items[Edit.sel]; let mode = 'move'; if (o) { const [w, H] = Board.size(o, Edit.x), s = o.s || 1, a = o.r || 0, hx = w * s / 2 + 8, hy = H * s / 2 + 8, X = o.x + hx * Math.cos(a) - hy * Math.sin(a), Y = o.y + hx * Math.sin(a) + hy * Math.cos(a); if (Math.hypot(p[0] - X, p[1] - Y) < 30 / Edit.k) mode = 'spin'; } if (mode === 'move') { const i = Edit.hit(p); if (i !== Edit.sel) { Edit.sel = i; bar(); } } const it = Edit.b.items[Edit.sel]; Edit.g = it ? { mode, p, o: Object.assign({}, it), moved: 0 } : null; } else if (ids.length === 2 && Edit.b.items[Edit.sel]) { const [a, b] = ids.map(i => P[i]); Edit.g = { mode: 'pinch', a: a.slice(), b: b.slice(), o: Object.assign({}, Edit.b.items[Edit.sel]), moved: 0 }; }
    Edit.draw();
  },
  mv(e) { const P = Edit.ps, g = Edit.g; if (!P || !P[e.pointerId]) return; P[e.pointerId] = Edit.pt(e); const o = Edit.b.items[Edit.sel]; if (!g || !o) return; const p = P[e.pointerId]; if (!g.moved) { if (g.mode !== 'pinch' && Math.hypot(p[0] - g.p[0], p[1] - g.p[1]) < 5 / Edit.k) return; g.moved = 1; Edit.snap(); } if (g.mode === 'move') { o.x = clamp(g.o.x + p[0] - g.p[0], -40, DW + 40); o.y = clamp(g.o.y + p[1] - g.p[1], -40, DH + 40); } if (g.mode === 'spin') { const d0 = Math.hypot(g.p[0] - g.o.x, g.p[1] - g.o.y), d1 = Math.hypot(p[0] - g.o.x, p[1] - g.o.y); o.s = clamp((g.o.s || 1) * d1 / Math.max(20, d0), .15, 6); let r = (g.o.r || 0) + Math.atan2(p[1] - g.o.y, p[0] - g.o.x) - Math.atan2(g.p[1] - g.o.y, g.p[0] - g.o.x); const q = Math.round(r / (PI / 2)) * PI / 2; if (Math.abs(r - q) < .06) r = q; o.r = r; } if (g.mode === 'pinch') { const [a, b] = Object.values(P); if (!b) return; o.s = clamp((g.o.s || 1) * Math.hypot(a[0] - b[0], a[1] - b[1]) / Math.max(20, Math.hypot(g.a[0] - g.b[0], g.a[1] - g.b[1])), .15, 6); o.r = (g.o.r || 0) + Math.atan2(b[1] - a[1], b[0] - a[0]) - Math.atan2(g.b[1] - g.a[1], g.b[0] - g.a[0]); o.x = g.o.x + (a[0] + b[0] - g.a[0] - g.b[0]) / 2; o.y = g.o.y + (a[1] + b[1] - g.a[1] - g.b[1]) / 2; } o.x=clamp(o.x,0,DW);o.y=clamp(o.y,0,DH);paint(); },
 });

 function change(fn){
   const o=current();if(!o)return;
   E.snap();fn(o);E.draw()
 }
 ACTS.edLayers=()=>{
   if(!E.on)return;
   Sheet.open({title:'圖層',body:()=>h`<div class="fjLayers">
    ${E.b.items.length?E.b.items.map((o,i)=>h`<button data-a="edPick:${i}" aria-pressed="${i===E.sel}">
       <small>${i+1}</small>
       ${o.k==='img'||o.k==='photo'?o.ph?pimg(o.ph):img(o.im):ic(({stamp:'stamp',tape:'tape'})[o.k]||'text')}
       <span>${o.t||label(o)}</span>${ic(i===E.sel?'check':'right')}</button>`).reverse():h`<p class="note">還沒有素材</p>`}</div>`,
       foot:()=>btn('edno','回到素材列','wide','plus')})
 };
 ACTS.edPick=k=>{
   if(!E.b?.items[k])return;
   E.sel=+k;Sheet.close();bar();E.draw();E.c.focus({preventScroll:true})
 };
 ACTS.edHelp=()=>Sheet.open({title:'拼貼操作',body:()=>h`<div class="fjHints">${[
  ['layers','從圖層選取被遮住的素材'],['fjCross','單指移動，雙指縮放或旋轉'],['fjUndo','復原與重做各保留 40 步'],
  ['text','點上方標題可改作品名稱'],['right','方向鍵微調，Shift 加快移動'],['down','可匯出圖片或 PDF']
 ].map(([i,t])=>h`<p>${ic(i)}${t}</p>`)}</div>`});
 ACTS.edno=()=>{if(!E.on)return;E.sel=-1;Sheet.close();bar();E.draw();E.c.focus({preventScroll:true})};
 ACTS.edName=()=>Sheet.open({
   title:'作品名稱',focus:'#fjTitle',
   body:()=>h`<form id="fjName" data-s="edNamed"><input id="fjTitle" aria-label="作品名稱" class="in" required maxlength="40" name="n" value="${E.b.n}"></form>`,
   foot:()=>btn('sub:fjName','完成','wide')
 });
 ACTS.edNamed=({n})=>{
    if(!n.trim())return toast('請輸入作品名稱');
    if(E.b.n!==n.trim()){E.snap();E.b.n=n.trim()}
    Sheet.close();E.ui()
 };
 ACTS.edx=()=>{
   if(!E.on)return;
   if(Sheet.top())return Sheet.close();
   if(!dirty()&&!E.pending)return E.close();
   Sheet.open({title:'還沒儲存',body:()=>h`<p>要先儲存這頁拼貼嗎？</p>`,
       foot:()=>h`${btn('edq','放棄變更','s')}${btn('edsave','儲存')}`})
 };
 ACTS.edq=()=>E.close();
 function save(copy=false){
   if(!E.on)return;
   if(E.pending)return toast('照片載入中，請稍候');
   if(!copy&&E.id&&E.base!==DB.get('board',E.id)){
      return ask2('原作品有變動','保留原作，另存一份？','另存新頁',()=>save(true))
   }
   const id=copy||!E.id?uid('b'):E.id,{paper,n,items}=E.b;
   const row={id,n:copy?n+'・副本':n,paper,items,t:Date.now()};
   if(!DB.commit([['board/'+id,row]],{title:'儲存拼貼',toast:'已儲存拼貼'})){
      if(Sheet.top())Sheet.close();
      return toast('尚未儲存，請確認空間')
   }
   E.close(true)
 }
 ACTS.edsave=()=>save();
 ACTS.edu=()=>restore(E.u,E.redo);
 ACTS.edRedo=()=>restore(E.redo,E.u);
 ACTS.edr=d=>change(o=>{o.r=(o.r||0)+Number(d)*DEG});
 ACTS.eds=k=>change(o=>{o.s=clamp((o.s||1)*Number(k),.15,6)});
 ACTS.edCenter=()=>change(o=>{o.x=DW/2;o.y=DH/2});
 ACTS.edz=d=>{
   const i=E.sel,j=i+Number(d),L=E.b.items;
   if(i<0||j<0||j>=L.length)return;
   E.snap();[L[i],L[j]]=[L[j],L[i]];E.sel=j;bar();E.draw()
 };
 ACTS.eddel=()=>{
    if(!current())return;
    E.snap();E.b.items.splice(E.sel,1);E.sel=-1;E.ui()
 };
 ACTS.eddup=()=>{
    const o=current();if(!o)return;
    E.add({...o,x:o.x+(o.x>DW-80?-56:56),y:o.y+(o.y>DH-80?-56:56)})
 };
 // Compose a text change off-canvas. Switching fonts/colour must not
 // replace the input or commit a partial edit, even during IME input.
 function compose(target){
    if(!E.on)return;
    const o=target?{...target}:{k:'text',t:'',sz:56,f:'hand',c:'#303c50',r:0};
    const item={title:o.k==='photo'?'照片說明':target?'修改文字':'加入文字',focus:'#edtt',
     kind:'fjText',draft:o,target,keepDraft:true,
     capture(){const el=$('#edtt');if(el)o.t=el.value},
     body:()=>h`<form data-s="edtok" id="edtf">
       <label class="fld"><span>內容</span><textarea class="in" id="edtt" name="t" maxlength="${o.k==='stamp'?6:200}" placeholder="寫點什麼…">${o.t||''}</textarea></label>
       ${o.k==='text'?h`<div class="chips">${chip('edf:hand','手寫',o.f==='hand')}${chip('edf:round','圓體',o.f!=='hand')}${chip('edb','粗體',!!o.b)}</div>`:''}
       ${o.k==='photo'?'':h`<div class="fjColors" role="group" aria-label="顏色">${TXTC.map((c,i)=>h`<button type="button" data-a="edc:${c.slice(1)}" aria-pressed="${o.c===c}" aria-label="${['深藍','藍','紅','棕','綠','紫','白','橙'][i]}"><i style="background:${c}"></i></button>`)}</div>`}
       </form>`,
     after:textStyle,
     foot:()=>h`${btn('close','取消','s')}${btn('sub:edtf',target?'套用':'加入')}`};
    Sheet.open(item)
 }
 function textStyle(){
   const o=Sheet.top();if(o?.kind!=='fjText')return;
   const d=o.draft,el=$('#edtt');
   if(!el)return;
   for(const b of $$('#edtf button[data-a]')){
     const [type,value]=b.dataset.a.split(':');
     b.setAttribute('aria-pressed',type==='edb'?!!d.b:type==='edf'?value===d.f:d.c==='#'+value)
   }
   el.style.fontFamily=d.f==='hand'?'"Iansui",sans-serif':'inherit';
   el.style.fontWeight=d.b?'800':'500';
   if(d.k!=='photo'&&TXTC.includes(d.c)){
     el.style.color=d.c;el.style.backgroundColor=d.c==='#ffffff'?'#35465c':'#fff'
   }
 }
 function style(fn){
    const o=Sheet.top();if(o?.kind!=='fjText')return;
    fn(o.draft);textStyle()
 }
 ACTS.edtx=()=>{if(current())compose(current())};
 ACTS.edadd=()=>compose(null);
 ACTS.edf=f=>style(o=>o.f=f);
 ACTS.edb=()=>style(o=>o.b=o.b?0:1);
 ACTS.edc=c=>style(o=>o.c='#'+c);
 ACTS.edtok=v=>{
   const item=Sheet.top();if(item?.kind!=='fjText'||!E.on)return;
   const x={...item.draft,t:v.t.trim()};
   if(!x.t&&x.k!=='photo')return toast('請先輸入文字');
   if(!item.target)return E.add(x);
   if(current()!==item.target)return toast('請重新選取圖層');
   if(JSON.stringify(current())!==JSON.stringify(x))change(o=>Object.assign(o,x));
   Sheet.close()
 };
 ACTS.edph=async f=>{
    if(!E.on||!f?.[0]||E.pending)return;
    const task=E.pending={};
    let id;
    try{
       id=await Photo.add(f[0]);
       await Photo.load(id);
       if(E.pending!==task||!E.on||Sheet.top())return Photo.del(id);
       E.added.add(id);E.add({k:'photo',ph:id,w:420,t:''})
    }catch{
       if(id)Photo.del(id);
       if(E.pending===task)toast('請確認照片與可用空間')
    }finally{
       if(E.pending===task)E.pending=null;
       const el=$('#fjTools [data-c=edph]');if(el)el.value=''
    }
 };

ACTS.bdauto = d => { d = typeof d === 'string' ? d : (DB.all('diary').map(x => x.d).sort().pop() || today()); Edit.open(Board.auto(d)); }; ACTS.bdopen = id => Edit.open(DB.get('board', id), id);
const picker = (t, L, a) => Sheet.open({ title: t, body: () => h`<div class="pick">${L.map(i => h`<button data-a="${a}:${i}" aria-label="加入貼紙">${img(i)}</button>`)}</div>` }); ACTS.edfood = () => picker('料理與食材', [...DB.all('diary').slice(-6).map(x => x.img).filter(x => x && x.startsWith('d_')), ...RCP.map(r => 'd_' + r.id), 'd_croissant', 'd_breakfast', 'd_bento'].filter((x, i, a) => a.indexOf(x) === i), 'edfp'); ACTS.edfp = i => Edit.add({ k: 'photo', im: i, w: 340, sq: 1, t: (RCP.find(r => 'd_' + r.id === i) || { n: '' }).n, bg: pick(['#e6f1fb', '#fff1d3', '#fde6e4', '#e2f3ea']) });
ACTS.edst = () => picker('貼紙', [...STICK.map(s => 's_' + s), ...['happy', 'playful', 'shy', 'sleepy', 'surprised', 'relaxed'].map(s => 'e_' + s), ...['strawberry', 'tomato', 'egg', 'bread', 'avocado', 'lemon', 'tea', 'coffee', 'cookie', 'mushroom', 'carrot', 'broccoli', 'milk', 'banana', 'cheese', 'juice', 'blueberry', 'apple', 'corn', 'rice'].map(s => 'f_' + s)], 'edsti'); ACTS.edsti = i => Edit.add({ k: 'img', im: i, w: i[0] === 'f' ? 190 : 300 });
ACTS.edtp = () => Sheet.open({ title: '紙膠帶', body: () => h`<div class="chips">${TAPE.map((t, i) => h`<button data-a="edtpi:${i}" aria-label="第 ${i + 1} 款紙膠帶" style="width:120px;height:44px;border-radius:4px;background:${t[0]}"></button>`)}</div>` }); ACTS.edtpi = i => Edit.add({ k: 'tape', c: TAPE[i][0], p: TAPE[i][1], w: 260 }); ACTS.edsp = () => Sheet.open({ title: '印章', body: () => h`<div class="chips">${STAMP.map(t => h`<button class="chip" data-a="edspi:${t}">${t}</button>`)}</div>` }); ACTS.edspi = t => Edit.add({ k: 'stamp', t, c: '#c4483a', r: -.18 });
ACTS.edpa = () => Sheet.open({ title: '紙張', body: () => h`<div class="chips">${PAPER.map(p => h`<button data-a="edpai:${p[0]}" style="text-align:center"><canvas class="swatch" data-pp="${p[0]}" width="116" height="148"></canvas><b style="font-size:14px">${p[1]}</b></button>`)}</div>`, after: m => { for (const c of $$('canvas[data-pp]', m)) { const x = c.getContext('2d'); x.setTransform(.28, 0, 0, .28, 0, 0); Board.paper(x, c.dataset.pp); } } }); ACTS.edpai = p => { Edit.snap(); Edit.b.paper = p; Sheet.close(); Edit.draw(); };
ACTS.edout = () => Sheet.open({ title: '匯出這一頁', body: () => h`<p class="note">1080 × 1440，可列印</p>`, foot: () => h`<button class="btn s" data-a="edpdf">PDF</button><button class="btn" data-a="edpng">PNG 圖片</button>` });

 async function publishPage(type){
    if(!E.on||E.exporting||E.covered)return;
    const page=E.b,token=E.exporting={};
    const copy=JSON.parse(JSON.stringify(page));
    Sheet.close();toast('正在準備檔案…');
    try{
      const canvas=await Board.render(copy);
      if(!E.on||E.covered||page!==E.b||Sheet.top())return;
      if(copy.items.some(o=>['photo','img'].includes(o.k)&&!Board.get(o)))return toast('有素材未載入，請重新確認');
      await outCanvas(canvas,'布嚕手帳-'+today(),type)
    }catch{if(E.b===page)toast('匯出失敗，請再試一次')}
    finally{if(E.exporting===token)E.exporting=null}
 }
 ACTS.edpng=()=>publishPage('png');
 ACTS.edpdf=()=>publishPage('pdf');
 document.addEventListener('keydown',e=>{
   if(!E.on||E.covered||Sheet.top()||e.defaultPrevented||e.isComposing||e.keyCode===229||e.altKey)return;
   const k=e.key.toLowerCase(),o=current();
   if(e.metaKey||e.ctrlKey){
     if(k==='z'||k==='y'){e.preventDefault();(k==='y'||e.shiftKey?ACTS.edRedo:ACTS.edu)()}
     if(k==='s'){e.preventDefault();save()}
     return
   }
   if(k==='escape'){e.preventDefault();return o?ACTS.edno():ACTS.edx()}
   if(e.target!==E.c)return;
   if(k==='enter'){e.preventDefault();return o&&['text','stamp','photo'].includes(o.k)?ACTS.edtx():ACTS.edLayers()}
   if(!o)return;
   if(k==='delete'||k==='backspace'){e.preventDefault();ACTS.eddel();return}
   const delta=({arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]})[k];
   if(!delta)return;
   e.preventDefault();const step=e.shiftKey?30:3;
   if(!e.repeat)E.snap();
   o.x=clamp(o.x+delta[0]*step,0,DW);o.y=clamp(o.y+delta[1]*step,0,DH);paint()
 });
})();

const outCanvas = async (c, name, type) => { const b = type === 'pdf' ? await Saver.pdf(c) : await new Promise(r => c.toBlob(r, 'image/png')), ok = await Saver.save(name + '.' + type, b); if (ok === 1) toast('存好了'); else if (ok < 0) { const u = URL.createObjectURL(await new Promise(r => c.toBlob(r, 'image/png'))); Sheet.open({ title: '長按圖片儲存', onClose:()=>URL.revokeObjectURL(u), body: () => h`<p class="note">可長按下方圖片儲存</p><img src="${u}" alt="${name}" style="margin-top:12px;border-radius:14px;width:100%;user-select:auto;-webkit-touch-callout:default">` }); } };
