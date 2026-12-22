// The same read-only sheet serves LifeFile and the event log. Neither
// screen needs to keep a second copy of another day's records.
(function(){
  'use strict';
  const W=window.WOS,L=window.WarmthI18n;
  const tr=(key,n,v)=>L.t('soul.'+key).replace('{n}',n).replace('{v}',v);
  function el(tag,content,cls){
    const node=document.createElement(tag);
    if(cls)node.className=cls;
    if(content!==undefined)node.textContent=content;
    return node;
  }
  const duration=n=>tr('duration',n);
  const action=key=>tr('act.'+key);
  function zone(minutes){
    const sign=minutes<0?'−':'+',n=Math.abs(minutes);
    return 'UTC'+sign+String(Math.floor(n/60)).padStart(2,'0')+':'+String(n%60).padStart(2,'0');
  }
  function summary(r){
    const list=el('ul',undefined,'sd-totals');
    for(const row of r.totals){
      const item=el('li'), bar=el('span',undefined,'sd-track'),fill=el('span');
      fill.style.width=(100*row.minutes/r.minutes).toFixed(2)+'%';
      bar.setAttribute('aria-hidden','true');
      bar.append(fill);
      item.append(el('span',action(row.action)),el('strong',duration(row.minutes)),bar);
      list.append(item);
    }
    return list;
  }
  function periods(r){
    const list=el('ol',undefined,'sd-periods');
    const multiple=new Set(r.blocks.map(b=>b.offset)).size>1;
    for(const row of r.blocks){
      const item=el('li'), when=el('span'), content=el('div');
      when.append(el('time',row.clock));
      if(multiple)when.append(el('small',zone(row.offset)));
      content.append(el('strong',action(row.action)+' · '+duration(row.minutes)),
        el('p',(row.reason?tr('why.'+row.reason)+' · ':'')+tr('endEnergy',row.energy)));
      item.append(when,content);
      list.append(item);
    }
    return list;
  }
  function render(container,r){
    const intro=el('section',undefined,'sd-intro');
    intro.append(el('p',r.label),el('h3',r.day),el('small',tr('localDay')));
    const total=el('div');
    total.append(el('small',tr('recorded')),el('strong',duration(r.minutes)));
    intro.append(total);
    if(Number.isInteger(r.average)&&r.samples)intro.append(el('p',tr('mean',r.samples,r.average),'sd-mean'));
    const group=el('div',undefined,'sd-switch'), rows=el('div',undefined,'sd-data');
    const hint=el('p',tr(r.blocks.length?'shortTrail':'totalsOnly'),'sd-help');
    const tabs=r.blocks.length?['summary','timeline']:['summary'];
    for(const key of tabs){
      if(tabs.length===1){group.append(el('h3',tr(key)));continue;}
      const b=el('button',tr(key));
      b.type='button';
      b.dataset.section=key;
      b.setAttribute('aria-pressed',String(key==='summary'));
      b.onclick=()=>{
        if(!b.isConnected||b.getAttribute('aria-pressed')==='true')return;
        for(const item of group.children)item.setAttribute('aria-pressed',String(item===b));
        rows.replaceChildren(key==='timeline'?periods(r):summary(r));
        container.scrollTop=0;
      };
      group.append(b);
    }
    rows.append(summary(r));
    container.replaceChildren(intro,group,rows,hint);
    container.scrollTop=0;
  }

  let showing=false;
  function open(source,valid){
    if(showing||!W?.live||!valid()||document.hidden)return;
    const owner=W.draftOwner();
    if(!owner)return;
    showing=true;
    const dialog=W.ui.dialog(tr('heading'),'soul-review');
    dialog.dataset.noPress='';
    const head=el('header'),closeButton=el('button',tr('done'));
    closeButton.type='button';
    closeButton.dataset.section='close';
    closeButton.onclick=close;
    head.append(el('h2',tr('heading')),closeButton);
    const box=el('div',undefined,'sd-body'),status=el('p',tr('reviewing'),'sd-message');
    status.setAttribute('role','status');
    box.tabIndex=0;
    box.setAttribute('aria-busy','true');
    box.append(status);
    dialog.append(head,box);
    dialog.oncancel=ev=>{ev.preventDefault();close();};
    dialog.onclose=close;
    document.body.append(dialog);
    let pending=null,closed=false,watch,deadline,limit,stamp='',failed=false;
    const off=[];
    const current=()=>!closed&&dialog.open&&!document.hidden&&owner===W.draftOwner()&&W.isCurrentProfile()&&valid();
    function abort(){
      clearTimeout(watch);
      clearTimeout(deadline);
      pending?.abort();
      pending=null;
    }
    function reset(){
      abort();
      clearTimeout(limit);
      stamp='';
      box.replaceChildren();
      box.removeAttribute('aria-busy');
    }
    function close(){
      if(closed)return;
      closed=true;
      showing=false;
      reset();
      while(off.length)off.pop()();
      window.removeEventListener('pagehide',close);
      document.removeEventListener('warmth:lang',close);
      if(dialog.open)dialog.close();
      dialog.remove();
    }
    function unavailable(temporary=false){
      if(!current())return close();
      failed=true;
      reset();
      const msg=el('p',temporary?L.t('core.error'):tr('expired'),'sd-message');
      msg.setAttribute('role','alert');
      box.append(msg);
      closeButton.focus({preventScroll:true});
    }
    async function read(check=false){
      if(!current())return close();
      if(failed||pending)return;
      const job=pending=new AbortController();
      deadline=setTimeout(()=>{if(job===pending)unavailable(true);},12000);
      try{
        const request=body=>W.api('/api/core/soul-day',{body,signal:job.signal});
        const result=check?null:await request(source);
        if(job!==pending)return;
        if(!current())return close();
        if(!check){
          if(!result || !result.stamp || !result.totals?.length || !Array.isArray(result.blocks))return unavailable();
          stamp=result.stamp;
        }
        // A delayed read must still match the current file, role, permission
        // and day. A periodic recheck returns only a boolean, never the trace.
        const verified=await request({...source,stamp});
        if(job!==pending)return;
        if(!current())return close();
        if(!verified?.current)return unavailable();
        if(!check){
          render(box,result);
          box.setAttribute('aria-busy','false');
        }
        watch=setTimeout(()=>read(true),10000);
      }catch(err){
        if(pending===job)unavailable(![404,409].includes(err?.status));
      }finally{
        if(pending===job){clearTimeout(deadline);pending=null;}
      }
    }
    function changed(ev){
      if(!ev||closed)return;
      if(ev.type==='autonomy'||ev.type==='refresh'&&
        /^(?:core:privacy|proactive|privacy|pause|life:|character|relationship|all$)/.test(ev.scope||'')){
        close();
      }else if(ev.type==='refresh'&&/^(?:soul:|state:|core:changes)/.test(ev.scope||'')&&!pending){
        clearTimeout(watch);
        watch=setTimeout(()=>read(true),100);
      }
    }
    try{
      dialog.showModal();
      const previous=W.handleBack;
      function back(){
        if(!closed){close();return true;}
        return !!previous?.call(W);
      }
      W.handleBack=back;
      off.push(()=>{if(W.handleBack===back)W.handleBack=previous;});
      window.addEventListener('pagehide',close,{once:true});
      document.addEventListener('warmth:lang',close);
      off.push(W.on(changed),W.onOwnerChange(close));
      const stop=W.onVisibility(yes=>{if(!yes)close();});
      if(closed){stop();return;}
      off.push(stop);
      limit=setTimeout(()=>unavailable(),120000);
      read();
    }catch{close();}
  }
  window.WarmthSoulDay=Object.freeze({open});
})();
