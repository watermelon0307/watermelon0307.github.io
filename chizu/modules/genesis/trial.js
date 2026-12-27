// 這個獨立頁面在無同源權限的沙盒內運作。只接收設計，不執行外部程式、公式或讀取原始資料。
(()=>{
  'use strict';
  const el=id=>document.getElementById(id);
  const make=(tag,text)=>{
    const x=document.createElement(tag);
    if(text!==undefined)x.textContent=text;
    return x;
  };
  const button=(text,fn,primary=false)=>{
    const b=make('button',text);
    b.type='button';b.onclick=fn;if(primary)b.className='primary';return b;
  };
  const panel=el('panel'),hint=el('hint'),nav=document.querySelector('nav');
  function tableModel(table){
    const rows=new Map();
    let i=0;
    const put=(data,id)=>{
      if(!data[0]?.trim()||id&&!rows.has(id))throw Error('請填寫'+table.main+'。');
      const key=id||++i;
      rows.set(key,data.slice());return key;
    };
    const search=term=>[...rows].filter(([,values])=>values.some(v=>String(v).toLowerCase().includes(term.toLowerCase())));
    return {put,search,remove:id=>rows.delete(id),get:id=>rows.get(id),size:()=>rows.size};
  }
  const verify=(p,models)=>{
    if(!p.tables.length||p.tables.length>6||models.size!==p.tables.length)throw Error('請檢查資料表數量與代號。');
    for(const t of p.tables){
      const m=models.get(t.id);
      if(!t.title||!t.main||new Set([t.main,...t.fields.map(f=>f[0])]).size!==t.fields.length+1)
        throw Error('請補齊欄位名稱，並移除同名欄位。');
      for(const [name,type,opts] of t.fields){
        if(!name||type==='relation'&&!models.has(opts?.to))throw Error('請修正「'+t.title+'」的欄位關聯。');
      }
      const key=m.put(['__added__']);
      if(m.search('__added__').length!==1)throw Error('查詢測試未通過。');
      m.put(['__updated__'],key);
      if(m.search('__added__').length||m.get(key)[0]!=='__updated__'||!m.remove(key)||m.size())
        throw Error('修改與刪除測試未通過。');
    }
    for(const [type,id,c] of p.home){
      const t=p.tables.find(t=>t.id===id);
      if(!t||[c.group,c.field,...(c.fields||[])].filter(Boolean).some(n=>!t.fields.some(f=>f[0]===n)))
        throw Error('首頁的欄位名稱和資料表不符。');
      if(type==='chart'&&!c.group)throw Error('圖表需要分組依據。');
    }
    return {tables:p.tables.length,cards:p.home.length};
  };
  function start(p){
    const models=new Map(p.tables.map(t=>[t.id,tableModel(t)]));
    const result=verify(p,models);
    document.documentElement.dataset.tone=p.tint;
    document.title=el('title').textContent=p.title;
    function draw(t){
      const m=models.get(t.id);
      const cards=p.home.filter(c=>c[1]===t.id);
      el('count').textContent=m.size()+' 筆';
      nav.replaceChildren(...p.tables.map(x=>{
        const b=button(x.title,()=>draw(x));b.setAttribute('aria-pressed',String(x===t));return b;
      }));
      hint.textContent='資料只在這個畫面，離開即清除。';
      function edit(key){
        const old=m.get(key)||[];
        panel.replaceChildren();
        const form=make('div');
        form.setAttribute('role','form');
        const fields=[[t.main,'text'],...t.fields];
        const inputs=fields.map(([name,type,options],i)=>{
          const multi=type==='multi';
          const choice=type==='relation'||Array.isArray(options)&&options.length&&['select','status','multi'].includes(type);
          const lab=make('label',name+(i?'':'　必填')),input=make(choice?'select':type==='longtext'?'textarea':'input');
          input.setAttribute('aria-label',name);input.autocomplete='off';
          if(choice){
            input.multiple=multi;
            if(!multi)input.add(new Option('未指定',''));
            const choices=type==='relation'?models.get(options.to).search('').map(([,x])=>x[0]):options;
            choices.forEach(x=>input.add(new Option(x.replace(/!$/,''),x.replace(/!$/,''))));
            if(type==='relation'&&!choices.length)lab.append(make('small','可以先在另一頁試填關聯項目。'));
          }else if(type!=='longtext'){
            input.type=({date:'date',email:'email',url:'url',check:'checkbox',phone:'tel',
              number:'number',currency:'number',rating:'number',percent:'number',progress:'number'})[type]||'text';
            if(input.type==='number')input.step='any';
            if(type==='image'||type==='file')input.placeholder='試用只記檔名';
            if(type==='formula'||type==='rollup'){input.disabled=true;input.placeholder='正式啟用後計算';}
          }
          if(input.type==='checkbox')input.checked=old[i]==='已完成';
          else if(multi&&choice)[...input.options].forEach(o=>o.selected=(old[i]||'').split('、').includes(o.value));
          else input.value=old[i]||'';
          if(!i)input.required=true;
          lab.append(input);form.append(lab);return input;
        });
        const actions=make('aside'),save=button(key?'儲存修改':'加入試用資料',null,true);
        actions.append(save,button('取消',()=>draw(t)));form.append(actions);
        form.onkeydown=event=>{
          if(!event.isComposing&&event.key==='Enter'&&event.target.tagName==='INPUT'){
            event.preventDefault();save.click();
          }
        };
        save.onclick=()=>{
          if(inputs.some(i=>!i.reportValidity()))return;
          try{
            const values=inputs.map(x=>x.multiple?[...x.selectedOptions].map(o=>o.value).join('、'):
              x.type==='checkbox'?x.checked?'已完成':'未完成':String(x.value).trim().slice(0,2000));
            m.put(values,key);draw(t);
          }catch(e){hint.textContent=e.message;}
        };
        panel.append(form);inputs[0].focus();
      }
      const search=make('input'),list=make('div'),chart=cards.find(c=>c[0]==='chart')?.[2];
      search.type='search';search.placeholder='搜尋試用資料';search.setAttribute('aria-label',search.placeholder);
      list.id='panel-list';
      const refresh=()=>{
        list.replaceChildren();
        const found=m.search(search.value.trim());
        if(!found.length)list.append(make('p',m.size()?'找不到符合的項目。':'可以先填一筆，檢查欄位是否足夠。'));
        for(const [key,values] of found){
          const row=make('article'),info=make('div');
          info.append(make('b',values[0]),make('p',values.slice(1).map((v,i)=>v?t.fields[i][0]+' '+v:'').filter(Boolean).join(' · ')));
          row.append(info,button('編輯',()=>edit(key)),button('刪除',()=>{m.remove(key);draw(t);}));
          list.append(row);
        }
        if(chart&&found.length){
          const summary=make('div'),groups=new Map();
          summary.id='summary';summary.append(make('small','依'+chart.group+'統計筆數'));
          const i=t.fields.findIndex(f=>f[0]===chart.group)+1;
          for(const [,vals] of found){
            const k=vals[i]||'未指定';groups.set(k,(groups.get(k)||0)+1);
          }
          for(const [name,n] of groups){
            const row=make('div'),bar=make('meter');bar.max=found.length;bar.value=n;
            row.append(make('span',name),bar,make('b',n));summary.append(row);
          }
          list.append(summary);
        }
      };
      search.oninput=refresh;
      panel.replaceChildren(button('新增'+t.title,()=>edit(),true),search,list);
      refresh();
    }
    draw(p.tables[0]);return result;
  }

  const embedded=el('design');
  if(embedded){
    try{start(JSON.parse(embedded.textContent));}catch{hint.textContent='無法打開設計，請重新匯出。';}
  }else if(parent!==window){
    const receive=event=>{
      if(event.source!==parent||event.origin!==location.origin||event.data?.type!=='chizu.trial'||!event.ports[0])return;
      removeEventListener('message',receive);
      const port=event.ports[0];
      try{port.postMessage({ok:true,...start(event.data.plan)});}
      catch(e){port.postMessage({ok:false,message:e.message});}
      finally{port.close();}
    };
    addEventListener('message',receive);
  }
})();
