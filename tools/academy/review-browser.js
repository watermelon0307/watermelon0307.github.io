// This script only runs inside a generated, offline editorial copy.
(function(){
  'use strict';
  const el=id=>document.getElementById(id);
  const {entries,lang,title,stats:s,digest,notice}=JSON.parse(el('bank').textContent);
  const byId=new Map(entries.map(e=>[e.id,e]));
  const kinds=[...new Set(entries.map(x=>x.type))];
  const buttons=Array.from(el('status').querySelectorAll('button'));
  const values=new Set(buttons.map(x=>x.dataset.value));
  const key='warmth.academy.review.1.'+digest;
  const records=new Map();
  const search=v=>String(v).normalize('NFKC').toLowerCase();
  const contents=new Map(entries.map(x=>[x.id,search([x.chapter,x.name,x.id,...x.lines,...(x.problem?.options||[]),x.problem?.why].join('\n'))]));
  let current,index=0,list=entries,previous=null,dirty=false;
  const msg=value=>{el('message').textContent=value;};
  const value=x=>records.get(x.id)?.value||'new';
  const note=x=>records.get(x.id)?.note||'';
  const put=(x,v,t)=>{
    if(v==='new'&&!t)records.delete(x.id);
    else records.set(x.id,{value:v,note:t});
  };
  function pack(){
    return JSON.stringify({format:'warmth-review-1',lang,digest,last:current?.id||null,
      items:Array.from(records,([id,v])=>({id,value:v.value,note:v.note}))});
  }
  function unpack(text){
    const error=()=>{throw Error('紀錄不完整，未匯入。');};
    const data=JSON.parse(text);
    if(data?.format!=='warmth-review-1'||data.digest!==digest||data.lang!==lang)throw Error('這份紀錄屬於其他語言或版本，未匯入。');
    if(!Array.isArray(data.items)||data.items.length>entries.length||data.last!==null&&!byId.has(data.last))error();
    const seen=new Set();
    for(const r of data.items){
      if(!r||!byId.has(r.id)||seen.has(r.id)||typeof r.note!=='string'||r.note.length>600||!values.has(r.value))error();
      seen.add(r.id);
    }
    return data;
  }
  function save(){
    const status=el('save');
    if(!el('remember').checked){
      status.textContent='紀錄只在本頁，離開前請匯出。';
      return;
    }
    try{
      if(previous!==localStorage.getItem(key)){
        status.textContent='另一個分頁更新了紀錄，已停止寫入。請匯出此頁後再重新開啟。';
        return;
      }
      const body=pack();
      localStorage.setItem(key,body);
      previous=body;
      dirty=false;
      status.textContent='本頁的校對紀錄已存在這個瀏覽器。';
    }catch{
      status.textContent='瀏覽器無法儲存，請匯出紀錄。';
    }
  }
  function tally(){
    const n={ok:0,new:entries.length,edit:0,ask:0};
    for(const r of records.values())if(r.value!=='new'){n[r.value]++;n.new--;}
    el('bar').max=entries.length;
    el('bar').value=entries.length-n.new;
    el('count').textContent='已看 '+n.ok+'　需修訂 '+n.edit+'　待查證 '+n.ask+'　未看 '+n.new;
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(!!current&&value(current)===b.dataset.value)));
  }
  function render(focus=false){
    current=list[index];
    el('answer').open=false;
    el('rating').hidden=el('answer').hidden=el('options').hidden=!current;
    el('options').replaceChildren();
    el('lines').replaceChildren();
    el('name').textContent=current?.name||'沒有符合的項目';
    el('meta').textContent=current?[current.type,current.chapter,current.id].join('　'):'請調整篩選條件';
    el('position').textContent=(current?index+1:0)+' / '+list.length+' 項';
    el('jump').max=String(list.length);
    el('jump').value=current?String(index+1):'';
    el('go').disabled=el('jump').disabled=!current;
    el('prev').disabled=!current||index<=0;
    el('next').disabled=!current||index>=list.length-1;
    el('why').textContent=el('note').value='';
    if(current){
      for(const line of current.lines){
        const p=document.createElement('p');
        p.textContent=line;el('lines').append(p);
      }
      const q=current.problem;
      el('options').hidden=el('answer').hidden=!q;
      if(q){
        for(const t of q.options){
          const li=document.createElement('li');
          li.textContent=t;
          el('options').append(li);
        }
        el('why').textContent='正解 '+String.fromCharCode(65+q.answer)+'　'+q.options[q.answer]+'\n'+q.why;
      }
      el('note').value=note(current);
    }
    tally();
    if(focus)el('name').focus({preventScroll:true});
    if(focus)el('meta').scrollIntoView({block:'start'});
  }
  function filtered(){
    const kind=el('kind').value,filter=el('filter').value,term=search(el('query').value.trim());
    return entries.filter(x=>(!kind||x.type===kind)&&(!filter||value(x)===filter)&&
      (!term||contents.get(x.id).includes(term)||search(note(x)).includes(term)));
  }
  function reset(){
    list=filtered();index=0;msg('');render();
  }
  function move(offset){
    if(!current)return;
    const wanted=list.slice();
    list=filtered();
    const i=list.indexOf(current);
    if(i!==-1)index=Math.min(list.length-1,Math.max(0,i+offset));
    else{
      const next=offset>0?wanted.slice(index+1):wanted.slice(0,index).reverse();
      index=Math.max(0,list.indexOf(next.find(x=>list.includes(x))));
    }
    msg('');render(true);save();
  }
  function restore(){
    try{
      previous=localStorage.getItem(key);
      if(!previous)return;
      const data=unpack(previous);
      for(const r of data.items)put(byId.get(r.id),r.value,r.note);
      el('remember').checked=true;
      index=Math.max(0,entries.indexOf(byId.get(data.last)));
    }catch{
      previous=null;
      msg('沒有讀取瀏覽器副本，仍可匯入與匯出檔案。');
    }
  }
  document.title=el('title').textContent=title;
  el('notice').textContent=notice;
  el('intro').textContent=s.vocab+' 張詞卡，'+s.q+' 題，包含 '+s.authored+' 題編寫題。全稿 '+entries.length+' 項，尚待專業審校。';
  el('credit').textContent='版本 '+digest.slice(0,12)+'　'+(lang==='yue'?
    '粵拼核對參考 CanCLID 粵語計算語言學基礎建設組《粵拼詞庫》字詞表（github.com/rime/rime-cantonese，CC BY 4.0，creativecommons.org/licenses/by/4.0/）。讀音依語境選擇，例句由餘溫自編。':
    '教材為餘溫自編練習稿，來源與已知差異見專案的學院說明。');
  for(const k of kinds)el('kind').add(new Option(k,k));
  el('query').oninput=el('kind').onchange=el('filter').onchange=reset;
  el('go').onclick=()=>{
    const n=Number(el('jump').value);
    if(!Number.isInteger(n)||n<1||n>list.length)return msg('請輸入 1 到 '+list.length+' 的整數。');
    index=n-1;msg('');render(true);save();
  };
  el('jump').onkeydown=e=>{if(e.key==='Enter')el('go').click();};
  el('prev').onclick=()=>move(-1);
  el('next').onclick=()=>move(1);
  el('todo').onclick=()=>{
    const i=entries.indexOf(current);
    const item=entries.slice(i+1).concat(entries.slice(0,i+1)).find(x=>value(x)==='new');
    if(!item)return msg('沒有未看的項目。仍可篩選待查證與需修訂的筆記。');
    el('filter').value=el('kind').value=el('query').value='';
    list=entries;index=list.indexOf(item);
    msg('');render(true);save();
  };
  el('note').oninput=()=>{
    if(!current)return;
    put(current,value(current),el('note').value);
    dirty=true;tally();save();
  };
  buttons.forEach(b=>b.onclick=()=>{
    if(!current)return;
    put(current,b.dataset.value,note(current));
    dirty=true;tally();save();msg('');
    if(el('filter').value&&el('filter').value!==value(current))move(1);
  });
  el('remember').onchange=()=>{
    if(!el('remember').checked){
      try{
        if(previous!==null&&previous===localStorage.getItem(key)){
          localStorage.removeItem(key);previous=null;
          dirty=records.size>0;
        }else if(previous!==null)msg('其他分頁有新紀錄，保留瀏覽器裡的版本。');
      }catch{msg('無法移除瀏覽器中的副本，請檢查瀏覽器的儲存設定。');}
    }
    save();
  };
  el('export').onclick=()=>{
    try{
      const a=document.createElement('a');
      const u=URL.createObjectURL(new Blob([pack()],{type:'application/json'}));
      a.href=u;a.download='warmth-'+lang+'-'+digest.slice(0,12)+'.json';
      document.body.append(a);a.click();a.remove();
      setTimeout(()=>URL.revokeObjectURL(u),60000);
      dirty=false;
      el('result').textContent='已要求下載 '+records.size+' 筆紀錄，離開前請確認檔案已存好。';
    }catch{el('result').textContent='這個瀏覽器無法下載紀錄。請保留分頁。';}
  };
  function merge(body){
    let added=0,conflict=0;
    try{
      if(body.length>6*1024*1024)throw Error('紀錄太大，未匯入。');
      const data=unpack(body);
      for(const r of data.items){
        const old=records.get(r.id);
        if(old){
          if(old.value!==r.value||old.note!==r.note)conflict++;
          continue;
        }
        put(byId.get(r.id),r.value,r.note);
        added++;
      }
      if(added)dirty=true;
      reset();save();
      el('result').textContent='新增 '+added+' 筆，保留本頁 '+conflict+' 筆不同的紀錄。';
    }catch(e){
      el('result').textContent=e instanceof SyntaxError?'無法解析紀錄，未匯入。':e.message;
    }
  }
  el('show').onclick=()=>{
    const field=el('text');
    if(field.value&&field.value!==pack()){
      el('result').textContent='欄位已有其他文字。請先複製或匯入，再清空欄位。';return;
    }
    field.value=pack();field.focus();field.select();
    el('result').textContent='已選取文字，請自行複製保存。';
  };
  el('paste').onclick=()=>merge(el('text').value);
  el('empty').onclick=()=>{el('text').value='';el('result').textContent='已清空文字欄位，校對紀錄仍保留。';};
  el('import').onclick=()=>el('file').click();
  el('file').onchange=async function(){
    const file=this.files?.[0];
    if(!file)return;
    el('import').disabled=true;
    try{
      if(file.size>6*1024*1024){el('result').textContent='選擇的檔案過大。';return;}
      merge(await file.text());
    }catch{
      el('result').textContent='瀏覽器無法讀取這個檔案，請改用文字匯入。';
      el('transfer').open=true;
    }finally{
      this.value='';
      el('import').disabled=false;
    }
  };
  window.addEventListener('beforeunload',e=>{
    if(dirty){e.preventDefault();e.returnValue='';}
  });
  restore();render();save();
})();
