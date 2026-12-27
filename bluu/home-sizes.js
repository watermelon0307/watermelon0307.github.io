'use strict';
(()=>{
 const D=BluuGoods,H=BluuHome,U=BluuHomeUI,K=BluuKit,C=BluuCodes,T=BluuTravel;
 const {input,num,select,area,check,group,row,attr,quiet,tag,empty,link}=K;
 const {text,get,all,matches,path,location,kids,stamp,fmt,event,put,checkDate,values}=H;
 const {scope,entry,result,save,attempt,openers,editors,addons,history,trash,pics,line,details,detailTop,editFoot,selectItem,renderers,view}=U;
 const dims=()=>all('size').filter(H.solid);
 const order=x=>x.space?'空間':'物件';
 const lengthWord=['寬','深','高'];
 const keys=['a','b','c'];
 const sizeOptions=(list,u)=>list.map(x=>[x.id,text(x.n,order(x),H.sizeText(x,u||x.unit))]);
 const sizeField=(v,k,i)=>num(k,lengthWord[i],v?.[k],{min:1e-9,max:1e8,input:'hmScale'});
 const fieldWide=(v={})=>h`<div class="hmTriple">${keys.map((k,i)=>sizeField(v,k,i))}</div>`;
 const unitWord=(value,u)=>fmt(value)+' '+u;
 const unitSwitch=(x,u)=>H.unitsOpt.map(([key,name])=>line(name,H.sizeText({...x,extra:''},key)));
 function specForm(st,fields=null){
   const items=dims(),a=items.find(x=>x.id===st.a)||items.find(x=>!x.space)||items[0];
   const choices=items.filter(x=>x!==a);
   const b=st.b==='none'?null:choices.find(x=>x.id===st.b)||choices.find(x=>x.space)||choices[0];
   const safe=Number.isFinite(st.mm)&&st.mm>0?st.mm:0;
   const chart=H.compareSize(a,b,st.r??-1,safe);
   return{items,a,b,choices,mm:safe,spec:chart||{inner:[1,1,1],outer:null,pass:null},rows:[],page:0,pages:1}
 }
 const fitDesk=(st)=>{
   const {a,b,choices,spec,mm}=specForm(st);
   if(!a)return empty('hmRuler','需要三邊尺寸','先登記寬、深、高，才能放在比較台上。','hmNew:size','新增尺寸');
   const unit=st.unit||'cm',to=v=>unitWord(H.convert(v,'mm',unit),unit);
   return h`
     ${K.label('物件 · 實心',h`<select class="in" data-c="hmFit:a" name="object">${K.opts(sizeOptions(dims()),a.id)}</select>`)}
     ${K.label('可用淨空 · 外框',h`<select class="in" data-c="hmFit:b" name="outer">${K.opts([['none','只看物品'],...sizeOptions(choices)],b?.id||'none')}</select>`)}
     ${b?h`<div class="hmFit ${spec.pass?'hmYes':'hmNo'}" role="status">${ic(spec.pass?'check':'info')}<b>${H.sizeCaption(spec)}</b>
       <small>${mm?'每側已預留 '+mm+' mm':'目前未扣除邊距'}</small></div>
       <div class="hmOrient">${spec.choices.map(z=>h`<button data-a="hmOrient:${z.i}" aria-pressed="${z.i===spec.i}">${ic(z.pass?'check':'compare')}${z.order}</button>`)}</div>`:
       quiet('新增一筆空間或另一件物品的可用內徑，就能比較六種擺放方向。','hmBox')}
     <table class="hmDim"><thead><tr><th>方向</th><th>物件</th>${b?h`<th>淨空</th><th>剩餘</th>`:''}</tr></thead><tbody>
      ${spec.inner.map((v,i)=>h`<tr><th>${lengthWord[i]}</th><td>${to(v)}</td>${b?h`<td>${to(spec.outer[i])}</td><td class="${spec.margin[i]<0?'hmNegative':''}">${to(spec.margin[i])}</td>`:''}</tr>`)}
     </tbody></table>
     ${row(btn('hmMeasure','換單位與邊距','s sm','hmRuler'),btn('hmNew:size','新增尺寸','s sm','plus'))}
     ${quiet('以長方體估算靜態空間。把手、輪子、斜面、開口和搬入路線都要另外確認。','info')}`
 };
 renderers.fit={summary:specForm,body:fitDesk,available:()=>!!dims().length};
 const launch=(a='')=>{
    const st=scope('fit');
    if(a){st.a=a;st.r=-1;st.b=''}
    UI.go('storage','fit')
 };
 ACTS.hmFitOpen=a=>launch(U.safeId(a));
 ACTS.hmFit=(v,k)=>{
   if(!['a','b'].includes(k))return;
   const s=scope('fit');s[k]=v;if(s.a===s.b)s.b='';
   s.r=-1;U.refresh()
 };
 ACTS.hmOrient=i=>{scope('fit').r=+i;U.refresh()};
 ACTS.hmMeasure=()=>{
    const s=scope('fit');
    K.form('比較設定',()=>h`${select('unit','顯示單位',H.unitsOpt,s.unit||'cm')}
       ${num('mm','每側預留空間（mm）',s.mm||0,{req:true,max:10000,step:.01})}
       ${quiet('寬、深、高各扣除兩側的預留距離，不改動原始尺寸。')}`,v=>{
        s.unit=v.unit;s.mm=K.amount(v.mm,10000);s.r=-1;
        Sheet.close();U.refresh()
    },{button:'套用'})
 };
 const categoryIcon={'家具':'case',窗簾:'towel',門窗:'mirror',床墊:'pillow',衣物:'shirt',鞋子:'sneaker',相框:'camera',行李箱:'luggage',收納盒:'case',電子設備:'tablet',家電:'dryer',空間:'carton'};
 editors.size=(x,from,id)=>{
   const linked=from==='item'?get('item',id):null;
   const init=x||{item:linked?.id||'',n:linked?.n||'',design:linked?.design};
   const cat=x?.cat||H.cats.find(n=>init.n.includes(n))||'自訂';
   K.form(x?'編輯尺寸':'記下尺寸',()=>h`
     ${input('n','名稱',init.n,'text',{req:true,ph:'例如　登機箱、書桌第二格'})}
     ${group(select('cat','類別',H.cats,cat),select('unit','記錄單位',H.unitsOpt,init.unit||'cm','hmSwapUnit'))}
     ${fieldWide(init)}
     <p class="hmCaption" id="hmEquation" aria-live="polite"></p>
     ${check('space','這是可用空間或淨內徑',x?.space)}
     ${area('extra','自訂尺寸或規格',init.extra,'例如　窗簾桿長、相框開口、鞋碼、型號',500,2)}
     ${selectItem(init)}
     ${area('note','量測備註',init.note,'量測位置、是否含輪子或配件',540,2)}
     ${K.filePick(x?.ph,'ph','尺寸參考照')}`,async(v,f,o)=>{
       const fields=keys.map(k=>v[k]!==''?K.amount(v[k],1e8,1e-9):null);
       const extra=values(v.extra,500);
       if(fields.some(n=>n!=null&&H.mm(n,v.unit)<=0))throw Error('尺寸太小，請以至少 0.000001 公釐登記。');
       if(!extra&&fields.every(y=>y==null))throw Error('請填寫至少一個尺寸或自訂規格。');
       const linkedTo=get('item',v.item);
       const data={...x,n:K.ensure(v.n),cat:v.cat,unit:v.unit,a:fields[0],b:fields[1],c:fields[2],extra,space:!!v.space,
       item:linkedTo?.id||'',design:linkedTo?.design||categoryIcon[v.cat]||D.guess(v.n),note:v.note,ph:await K.upload(f,o,x?.ph)};
       const out=save('size',event(data,x?'修改尺寸':'建立尺寸',x?H.sizeText(x)+' → '+H.sizeText(data):H.sizeText(data)),x,o);
       if(UI.sub==='fit'){if(out.space)scope().b=out.id;else scope().a=out.id;scope().r=-1}
       result('尺寸已記下','close',{k:'size',id:out.id,new:!x})
   },{button:'儲存尺寸',icon:'hmRuler',protected:true,after:f=>{f.dataset.units=f.elements.unit.value;ACTS.hmScale()}})
 };
 ACTS.hmScale=()=>{
   const f=$('#modal form'),o=$('#hmEquation');if(!f||!o)return;
   const v=Object.fromEntries(new FormData(f));o.textContent=H.solid(v)?'換算為 '+H.sizeText({...v,extra:''},v.unit==='cm'?'in':'cm'):'填滿三邊就能進入 3D 比較。未量的欄位請留空。'
 };
 ACTS.hmSwapUnit=(u,el)=>{
    const f=el.form,old=f.dataset.units;
    if(!old||old===u)return;
    for(const k of keys)if(f.elements[k].value){
      f.elements[k].value=H.convert(f.elements[k].value,old,u)
    }
    f.dataset.units=u;ACTS.hmScale()
 };
 openers.size=y=>Sheet.open({title:'尺寸資料',protected:true,body:()=>{
    const x=get('size',y.id);if(!x)return '';
    const linked=get('item',x.item);
    return h`${detailTop('size',x,text(order(x),x.cat))}${line('原始尺寸',H.sizeText(x))}
    ${keys.some(k=>x[k])?h`${head2('單位換算')}<dl>${unitSwitch(x)}</dl>`:''}
    ${x.note?line('備註',x.note):''}${pics('size',x)}${linked?entry('item',linked):''}
    ${H.solid(x)?btn('hmFitOpen:'+x.id,'在 3D 比較台查看','wide','compare'):quiet('補齊三邊尺寸就能使用比較台。')}
    ${history(x)}${trash('size',x)}`
 },foot:()=>editFoot('size',y)});
 renderers.size={
   body(st){
      const allItems=all('size'),kinds=K.uniq(allItems.map(y=>y.cat));
      const a=allItems.filter(x=>(!st.filter||x.cat===st.filter)&&matches(st.q,x.n,x.cat,x.extra,x.note,H.sizeText(x)));
      return h`${row(btn('hmFitOpen','3D 比較台','sm','compare'),btn('hmUnit','單位換算','s sm','hmRuler'))}
      ${kinds.length?U.tabs([['','全部'],...kinds.map(n=>[n,n])],st.filter,'hmFilter'):''}
      ${head2('尺寸紀錄 · '+a.length)}
      ${a.length?h`<div class="hmStack">${a.map(x=>entry('size',x,{pill:x.space?'淨空':x.cat}))}</div>`:allItems.length?U.filterEmpty():empty('hmRuler','先量好，之後隨時查','衣物、鞋碼可以只填規格。買家具時，也能比較物件與空間的尺寸。','hmNew:size','記下尺寸')}`
   }
 };
 ACTS.hmUnit=()=>{
    K.form('快速換算',()=>h`${group(num('v','長度',1,{req:true,max:1e7,min:0,input:'hmCalc'}),select('u','單位',H.unitsOpt,'cm','hmCalc'))}
      <dl id="hmUnits"></dl>`,()=>Sheet.close(),{button:'完成',after:()=>ACTS.hmCalc()})
 };
 ACTS.hmCalc=()=>{
    const f=$('#modal form');if(!f)return;
    const v=Object.fromEntries(new FormData(f));
    $('#hmUnits').innerHTML=val(v.v!==''&&Number.isFinite(+v.v)?H.unitsOpt.map(([k,n])=>line(n,fmt(H.convert(+v.v,v.u,k)))):'')
 };
 Object.assign(U,{specForm,fieldWide})
})();
