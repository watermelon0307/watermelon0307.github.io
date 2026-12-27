'use strict';
(()=>{
 const D=window.BluuDaily,C=BluuCare,K=BluuKit,T=BluuTravel,H=BluuHome,U=BluuHomeUI;
 const {input,group,select,area,num,row,tag,check,form,empty,quiet,attr}=K;
 const {text,values,checkDate,fmt}=H;
 const {tabs,entry,details,attempt,line}=U;
 const {data,items,sections,pg,plans,find,due,record,available,products,edited,clock,art,route,state,done,header,card,history,open,tools,when}=D;
 // FDI two-digit notation. The diagram faces the viewer like an odontogram.
 // Upper and lower teeth are separate, and primary teeth have different
 // quadrants. Selection never implies any condition or presence of a tooth.
 const toothName=['','正中門牙','側門牙','犬齒','第一小臼齒','第二小臼齒','第一大臼齒','第二大臼齒','第三大臼齒'];
 const young=['','乳正中門牙','乳側門牙','乳犬齒','第一乳臼齒','第二乳臼齒'];
 const labels={adult:'恆牙',milk:'乳牙',upper:'上排',lower:'下排'};
 function lookup(raw){
    const id=String(raw);if(!/^[1-8][1-8]$/.test(id))return;
    const q=Number(id[0]),i=Number(id[1]),y=q>=5;
    if(y&&i>5)return;
    const arch=[1,2,5,6].includes(q)?'upper':'lower',patientRight=[1,4,5,8].includes(q);
    return {id,i,arch,y,mode:y?'milk':'adult',right:patientRight,n:(patientRight?'右':'左')+(arch==='upper'?'上':'下')+(y?young:toothName)[i]}
 }
 function archIds(mode,arch){
    const base=(mode==='milk'?4:0)+(arch==='upper'?1:4);
    const other=base+(arch==='upper'?1:-1);
    const a=Array.from({length:mode==='milk'?5:8},(_,i)=>i+1);
    return [...a.map(i=>base+''+i).reverse(),...a.map(i=>other+''+i)]
 }
 const hit=id=>record('oral').filter(x=>Array.isArray(x.teeth)&&x.teeth.includes(id));
 const positions=[
   [.105,.665,5,.198,.137],[.309,.623,18,.181,.127],[.494,.53,36,.193,.179],[.63,.367,58,.199,.192],
   [.721,.161,78,.207,.185],[.755,-.079,87,.232,.237],[.766,-.346,90,.238,.245],[.747,-.612,98,.218,.218]
 ];
 const primary=[
   [.134,.52,7,.236,.174],[.383,.45,26,.214,.171],[.575,.27,56,.241,.231],[.684,.013,79,.247,.232],[.696,-.303,91,.292,.288]
 ];
 function dental(g,section){
   const upper=state.arch==='upper',m=upper?1:-1,child=state.mode==='milk';
   this.scale=.982*state.zoom;this.pitch=state.pitch??-.13;this.yaw=state.yaw??.0;
   const pos=child?primary:positions,sel=state.selected;
   const ids=archIds(state.mode,state.arch);
   const points=ids.map(key=>{
      const t=lookup(key),i=t.i-1;
      const [x,y,r,w,d]=pos[i],s=t.right?-1:1;
      return {key,x:x*s,y:y*m,s,a:-s*m*r,w,d,molar:child?i>2:i>4,front:i<2,cusp:i===2}
   });
   const gum=child?.201:.174;
   const path=z=>points.map(p=>[p.x,p.y,z]);
   g.tube(path(-.094),gum,'#f1999d',{seg:24,sm:6,gloss:.08});
   g.tube(path(-.194),gum*.94,'#d47986',{seg:18,sm:6,gloss:.08});
   for(const p of [points[0],points.at(-1)]){
      g.ball([p.x,p.y,-.194],[gum*.94,gum*.88,gum*.93],'#d47986');
      g.ball([p.x,p.y,-.094],[gum,gum,gum],'#f1999d')
   }
   for(const {key,x,y,a,w,d,front,molar,cusp}of points)section(key,()=>g.group([x,y,.11],[0,0,a],()=>{
       const on=sel===key;
       const bright=on?'#a4e6ff':'#fffbf1',body=on?'#6daedb':'#f3e2c8',hi=on?'#409bc9':'#ece1cd';
       g.box([0,0,-.016],[.88*w,.87*d,.152],.047,body,{seg:5,gloss:.12});
       g.box([0,0,.029],[w,d,.144],.058,bright,{seg:6,gloss:.22});
       if(front){
          g.ball([0,.075*d,.092],[w*.457,d*.351,.04],bright,{seg:16})
       }else if(cusp){
          g.ball([0,0,.092],[w*.461,.446*d,.081],bright,{seg:18})
       }else{
          for(const i of molar?[-1,1]:[0])for(const j of [-1,1]){
             g.ball([w*.221*i,d*.212*j,.088],[w*(molar?.241:.438),d*.254,.052+(i>0?.008:0)],bright,{seg:15})
          }
          g.tube([[-w*.28,0,.108],[0,.011,.104],[w*.30,-.006,.109]],.007,hi,{seg:7,sm:3});
          if(molar)g.tube([[0,d*.31,.112],[0,.021,.114],[-.01,-d*.29,.107]],.006,hi,{seg:7,sm:3})
       }
   }));
 }
 HealthScene.teeth=dental;
 function pickFields(ids){
   const a=ids.some(id=>lookup(id)?.y);
   const fields=(t)=>h`<div class="dcNumberSet"><span>${labels[t]}　·　本人右側 → 左側</span>${['upper','lower'].map(arch=>h`<div class="dcDigits" style="--teeth:${t==='adult'?8:5}">
     ${archIds(t,arch).map(id=>h`<label><input type="checkbox" value="${id}" name="dcTooth" aria-label="${id+' '+lookup(id).n}"${attr('checked',ids.includes(id))}><span>${id}</span></label>`)}
   </div>`)}</div>`;
   return h`${fields('adult')}${details('乳牙編號',fields('milk'),a)}`
 }
 ACTS.dcTooth=id=>{
    if(!available('oral')||UI.tab!=='routine'||UI.sub!=='oral')return;
    const tooth=lookup(id);if(!tooth)return;
    state.selected=state.selected===id?'':id;state.arch=tooth.arch;state.mode=tooth.mode;
    const active=HealthScene.canvas?.isConnected&&HealthScene.type==='teeth';
    if(active){state.pitch=HealthScene.pitch;state.yaw=HealthScene.yaw}
    UI.render()
 };
 ACTS.dcMouth=k=>{
    if(k==='orient'){state.pitch=state.yaw=0;state.zoom=1}
    if(['adult','milk','upper','lower'].includes(k)){
       if(k==='milk'||k==='adult')state.mode=k;else state.arch=k;
       state.selected='';state.yaw=0;state.pitch=-.13;state.zoom=1
    }
    UI.render()
 };
 const toggle=(list,v)=>h`<div class="dcSegment">${list.map(k=>h`<button type="button" data-a="dcMouth:${k}" aria-pressed="${v===k}">${labels[k]}</button>`)}</div>`;
 const panel=()=>{
   const ids=archIds(state.mode,state.arch);
   const s=lookup(state.selected);
   const logs=s?hit(s.id):[];
   return h`<section class="dcDental">
     <div class="dcSelectMouth">${toggle(['adult','milk'],state.mode)}${toggle(['upper','lower'],state.arch)}</div>
     <div class="dcMap"><span>右</span><canvas width="754" height="630" data-model="teeth" role="img" aria-label="牙齒位置示意，可拖曳旋轉或使用下方牙位選擇"></canvas><span>左</span>${icoBtn('dcMouth:orient','undo','恢復正面')}</div>
     <div class="dcNumbers" style="--teeth:${state.mode==='adult'?8:5}">${ids.map(id=>h`<button type="button" data-a="dcTooth:${id}" aria-label="${id+' '+lookup(id).n}" aria-pressed="${state.selected===id}">${id}</button>`)}</div>
     <div class="dcToothNote">
        <div><strong>${s?s.id+' · '+s.n:'點一下牙齒或編號'}</strong>
        <small>${s?'有 '+logs.length+' 筆相關紀錄':'左右以自己為準。拖曳可改變角度。'}</small></div>
        ${s?btn('dcRecord:sore','記錄感受','sm','plus'):btn('dcRecord:clinic','新增病歷','s sm','paper')}
     </div>
     ${logs.length?history(logs,'這個牙位的紀錄',3):''}
    </section>
    <p class="dcTip">使用 FDI 編號標示位置，顯示完整的示意牙列。實際位置與牙齒狀況請向牙醫確認。</p>`
 };
 D.dental={panel,lookup,pickFields,archIds};
})();
