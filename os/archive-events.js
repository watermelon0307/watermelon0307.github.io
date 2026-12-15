// 本機事件日曆。日期採本機日曆日，不把 YYYY-MM-DD 當成 UTC 時間。
(() => {
  const key='warmth.archive.events.v1';
  const kinds=['生日','自訂紀念日','虛構角色生日','城市節日','作品周年','自訂活動'];
  const newId=()=>crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
  const pad=n=>String(n).padStart(2,'0');
  const today=()=>{
    const d=new Date();
    return d.getFullYear()+'-'+pad(d.getMonth()+1)+'-'+pad(d.getDate());
  };
  function read(){
    const data=JSON.parse(localStorage.getItem(key)||'{"events":[],"remind":false}');
    if(!Array.isArray(data.events)) throw Error();
    return data;
  }
  function matches(item,day){
    return item.date===day || (item.yearly && item.date<day && item.date.slice(4)===day.slice(4));
  }
  function reminder(){
    const out=document.querySelector('#event-notice');
    out.textContent='';
    if(!document.querySelector('#archive').open) return;
    try{
      const data=read();
      const due=data.events.filter(x=>matches(x,today()));
      if(data.remind && due.length) out.textContent='今天 · '+due.map(x=>x.title).join('、');
    }catch{out.textContent='無法讀取事件日曆';}
  }
  const dialog=document.querySelector('#events');
  const find=s=>dialog.querySelector(s), form=find('form'), error=find('output');
  const greeting=window.eventCard(form),reply=window.eventReply(form);
  const gifts=window.EventGifts, collect=find('#gift-collect');
  for(const g of gifts.all) form.elements.gift.add(new Option(g.name+' · '+g.category,g.id));
  function previewGift(){
    const id=form.elements.gift.value;
    find('#gift-preview').innerHTML=gifts.display(id);
    collect.hidden=!id;
    collect.disabled=window.WarmthFavorites.list().some(x=>x.kind==='gift' && x.resourceId===id);
    collect.textContent=collect.disabled?'已在珍藏資料館':'加入珍藏';
  }
  form.elements.gift.onchange=previewGift;
  collect.onclick=()=>{
    const gift=gifts.get(form.elements.gift.value);
    if(!gift) return;
    const f=window.WarmthFavorites;
    const added=f.add({kind:'gift',resourceId:gift.id,charName:gift.category,text:gift.name+' · '+gift.source+' · '+gift.method});
    if(added) dialog.dataset.collected='1';
    error.textContent=f.lastError||'';
    previewGift();
  };
  let day,editing;
  for(const name of kinds) form.elements.kind.add(new Option(name,name));
  function write(change){
    try{
      const data=read();
      change(data);
      localStorage.setItem(key,JSON.stringify(data));
      reminder();
      return true;
    }catch{error.textContent='無法儲存，請檢查資料是否變更或空間不足。';return false;}
  }
  function edit(item){
    editing=item;
    form.reset();
    form.elements.title.value=item?.title||'';
    form.elements.kind.value=item?.kind||'自訂活動';
    form.elements.date.value=item?.date||day;
    form.elements.yearly.checked=!!item?.yearly;
    form.elements.gift.value=item?.gift||'';
    previewGift();
    greeting.load(item,day);
    reply.reset(item);
    find('[data-delete]').hidden=!item;
    form.hidden=false;
    form.elements.title.focus();
  }
  function render(){
    error.textContent='';
    reply.clear();
    form.hidden=true;
    let data;
    try{data=read();}catch{error.textContent='無法讀取日曆資料';return;}
    find('#event-remind').checked=!!data.remind;
    const month=day.slice(0,7);
    const [y,m]=month.split('-').map(Number);
    find('#event-month').value=month;
    const grid=find('#event-grid'),list=find('#event-list');
    grid.replaceChildren();
    list.replaceChildren();
    const monthDays=new Date(y,m,0).getDate();
    for(let n=1;n<=monthDays;n++){
      const date=month+'-'+pad(n), button=document.createElement('button');
      const count=data.events.filter(x=>matches(x,date)).length;
      button.type='button';
      button.textContent=n;
      button.dataset.day=date;
      button.setAttribute('aria-label',date+'，'+count+' 件活動');
      button.setAttribute('aria-pressed',String(day===date));
      if(date===today()) button.setAttribute('aria-current','date');
      if(count) button.className='has-event';
      if(n===1) button.style.gridColumnStart=String(new Date(y,m-1,1).getDay()+1);
      button.onclick=()=>{day=date;render();find('[aria-pressed=true]').focus();};
      grid.append(button);
    }
    find('#event-day').textContent=day;
    for(const item of data.events.filter(x=>matches(x,day))){
      const b=document.createElement('button');
      b.type='button';
      b.textContent=item.kind+' · '+item.title+(item.yearly?'　每年':'')+(item.card?'　✉ 賀卡':'')+(gifts.get(item.gift)?'　'+gifts.get(item.gift).name:'');
      b.onclick=()=>edit(item);
      list.append(b);
    }
    if(!list.childElementCount) list.textContent='這天還沒有活動';
  }
  find('#event-remind').onchange=e=>{
    if(!write(data=>{data.remind=e.target.checked;})) e.target.checked=!e.target.checked;
  };
  find('#event-month').onchange=e=>{
    if(!e.target.value || !e.target.validity.valid){e.target.value=day.slice(0,7);return;}
    day=e.target.value+'-01';render();
  };
  find('[data-today]').onclick=()=>{day=today();render();};
  find('[data-add]').onclick=()=>edit(null);
  find('[data-cancel]').onclick=()=>{reply.clear();form.hidden=true;};
  function change(item){
    const ok=write(data=>{
      if(!editing){data.events.push(item);return;}
      const i=data.events.findIndex(x=>x.id===editing.id);
      if(i<0 || JSON.stringify(data.events[i])!==JSON.stringify(editing)) throw Error();
      if(item) data.events[i]=item;
      else data.events.splice(i,1);
    });
    if(ok){if(item) day=item.date;render();}
  }
  form.onsubmit=e=>{
    e.preventDefault();
    const fields=form.elements,title=fields.title.value.trim();
    if(!title){error.textContent='請填寫活動名稱';return;}
    const card=greeting.value();
    if(card && !greeting.draw()){error.textContent='請減少賀卡換行';return;}
    if(editing?.card && !card && !confirm('移除此活動的賀卡？')) return;
    change({...editing,card,reply:reply.value(),gift:fields.gift.value,id:editing?.id||newId(),title,kind:fields.kind.value,date:fields.date.value,yearly:fields.yearly.checked});
  };
  find('[data-delete]').onclick=()=>{
    if(editing && confirm('刪除「'+editing.title+'」及其重複活動和賀卡？無法復原。')) change(null);
  };
  find('[data-close]').onclick=()=>dialog.close();
  dialog.onclose=()=>{reply.clear();greeting.clear();editing=null;form.reset();find('#event-list').replaceChildren();find('#event-grid').replaceChildren();};
  document.querySelector('#event-open').onclick=()=>{day=today();render();dialog.showModal();};
  window.addEventListener('storage',e=>{if(e.key===key){reminder();if(dialog.open && form.hidden)render();}});
  document.addEventListener('visibilitychange',reminder);
  window.archiveReminder=reminder;
})();
