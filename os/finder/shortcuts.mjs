// Ctrl/⌘ K. Build only the currently visible, local directory for this
// sheet. The text being typed is kept in the sheet, never sent to find.
function fold(value){
  const text=window.WarmthSearch.fold(value);
  return /[\u3400-\u9fff]/.test(text) && window.YWHans?.conv ? window.YWHans.conv(text) : text;
}
const score=(text,term)=>text===term?4:text.startsWith(term)?3:text.includes(term)?2:0;
async function indexPeople(items,api,Q,signal){
  const snapshot=Q.chars(), stock=new Map();
  if(api?.ids?.origSig){
    const {keys,convId,origSig}=api.ids;
    for(const k of keys()) stock.set(convId(k),origSig(k));
  }
  const result=[];
  let start=performance.now(),slices=0;
  for(const {id,room,name:orig} of items){
    // Keep editing and cancellation responsive during long lists. Yield at
    // most once per slice and never put a partial index into the sheet.
    if(result.length && result.length%128===0 && performance.now()-start>=6){
      if(++slices%3&&window.WarmthSearch.nextTask)await window.WarmthSearch.nextTask();
      else await new Promise(done=>setTimeout(done,0));
      if(signal.aborted)throw Error('cancelled');
      start=performance.now();
    }
    const entry=Q.obj(Object.hasOwn(snapshot,id)?snapshot[id]:null);
    const name=String(Q.nameOf(id,orig,entry));
    const sig=entry.sig || stock.has(room)?Q.sigOf(id,stock.get(room)||'',{conv:room},entry):null;
    const line=sig?.show?String(sig.t||''):'';
    const text=fold(Q.haystack(id,orig,entry)+'\n'+line);
    const original=fold(orig);
    result.push({id,room,orig,name,line,text,label:name===orig?original:fold(name),original});
  }
  return result;
}
function bestPeople(people,term,spell){
  // Keep stable order within each rank. Even a common substring does not
  // allocate or sort a results list the size of the directory.
  const buckets=[[],[],[],[],[],[],[],[]];
  for(const p of people){
    const direct=Math.max(score(p.label,term),score(p.original,term),p.text.includes(term)?1:0);
    const rank=direct?direct+4:spell?Math.max(spell(p.name),p.name===p.orig?0:spell(p.orig)):0;
    if(rank && buckets[rank-1].length<5)buckets[rank-1].push(p);
    if(buckets[7].length===5)break;
  }
  return buckets.reverse().flat().slice(0,5);
}

// Local dispatch can be waiting for a dynamically imported module. Its
// promise may still settle after the request's signal has been aborted.
function abortable(promise,signal){
  return new Promise((resolve,reject)=>{
    const stop=()=>reject(Error('cancelled'));
    if(signal.aborted)stop();
    else signal.addEventListener('abort',stop,{once:true});
    promise.then(resolve,reject).finally(()=>signal.removeEventListener('abort',stop));
  });
}
async function directory(os,signal,id){
  if(!window.__yuwenLocal?.ok)throw Error('not_ready');
  const res=await abortable(os.fetch('/api/core/find',{method:'POST',cache:'no-store',signal,
    headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'shortcuts',id})}),signal);
  if(!res.ok)throw Error('directory_unavailable');
  const {items}=await abortable(res.json(),signal);
  if(!Array.isArray(items))throw Error('unexpected_response');
  return items;
}

