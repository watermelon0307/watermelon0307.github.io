'use strict';
(()=>{
 const W=window.BluuClinicWorld,M=BluuHealthIndex,{quiet,link}=BluuKit;
 const chooseCountry=(action,on='',home=false)=>h`<nav class="hfCountries ${home?'hfFlags':''}" aria-label="選擇名冊地區">
  ${W.cc.map(c=>h`<button type="button" data-a="${action}:${c}" aria-pressed="${on===c}">
    <span>${c}</span><b>${W.names[c]}</b></button>`)}</nav>`;
 const consult=c=>h`${link(...W.links[c])}
    ${c==='US'?link('https://findahealthcenter.hrsa.gov/','HRSA · 健康中心查詢'):''}
    ${c==='CN'?link('https://app.gjzwfw.gov.cn/jmopen/webapp/html5/zwfwunitsearch/index.html','國家衛健委 · 醫療機構執業證照查詢'):''}`;
 const notice=c=>({
   KR:()=>h`<span>건강보험심사평가원 · HIRA</span>
      <p>출처　건강보험심사평가원_전국 병의원 및 약국 현황_20260930</p>
      <p>韓國健康保險審查評價院</p><p>2026.09 院所與科別，不含藥局</p><p>光州、全南請一併查合併分區</p><p>沿用原行政區，布嚕提供中譯</p>
      ${link('https://www.data.go.kr/data/15051059/fileData.do','公共資料入口 · 下載來源')}
      ${link('https://www.kogl.or.kr/info/licenseType1.do','공공누리 제1유형 · 標示出處')}`,
   JP:()=>h`<span>日本厚生勞動省 · 地方厚生局</span>
      <p>出典　厚生労働省「医療情報ネットのオープンデータ」及び地方厚生（支）局の医療機関一覧（2026年12月1日時点）を加工して作成。</p>
      <p>兩份名冊均含醫院與診所</p><p>電話 162,172 筆</p><p>診療科別 143,657 筆</p><p>同區且牙科分類相符，院名地址唯一</p><p>共合併 66,824 筆</p><p>其餘請分開查，兩份筆數不可相加</p>
      ${link('https://www.mhlw.go.jp/stf/seisakunitsuite/bunya/kenkou_iryou/iryou/newpage_43373.html','醫療情報網開放資料')}
      ${Object.entries(W.bureau).map(([k,n])=>link(W.urls[k],W.sources[k]))}
      ${link('https://www.digital.go.jp/resources/open_data/public_data_license_v1.0','公共資料利用規約 PDL 1.0')}`,
   US:()=>h`<span>美國 CMS · HRSA</span>
      <p>Centers for Medicare & Medicaid Services · Hospital General Information</p><p>2026.10.26 · 5,435 筆</p>
      ${link('https://data.cms.gov/provider-data/dataset/xubh-q36u','CMS · 醫院資料')}
      <p>Health Resources and Services Administration · Health Center Program Service Delivery and Look-Alike Sites</p><p>2026.12.26 · 18,126 筆</p><p>排除停用、部分特殊場所及未列區域</p><p>部分服務限時段或對象</p>
      ${link('https://data.hrsa.gov/data/download','HRSA · 健康中心資料')}`,
   CN:()=>h`<span>© Crown copyright 2026 · FCDO</span>
      <p>英國外交、聯邦及發展事務部</p><p lang="en">List of medical facilities in China</p><p>2026.12.21 · 256 筆</p><p>只列有地址或電話的院所</p><p>原名錄供旅行參考，未涵蓋所有院所</p><p>中英文名沿用原表，布嚕編譯分類</p>
      <p lang="en">Contains public sector information licensed under the Open Government Licence v3.0.</p>
      ${link('https://www.nationalarchives.gov.uk/doc/open-government-licence/version/3/','Open Government Licence v3.0')}`
 })[c]?.();
 ACTS.hfOrigin=c=>{
    if(c==='TW')return ACTS.hfNotice('places');
    if(!W.cc.includes(c))return;
    Sheet.open({title:W.names[c]+' · 來源與版本',body:()=>h`<div class="hfNotice">
        ${quiet(({KR:'院所與診療科資料，不含藥局',JP:'電話與科別名冊重疊，筆數不可相加',US:'醫院與健康中心，部分據點有資格限制',CN:'旅客就醫參考，並非完整名錄'})[c])}
        <details class="briefGuide"><summary>完整出處與授權</summary>${notice(c)}</details>
        ${quiet('前往外部網站，不傳個資或關鍵字')}
        ${consult(c)}</div>`})
 };
 const credit=(c,src='')=>h`<p class="hfCredit">${src?W.label(src):h`<span>${W.hint[c]}</span> · <span>${W.date[c]}</span>`}
    <button type="button" data-a="hfOrigin:${c}">來源與版本</button></p>`;
 M.clinicCredit=credit;M.clinicLinks=consult;
 M.chooseCountry=chooseCountry;M.institution=x=>W.label(x.src)?credit(W.source[x.src],x.src):'';
})();

