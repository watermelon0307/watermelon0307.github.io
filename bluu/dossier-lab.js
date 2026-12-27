'use strict';
(()=>{
 const D=BluuDossier,C=BluuCare,K=BluuKit,T=BluuTravel,H=BluuHome,U=BluuHomeUI,M=BluuHealthIndex;
 const {input,area,check,tag,attr,group,row,select,num,empty,quiet,form,link}=K;
 const {details,line,attempt,coins,money}=U;
 const {text,fmt,values,checkDate}=H;
 const {state,sections,days,view,route,action,read,byTags,visit,get,guard,done,add,open,record,item,when,banner,tab,emptyPanel,counts}=D;

 // Never map unlike units, tests that repeat on a single report or implied conversions.
 const {tests,testText,act}=D;
 const rows=()=>record().filter(r=>D.labKinds.includes(r.tag)&&tests(r).length);
 const norm=s=>String(s||'').trim().replace(/\s+/g,' ');
 const labKey=x=>JSON.stringify([norm(x.n),norm(x.unit)]);
 const ties=(a,b)=>{
   const A=new Map(counts(tests(a),labKey)),B=new Map(counts(tests(b),labKey));
   const matches=[],one=[],two=[];
   for(const [k,v] of A){
     if(v.length===1&&B.get(k)?.length===1){
       matches.push([v[0],B.get(k)[0]]);B.delete(k)
     }else one.push(...v)
   }
   for(const v of B.values())two.push(...v);
   return {matches,one,two}
 };
 const cell=x=>h`<div><strong>${x.value} <small>${x.unit}</small></strong>${x.ref?h`<span>原單範圍 ${x.ref}</span>`:''}</div>`;
 const card=x=>h`<article class="hfLabSingle"><b>${x.n}</b>${cell(x)}</article>`;
 const labDisplay=x=>h`<div class="hfTests">${tests(x).map(card)}</div>`;
 const allRecords=()=>record().filter(x=>D.labKinds.includes(x.tag));
 const label=x=>text(x.d,x.value,x.place);
 const compare=(a,b)=>{
    if(!a)return '';
    if(!b)return h`${jump(open(a),'paper',a.value,text(when(a),a.place))}${labDisplay(a)}`;
    const {matches,one,two}=ties(a,b);
    return h`<div class="hfCompare">${[a,b].map(r=>h`<button data-a="${open(r)}"><time>${r.d}</time><b>${r.value}</b><small>${text(r.t,r.place)}</small></button>`)}</div>
       ${matches.length?matches.map(([x,y])=>h`<div class="hfPair"><b>${x.n}</b><div>${cell(x)}${cell(y)}</div></div>`):quiet('兩份報告沒有可直接並排的同名、同單位項目。')}
       ${[one,two].map((items,i)=>!items.length?'':details('分開查看 · '+[a,b][i].d+'（'+items.length+' 項）',h`<div class="hfTests">${items.map(card)}</div>`))}
       ${quiet('只並排同名、同單位且各只出現一次的項目。原單的檢驗方法、樣本及參考範圍可能不同，請與醫師核對。')}`
 };
 view.lab=()=>{
   const list=rows(),all=allRecords();
   const a=list.find(x=>x.id===state.a)||list[0];
   const b=list.find(x=>x.id!==a?.id&&x.id===state.b)||list.find(x=>x!==a);
   state.a=a?.id||'';state.b=b?.id||'';
   const options=list.map(x=>[x.id,label(x)]);
   return h`<div class="hfCols"><div>${a?h`
       ${head2('並排查看','hfLabOut','選擇匯出')}
       ${select('firstReport','第一份',options,a.id,'hfSide:a')}
       ${b?select('secondReport','第二份',options,b.id,'hfSide:b'):quiet('再登記一份有檢驗項目的報告，就可以並排查看。','compare')}
       ${compare(a,b)}`:banner('hf_tubes','LAB JOURNAL','檢驗報告並排看','保留原單上的數值、文字、單位與參考範圍。可以貼上表格，或逐行輸入。','hfNew:報告','登記報告')}
       ${row(add('報告','新增報告'),btn('hfImport','讀取檔案','s sm','scan'))}
     </div><div>${head2('報告與檢查','hfSearch','搜尋')}
       ${all.length?D.list(all):quiet('可在「檢查」「健檢」和「報告」新增多項檢驗。只有附原始檔時，請進入編輯，逐項登記要比較的結果。')}
       ${jump('go:health:vital','pulse','生理數據日誌','查看自行輸入或由裝置匯入的數據')}
       ${jump(route('prep'),'list','準備看診問題')}</div></div>`
 };
 ACTS.hfSide=(id,key)=>{
    if(!['a','b'].includes(key)||!rows().some(x=>x.id===id))return;
    const other=key==='a'?'b':'a';if(state[other]===id)state[other]=state[key];state[key]=id;
    UI.render()
 };
 ACTS.hfCompare=id=>guard(()=>{if(!get(id))return;state.a=id;state.b='';action('lab')});
 const testTable=s=>{
   const data=[],skip=[];
   for(const raw of String(s).replace(/\r/g,'').split('\n')){
      if(!raw.trim())continue;
      let cols;
      if(/[\t|｜]/.test(raw))cols=raw.trimStart().split(/[\t|｜]/).map(x=>x.trim());
      else if(/^[^",，]+[,，][<>=≤≥+-]?\s*\d+(?:\.\d+)?\s*[,，]/.test(raw))cols=raw.split(/[,，]/).map(x=>x.trim());
      else{
        const m=raw.trim().match(/^(.{1,120}?)\s+((?:<=|>=|[<>≤≥±+-])?\s*[+-]?\d+(?:\.\d+)?(?:[eE]-?\d+)?)\s+([^\s\d][^\s]*)(?:\s+(.+))?$/);
        if(m)cols=m.slice(1).map(x=>x?.trim()||'')
      }
      if(!cols||cols.length<2||cols.length>4||!cols[0]||!cols[1]||cols[0].length>120||cols[1].length>96||cols[2]?.length>60||cols[3]?.length>120||/^(姓名|身分證|地址|出生|性別|電話|日期|檢驗日期|醫院|體檢日期|醫師|年齡|病歷號|檢驗項目|項目|名稱|Test|Item|Name)$/i.test(cols[0])||data.length>=150){
         skip.push(raw);continue
      }
      data.push({n:cols[0],value:cols[1],unit:cols[2]||'',ref:cols[3]||''})
   }
   return {data,skip}
 };
 const chooseTests=({data,skip})=>h`
    ${data.length?h`<h3>檢驗項目草稿</h3><p class="note">逐一核對後勾選，沒有勾選的列不會帶入。</p>
        <div class="hfChecks">${data.map((t,i)=>check('pick',testText(t),false,String(i)))}</div>`:''}
    ${skip.length?details(skip.length+' 行未列為檢驗項目',h`<pre class="hfProof">${skip.join('\n')}</pre>`):''}`;
 const chosen=(f,data)=>C.ticks(f,'pick').map(i=>data[+i]).filter(Boolean);
 ACTS.hfPasteTests=()=>guard(()=>{
   const dest=$('#modal .hfLabRows');if(!dest)return;
   form('貼上檢驗表',()=>h`
       ${quiet('一行一項，依序為名稱、結果、單位、參考範圍。請用表格的定位字元或直線 | 分欄。')}
       ${area('rows','原單內容','','名稱 | 結果 | 單位 | 參考範圍',24000,9,true)}`,v=>{
       const table=testTable(v.rows);
       if(!table.data.length)throw Error('沒有能分欄的內容。請以直線 | 分隔，或逐項填入。');
       form('逐項核對',()=>chooseTests(table),(v,f)=>{
           const picked=chosen(f,table.data);if(!picked.length)throw Error('請勾選已核對的項目。');
           const emptyRows=[...dest.children].filter(n=>![...n.querySelectorAll('input')].some(d=>d.value));
           if(dest.children.length-emptyRows.length+picked.length>150)throw Error('每張報告最多 150 項。');
           Sheet.close();Sheet.close();if(!dest.isConnected)return;
           for(const n of emptyRows)n.remove();
           dest.insertAdjacentHTML('beforeend',val(h`${picked.map(D.labRow)}`));dest.lastElementChild.scrollIntoView({block:'nearest'})
       },{protected:true,button:'加入這份草稿'})
   },{protected:true,button:'檢查分欄'})
 });
 Object.assign(D,{allRecords,ties,labDisplay,testTable,chooseTests,chosen})
})();
