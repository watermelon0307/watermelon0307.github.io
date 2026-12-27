'use strict';
/* Keep local contact search separate from health history, and vCard transfers
   separate from medical summary export. No files, journal fields or notes. */
(()=>{
 const A=window.BluuClinics,W=A.W,D=BluuDossier,M=BluuHealthIndex,K=BluuKit;
 const {input,check,quiet,form}=K;
 const cOf=x=>W.country(x.country)||W.source[x.src]||'';
 const matches=(x,y)=>{
    if(x.c!==cOf(y))return false;
    const name=A.norm(y.place||y.value);
    if(name&&name===A.norm(x.n))return true;
    if(x.code&&y.facility===x.code&&x.src===y.src)return true;
    return !!(x.address&&x.phone&&A.norm(x.phone)===A.norm(y.phone)&&A.norm(x.address)===A.norm(y.address))
 };
 M.contactMatches=(x,fromForm)=>{
    if(Vault.locked('visit'))return '';
    const found=D.byTags('醫療聯絡簿').filter(y=>matches(x,y));
    if(!found.length)return '';
    return h`<div class="hfNear">${quiet('聯絡簿有 '+found.length+' 筆相似資料，可能是同一院所的不同醫師或院區。新增不會覆蓋原紀錄。','book')}
       ${!fromForm?found.slice(0,3).map(y=>jump('hfItem:'+y.id,'book',y.value,BluuHome.text(y.department,y.doctor,y.address))):''}</div>`
 };
 const searchRows=(q,k='',country='')=>{
    if(Vault.locked('visit'))return '';
    const terms=q.split(/\s+/u).map(A.norm).filter(Boolean);
    const found=D.byTags('醫療聯絡簿','緊急聯絡人').filter(x=>{
       if(k&&x.tag!==k||country&&country!==(x.country||W.names[cOf(x)]))return false;
       const hay=[x.country,W.names[cOf(x)],x.value,x.place,x.doctor,x.department,x.phone,x.address,x.facility,x.relation].filter(Boolean).map(A.norm);
       return terms.every(t=>hay.some(s=>s.includes(t)))
    });
    return h`<p class="hfCredit" role="status">${found.length?'找到 '+found.length+' 筆'+(found.length>48?'，先列出前 48 筆，請增加關鍵字。':''):'沒有相符的聯絡人。'}</p>
     <div class="hfMatches">${found.slice(0,48).map(x=>jump('hfItem:'+x.id,x.tag==='緊急聯絡人'?'safePin':'book',x.value,
       BluuHome.text(x.country,x.place!==x.value?x.place:'',x.department,x.doctor,x.phone,x.relation)))}</div>`
 };
 ACTS.hfContactSearch=()=>D.guard(()=>{
    const type=D.state.contacts,r=D.state.region;
    let q='';
    const o={title:'搜尋我的聯絡簿',protected:true,body:()=>h`<div class="hfDirectory">
       ${input('contactQuery','院所、醫師、姓名、電話或地址',q,'search',{input:'hfContactWord',ph:'多個關鍵字可用空格分隔'})}
       <small>${BluuHome.text(type||'全部聯絡人',r)}</small>
       <div id="hfContactRows">${searchRows(q,type,r)}</div></div>`,
       setQ:v=>{q=v;const b=$('#hfContactRows');if(b)b.innerHTML=val(searchRows(q,type,r))},
       onClose:()=>{q=''}};
    Sheet.open(o)
 });
 ACTS.hfContactWord=v=>Sheet.top()?.setQ?.(v);
 // vCard 3.0 text escaping and folding at 75 octets (without breaking UTF-8).
 const plain=s=>String(s??'').replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029]/gu,' ').trim();
 const esc=s=>plain(s).replace(/([\\;,])/gu,'\\$1');
 const fold=s=>{
   let out='',n=0;
   for(const c of s){
     const p=c.codePointAt(0),w=p<128?1:p<2048?2:p<65536?3:4;
     if(n+w>75){out+='\r\n ';n=1}
     n+=w;out+=c
   }
   return out
 };
 // Do not turn a contact's free text, dialing codes or a range of numbers
 // into a callable field. The user can paste a single verified office number.
 const tel=s=>{
    const p=plain(s).normalize('NFKC');
    const n=p.replace(/[^0-9]/g,'').length;
    return /^\+?[0-9(). -]+$/u.test(p)&&n>=6&&n<=16
 };
 function makeCard(v,fields,x){
    const n=esc(v.cardTitle);
    if(!n)throw Error('請填寫名片名稱。');
    const has=k=>fields.includes(k)&&plain(x[k]);
    const lines=['BEGIN:VCARD','VERSION:3.0','FN:'+n,'N:'+n+';;;;'];
    if(has('place')||has('department'))lines.push('ORG:'+(has('place')?esc(x.place):'')+(has('department')?';'+esc(x.department):''));
    if(has('phone')){
      if(!tel(x.phone))throw Error('請核對院所電話後再建立名片。');
      lines.push('TEL;TYPE=WORK,VOICE:'+plain(x.phone))
    }
    if(has('address')||has('country'))lines.push('ADR;TYPE=WORK:;;'+(has('address')?esc(x.address):'')+';;;;'+(has('country')?esc(x.country):''));
    lines.push('END:VCARD');
    return lines.map(fold).join('\r\n')+'\r\n'
 }
 ACTS.hfCardFile=id=>D.guard(()=>{
    const x=D.get(id);
    if(!x||x.tag!=='醫療聯絡簿')return toast('請先儲存院所聯絡資料。');
    const keys=[['place','院所'],['department','科別'],['phone','電話'],['address','地址'],['country','國家或地區']].filter(([k])=>plain(x[k])&&(k!=='phone'||tel(x.phone)));
    form('下載院所聯絡名片',()=>h`
      ${quiet('名片是未加密的 .vcf 檔。名稱必填，其餘只會寫入下方勾選的欄位。聯絡人 App 可能會同步到其他裝置。','lock')}
      ${input('cardTitle','名片名稱',x.place||'','text',{req:true,maxlength:220,ph:'院所或醫師名稱'})}
      <div class="hfCardPick">${keys.map(([k,l])=>check('cardKeys',l+'　'+x[k],false,k))}</div>
      ${x.phone&&!tel(x.phone)?quiet('電話格式可能包含分機或多組號碼。避免誤撥，這次略過電話。'):''}
      ${quiet('不包含病歷、私人聯絡名稱、筆記或附件。請確認以上資訊適合存入通訊錄。') }`,
      (v,f,o)=>{
         if(Sheet.top()!==o||Vault.locked('visit')||x!==D.get(id)||document.hidden||DB.outdated())throw Error('聯絡資料有變更，請重新開啟。');
         const fields=BluuCare.ticks(f,'cardKeys').filter(k=>keys.some(e=>e[0]===k));
         const card=makeCard(v,fields,x);
         saveLocal('BLUU-contact.vcf',card,'text/vcard;charset=utf-8');Sheet.close()
      },{icon:'download',button:'下載名片',protected:true})
 });
 M.contactTools=x=>{
    if(x.tag!=='醫療聯絡簿')return '';
    const c=cOf(x),local=c==='CN'&&Object.hasOwn(window.BluuRegions.CN.counts,x.homeZone)?':'+x.homeZone:'';
    return K.row(c?btn('hfVerify:'+c+local,'官方查詢','s sm','globe'):'',
       btn('hfCardFile:'+x.id,'下載聯絡名片','s sm','download'))
 };
})();