export function mount({Q,os,input,status,c,live,composing,chatWin,onChat,withChat,run,toast,flowRun}){
  const {arr,esc,svg}=Q;
  const list=c.body.querySelector('.yq-sl');
  const raw=window.YWVecMemApp?.db?.raw;
  const tools=Object.entries(Q.TOOLS).filter(([k])=>k!=='more').map(([k,t])=>
    ({k,label:fold(t.n),alt:fold(t.a),detail:fold(t.s)}));
  const catalog=(os.searchableApps?.()||[]).map(a=>({a,label:fold(a.name),keys:fold(a.keys)}));
  let people=null, options=[], rows=[], selected=0, moved=false, query='', pending=null;
  let frame=0, refresh=0, failed=false, stopWatch;
  let spell=null, waiting=null, needsRender=false;
  function spelling(){
    needsRender=false;
    const job=query&&window.WarmthSearch.nameMatcher?.(query);
    spell=typeof job==='function'?job:null;
    waiting=job?.then?job:null;
    if(waiting)job.then(match=>{
      if(waiting!==job||!valid())return;
      waiting=null; spell=match;
      if(composing() || input.value.trim()!==query){needsRender=!!match;state();return;}
      if(match)render();else state();
    });
  }
  function state(){
    const busy=!!pending||!!waiting;
    list.setAttribute('aria-busy',String(busy));
    status.hidden=!(query && (busy||failed));
    if(status.hidden){if(status.textContent)status.textContent='';}
    else if(failed)status.innerHTML='暫時無法載入角色 <button type="button" data-q="retry">重試</button>';
    else status.textContent='正在搜尋角色…';
  }
  function valid(){
    if(live())return true;
    c.close(); c.body.textContent=''; return false;
  }
  function chat(){ return onChat()?chatWin()?.YWQuickChat:null; }
  function invalidate(){
    if(!valid()||!query)return;
    if(refresh)return;
    abort();
    render();
    // A burst of writes should discard stale labels at once, then refresh
    // from the final transaction, never perform one read per mutation.
    refresh=setTimeout(()=>{refresh=0;load();},90);
  }
  function storage(e){
    if(!e.key||e.key.endsWith(Q.KEYS.chars))invalidate();
  }
  function abort(){
    clearTimeout(refresh); refresh=0;
    if(pending){pending.abort();pending=null;}
    if(stopWatch){stopWatch();stopWatch=null;}
    failed=false; people=null;
  }
  async function load(){
    if(!valid()||!query||pending||people||failed||refresh)return;
    if(!stopWatch && raw?.watchDirectory)stopWatch=raw.watchDirectory(invalidate);
    const job=pending=new AbortController();
    state();
    const timeout=setTimeout(()=>job.abort(),12000);
    try{
      const items=await directory(os,job.signal);
      if(pending!==job||!valid())return;
      if(job.signal.aborted)throw Error('timeout');
      const directoryIndex=await indexPeople(items,chat(),Q,job.signal);
      if(pending!==job || !valid())return;
      if(job.signal.aborted)throw Error('timeout');
      people=directoryIndex;
    }catch{
      if(pending!==job||!valid())return;
      failed=true;
    }finally{
      clearTimeout(timeout);
      if(pending===job){pending=null;if(valid())render();}
    }
  }
  function openPerson(p){
    // A profile switch or new room lock can happen while Main is starting.
    withChat(async (api,current)=>{
      const controller=new AbortController(), timer=setTimeout(()=>controller.abort(),12000);
      try{
        const now=await directory(os,controller.signal,p.id);
        if(controller.signal.aborted || !current() || api!==chat() || raw!==window.YWVecMemApp?.db?.raw)return;
        const {keys,idOf,convId}=api.ids;
        const k=keys().find(k=>idOf(k)===p.id && convId(k)===p.room);
        if(k==null || !now.some(r=>r.id===p.id&&r.room===p.room&&r.name===p.orig)){
          toast('這段對話已變更，請重新搜尋'); return;
        }
        api.open(k);
      }catch{if(current() && api===chat())toast('無法開啟對話，請重新搜尋');}
      finally{clearTimeout(timer);}
    });
  }
  function results(term,text){
    const out=[];
    const add=(id,g,icon,title,detail,go)=>out.push({id,g,icon,title,detail,go});
    function tool(g,k){
      const t=Q.TOOLS[k];
      add('tool:'+k,g,svg(t.p),t.n,t.s,()=>{
        const spot=[k,...arr(Q.local().spot).filter(x=>x!==k)].slice(0,6);
        Q.setLocal({spot}); run(k);
      });
    }
    function flow(f){add('flow:'+f.id,'一鍵換成',esc(f.e),f.n,'',()=>flowRun(f.id));}
    if(!term){
      const keys=new Set([...arr(Q.local().spot),'theme','note','search','model','memory','balance','newnote','plan']);
      [...keys].filter(k=>typeof k==='string' && Object.hasOwn(Q.TOOLS,k)).slice(0,8).forEach(k=>tool('常用',k));
      Q.flows().slice(0,3).forEach(flow);
      return out;
    }
    for(const p of bestPeople(people||[],term,spell)){
      const avatar='<span class="yq-av">'+esc(Array.from(p.orig).pop())+'</span>';
      add('room:'+p.room,'角色',avatar,p.name,p.name!==p.orig?p.orig:p.line,()=>openPerson(p));
    }
    const match=(rows,limit)=>rows.filter(x=>x.n).sort((a,b)=>b.n-a.n).slice(0,limit);
    const hits=tools.map(t=>({k:t.k,n:score(t.label,term)||(t.alt.includes(term)?1.5:t.detail.includes(term)?1:spell?spell(Q.TOOLS[t.k].n)/5:0)}));
    for(const {k} of match(hits,8))tool('功能',k);
    const apps=catalog.map(({a,label,keys})=>({a,n:score(label,term)||(keys.includes(term)?1:spell?spell(a.name)/5:0)}));
    for(const {a} of match(apps,6)){
      add('app:'+a.page,'應用',svg(Q.P.more),a.name,'',()=>{
        if(!os.launchListed(a.page))toast('桌面已變更，請重新搜尋');
      });
    }
    for(const {f} of match(Q.flows().map(f=>({f,n:score(fold(f.n),term)||(spell?spell(f.n)/5:0)})),5))flow(f);
    const here=chat()?.who?.(true), who=here && people?.find(p=>p.id===here.id && p.room===here.conv);
    const search=svg(Q.P.search);
    if(who)add('current','聊天記錄',search,'在和 '+who.name+' 的聊天裡找「'+text+'」','',()=>{
      withChat(api=>{if(api.who()?.conv===who.room)api.run('search',text);});
    });
    add('all','聊天記錄',search,'在所有聊天裡找「'+text+'」','',()=>withChat(api=>api.find(text)));
    if(window.ywLocalDraftNote)add('note','筆記',svg(Q.P.newnote),'把「'+Q.cut(text,18)+'」存成筆記','',
      ()=>window.ywLocalDraftNote('/note '+text,toast));
    return out;
  }
  function mark(i,scroll){
    options[selected]?.setAttribute('aria-selected','false');
    selected=i;
    const opt=options[i];
    if(!opt){input.removeAttribute('aria-activedescendant');return;}
    opt.setAttribute('aria-selected','true');
    input.setAttribute('aria-activedescendant',opt.id);
    if(scroll)opt.scrollIntoView({block:'nearest'});
  }
  function render(){
    if(!valid())return;
    const keep=moved && rows[selected]?.id;
    rows=results(fold(query),query);
    selected=Math.max(0,keep?rows.findIndex(r=>r.id===keep):0);
    let group='';
    list.innerHTML=rows.map((r,i)=>{
      const title=r.g!==group?'<div class="yq-sec" role="presentation">'+esc(r.g)+'</div>':'';
      group=r.g;
      return title+'<button type="button" class="yq-li" role="option" id="yq-o'+i+'" data-q="go" data-v="'+i+
        '" aria-selected="'+(i===selected)+'" tabindex="-1"><span class="ic">'+r.icon+'</span><span>'+
        esc(r.title)+(r.detail?'<small class="t1">'+esc(r.detail)+'</small>':'')+'</span></button>';
    }).join('');
    options=list.querySelectorAll('[role=option]');
    if(!keep)list.scrollTop=0;
    mark(selected,!!keep);
    state();
  }
  function commit(){
    if(frame){cancelAnimationFrame(frame);frame=0;}
    if(!valid()||composing())return;
    const text=input.value.trim();
    if(query===text){if(needsRender){needsRender=false;render();}return;}
    query=text; moved=false; spelling();
    if(!text)abort();
    render();
    if(text)load();
  }
  function fire(i){
    if(!valid() || composing() || input.value.trim()!==query)return;
    const row=rows[i];
    if(!row)return;
    c.close();
    row.go();
  }
  function key(e){
    if(e.key==='Enter'){
      e.preventDefault();
      if(e.repeat)return;
      commit();
      if(!moved && (pending||refresh||waiting) && rows[selected]?.id==='all')return;
      fire(selected);
    }else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      e.preventDefault(); commit();
      if(!rows.length)return;
      moved=true;
      mark((selected+(e.key==='ArrowDown'?1:-1)+rows.length)%rows.length,true);
    }
  }
  function act(k,b){
    if(k==='retry'){failed=false;input.focus({preventScroll:true});load();}
    if(k==='go' && options[+b.dataset.v]===b)fire(+b.dataset.v);
  }
  function edit(){
    // Do not park the first directory request behind the opening animation.
    // Subsequent keystrokes still coalesce into a single paint.
    if(!query&&input.value.trim()&&!composing()){commit();return;}
    if(!frame)frame=requestAnimationFrame(commit);
  }
  render();
  if(input.value && !composing())commit();
  const off=Q.on(k=>{if(k===Q.KEYS.chars)invalidate();});
  window.addEventListener('storage',storage);
  return {act,key,edit,stop(){
    off(); window.removeEventListener('storage',storage);
    cancelAnimationFrame(frame); waiting=null; spell=null; abort(); options=[]; rows=[]; query='';
    list.removeAttribute('id');
    list.textContent=''; input.value=''; input.removeAttribute('aria-activedescendant');
  }};
}
