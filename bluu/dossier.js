'use strict';
(()=>{
 const D=window.BluuDossier={},C=BluuCare,K=BluuKit,T=BluuTravel,H=BluuHome,U=BluuHomeUI,M=BluuHealthIndex;
 const {input,area,check,tag,attr,group,row,select,num,empty,quiet,form,link}=K;
 const {details,line,attempt,coins,money}=U;
 const {text,fmt,values,checkDate}=H;

 const world=window.BluuClinicWorld;
 const state={year:'',month:today(),reveal:24,group:'',a:'',b:'',book:'',filter:'',contacts:'',region:'',expense:'',vax:'',fee:'',slot:'',target:''};
 const route=s=>'go:dossier'+(s?':'+s:'');
 const action=s=>UI.go('dossier',s||'');
 const sections=[
    ['','健康檔案','paper','MY HEALTH FILE'],
    ['calendar','就醫日曆','cal','APPOINTMENTS'],
    ['lab','檢驗比較','compare','LAB NOTES'],
    ['prep','看診準備','list','BEFORE MY VISIT'],
    ['vaccine','疫苗冊','safePin','VACCINE RECORD'],
    ['family','病史與過敏','heart','HISTORY'],
    ['contact','醫療聯絡簿','book','CONTACTS'],
    ['card','緊急卡','safePin','EMERGENCY CARD'],
    ['money','醫療帳本','wallet','CARE EXPENSES'],
    ['library','文件夾','hmBox','MY DOCUMENTS'],
    ['year','年份履歷','time','TIMELINE']
 ];
 const view={};
 const tab=(choices,key,current)=>U.tabs(choices,current,key);
 const days=['門診','預約','檢查','報告','健檢','疫苗','處方','手術','復原','回診'];
 const record=()=>Health.records('visit');
 const read=k=>Health.records(k);
 const get=id=>C.find('visit',id);
 const byTags=(...list)=>record().filter(r=>list.includes(r.tag));
 const guard=run=>C.guard('visit',run);
 const when=r=>text(r.d,r.t);
 const open=r=>'hfItem:'+r.id;
 const add=(key,label='',cls='s sm',icon='plus')=>btn('hfNew:'+key,label||'新增'+key,cls,icon);
 const done=(msg='',sub=null)=>{
    Sheet.closeAll(true);if(sub!=null)action(sub);else UI.render();if(msg)toast(msg)
 };
 const counts=(rows,fn)=>{
    const map=new Map();
    for(const x of rows){
       const k=fn(x);if(!map.has(k))map.set(k,[]);map.get(k).push(x)
    }
    return [...map]
 };
 const pic=t=>'hf_'+(window.BluuClinicalProps.by[t]||({'檢驗':'tubes','健康檢查':'scope','日記':'board'})[t]||'file');
 const item=(x,brief=false)=>{
    const kind=x.kind==='visit'?x.tag:JOURNALS[x.kind]?.[0]||x.kind;
    const name=x.title||x.value||x.place||x.tag||'觀察';
    const sub=x.kind==='visit'?text(world.recordRegion(x),x.department,x.place&&x.place!==name?x.place:'',x.status,x.due?'下次 '+x.due:''):x.tag;
    return h`<button class="hfRecord" data-a="${x.kind==='visit'?open(x):x.action||'log2:'+x.kind+':'+x.id}">
       ${brief?'':h`<i>${img(pic(kind))}</i>`}
       <span><small>${kind}　${when(x)}</small><b>${name}</b>${sub?h`<em>${sub}</em>`:''}</span>
       ${x.files?.length?tag(x.files.length+'','paper'):''}${ic('right')}</button>`
 };
 const visit=(list,count=100,brief=false)=>h`<div class="hfRecords">${list.slice(0,count).map(x=>item(x,brief))}</div>`;
 const emptyPanel=(n,hint,t,label='')=>empty('book',n,hint,t?'hfNew:'+t:'',label||'新增'+t);
 const banner=(imgName,k,n,s,act=null,label=null)=>h`<article class="hfHero">
    <div><small>${k}</small><h2>${n}</h2><p>${s}</p>${act?btn(act,label,'sm','right'):''}</div>
    <aside>${img(imgName)}</aside></article>`;
 const planned=(r,d=today())=>(r.tag==='預約'&&r.d>=d&&!['已取消','已結束'].includes(r.status));
 const appointments=()=>byTags('預約').filter(x=>planned(x)).sort((a,b)=>(a.d+a.t).localeCompare(b.d+b.t));
 const future=()=>{
    const rows=[];
    for(const x of record()){
       if(planned(x))rows.push(x);
       if(!x.due||x.due<today()||!T.date(x.due))continue;
       if(x.tag==='預約'||['已取消','已結束'].includes(x.status))continue;
       rows.push({...x,title:text('核對後續安排',x.value),d:x.due,t:'',due:''})
    }
    return rows.sort((a,b)=>(a.d+a.t).localeCompare(b.d+b.t))
 };
 ACTS.hfStep=K.stepSections;
 const display=key=>{
    C.keepSelected('.hfPage .hmTabs');
    const after=UI.after;UI.after=()=>{after?.();K.fitSections()};
    const visible=!Vault.locked('visit'),p=sections.find(v=>v[0]===key)||sections[0];
    const title=h`<div class="hfHead">${icoBtn(key?route(''):'go:health','left',key?'健康檔案':'健康中心')}
      <div><small>${p[3]}</small><h1>${p[1]}</h1></div>
      ${icoBtn('hfPrivacy','lock','檔案隱私')}
      ${visible?h`<button class="btn sm" data-a="hfAdd" aria-label="新增">${ic('plus')}<span>新增</span></button>`:''}</div>`;
    return h`<section class="hfPage">${title}
       ${!visible?h`<section class="skLocked">${img('hf_file')}<h2>就醫檔案已上鎖</h2><p>解鎖後可查看檔案和附件</p>${C.gate('visit')}</section>${key==='contact'||key==='card'?h`${jump('hfAid','hfVoice','救護電話與就醫溝通','公開資訊，不需解鎖')}${jump('hfDirectory','search','查詢公開名冊','查看院所資料，儲存私人聯絡人需要解鎖')}`:''}`:
       h`<nav class="hfRack bkRack" aria-label="健康檔案分頁">${icoBtn('hfStep:-1','left','上一組工具')}${tab(sections.map(([s,n,i])=>[s,n,i]),'hfGo',key)}${icoBtn('hfStep:1','right','下一組工具')}</nav>
         ${view[key]() }`}</section>`
 };
 for(const [key] of sections)PAGES['dossier'+(key?'-'+key:'')]=()=>display(key);
 ACTS.hfGo=s=>action(sections.some(v=>v[0]===s)?s:'');
 ACTS.hfPrivacy=()=>Sheet.open({title:'健康檔案與隱私',protected:true,body:()=>h`
    ${C.gate('visit')}
    ${quiet('檔案與就醫共用密碼，忘記無法復原','safePin')}
    ${quiet('背景自動鎖上就醫紀錄、附件和緊急卡')}
    ${quiet('提醒、藥品庫與匯出檔不受此密碼保護')}
    ${jump('go:safe','lock','個人資料保險庫','以獨立密碼保存文件')}`});
 view['']=()=>{
    const upcoming=future(),r=upcoming[0],rows=record();
    return h`<div class="hfCols"><div>
      ${banner(r?'hf_date':'hf_file',r?'UP NEXT':'MY RECORDS',r?r.title||r.value||'預約或回診':'我的健康履歷',
       r?text(when(r),r.place):rows.length?'已整理 '+rows.length+' 筆就醫檔案。':'把預約、檢查和想問醫師的事放在一起。',r?open(r):'hfNew:預約',r?'查看安排':'新增預約')}
      <nav class="hfQuick">${[['calendar','hf_date','就醫日曆'],['lab','hf_tubes','檢驗比較'],['prep','hf_board','看診準備'],['card','hf_card','緊急卡']].map(([k,p,n])=>h`<button data-a="${route(k)}">${img(p)}${n}</button>`)}</nav>
      ${head2('最近登記',route('year'),'年份履歷')}
      ${rows.length?visit(rows,4):emptyPanel('還沒有就醫檔案','從一筆看診紀錄、檢查或過敏資訊開始。','門診','記錄一次看診')}
    </div>
    <div>
      ${head2('檔案分類','hfSearch','搜尋')}
      ${[['family','heart','病史、家族病史與過敏原'],['vaccine','safePin','疫苗接種冊'],['contact','book','院所與醫師聯絡簿'],['money','wallet','醫療費用與理賠'],['library','paper','處方、報告與文件']].map(([k,i,n])=>jump(route(k),i,n))}
      ${head2('整理與保護')}
      ${jump('hfImport','scan','從文件讀取文字','核對後選擇欄位')}
      ${jump('hfExport','download','看診摘要與匯出','按日期和類別選取內容')}
      ${C.gate('visit')}
    </div></div>`
 };
 ACTS.hfSearch=()=>guard(()=>{
    form('搜尋就醫檔案',()=>input('s','名稱、院所、檢驗項目或備註','','search',{req:true}),(v,f,o)=>{
      // A complete region token is exact. Do not treat 中國 as a prefix of 中國台灣.
      const words=v.s.trim().split(/\s+/u),codes=words.map(world.country).filter(Boolean);
      const query=words.filter(word=>!world.country(word)).join(' ');
      const list=record().filter(x=>{
         const code=world.recordCode(x);
         return codes.every(c=>c===code)&&H.matches(query,x.value,x.n,x.place,world.recordRegion(x),world.aliases[code]||[],
           x.facility,x.address,x.website,x.tag,x.department,x.d,x.note,x.doctor,x.phone,x.question,x.answer,x.relation,
           x.doc,x.medicine,...D.tests(x).map(t=>text(t.n,t.value,t.unit)))
      });
      Sheet.open({title:'符合 '+list.length+' 筆',protected:true,body:()=>list.length?visit(list,list.length):quiet('查無資料，請縮短關鍵字或改查日期')})
    },{button:'搜尋',icon:'search',protected:true})
 });
 Object.assign(D,{state,sections,days,view,route,action,read,byTags,visit,get,guard,done,add,open,record,item,when,banner,tab,emptyPanel,counts,appointments,future,pic})
})();
