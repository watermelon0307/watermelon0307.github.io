// Communication is restricted to one port handed to this iframe by this
// profile's Bluu. page. Neither request nor response is kept in storage.
const el=id=>document.getElementById(id);
const no=el('no'),yes=el('yes'),list=el('list'),msg=el('message'),title=el('title'),find=el('find');
const mounted = new URL('../../../bluu/index.html',import.meta.url);
let outlet=null,busy=false;
function current(){
 try{
  const a=window.YWIdn,b=parent.YWIdn;
  return !!(frameElement&&frameElement.isConnected&&parent!==window&&
    [mounted.pathname,new URL('./',mounted).pathname].includes(parent.location.pathname)&&
    parent.location.origin===location.origin&&a?.isCurrent?.()&&b?.isCurrent?.()&&
    a.scope===b.scope&&a.account===b.account&&parent.BluuChizu?.valid(frameElement));
 }catch{return false}
}
function exit(data){
 if(!outlet)return;
 outlet.postMessage(data);
 outlet.close();outlet=null;
}
function note(text){
 const info=document.createElement('small');
 String(text).split(' · ').forEach((part,index)=>{
   const span=document.createElement('span');span.textContent=part;
   if(index)info.append(' · ');
   info.append(span);
 });
 return info;
}
function fail(error){
 no.hidden=false;no.disabled=false;no.textContent='返回';busy=false;
 yes.hidden=list.hidden=find.hidden=true;list.replaceChildren();title.textContent='未完成連動';
 const why=String(error?.message||'');
 msg.textContent=/^(格式不符|這個工具|無法|還沒確認|身分或|這個瀏覽器|此環境|請先在芝芝)/.test(why)?why:'請檢查連線與空間，再到芝芝核對';
}
function picker(names){
 title.textContent='從「吃什麼」挑一道菜';
 msg.textContent=names.length?'只傳選中的菜名，再選日期和餐別':'請先到「吃什麼」新增菜名';
 find.hidden=names.length<7;
 list.hidden=!names.length;
 function draw(){
  const q=find.value.trim().toLowerCase();
  list.replaceChildren();const shown=names.filter(n=>n.toLowerCase().includes(q));
  if(!shown.length){list.append(note('查無這個菜名'));return}
  for(const name of shown){
    const li=document.createElement('li'),b=document.createElement('button');
    b.type='button';b.textContent=name;
    b.onclick=e=>{if(e.isTrusted&&current())exit({result:'dish',name})};
    li.append(b);list.append(li);
  }
 }
 find.oninput=draw;draw();
}
function choosePet(api,pets){
 title.textContent='Mofutopia · 選一隻寵物';
 msg.textContent=pets.length?'只帶回名字與種類，儲存前可修改':'尚無可帶回的寵物';
 find.hidden=pets.length<7;
 find.placeholder='搜尋名字或種類';find.setAttribute('aria-label',find.placeholder);
 list.hidden=!pets.length;
 function draw(){
  const q=find.value.trim().toLowerCase();
  list.replaceChildren();
  for(const pet of pets.filter(p=>(p.name+' '+p.species).toLowerCase().includes(q))){
    const li=document.createElement('li'),b=document.createElement('button');
    b.type='button';b.textContent=pet.name+' · '+pet.species;
    b.onclick=async e=>{
      if(!e.isTrusted||busy||!current())return;
      busy=no.disabled=b.disabled=true;
      try{
        const selected=await api.pets(pet);
        if(!current())throw Error('身分或來源已改變');
        exit({result:'pet',name:selected.name,species:selected.species});
      }catch(err){fail(err)}
    };
    li.append(b);list.append(li);
  }
  if(!list.children.length)list.append(note('找不到寵物'));
 }
 find.oninput=draw;draw();
}
async function receive(e){
 if(outlet||e.source!==parent||e.origin!==location.origin||e.data?.type!=='bluu-local-v1'||!e.ports[0]||!current())return;
 removeEventListener('message',receive);
 outlet=e.ports[0];outlet.postMessage({result:'ready'});
 no.hidden=false;no.onclick=()=>{if(!busy)exit({result:'cancel'})};msg.textContent='正在核對芝芝的本機資料…';
 try{
   const api=await import('./transfer.mjs');
   if(e.data.mode==='choose'){
     const names=await api.dishes();
     if(current())picker(names);
     return;
   }
   if(e.data.mode==='pet'){
     const pets=await api.pets();
     if(current())choosePet(api,pets);
     return;
   }
   if(e.data.mode!=='send')throw Error('格式不符，請更新頁面');
   const values=e.data.rows,rows=await api.prepare(values);
   if(!current())throw Error('身分或來源已改變。');
   const count=rows.filter(r=>!r.exists).length;
   const label={task:'待辦',event:'日程',expense:'起司錢包',dish:'吃什麼'}[rows[0].kind];
   title.textContent='芝芝 · '+label;
   list.hidden=false;
   msg.textContent=count?'只新增未加入的項目，不改原紀錄':'已經加入過了，若已刪除請查垃圾桶';
   for(const r of rows){
     const li=document.createElement('li'),name=document.createElement('b');
     if(r.exists)li.dataset.exists='';
     name.textContent=r.data.title;li.append(name,note(r.details));
     if(r.exists)li.append(note('已加入，保留原項目'));
     else if(r.warning)li.append(note(r.warning));
     list.append(li);
   }
   if(!count){no.textContent='完成';return}
   yes.hidden=false;yes.textContent='確認加入 '+count+' 筆';
   yes.onclick=async ev=>{
     if(!ev.isTrusted||busy||!current())return;
     busy=yes.disabled=no.disabled=true;yes.textContent='儲存中…';
     try{
       const total=await api.accept(values,rows,current);
       exit({result:'saved',total,skipped:rows.length-total});
     }catch(err){fail(err)}
   };
 }catch(err){fail(err)}
}
addEventListener('message',receive);
addEventListener('pagehide',()=>{outlet?.close();outlet=null;list.replaceChildren()});
