'use strict';
// One date strip for the planner and the household menu. A draft never
// updates a meal, shopping list or health record before the chosen action.
(()=>{
 const wk=()=>Pn.w||monday();
 const weekOf=start=>Array.from({length:7},(_,i)=>addDay(start,i));
 const dayFor=start=>Pn.day&&monday(Pn.day)===start?Pn.day:start===monday()?today():start;
 const dated=(start,end)=>mdOf(start)+' – '+mdOf(end);
 const filled=p=>SLOT.filter(([k])=>p?.[k]).length;
 const art={b:'dy_toast',l:'dy_bento',t:'dy_cake',d:'dy_kitchen',k:'dy_teatime'};
 const slots=(d,p,overview)=>SLOT.map(([k,n])=>{
   const text=p[k]||'',servings=text?BluuKitchen.named(p,k)?.count:0;
   const count=servings?servings+' 人份':'';
   const key=d+':'+k,desc=(d+' '+n+'，')+(text||'新增')+(count?'，'+count:'');
   const thumb=text?img(mealImg(text.split('、')[0]),'',DB.isDemo('plan',d)?'':'grab'):null;
   return h`<button class="slot ${text?'mpDish':'mpBlank'}" data-a="ps:${key}" data-slot="${key}" aria-label="${desc}" title="${desc}">
     ${overview?(text?h`${thumb}<b>${text}</b>`:h`<span class="mpAdd">${ic('plus')}</span>`):
       h`<span class="mpPic" data-meal="${k}">${thumb||img(art[k])}</span>
       <span class="mpCopy"><i>${n}${count?h`<small>${count}</small>`:''}</i>${text?h`<b>${text}</b>`:''}</span>
       ${text?ic('right'):h`<span class="mpAdd">${ic('plus')}</span>`}`}
   </button>`
 });
 const daySlots=(d,p={},compact=false)=>h`<section class="day ${d===today()?'t':''}" aria-label="${d}">
   ${compact?h`<h3><button data-a="pDay:${d}">週${wdOf(d)} <span class="num">${mdOf(d)}${d===today()?'・今天':''}</span></button></h3>`:''}
   ${slots(d,p,false)}
 </section>`;
 const board=(days,rows)=>h`<div class="mpWeek mpBoard" aria-label="一週餐單" role="group">
   <div class="mpGuide" aria-hidden="true"><span></span>${SLOT.map(([k,n])=>h`<span>${img(art[k])}${n}</span>`)}</div>
   ${days.map((d,i)=>h`<div class="mpRow ${d===today()?'mpMark':''}" role="group" aria-label="${d}">
     <button class="mpMarkDate" data-a="pDay:${d}" aria-label="${d}，查看當日餐單">
       <span>${d===today()?'今':wdOf(d)}</span><b class="num">${+d.slice(-2)}</b>
     </button>${slots(d,rows[i],true)}
   </div>`)}
 </div>`;

 // Only the picture on a filled slot takes over touch scrolling. Keep
 // the rest of the board free to pan, tap or navigate by keyboard.
 function bindDrag(){
    const root=$('.mpMenu');
    if(!root)return;
    const bar=$('.mpStrip',root);
    window.BluuView?.turn(bar,n=>ACTS.pw(n*7));
    bar.onkeydown=e=>{
      if(!['ArrowLeft','ArrowRight'].includes(e.key)||e.altKey||e.metaKey||e.ctrlKey)return;
      const n=e.key==='ArrowLeft'?-1:1;
      e.preventDefault();
      if(e.target.closest('.mpDates'))selectDate(addDay(dayFor(wk()),n));else ACTS.pw(n*7)
    };
    for(const g of $$('.slot .grab',root))g.onpointerdown=e=>{
       if(e.button!==0||e.isPrimary===false||UI.lock||Sheet.top())return;
       const sl=g.closest('.slot'),id=e.pointerId,x0=e.clientX,y0=e.clientY;
       const visit=UI.visit,version=DB.version('plan'),demo=DB.useDemo;
       let x=x0,y=y0,ghost=null,over=null,frame=0,done=false;
       const current=()=>sl.isConnected&&!document.hidden&&UI.visit===visit&&!Sheet.top()&&version===DB.version('plan')&&demo===DB.useDemo;
       const highlight=()=>{
          const at=document.elementFromPoint(x,y)?.closest('.mpMenu .slot');
          const slot=at&&at!==sl&&root.contains(at)?at:null;
          if(over!==slot){over?.classList.remove('over');over=slot;over?.classList.add('over')}
       };
       const step=()=>{
          if(done)return;
          if(!current()){finish(false);return}
          const dy=y>innerHeight-94?Math.min(12,(y-innerHeight+94)*.22):y<70?Math.max(-12,(y-70)*.22):0;
          if(dy){scrollBy(0,dy);highlight()}
          frame=requestAnimationFrame(step)
       };
       const move=a=>{
          if(a.pointerId!==id)return;
          if(!current())return finish(false);
          x=a.clientX;y=a.clientY;
          if(!ghost){
             if(Math.hypot(x-x0,y-y0)<8)return;
             ghost=g.cloneNode();ghost.className='mpGhost';ghost.setAttribute('aria-hidden','true');
             document.body.appendChild(ghost);sl.classList.add('drag');UI.lock=true;
             frame=requestAnimationFrame(step)
          }
          ghost.style.transform='translate3d('+(x-38)+'px,'+(y-54)+'px,0) rotate(-5deg)';
          highlight()
       };
       const finish=(release,a)=>{
          if(done)return;
          done=true;
          cancelAnimationFrame(frame);
          for(const [name,fn] of handlers)removeEventListener(name,fn,true);
          if(!ghost)return;
          const valid=current();
          if(release&&valid){x=a.clientX;y=a.clientY;highlight()}
          ghost.remove();sl.classList.remove('drag');over?.classList.remove('over');UI.lock=false;
          // Suppress only a drag's compatibility click, not keyboard taps.
          const block=c=>{
             if(c.detail===0||!c.target.closest?.('.mpMenu .slot'))return;
             c.stopImmediatePropagation();c.preventDefault()
          };
          addEventListener('click',block,true);setTimeout(()=>removeEventListener('click',block,true),120);
          if(release&&valid&&over&&!DB.outdated()&&!DB.isDemo('plan',over.dataset.slot.split(':')[0])){
             if(BluuKitchen.swap(...sl.dataset.slot.split(':'),...over.dataset.slot.split(':')))Snd.play('pop')
          }
          if(!Sheet.top()&&visit===UI.visit&&root.isConnected)UI.render()
       };
       const abort=()=>finish(false);
       const handlers=[
         ['pointermove',move],['pointerup',a=>{if(a.pointerId===id)finish(true,a)}],
         ['pointercancel',abort],['pointerdown',abort],['blur',a=>{if(a.target===window)abort()}],
         ['pagehide',abort],['visibilitychange',abort],['keydown',a=>{if(a.key==='Escape')abort()}]
       ];
       for(const [name,fn] of handlers)addEventListener(name,fn,true)
    }
 }

 PAGES['kitchen-plan']=()=>{
  const start=wk(),days=weekOf(start),d=dayFor(start),all=Pn.view==='week',now=today();
  const rows=days.map(k=>DB.get('plan',k)||{}),demo=days.some(date=>DB.isDemo('plan',date));
  const grid=all&&!Pn.list,notice=BluuKitchen.notice(start);
  UI.after=bindDrag;
  return h`<div class="mp mpMenu ${grid?'mpMatrix':''}">
    <div class="mpTop">${back('bk:kitchen','小廚房')}
     <button class="mpView" data-a="pView" aria-pressed="${all}">${ic(all?'list':'cal')}${all?'看單日':'看整週'}</button>
    </div>
    <div class="mpHeading"><h1>${all?'一週餐單':'每日餐單'}</h1>
      ${start!==monday()||d!==now?h`<button data-a="pToday">回今天</button>`:''}
    </div>
    <div class="mpStrip">
     <div class="mpArrows">${icoBtn('pw:-7','left','上一週')}<button class="num mpRange" data-a="mpJump" aria-label="${start} 至 ${days[6]}，選擇日期">${ic('cal')}${start.slice(0,4)} · ${dated(start,days[6])}</button>${icoBtn('pw:7','right','下一週')}</div>
     ${grid?'':h`<nav class="mpDates" aria-label="挑選日期">${days.map((date,i)=>h`<button data-a="pDay:${date}" aria-pressed="${d===date&&!all}" aria-label="${date}，已排 ${filled(rows[i])} 餐" class="${date===now?'mpNow':''}">
       <span>${date===now?'今':wdOf(date)}</span><b class="num">${Number(date.slice(-2))}</b>
       <i aria-hidden="true">${SLOT.map(([key])=>h`<em class="${rows[i][key]?'mpFull':''}"></em>`)}</i>
     </button>`)}</nav>`}
    </div>
    ${demo?h`<p class="mpTip">示範餐單</p>`:''}
    <div class="mpOptions">${btn('pgen','排整週','sm','spark')}${notice||btn('p2shop2','整理採買','s sm','pantryBag')}</div>
    ${all?h`<div class="mpLayout"><p>${demo?'點選餐次查看':rows.some(filled)?'拖曳圖片可對調餐次':'點空格安排餐點'}</p>
      <button data-a="mpLayout">${ic(grid?'list':'cal')}${grid?'詳細列表':'一週總覽'}</button></div>`:''}
    ${grid?board(days,rows):h`<div class="days ${all?'mpWeek':'mpDay'}">${all?days.map((date,i)=>daySlots(date,rows[i],true)):daySlots(d,rows[days.indexOf(d)])}</div>`}
    <div class="mpUtilities">${btn('pimp','貼上餐單','s sm','paper')}${btn('pcopy','複製本週','s sm','copy')}${window.BluuTable?.board()||''}</div>
    ${window.BluuChizu?.hosted?h`<div class="czMini">${BluuChizu.action('menu')}<button class="czTiny" data-a="czReceive">從芝芝挑菜${ic('right')}</button></div>`:''}
  </div>`
 };
 function refresh(a){
  UI.render();
  if(a)document.querySelector('.mp [data-a="'+a+'"]')?.focus({preventScroll:true});
 }
 function selectDate(d){
   if(!BluuTravel.date(d)||d<'1900-01-01'||d>'2999-12-31')return;
   Pn.w=monday(d);Pn.day=d;Pn.view='day';refresh('pDay:'+d)
 }
 ACTS.mpLayout=()=>{Pn.list=!Pn.list;refresh('mpLayout')};
 ACTS.mpJump=()=>Sheet.open({title:'選擇日期',protected:true,body:()=>h`<form id="mpWhen" data-s="mpWhen">
   <div class="brMonth"></div>
   ${field2('d','查看當日餐單',dayFor(wk()),'date','required min="1900-01-01" max="2999-12-31"')}
 </form>`,after:m=>BluuBreeze.month($('#mpWhen',m),{scope:'已排餐',read:(a,b)=>DB.all('plan').filter(p=>p.id>=a&&p.id<=b&&filled(p)).map(p=>p.id)}),
 foot:()=>btn('sub:mpWhen','查看餐單','wide')});
 ACTS.mpWhen=v=>{if(BluuTravel.date(v.d)){Sheet.close();selectDate(v.d)}};
 ACTS.pw=n=>{
  const start=wk();
  if(addDay(start,+n)<'1900-01-01'||addDay(start,+n)>'2999-12-31')return;
  Pn.day=addDay(dayFor(start),+n);Pn.w=addDay(start,+n);
  refresh('pw:'+n)
 };
 ACTS.pDay=d=>{Pn.day=d;Pn.view='day';refresh('pDay:'+d)};
 ACTS.pToday=()=>{Pn.w=Pn.day=null;Pn.view='day';refresh('pDay:'+today())};
 ACTS.pView=()=>{Pn.view=Pn.view==='week'?'day':'week';refresh('pView')};
 ACTS.pNow=()=>{Pn.w=Pn.day=null;Pn.view='day';UI.go('kitchen','plan')};
 ACTS.pSuggest=()=>{ACTS.pNow();ACTS.pgen()};
 const fromDB=d=>DB.isDemo('plan',d)?null:DB.get('plan',d);
 const same=(records)=>Object.keys(records).every(d=>fromDB(d)===records[d]);
 const blockMessage='餐單有更新，請重新預覽';
 // A meal editor can open a child sheet without losing typed text,
 // servings or the selected recipe. Keep all three out of the DB until save.
 const currentMeal=m=>m&&m.plan===DB.version('plan')&&m.recipes===DB.version('mine')&&m.demo===DB.useDemo&&!DB.outdated();
 const outdated=()=>toast('餐單有更新，請重開核對');
 const memo=(m,v)=>{m.text=v;if(v!==m.chosen?.r.n)m.chosen=null};
 const different=m=>m.original!==m.text||m.chosen?.count!==m.originalCount||m.chosen?.r.id!==m.originalRecipe;
 const mpTitle=(d,k)=>mdOf(d)+' 週'+wdOf(d)+' · '+SLOT.find(a=>a[0]===k)[1];
 function mealForm(m){
   const {d,k,text,chosen,original,options}=m;
   const candidates=chosen?[chosen.r]:text.split('、').map(planRecipe).filter((r,i,L)=>r&&L.findIndex(a=>a?.id===r.id)===i).slice(0,4);
   return h`<form data-s="pssave:${d}:${k}" id="psf">
     <label class="fld"><span>多道菜以頓號分開</span><input class="in" id="psin" name="t" value="${text}" autocomplete="off" placeholder="例如 日式親子丼、味噌湯"></label>
    </form>
    <div class="mpBrowse">
     <button data-a="mpFind:all">${ic('search')}挑食譜</button>
     <button data-a="mpFind:fav">${ic('heart')}從收藏挑</button>
    </div>
    <div class="mpChosen">
     ${candidates.map(r=>h`<button class="mpRec" data-a="kPlanned:${d}:${k}:${r.id}">
       ${rImg(r)}<span><b>${r.n}</b><small>看食譜${r.min?' · '+r.min+' 分鐘':''}</small></span>${ic('right')}</button>`)}
     ${chosen?h`<div class="mpCount"><span>採買用量</span>${icoBtn('mpServ:-1','minus','減少一人份')}
        <b class="num" aria-live="polite">${chosen.count} 人份</b>${icoBtn('mpServ:1','plus','增加一人份')}</div>`:''}
    </div>
    ${DB.pref('allergy',[]).length?h`<p class="note">餐前請再核對過敏原</p>`:''}
    ${options.length?h`<div class="mpIdeas"><h3>換個口味</h3>
      <div class="chips">${options.map((x,i)=>h`<button class="chip" data-a="psfill:${i}">${x}</button>`)}</div></div>`:''}
    ${original&&!m.example?h`<div class="mpShift">
      <button data-a="mpTake:copy">${ic('copy')}複製這餐</button>
      <button data-a="mpTake:swap">${ic('cal')}對調餐次</button>
    </div>`:''}`
 }
 ACTS.ps=(d,k)=>{
    if(!BluuTravel.date(d)||!SLOT.some(a=>a[0]===k))return;
    const p=DB.get('plan',d)||{},original=p[k]||'',chosen=BluuKitchen.named(p,k);
    const ideas=k==='t'?SNACK:k==='k'?['溫開水','熱茶','牛奶','豆漿','紅茶']:k==='b'?BRK:recoRecipe({n:4,any:1}).map(complete);
    const m={d,k,original,chosen,text:original,originalCount:chosen?.count,originalRecipe:chosen?.r.id,
      example:DB.isDemo('plan',d),demo:DB.useDemo,plan:DB.version('plan'),recipes:DB.version('mine'),
      options:ideas.filter(planChoice).slice(0,5)};
    Sheet.open({title:mpTitle(d,k),protected:true,meal:m,keepDraft:true,body:()=>mealForm(m),
      capture:()=>{const field=$('#psin');if(field)memo(m,field.value)},
      after:panel=>{
        $('#psin',panel).oninput=e=>{
           memo(m,e.target.value);
           $('.mpChosen',panel).hidden=true
        }
      },foot:()=>h`${original?h`<button class="btn s fit" data-a="psclr:${d}:${k}">清除</button>`:''}<button class="btn" data-a="sub:psf">存起來</button>`})
 };
 ACTS.psfill=i=>{
    const m=Sheet.top()?.meal,field=$('#psin');
    if(!m||!field||!m.options[i])return;
    memo(m,field.value=m.options[i]);
    Sheet.refresh()
 };
 ACTS.mpServ=n=>{
    const x=Sheet.top()?.meal?.chosen;
    if(!x)return;
    x.count=clamp(x.count+(n==='1'?1:-1),1,12);
    Sheet.refresh()
 };
 ACTS.pssave=(v,d,k)=>{
    const m=Sheet.top()?.meal;
    if(!currentMeal(m)||m.d!==d||m.k!==k)return outdated();
    memo(m,v.t.trim().replace(/[,，]/g,'、'));
    if(m.chosen&&avoid(m.chosen.r).length)return toast('請重新核對過敏原');
    if(!different(m)&&!m.example){Sheet.close();return}
    BluuKitchen.saveMeal(d,k,m.text,m.chosen?.r,m.chosen?.count)
 };
 ACTS.psclr=(d,k)=>{
    const m=Sheet.top()?.meal;
    if(!currentMeal(m)||m.d!==d||m.k!==k)return outdated();
    BluuKitchen.saveMeal(d,k,'')
 };

 const findKey=v=>v.normalize('NFKC').toLowerCase().replace(/\s+/g,'');
 function searchRecipes(p){
   const q=findKey(p.q);
   return p.rows.filter(x=>(p.filter==='fav'?x.star:p.filter==='stock'?x.stock>0:true)&&x.key.includes(q))
 }
 function recipeMatches(p){
   const rows=searchRecipes(p),shown=rows.slice(0,p.limit);
   return h`<p class="mpSummary" role="status">${!rows.length?p.filter==='fav'?'沒有符合的收藏':p.filter==='stock'?'沒有符合庫存的食譜':'找不到相符食譜':rows.length+' 道 · 選定後可改份數'}</p>
     ${shown.map(x=>h`<button class="mpRec" data-a="mpChoose:${x.idx}">
       ${rImg(x.r)}<span><b>${x.r.n}</b>
       <small>${[x.star?'已收藏':'',x.r.min?x.r.min+' 分鐘':'',x.stock?'庫存符合 '+x.stock+' / '+x.total+' 種':''].filter(Boolean).join(' · ')}</small>
       </span>${ic('plus')}</button>`)}
     ${shown.length<rows.length?btn('mpMoreFood','再看更多','s wide sm'):''}`
 }
 ACTS.mpFind=type=>{
   const m=Sheet.top()?.meal;
   if(!currentMeal(m))return outdated();
   const favorites=new Set(DB.pref('favr',[])),stock=fridgeIndex().available;
   const rows=allRecipes().filter(r=>!avoid(r).length&&planChoice(r.n,r)).map(r=>{
      const items=needs(r),have=haveN(r,stock,items);
      return {r,key:[r.n,...r.ing.map(i=>i.n)].map(findKey).join('\n'),star:favorites.has(r.id),total:items.length,stock:have,rate:have/(items.length||1)}
   }).sort((x,y)=>y.rate-x.rate||y.star-x.star);
   rows.forEach((x,i)=>x.idx=i);
   const p={m,filter:type,q:'',rows,limit:12};
   Sheet.open({title:'挑選食譜',protected:true,pickMeal:p,body:()=>h`<div class="mpPicker">
     <input class="in" type="search" placeholder="找餐點或食材" aria-label="找餐點或食材" autocomplete="off" id="mpQuery" value="${p.q}" data-i="mpQuery">
     <div class="chips">${[['all','全部'],['fav','我的收藏'],['stock','冰箱食材']].map(([k,n])=>chip('mpFilter:'+k,n,p.filter===k))}</div>
     ${DB.pref('allergy',[]).length?h`<p class="note">已套用飲食設定，仍需核對</p>`:''}
     <div id="mpMatches">${recipeMatches(p)}</div>
   </div>`})
 };
 ACTS.mpQuery=v=>{
    const p=Sheet.top()?.pickMeal;if(!p)return;
    p.q=v;p.limit=12;
    $('#mpMatches').innerHTML=val(recipeMatches(p));fillPhotos()
 };
 ACTS.mpFilter=k=>{
    const p=Sheet.top()?.pickMeal;if(!p)return;
    p.filter=k;p.limit=12;Sheet.refresh()
 };
 ACTS.mpMoreFood=()=>{
    const p=Sheet.top()?.pickMeal;if(!p)return;
    const before=p.limit;
    p.limit+=12;Sheet.refresh();
    $$('#mpMatches .mpRec')[before]?.focus({preventScroll:true})
 };
 ACTS.mpChoose=n=>{
    const p=Sheet.top()?.pickMeal,x=p?.rows[n],m=p?.m;
    if(!x||!currentMeal(m)||avoid(x.r).length||!planChoice(x.r.n))return outdated();
    m.text=x.r.n;
    m.chosen={r:x.r,count:m.chosen?.r.id===x.r.id?m.chosen.count:clamp(+DB.pref('people',0)||+x.r.sv||2,1,12)};
    Sheet.close()
 };


 ACTS.mpTake=mode=>{
    const m=Sheet.top()?.meal,swap=mode==='swap';
    if(!currentMeal(m)||m.example||!m.original)return outdated();
    if(different(m))return toast('請先儲存修改的內容');
    if(!swap&&(!planChoice(m.original)||m.chosen&&avoid(m.chosen.r).length))return toast('請重新核對過敏原');
    const t={m,swap,date:addDay(m.d,1),slot:m.k};
    Sheet.open({title:swap?'對調餐次':'複製這餐',protected:true,takeMeal:t,
      body:()=>h`<form id="mpTarget" data-s="mpTransfer">
        <div class="mpFrom">${img(mealImg(m.original.split('、')[0]))}
          <span><small>${mpTitle(m.d,m.k)}${m.chosen?' · '+m.chosen.count+' 人份':''}</small><b>${m.original}</b></span></div>
        ${field2('date','選擇日期',t.date,'date','required min="1900-01-01" max="2999-12-31"')}
        <div class="chips">${[0,1,7].map((n,i)=>chip('mpTargetDate:'+n,['當天','隔天','一週後'][i],t.date===addDay(m.d,n)))}</div>
        <label class="fld"><span>選擇餐次</span>
          <select class="in" name="slot">${SLOT.map(([key,n])=>h`<option value="${key}">${n}</option>`)}</select>
        </label>
        <p id="mpTo" role="status"></p>
      </form>`,
      after:panel=>{
        const f=$('#mpTarget',panel);
        f.elements.slot.value=t.slot;
        f.onchange=()=>targetPreview(f,t);targetPreview(f,t)
      },
      foot:()=>btn('sub:mpTarget',swap?'確認對調':'確認複製','wide')
    })
 };
 function targetPreview(f,t){
    t.date=f.elements.date.value;t.slot=f.elements.slot.value;
    const next=fromDB(t.date)?.[t.slot],invalid=!BluuTravel.date(t.date)||t.date===t.m.d&&t.slot===t.m.k;
    const msg=invalid?'請選其他日期或餐次':!next?'目前還沒有餐點':(t.swap?'將對調':'將替換')+' · '+next;
    $('#mpTo',f).textContent=msg;
    $('#modal [data-a="sub:mpTarget"]').disabled=invalid;
    for(const chip of $$('.chips [data-a]',f)){
      const on=t.date===addDay(t.m.d,+chip.dataset.a.split(':')[1]);
      chip.classList.toggle('on',on);chip.setAttribute('aria-pressed',String(on))
    }
 }
 ACTS.mpTargetDate=n=>{
    const t=Sheet.top()?.takeMeal,f=$('#mpTarget');
    if(!t||!f)return;
    f.elements.date.value=addDay(t.m.d,+n);targetPreview(f,t)
 };
 ACTS.mpTransfer=v=>{
   const t=Sheet.top()?.takeMeal,m=t?.m;
   if(!currentMeal(m)||v.date!==t.date||v.slot!==t.slot||!BluuTravel.date(t.date)||!SLOT.some(a=>a[0]===t.slot))return outdated();
   const {date:d,slot:k}=t,prior=fromDB(d);
   if(d===m.d&&k===m.k)return;
   const apply=()=>{
      if(Sheet.top()?.takeMeal!==t||!currentMeal(m))return outdated();
      if(t.swap){
         if(!BluuKitchen.swap(m.d,m.k,d,k))return
      }else{
         if(!planChoice(m.original)||m.chosen&&avoid(m.chosen.r).length)return toast('請重新核對過敏原');
         const after={...prior,id:d,[k]:m.original};
         delete after['portion_'+k];
         if(m.chosen)after['portion_'+k]={name:m.original,recipe:m.chosen.r.id,count:m.chosen.count};
         if(!DB.commit([['plan/'+d,after]],{title:'複製餐點',toast:'已複製到 '+mpTitle(d,k)}))return toast('請確認儲存空間')
      }
      Sheet.close();if(Sheet.top()?.meal===m)Sheet.close();
      Pn.w=monday(d);Pn.day=d;refresh('ps:'+d+':'+k)
   };
   if(prior?.[k])ask2(t.swap?'對調這兩餐？':'取代原本的餐點？',prior[k]+' '+(t.swap?'↔':'→')+' '+m.original,t.swap?'確認對調':'確認替換',apply);
   else apply()
 };

 function apply(o,replace){
  if(wk()!==o.start||!same(o.before)||DB.outdated())return toast(blockMessage);
  if(!o.manual&&o.allergens!==JSON.stringify(DB.pref('allergy',[])))return toast('偏好已更新，請重新預覽');
  const changes=edits(o,replace);
  if(!changes.length)return toast('沒有需要更新的餐次');
  let previous={},saved={};
  for(const {d,patch} of changes){
   previous[d]=o.before[d];
   saved[d]={...previous[d],...patch,id:d};
   for(const k of Object.keys(patch))if(previous[d]?.[k]!==patch[k])delete saved[d]['portion_'+k]
  }
  if(!DB.commit(Object.entries(saved).map(([d,v])=>['plan/'+d,v]),{title:o.empty?'清空餐單':'安排本週餐單'}))return toast('未能儲存，請確認空間');
  if(!o.manual&&!o.empty)DB.setPref('mode',o.mode);
  Sheet.close();if(o.manual)Sheet.close();
  Pn.w=o.start;Pn.day=changes[0].d;Pn.view='day';
  UI.render();
  toast(o.empty?'已清空本週':'餐單已更新',['復原',()=>{
    if(!same(saved)||DB.outdated())return toast('餐單有更新，已保留變更');
    if(!DB.commit(Object.entries(previous).map(([d,v])=>['plan/'+d,v||null])))return toast('請確認儲存空間');
    UI.render()
  }]);
  if(!o.empty&&window.Stage)Stage.react('h_report','餐單排好了')
 }
 function edits(o,replace){
   const out=[];
   for(const d of o.days){
    const prior=o.before[d]||{},patch={};
    for(const [k]of SLOT){
     const next=o.draft[d]?.[k];
     if(!o.empty&&!next||!replace&&prior[k]||(prior[k]||'')===next)continue;
     patch[k]=next
    }
    if(Object.keys(patch).length)out.push({d,patch})
   }
   return out
 }
 function build(o,mode){
   o.mode=mode;o.empty=mode==='自訂餐單';o.replace=false;
   o.draft=buildPlan(mode,o.start);o.allergens=JSON.stringify(DB.pref('allergy',[]))
 }
 const countUpdates=changes=>changes.reduce((n,r)=>n+Object.keys(r.patch).length,0);
 function preview(o){
   const filledOnly=edits(o,false),all=edits(o,true),overwrite=all.length&&countUpdates(all)>countUpdates(filledOnly);
   const changes=o.replace||o.empty?all:filledOnly;
   return h`<div class="mpDraft">
    <b class="num">${dated(o.start,o.days[6])}</b>
    ${o.manual?'':h`<label class="fld"><span>規劃方式</span><select class="in" data-c="pMode">
      ${MODES.map(([v])=>h`<option value="${v}" ${v===o.mode?new Raw('selected'):''}>${v==='自訂餐單'?'清空本週':v}</option>`)}
     </select></label>${o.empty?'':h`<p class="mpTip">${MODES.find(([m])=>m===o.mode)?.[1]}</p>`}`}
    ${o.empty?h`<p>${all.length?'清空本週已安排的餐次？':'這週還沒安排餐點'}</p>`:h`
     ${overwrite?h`<div class="mpReplace">${chip('pReplace:0','只補空白',!o.replace)}${chip('pReplace:1','可替換原餐點',o.replace)}</div>`:''}
     ${o.replace&&overwrite?h`<p class="mpTip">確認後才會替換</p>`:''}
     ${!changes.length?h`<p>${overwrite?'這些餐次都排好了':'沒有要更新的餐次'}</p>`:h`
       <div class="mpSub"><b>預覽 · ${countUpdates(changes)} 餐</b>${o.manual?'':btn('pMore','換一組','s sm','spark')}</div>
       <p class="mpTip">餐前請再核對過敏原</p>
       ${changes.map(({d,patch},i)=>h`<details ${i===0?new Raw('open'):''}>
        <summary>週${wdOf(d)}　${mdOf(d)}<span>${Object.keys(patch).length} 餐</span></summary>
        ${SLOT.filter(([k])=>k in patch).map(([k,n])=>h`<div><span>${n}</span><b>${o.before[d]?.[k]?h`<del>${o.before[d][k]}</del>`:''}${patch[k]}</b></div>`)}
       </details>`)}
     `}
    `}
   </div>`
 }
 function show(draft,manual=false){
   const start=wk(),days=weekOf(start),before=Object.fromEntries(days.map(d=>[d,fromDB(d)]));
   const o={start,days,before,draft,manual,replace:false,empty:false,title:manual?'確認匯入':'安排一週',
     body:()=>preview(o),
     foot:()=>h`${btn('close','取消','s')}<button class="btn ${o.empty?'warn':''}" data-a="pApply" ${edits(o,o.empty||o.replace).length?'':new Raw('disabled')}>${o.empty?'清空本週':o.replace?'確認替換':'確認加入'}</button>`
   };
   if(!manual){const mode=DB.pref('mode','日常均衡');build(o,MODES.some(([k])=>k===mode)&&mode!=='自訂餐單'?mode:'日常均衡')}
   Sheet.open(o)
 }
 ACTS.pgen=()=>show(null);
 ACTS.pMode=m=>{if(!MODES.some(([k])=>k===m))return;build(Sheet.top(),m);Sheet.refresh();document.querySelector('[data-c="pMode"]')?.focus({preventScroll:true})};
 ACTS.pMore=()=>{const o=Sheet.top(),was=o.replace;build(o,o.mode);o.replace=was;Sheet.refresh()};
 ACTS.pReplace=v=>{Sheet.top().replace=v==='1';Sheet.refresh()};
 ACTS.pApply=()=>{
  const o=Sheet.top();if(!o.draft)return;
  if(o.empty||o.replace)ask2(o.empty?'清空本週？':'替換已排餐點？',o.empty?'將移除本週全部餐次':'將更新預覽中劃掉的餐次',o.empty?'清空':'替換',()=>apply(o,true));
  else apply(o,false)
 };
 ACTS.pPastePreview=draft=>show(draft,true);
})();