/* @directory-browser */
(()=>{
 const A=window.BluuClinics,W=A.W,M=BluuHealthIndex,K=BluuKit,H=BluuHome,U=BluuHomeUI;
 const {input,check,group,row,select,quiet,link}=K;
 const {text,fmt}=H,{line}=U;
 const {chooseCountry,clinicCredit:credit,clinicLinks:consult}=M;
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
       ${quiet('請向院方確認電話、資格與門診時間')}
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

 // The Japanese dataset includes over a thousand distinct labels. Keep all
 // source strings (and original indices) intact when switching language.
 const quickDepts=32;
 const translatedPlaces=new WeakMap();
 function specialties(c){
    const source=A.lib(c).depts;
    if(!translatedPlaces.has(source)){
       translatedPlaces.set(source,source.map((n,i)=>{
          const zh=W.depts[n]||'';
          return {n,i,zh,keys:[A.norm(n),A.norm(zh)]}
       }))
    }
    return translatedPlaces.get(source)
 }
 function findDept(c,value,rows){
    const patterns=A.words(c,value);
    if(!patterns.length)return rows;
    const first=[],others=[];
    for(const row of rows){
       if(!patterns.every(group=>group.some(word=>row.keys.some(key=>key.includes(word)))))continue;
       const exact=patterns.length===1&&patterns[0].some(word=>row.keys.includes(word));
       (exact?first:others).push(row)
    }
    return first.concat(others)
 }
 function deptSheet(c,selected,use){
    const page=24;
    let q='',start=0,filtered=[],failed=false,asked=false;
    const hasIndex=()=>!window.BluuPacks||BluuPacks.ready(c);
    const list=()=>{
       const count=filtered.length,loaded=hasIndex();
       const rows=filtered.slice(start,start+page);
       return h`<div class="hfDeptCount" role="status">
          <b>${loaded?count?'共 '+fmt(count)+' 個科別':'查無科別':failed?'只能查看常用科別':'正在開啟完整名冊…'}</b>
          ${failed&&!loaded?btn('hfRetryDept','重試','s sm'):count>page?h`<div class="hmPager">
           ${icoBtn('hfTurnDept:-1','left','上一頁')}<span>${1+Math.floor(start/page)} / ${Math.ceil(count/page)}</span>${icoBtn('hfTurnDept:1','right','下一頁')}
          </div>`:''}
        </div>
        <div class="hfDeptList">${rows.map(r=>h`<button type="button" data-a="hfUseDept:${r.i}" aria-pressed="${r.n===selected}">
            <span>${r.zh||r.n}${r.zh&&r.zh!==r.n?h`<small lang="${c==='KR'?'ko':'ja'}">${r.n}</small>`:''}</span>
            ${ic(r.n===selected?'check':'right')}
        </button>`)}</div>`
    };
    const paint=()=>{
       if(Sheet.top()!==o)return;
       const el=$('#hfDeptList');if(!el)return;
       filtered=findDept(c,q,specialties(c));
       if(start>=filtered.length)start=0;
       const old=el.contains(document.activeElement)?document.activeElement.dataset.a:'';
       el.innerHTML=val(list());
       if(old){
          const next=$$('[data-a]',el).find(x=>x.dataset.a===old);
          (next||$('#modal [name="specialty"]'))?.focus({preventScroll:true})
       }
    };
    const ensure=async()=>{
       if(hasIndex()||asked)return;
       asked=true;failed=false;paint();
       try{await BluuPacks.load(c)}catch{failed=true}
       asked=false;paint()
    };
    const o={title:'搜尋科別',protected:true,focus:'[name="specialty"]',
       body:()=>h`<div class="hfDirectory">
          ${input('specialty','中文或原文',q,'search',{input:'hfDeptWord',ph:c==='JP'?'例如　牙科、歯科':c==='KR'?'例如　皮膚科、피부과':'輸入科別',maxlength:80})}
          <div id="hfDeptList">${list()}</div></div>`,
       after:ensure,
       setDeptWord:v=>{q=v;start=0;paint()},
       deptPage:n=>{
          if(filtered.length<=page)return;
          start=(start+n*page+page*Math.ceil(filtered.length/page))%(page*Math.ceil(filtered.length/page));
          paint();$('#modal .body').scrollTop=0
       },
       useDept:i=>{
          const row=filtered.slice(start,start+page).find(r=>r.i===i);
          if(!row)return;
          use(row.n);Sheet.close()
       },
       retryDept:ensure,
       onClose:()=>{q='';filtered=[]}
    };
    filtered=specialties(c);
    Sheet.open(o)
 }
 ACTS.hfDeptWord=v=>Sheet.top()?.setDeptWord?.(v);
 ACTS.hfTurnDept=n=>Sheet.top()?.deptPage?.(Number(n));
 ACTS.hfUseDept=i=>Sheet.top()?.useDept?.(Number(i));
 ACTS.hfRetryDept=()=>Sheet.top()?.retryDept?.();
 ACTS.hfAllDepts=()=>Sheet.top()?.browseDepts?.();
 function directory(callback,preferred){
    const d={c:W.country(preferred)||'TW',mode:'phone',q:'',city:'',dept:'',type:'',page:0,phone:false};
    const per=25;
    let job,timer,list=[],rendered=0,err='',serial=0,running=0;
    function stop(){
       serial++;clearTimeout(timer);job?.abort?.();job=null
    }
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
       if(!list.length)return job?.done?h`${quiet('查無院所，請減少關鍵字或清除篩選')}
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
       stop();err='名冊未開啟，可換地區或手動新增';list=[];render()
    }
    async function step(){
       if(o.closed||Sheet.top()!==o||job?.done||running&&running===serial)return;
       const n=running=++serial;
       try{
          if(window.BluuPacks&&!window.BluuPacks.ready(d.c)){
             await window.BluuPacks.load(d.c);
             if(n!==serial||o.closed||Sheet.top()!==o)return;
             if(d.c==='TW'){Sheet.refresh();return}
          }
          if(!job){
             job=A.find(d,true);
             if(job.advance&&job.count)render()
          }
          const deadline=performance.now()+9;
          while(!job.done&&performance.now()<deadline){
             if(job.advance){
                await job.advance();
                if(n!==serial||o.closed||Sheet.top()!==o)return
             }else job.next()
          }
          if(job.done||performance.now()-rendered>240||!list.length&&job.count){
             render(list.length===per&&job.count>per*(d.page+1))
          }
          if(!job.done)timer=setTimeout(step,0)
       }catch{if(n===serial&&!o.closed)fail()}
       finally{if(running===n)running=0}
    }
    function reset(delay=0,rebuild=false){
       stop();err='';list=[];d.page=0;
       if(rebuild){o.sc=0;Sheet.draw(false);return}
       render();timer=setTimeout(step,delay)
    }
    const def=()=>({city:'',dept:'',q:'',type:'',phone:false});
    function body(){
       const c=d.c,mode=c==='JP',phoneBook=mode&&d.mode==='phone';
       try{
         if(c==='TW'&&window.BluuPacks&&!BluuPacks.ready(c))return h`<div class="hfDirectory">
           ${chooseCountry('hfRegion',c)}
           <div id="hfFindRows">${content()}</div>${consult(c)}</div>`;
         const lib=A.lib(c),sizes=A.total(c,d.mode);
         const areas=A.zones(c).map(z=>[z,W.display(c,z)]);
         const picker=!phoneBook&&Math.max(lib.deptCount||0,lib.depts.length)>quickDepts;
         const quick=phoneBook?[]:lib.depts.slice(0,quickDepts);
         if(d.dept&&!quick.includes(d.dept))quick.push(d.dept);
         const depts=quick.map(k=>[k,W.caption(k,W.depts)]);
         const tags=lib.tags.map(k=>[k,W.caption(k,W.types)]);
         return h`<div class="hfDirectory">
         ${chooseCountry('hfRegion',c)}
         ${mode?h`<div class="hfSources" role="group" aria-label="日本名冊來源">
            ${[['phone','電話名冊'],['dept','診療科別']].map(([id,k])=>h`<button type="button" data-a="hfMode:${id}" aria-pressed="${d.mode===id}">${k}</button>`)}
         </div>`:''}
         <div class="hfCredit hfMeta"><span>${W.hint[c]}</span><span>${W.date[c]}</span><b>${fmt(sizes)} 筆</b>
         <button type="button" data-a="hfOrigin:${c}">來源與版本</button></div>
         ${input('org','院所、地點或電話',d.q,'search',{ph:'例如　'+W.ph[c],input:'hfFilter:q',maxlength:150})}
         ${group(select('city',W.title[c],[['','全部地區'],...areas],d.city,'hfFilter:city'),
           !phoneBook&&depts.length?select('dept','科別',[['','全部科別'],...depts],d.dept,'hfFilter:dept'):select('type','機構類別',[['','全部類別'],...tags],d.type,'hfFilter:type'))}
         <div class="hfToggle">
           ${tags.length&&depts.length&&!phoneBook?select('type','機構類別',[['','全部類別'],...tags],d.type,'hfFilter:type'):''}
           ${picker?h`<button class="hfHelpButton hfDeptLink" type="button" data-a="hfAllDepts">${ic('search')}搜尋科別</button>`:''}
           ${check('phoneOnly','只看有電話',d.phone,'1','hfFilter:phone')}
         </div>
         <p class="hfInfo">${W.tip[c]}</p>
         <div class="hfLocalBar"><button type="button" class="hfHelpButton" data-a="hfVerify:${c}">${ic('globe')}官方院所查詢</button><button class="hfHelpButton" type="button" data-a="hfAid:${c}">${ic('hfVoice')}${W.names[c]}就醫用語</button></div>
         <div id="hfFindRows">${content()}</div>
         </div>`
       }catch{return h`${chooseCountry('hfRegion',c)}${quiet('名冊未開啟，可查來源或手動輸入')}${consult(c)}`}
    }
    const o={title:'醫療院所名冊',protected:true,directory:true,body,province:()=>d.city,
       after:()=>{clearTimeout(timer);if(!job?.done&&!err)timer=setTimeout(step,8)},
       capture:()=>{o.sc=$('#modal .body')?.scrollTop||0;clearTimeout(timer)},
       filter:(k,v)=>{
          if(!['q','city','dept','type','phone'].includes(k)||d[k]===v)return;
          d[k]=v;reset(k==='q'?180:0)
       },
       browseDepts:()=>{
          const c=d.c;
          deptSheet(c,d.dept,k=>{
             if(d.c!==c||k===d.dept)return;
             stop();d.dept=k;d.page=0;err='';list=[];o.sc=0
          })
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
       onClose:()=>{stop();o.closed=true;list=[];d.q=''}};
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
 M.directory=directory;
})();
