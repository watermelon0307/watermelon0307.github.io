'use strict';
(()=>{
 const B=window.BluuSkin={},D=BluuGoods,H=BluuHome,U=BluuHomeUI,K=BluuKit,C=BluuCare,T=BluuTravel,L=BluuINCI;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link,form}=K;
 const {text,stamp,fmt,event,put,checkDate,values,sort,clean,matches}=H;
 const {tiny,entry,line,details,history,trash,pics,editFoot,attempt}=U;

 const state={q:'',cat:'',filter:'',page:0,focus:'',morning:'',date:today(),chosen:[],mode:'日曆',inc:'',use:'',detail:0,term:'',kind:'',has:false,ingredient:'',show:0,notes:'',reports:'',memo:{}};
 const reset=()=>Object.assign(state,{q:'',cat:'',filter:'',page:0,focus:''});
 const productKinds=[...L.P.kinds,'設備','其他'];
 const route=s=>'go:skin'+(s?':'+s:'');
 const action=s=>UI.go('skin',s||'');
 const actionIcon=(s,n,i,c='s sm')=>btn(route(s),n,c,i);
 const designOf=k=>({防曬:'sun',口腔:'paste',頭髮:'wash',身體清潔:'pump',身體保養:'lotion',卸妝清潔:'tube',護唇:'lip',面膜:'refill',精華:'dropper',化妝水:'toner',彩妝:'compact',乳霜:'jar',設備:'mirror',其他保養:'lotion'})[k]||'bottle';
 const kindOf=x=>productKinds.includes(x?.kind)?x.kind:({paste:'口腔',brush:'口腔',dropper:'精華',sun:'防曬',toner:'化妝水',jar:'乳霜',lip:'護唇',compact:'彩妝',wash:'頭髮',pump:'身體清潔',tube:'卸妝清潔',lotion:'身體保養',dryer:'設備'})[x?.design]||'其他保養';
 const isBeauty=x=>x&&(x.cat==='護膚'||x.beauty===true);
 const record=x=>H.get('stock',x);
 const products=(closed=false)=>H.all('stock').filter(x=>isBeauty(x)&&(closed||!x.closed));
 const get=id=>{const x=record(id);return isBeauty(x)?x:null};
 const allRows=()=>Health.records('skin');
 const dates=()=>H.dueList(today(),true).filter(v=>v.k==='stock'&&get(v.id));
 const guard=fn=>C.guard('skin',fn);
 const done=(message='',returnTo='')=>{
   Sheet.closeAll(true);if(returnTo)action(returnTo);else UI.render();if(message)toast(message)
 };
 const list=(s=state)=>{
    const list=products(true).filter(x=>matches(s.q,x.n,x.brand,x.spec,x.inci,kindOf(x),x.barcode,x.place,x.note)&&(!s.cat||kindOf(x)===s.cat)&&(
        s.filter==='empty'?x.closed:!x.closed&&(!s.filter||s.filter==='used'&&x.open||s.filter==='due'&&H.days(H.expires(x))<=+x.notice||s.filter==='again'&&x.again||s.filter==='new'&&!x.open||s.filter==='like'&&x.favorite)));
    return U.visible('stock',list,s)
 };
 const plan=()=>({kind:'shelf',theme:2,home:route(''),back:'回肌膚研究所',...list()});
 const turn=n=>{
    const p=list();state.page=(p.page+n+p.pages)%p.pages;state.focus='';UI.render()
 };
 const focus=id=>{reset();state.focus=id;if(get(id)?.closed)state.filter='empty'};
 const choose=(i,it)=>{
   if(!it)return ACTS.skProduct();
   if(state.focus===it.id)return ACTS.skInfo(it.id);
   state.focus=it.id;UI.render()
 };
 const board=BluuShelf.create({name:()=>'點瓶罐看資料，拖曳旋轉，雙指縮放',get:plan,click:choose,page:turn});
 BluuShowcase.pages.set('skin-shelf',board);
 const tabs=[['','研究所','cosmetic'],['shelf','梳妝台','hmRack'],['plan','早晚照護','sun'],['diary','肌膚日誌','book'],['compare','相冊','photo'],['find','找產品','scan'],['inci','成分百科','list'],['report','回顧','pulse']];
 const view={},fields={},guide={};
 const page=s=>{
    C.keepSelected('.skPage .hmTabs');
    const active=tabs.find(([k])=>k===s)||tabs[0],top=!s;
    return h`<section class="skPage${top?' scHome':''}">
      <div class="skHead">${icoBtn(top?'go:health':route(''),'left',top?'健康中心':'肌膚研究所')}
        <div><small>BLUU SKIN</small><h1>${top?'肌膚研究所':active[1]}</h1></div>
        ${top?BluuView.curtain():''}
        ${s==='shelf'?btn('skProduct','入櫃','sm','plus'):s==='find'||s==='inci'?icoBtn('skSources','info','資料來源'):icoBtn('skPrivacy','lock','隱私設定')}
        ${(top&&!Health.hidden('skin'))||s==='diary'?btn('skAdd','記錄','sm','plus'):''}
       </div>
       <nav class="hmTabs skTabs" aria-label="肌膚照護">${tabs.map(([k,n,icn])=>h`<button aria-pressed="${s===k}" data-a="${route(k)}">${ic(icn)}${n}</button>`)}</nav>
       ${view[s]()}
     </section>`
 };
 for(const [s] of tabs)PAGES['skin'+(s?'-'+s:'')]=()=>page(s);
 const display=(x,detail=true)=>h`<button class="skProduct" data-a="${detail?'skInfo:':'skSpot:'}${x.id}">
    ${tiny(x)}<span><b>${x.n}</b><small>${text(x.brand,x.spec,U.toQty(x))}</small></span>
    ${x.closed?tag('已用完'):x.favorite?ic('heart'):''}${ic('right')}</button>`;
 const morning=()=>state.morning||(new Date().getHours()>=5&&new Date().getHours()<15?'am':'pm');
 const hero=()=>{
    const privateMode=BluuView.withheld(),n=privateMode?0:products().length;
    const due=n&&dates().filter(d=>d.left<=d.span).length;
    return h`<section class="scHero">
      <button class="scOpen" data-a="${route('shelf')}">
        <div><h2>3D 梳妝台</h2><p>${n?n+' 件保養品':'整理日常保養品'}</p>
          <span>打開梳妝台 ${ic('right')}</span></div>
         ${img('dy_dresser')}
      </button>
      ${due?h`<button class="scReview" data-a="skSoon">${ic('cal')}有 ${due} 件需確認期限 ${ic('right')}</button>`:''}
    </section>`
 };
 ACTS.skSoon=()=>{reset();state.filter='due';action('shelf')};
 const privacy=()=>jump('skPrivacy','safePin','相片與隱私',Vault.locked('skin')?'肌膚日記已上鎖':Vault.has('skin')?'肌膚日記已解鎖':'可用密碼保護紀錄和相片');
 const basics=[
    ['洗臉時怎麼做比較舒服？','微溫水輕洗，乾淨毛巾輕拍，避免搓揉','https://www.aad.org/public/everyday-care/skin-care-basics/care/face-washing-101'],
    ['用品需要很多種嗎？','先用熟悉的清潔、保濕和防護用品','https://www.aad.org/public/everyday-care/skin-care-basics/care/skin-care-budget'],
    ['使用後有不適感','刺激時停用並洗淨，持續或嚴重不適請就醫','https://www.aad.org/public/everyday-care/skin-care-secrets/prevent-skin-problems/test-skin-care-products']
 ];
 ACTS.skBasics=()=>Sheet.open({title:'日常照護小筆記',body:()=>h`${basics.map(([n,t,u])=>h`<div class="skRead"><h3>${n}</h3><p>${t}</p>${link(u,'美國皮膚科醫學會 · AAD')}</div>`)}
  ${quiet('手機照片無法測量屏障或診斷疾病')}`});
 ACTS.skPrivacy=()=>Sheet.open({title:'肌膚紀錄與隱私',protected:true,body:()=>h`
   ${C.gate('skin')}
   ${quiet('密碼只保護日誌與照片，不含清單和帳本','safePin')}
   ${quiet('照片只在本機比較，不上傳或評分','photo')}
   ${jump('go:safe','lock','個人資料保險庫','可另外保管私人原始照片')}`});
 view['']=()=>{
   const locked=Vault.locked('skin'),masked=BluuView.withheld();
   const available=!Health.hidden('skin'),logs=available&&!locked&&!masked?allRows().slice(0,3):[];
   const quick=[['skScan','scan','掃條碼'],['skRead','paper','讀標示'],[route('inci'),'book','查成分'],['skWish','heart','願望清單']];
   return h`<div class="skColumns scMain"><div>
     ${hero()}
     <div class="skQuick scQuick">${quick.map(([a,i,n])=>h`<button data-a="${a}">${ic(i)}${n}</button>`)}</div>
     ${masked?h`<section class="bkMasked">${ic('vHide')}<b>照護摘要已隱藏</b>${btn('vwPeek','暫時顯示','s sm')}</section>`:B.plans.overview()}
    </div>
    <div>
     ${available&&!masked?h`${head2('最近的觀察',route('diary'),'日誌')}
       ${locked?C.gate('skin'):logs.length?Health.list(logs):h`<section class="scEmpty">
          ${img('hm_mirror')}<div><b>肌膚感覺如何？</b><small>記下感受與使用的產品</small></div>
          ${icoBtn('skAdd','plus','新增觀察')}
        </section>`}`:''}
     <div class="skMenu scMenu">
       ${jump(route('compare'),'compare','私人相冊','並排比較照片')}
       ${jump(route('report'),'pulse','階段回顧','感受與產品紀錄')}
       ${jump(route('find'),'search','找產品','搜尋品牌與成分')}
       ${jump('skBasics','book','照護小筆記','清潔與日常保養')}
     </div>
     ${BluuApps.allowed('daily')?jump('go:routine','dailyCare','日常照護','口腔、用眼與洗浴'):''}
     ${privacy()}
    </div></div>`
 };
 function shelfContents(){
    const p=list(),x=p.focus;
    return h`${U.tabs([['','使用中'],['new','未開封'],['used','已開封'],['due','期限'],['like','喜愛'],['again','回購'],['empty','空瓶']],state.filter,'skTab')}
      ${x?h`<div class="skFocus">${display(x)}${row(btn('skInfo:'+x.id,'查看','sm s','eye'),btn('skAdd:'+x.id,'使用紀錄','sm s','book'),btn('skProduct:'+x.id,'編輯','sm s','edit'))}</div>`:''}
      <div class="skInline"><div class="hmRooms"><select data-c="skKind" aria-label="用品分類">${K.opts([['','所有類別'],...K.uniq(products(true).map(kindOf))],state.cat)}</select></div>
       <small>${p.total} 件</small>${btn('skVersus','產品比較','g sm','compare')}</div>
      ${p.total?h`<div class="skRows">${p.slice.map(x=>display(x))}</div>`:!products(true).length?
       empty('cosmetic','梳妝台還空著','點空格新增，或搜尋條碼與品名','skProduct','登記產品'):empty('search','目前沒有符合的產品','可以換一種分類，或調整搜尋文字。','skReset','清除篩選')}
      ${p.pages>1?h`<div class="hmPager">${icoBtn('hmPage:-1','left','上一組')}<span>第 ${p.page+1} 組 · 共 ${p.pages} 組</span>${icoBtn('hmPage:1','right','下一組')}</div>`:''}
      ${row(btn('hmCosts:skin','護理帳本','s sm','wallet'),btn('skWish','願望清單','s sm','heart'),btn('go:storage:stock','用品櫃','s sm','hmRack'))}`
 }
 view.shelf=()=>h`<div class="hmFind">${ic('search')}<input class="in" type="search" placeholder="名稱、成分或包裝條碼" aria-label="搜尋梳妝台" data-i="skQ" value="${state.q}" maxlength="160">${icoBtn('skScan','scan','掃描條碼')}</div>
    <section id="skRows">${shelfContents()}</section>
    ${row(actionIcon('find','找產品','search'),btn('skRead','辨識包裝','sm s','paper'),actionIcon('plan','護理流程','sun'))}`;
 const renderShelf=()=>{
   const box=$('#skRows');if(!box)return;
   const old=$('#skRows .hmTabs')?.scrollLeft||0;
   box.innerHTML=val(shelfContents());fillPhotos();const tabs=$('#skRows .hmTabs');if(tabs)tabs.scrollLeft=old;
   if(board.active)board.sync();if(BluuShowcase.page()===board)BluuShowcase.overlay()
 };
 ACTS.skQ=v=>{Object.assign(state,{q:v,focus:'',page:0});renderShelf()};
 ACTS.skTab=v=>{Object.assign(state,{filter:v,focus:'',page:0});renderShelf()};
 ACTS.skKind=v=>{Object.assign(state,{cat:v,focus:'',page:0});renderShelf()};
 ACTS.skSpot=id=>{focus(id);action('shelf')};
 ACTS.skReset=()=>{reset();UI.render()};
 C.links.push({k:'skin',a:route(''),n:'肌膚研究所',desc:'梳妝台、日誌與護理流程',pic:'hm_dropper'});
 BluuApps.add('skin','肌膚研究所','cosmetic',route(''),3,'照護日誌、私人相冊與保養','hm_dropper','肌膚');
 BluuApps.add('vanity','3D 梳妝台','hmRack',route('shelf'),3,'護膚產品、條碼、效期與空瓶','hm_jar','梳妝台');
 BluuApps.add('inci','成分百科','book',route('inci'),3,'INCI、美妝成分與瓶身標示','hm_toner','成分');
 Object.assign(B,{state,view,route,action,record,get,products,kindOf,designOf,productKinds,done,reset,choose,focus,dates,fields,allRows,guard,page,actionIcon,guide,display,morning,isBeauty,list,board})
})();
