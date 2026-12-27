'use strict';
(()=>{
 const A=window.BluuClinics,W=A.W,M=BluuHealthIndex,K=BluuKit,H=BluuHome,U=BluuHomeUI;
 const {input,check,group,row,select,quiet,link}=K;
 const {text,fmt}=H,{line}=U;
 const chooseCountry=(action,on='',home=false)=>h`<nav class="hfCountries ${home?'hfFlags':''}" aria-label="選擇名冊地區">
  ${W.cc.map(c=>h`<button type="button" data-a="${action}:${c}" aria-pressed="${on===c}">
    <span>${c}</span><b>${W.names[c]}</b></button>`)}</nav>`;
 const consult=c=>h`${link(...W.links[c])}
    ${c==='US'?link('https://findahealthcenter.hrsa.gov/','HRSA · 健康中心查詢'):''}
    ${c==='CN'?link('https://app.gjzwfw.gov.cn/jmopen/webapp/html5/zwfwunitsearch/index.html','國家衛健委 · 醫療機構執業證照查詢'):''}`;
 const notice=c=>({
   KR:()=>h`<span>건강보험심사평가원 · HIRA</span>
      <p>출처　건강보험심사평가원_전국 병의원 및 약국 현황_20260930</p>
      <p>取用韓國健康保險審查評價院 2026 年 9 月底的院所與診療科資料。僅選醫療機構，排除藥局。沿用原行政區標記，光州、全南另有合併分區，建議併查。中文對照由布嚕整理。</p>
      ${link('https://www.data.go.kr/data/15051059/fileData.do','公共資料入口 · 下載來源')}
      ${link('https://www.kogl.or.kr/info/licenseType1.do','공공누리 제1유형 · 標示出處')}`,
   JP:()=>h`<span>日本厚生勞動省 · 地方厚生局</span>
      <p>出典　厚生労働省「医療情報ネットのオープンデータ」及び地方厚生（支）局の医療機関一覧（2026年12月1日時点）を加工して作成。</p>
      <p>電話名冊有 162,172 筆，診療科別有 143,657 筆，兩份都含醫院和診所。只有同區、牙科分類相符，且名稱、地址唯一對上的 66,824 筆才合併欄位。未配對的請分別查閱，兩份筆數不能加總為院所數。</p>
      ${link('https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/kenkou_iryou/iryou/newpage_43373.html','醫療情報網開放資料')}
      ${Object.entries(W.bureau).map(([k,n])=>link(W.urls[k],W.sources[k]))}
      ${link('https://www.digital.go.jp/resources/open_data/public_data_license_v1.0','公共資料利用規約 PDL 1.0')}`,
   US:()=>h`<span>美國 CMS · HRSA</span>
      <p>Centers for Medicare & Medicaid Services · Hospital General Information（2026.10.26）。5,435 筆醫院資料。</p>
      ${link('https://data.cms.gov/provider-data/dataset/xubh-q36u','CMS · 醫院資料')}
      <p>Health Resources and Services Administration · Health Center Program Service Delivery and Look-Alike Sites（檔案更新 2026.12.26）。選取 18,126 筆服務據點。排除非使用中、部分特殊場所與未列區域，部分服務有資格限制或只在特定時段提供。</p>
      ${link('https://data.hrsa.gov/data/download','HRSA · 健康中心資料')}`,
   CN:()=>h`<span>© Crown copyright 2026 · FCDO</span>
      <p>英國外交、聯邦及發展事務部 · List of medical facilities in China，更新於 2026.12.21。保留有地址或機構電話的 256 筆資料。原名錄供旅行參考，未涵蓋所有院所。中英文名稱以原表為準，分類由布嚕摘錄翻譯。</p>
      <p lang="en">Contains public sector information licensed under the Open Government Licence v3.0.</p>
      ${link('https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/','Open Government Licence v3.0')}`
 })[c]?.();
 ACTS.hfOrigin=c=>{
    if(c==='TW')return ACTS.hfNotice('places');
    if(!W.cc.includes(c))return;
    Sheet.open({title:W.names[c]+' · 來源與版本',body:()=>h`<div class="hfNotice">
        ${notice(c)}
        ${quiet('以下為外部查詢連結。布嚕不會自動送出名冊搜尋字詞或個人資料。收錄不代表政府或院方推薦，聯絡前請核對最新門診資訊。')}
        ${consult(c)}</div>`})
 };
 const credit=(c,src='')=>h`<p class="hfCredit">${src?W.label(src):text(W.hint[c],W.date[c])}
    <button type="button" data-a="hfOrigin:${c}">來源與版本</button></p>`;
 const title=x=>text(W.display(x.c,x.z),x.type?W.caption(x.type,W.types):'',x.c==='TW'?x.alt.slice(3):'');
 const kind=x=>x.depts.map(k=>W.caption(k,W.depts));
 const altLabel={KR:'郵遞區號',JP:'讀音或別名',CN:'原表英文名',US:'原表分類'};
 function location(x,callback){
    const meta=x.c==='JP'?(x.src==='mhlw'||x.src.endsWith('+')?'醫療情報網 ID':'地方名冊代碼'):'機構代碼';
    const item={title:'核對院所',protected:true,body:()=>h`
       <div class="hfItemHead">${img('hf_clinic')}<div><small>${W.names[x.c]} · ${x.z}</small><h2>${x.n}</h2></div></div>
       <dl class="hfClinicDetails">${line('地區',x.c==='TW'?x.alt:W.display(x.c,x.z))}
       ${x.type?line('類別',W.caption(x.type,W.types)):''}
       ${x.alt&&x.c!=='TW'?line(altLabel[x.c],x.alt):''}
       ${line('地址',x.address||'名冊未提供')}
       ${line('機構電話',x.phone||'名冊未提供')}
       ${x.code?line(meta,x.code):''}
       ${x.depts.length?line('科別',kind(x).join('、')):''}</dl>
       ${credit(x.c,x.src)}
       ${row(btn('hfVerify:'+x.c+':'+x.z,'當地官方查詢','s sm','globe'),btn('hfAid:'+x.c,'就醫溝通','s sm','hfVoice'))}
       ${M.contactMatches?.(x,!!callback)||''}
       ${quiet('名冊可能缺少區碼或已變動。請向院方確認聯絡方式、服務資格與開診時間。')}
       ${K.validLink(x.site)?h`<div class="hfNotice">${link(x.site,'名冊所列網站 · '+new URL(x.site).hostname)}</div>`:''}`,
       foot:()=>btn('hfTakePlace',callback?'帶入草稿':'存入聯絡簿草稿','wide','paper'),
       take:()=>{
          Sheet.close();if(Sheet.top()?.directory)Sheet.close();
          const seed={country:x.country,homeZone:x.c==='CN'?x.z:'',place:x.n,address:x.address,phone:x.phone,facility:x.code,src:x.src,website:x.site};
          if(callback)callback(seed);
          else BluuDossier.edit('',{...seed,tag:'醫療聯絡簿',value:x.n})
       }};
    Sheet.open(item)
 }
 ACTS.hfTakePlace=()=>Sheet.top()?.take?.();

 function directory(callback,preferred){
    const d={c:W.country(preferred)||'TW',mode:'phone',q:'',city:'',dept:'',type:'',page:0,phone:false};
    const per=25;
    let job,timer,list=[],rendered=0,err='',serial=0;
    function pager(){
       const count=job?.count||0,pages=Math.max(1,Math.ceil(count/per));
       d.page=clamp(d.page,0,pages-1);
       const inflight=job&&!job.done;
       return h`<div class="hfInline hfCount" data-finished="${job?.done&&!err?1:0}">
        <small role="status">${!job?'正在查詢…':inflight?'已找到 '+fmt(count)+' 筆':fmt(count)+' 筆'}${inflight&&job.length>1?' · '+job.scanned+'/'+job.length+' 區':''}</small>
        ${pages>1?h`<div class="hmPager">${icoBtn('hfPlacePage:-1','left','上一頁')}<span>${d.page+1} / ${pages}</span>${icoBtn('hfPlacePage:1','right','下一頁')}</div>`:''}</div>`
    }
    function matches(){
       if(err)return h`${quiet(err)}${btn('hfRetryPack','重新載入名冊','s sm','undo')}`;
       list=job?job.page(per*d.page,per):[];
       if(!list.length)return job?.done?h`${quiet('找不到相符資料。試著減少關鍵字、清空篩選，或向當地機關查詢。')}
         ${btn('hfResetSearch','清空篩選','s sm','search')}<div class="hfNotice">${consult(d.c)}</div>`:quiet('在此裝置查詢名冊…','book');
       const a=list.map((x,i)=>jump('hfPlaceChoose:'+i,'paper',x.n,text(title(x),x.phone||'未列電話',d.dept?W.caption(d.dept,W.depts):x.c==='TW'?x.depts.slice(0,3).join('、'):'')));
       return h`<div class="hfMatches">${a}</div>${job.count>per?h`<div class="hfBottom">${d.page?btn('hfPlacePage:-1','上一頁','s sm','left'):''}${job.count>per*(d.page+1)?btn('hfPlacePage:1','下一頁','s sm','right'):''}</div>`:''}`
    }
    const content=()=>h`<div id="hfCounter">${pager()}</div><div id="hfResults">${matches()}</div>`;
    function render(onlyCount=false){
       if(Sheet.top()!==o)return;
       const node=$('#hfFindRows');if(!node)return;
       if(onlyCount&&$('#hfCounter'))$('#hfCounter').innerHTML=val(pager());
       else node.innerHTML=val(content());
       rendered=performance.now()
    }
    function fail(){
       err='這份離線名冊未能開啟。可改用其他地區或手動登記。';list=[];job=null;render()
    }
    async function step(){
       const n=++serial;
       if(o.closed||Sheet.top()!==o||job?.done)return;
       try{
          if(window.BluuPacks&&!window.BluuPacks.ready(d.c)){
             await window.BluuPacks.load(d.c);
             if(n!==serial||o.closed||Sheet.top()!==o)return;
          }
          job??=A.find(d);
          const deadline=performance.now()+12;
          while(!job.done&&performance.now()<deadline)job.next();
          if(job.done||performance.now()-rendered>240||!list.length&&job.count){
             render(list.length===per&&job.count>per*(d.page+1))
          }
          if(!job.done)timer=setTimeout(step,0)
       }catch{if(n===serial&&!o.closed)fail()}
    }
    function reset(delay=0,rebuild=false){
       serial++;clearTimeout(timer);job=null;err='';list=[];d.page=0;
       if(rebuild){o.sc=0;Sheet.draw(false);return}
       render();timer=setTimeout(step,delay)
    }
    const def=()=>({city:'',dept:'',q:'',type:'',phone:false});
    function body(){
       const c=d.c,mode=c==='JP',phoneBook=mode&&d.mode==='phone';
       try{
         const lib=A.lib(c),sizes=A.total(c,d.mode);
         const areas=A.zones(c).map(z=>[z,W.display(c,z)]);
         const depts=lib.depts.map(k=>[k,W.caption(k,W.depts)]);
         const tags=lib.tags.map(k=>[k,W.caption(k,W.types)]);
         return h`<div class="hfDirectory">
         ${chooseCountry('hfRegion',c)}
         ${mode?h`<div class="hfSources" role="group" aria-label="日本名冊來源">
            ${[['phone','電話名冊'],['dept','診療科別']].map(([id,k])=>h`<button type="button" data-a="hfMode:${id}" aria-pressed="${d.mode===id}">${k}</button>`)}
         </div>`:''}
         <p class="hfCredit">${text(W.hint[c],W.date[c],fmt(sizes)+' 筆')}
         <button type="button" data-a="hfOrigin:${c}">來源與版本</button></p>
         ${input('org','院所、地點或電話',d.q,'search',{ph:'例如　'+W.ph[c],input:'hfFilter:q',maxlength:150})}
         ${group(select('city',W.title[c],[['','全部地區'],...areas],d.city,'hfFilter:city'),
           !phoneBook&&depts.length?select('dept','科別',[['','全部科別'],...depts],d.dept,'hfFilter:dept'):select('type','機構類別',[['','全部類別'],...tags],d.type,'hfFilter:type'))}
         <div class="hfToggle">
           ${tags.length&&depts.length&&!phoneBook?select('type','機構類別',[['','全部類別'],...tags],d.type,'hfFilter:type'):''}
           ${check('phoneOnly','只看有電話',d.phone,'1','hfFilter:phone')}
         </div>
         <p class="hfInfo">${W.tip[c]}</p>
         <div class="hfLocalBar"><button type="button" class="hfHelpButton" data-a="hfVerify:${c}">${ic('globe')}官方院所查詢</button><button class="hfHelpButton" type="button" data-a="hfAid:${c}">${ic('hfVoice')}${W.names[c]}就醫用語</button></div>
         <div id="hfFindRows">${content()}</div>
         </div>`
       }catch{return h`${chooseCountry('hfRegion',c)}${quiet('這份名冊暫時無法開啟，請查詢下方來源或自行輸入。')}${consult(c)}`}
    }
    const o={title:'醫療院所名冊',protected:true,directory:true,body,province:()=>d.city,
       after:()=>{clearTimeout(timer);if(!job?.done&&!err)timer=setTimeout(step,8)},
       capture:()=>{o.sc=$('#modal .body')?.scrollTop||0;clearTimeout(timer)},
       filter:(k,v)=>{
          if(!['q','city','dept','type','phone'].includes(k)||d[k]===v)return;
          d[k]=v;reset(k==='q'?180:0)
       },
       country:c=>{
          if(!W.cc.includes(c)||c===d.c)return;
          Object.assign(d,def(),{c,mode:'phone'});reset(0,true)
       },
       mode:m=>{
          if(d.c!=='JP'||!['phone','dept'].includes(m)||m===d.mode)return;
          Object.assign(d,{mode:m,dept:'',type:''});reset(0,true)
       },
       turn:n=>{
          d.page+=n;render();
          $('#hfFindRows')?.scrollIntoView({block:'start',behavior:'instant'})
       },
       retryPack:()=>reset(),
       clean:()=>{Object.assign(d,def());reset(0,true)},
       pick:i=>{const x=list[+i];if(x)location(x,callback)},
       onClose:()=>{clearTimeout(timer);o.closed=true;job=null;list=[];d.q=''}};
    Sheet.open(o)
 }
 ACTS.hfRetryPack=()=>Sheet.top()?.retryPack?.();
 ACTS.hfRegion=c=>Sheet.top()?.country?.(c);
 ACTS.hfMode=k=>Sheet.top()?.mode?.(k);
 ACTS.hfResetSearch=()=>Sheet.top()?.clean?.();
 ACTS.hfFilter=(v,k)=>Sheet.top()?.filter?.(k,v);
 ACTS.hfPlacePage=n=>Sheet.top()?.turn?.(+n);
 ACTS.hfPlaceChoose=i=>Sheet.top()?.pick?.(i);
 ACTS.hfDirectory=c=>directory(null,c);
 ACTS.hfDest=c=>directory(null,c);
 M.directory=directory;M.chooseCountry=chooseCountry;M.institution=x=>W.label(x.src)?credit(W.source[x.src],x.src):'';
})();
