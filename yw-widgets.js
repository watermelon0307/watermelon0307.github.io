// WARMTH OS desk boards. The SQLite setting only contains layout metadata.
// Device-specific read grants and the optional Home shortcut never sync.
// Nothing here accepts an expression, an arbitrary query, script or URL.
(function(root){
  'use strict';
  const kinds=Object.freeze(['clock','month','tasks','agenda','files','table','stage','receipts','money']);
  const scopes=Object.freeze(['tasks','agenda','files','table','stage','receipts']);
  const sizes=Object.freeze(['s','m','l']);
  const key='core.widgets.v1';
  const same=(o,fields)=>o&&typeof o==='object'&&!Array.isArray(o)&&
    Object.keys(o).length===fields.length&&fields.every(f=>Object.hasOwn(o,f));
  const validDesk=id=>typeof id==='string'&&/^[a-zA-Z0-9_-]{1,24}$/.test(id);
  function guard(test,code='invalid_widget',status=400){
    if(!test)throw Object.assign(new Error(code),{status});
  }
  function layout(items){
    guard(Array.isArray(items)&&items.length<=kinds.length&&Object.keys(items).length===items.length);
    const seen=new Set();
    return items.map(item=>{
      guard(same(item,['kind','size'])&&kinds.includes(item.kind)&&!seen.has(item.kind)&&sizes.includes(item.size));
      seen.add(item.kind);
      return {kind:item.kind,size:item.size};
    });
  }
  // Row-major packing, with a one-cell minimum and no absolute pixel state.
  // Keep keyboard order identical to visible order at each breakpoint.
  function pack(items,columns) {
    guard([2,3,4].includes(columns));
    let cursor=0;
    const taken=new Set();
    return layout(items).map(({kind,size})=>{
      const w=size==='s'?1:2,h=size==='l'?2:1;
      while(cursor%columns+w>columns||taken.has(cursor)||w===2&&taken.has(cursor+1))cursor++;
      const x=cursor%columns,y=Math.floor(cursor/columns);
      for(let i=0;i<w;i++)for(let j=0;j<h;j++)taken.add(cursor+i+j*columns);
      cursor++;
      return {kind,x,y,w,h};
    });
  }
  function defaults(){
    return [{kind:'clock',size:'s'},{kind:'month',size:'s'},{kind:'agenda',size:'m'},{kind:'tasks',size:'m'}];
  }
  // Reconcile only card kinds, sizes and relative order, never grants,
  // rendered values or the source documents. No database mutation here.
  function combine(base,draft,saved,choices={}) {
    guard(choices&&typeof choices==='object'&&!Array.isArray(choices)&&
      Object.keys(choices).every(k=>(kinds.includes(k)||k==='order')&&['draft','saved'].includes(choices[k])));
    const lists=[base,draft,saved].map(layout);
    const [original,mine,current]=lists.map(list=>new Map(list.map(({kind,size})=>[kind,size])));
    const [old,local,latest]=lists.map(list=>list.map(x=>x.kind));
    const side=k=>Object.hasOwn(choices,k)?choices[k]:null;
    const direction=(list,a,b)=>{
      const i=list.indexOf(a),j=list.indexOf(b);
      return i<0||j<0?0:Math.sign(j-i);
    };
    // Deleting a card conflicts with intentionally moving it, even if
    // neither editor changed its size. An insertion alone is not a move.
    const moved=(list,k)=>old.some(j=>j!==k&&direction(old,k,j)*direction(list,k,j)<0);
    const picked=new Map(),conflicts=[];
    for(const k of kinds){
      const was=original.get(k),a=mine.get(k),b=current.get(k);
      const opposite=was&&((!b&&a&&moved(local,k))||(!a&&b&&moved(latest,k)));
      let size;
      if(a===b)size=a;
      else if(!opposite&&a===was)size=b;
      else if(!opposite&&b===was)size=a;
      else{
        conflicts.push({kind:k,draft:a??null,saved:b??null});
        if(!side(k))continue;
        size=side(k)==='draft'?a:b;
      }
      if(size)picked.set(k,size);
    }
    if(conflicts.some(x=>!side(x.kind)))return {conflicts,order:false,items:null};

    // Each pair keeps the orientation changed from base. Two editor
    // orders can form a cycle, or disagree on a newly added pair. Never
    // silently discard a move. Ask which full order should take priority.
    const remaining=new Set([...latest,...local].filter(k=>picked.has(k)));
    const before=new Map([...remaining].map(k=>[k,new Set()]));
    let order=false;
    const keys=[...remaining];
    for(let i=0;i<keys.length;i++)for(let j=i+1;j<keys.length;j++){
      const a=keys[i],b=keys[j],v=direction(old,a,b);
      const x=direction(local,a,b),y=direction(latest,a,b);
      if(x&&y&&x!==y&&!v){order=true;continue;}
      const chosen=x&&y&&x!==y?(x===v?y:x):x||y;
      if(chosen>0)before.get(b).add(a);
      if(chosen<0)before.get(a).add(b);
    }
    let sorted=[];
    while(!order&&remaining.size){
      // Independent insertions in the same gap keep the saved card first.
      const next=[...remaining].find(k=>![...before.get(k)].some(x=>remaining.has(x)));
      if(!next){order=true;break;}
      remaining.delete(next);
      sorted.push(next);
    }
    if(order){
      if(!side('order'))return {conflicts,order,items:null};
      const first=side('order')==='draft'?[...local,...latest]:[...latest,...local];
      sorted=[...new Set(first)].filter(k=>picked.has(k));
    }
    guard(sorted.length===picked.size);
    return {conflicts,order,items:layout(sorted.map(kind=>({kind,size:picked.get(kind)})))};
  }
  function clean(settings) {
    guard(same(settings,['version','boards'])&&settings.version===1&&Array.isArray(settings.boards)&&
      settings.boards.length<=64,'unsupported_board',409);
    const seen=new Set();
    const boards=settings.boards.map(item=>{
      guard(same(item,['id','revision','items'])&&validDesk(item.id)&&!seen.has(item.id)&&
        Number.isSafeInteger(item.revision)&&item.revision>0,'unsupported_board',409);
      seen.add(item.id);
      let items;
      try{items=layout(item.items);}catch{guard(false,'unsupported_board',409);}
      return {...item,items};
    });
    return {version:1,boards};
  }
  function open(host) {
    const db=host.db;
    const ensure=()=>guard(host.current()===true,'profile_changed',409);
    function context(id){
      ensure();
      const ctx=host.desks();
      guard(ctx&&ctx.owner&&validDesk(ctx.active)&&Array.isArray(ctx.desks),'profile_changed',409);
      const requested=id===undefined?ctx.active:id;
      const desk=ctx.desks.find(d=>d.id===requested);
      guard(validDesk(requested)&&desk,'desk_changed',409);
      let stored;
      try{stored=db.getSetting(key,{version:1,boards:[]});}catch{guard(false,'unsupported_board',409);}
      const doc=clean(stored);
      const board=doc.boards.find(b=>b.id===requested)||{id:requested,revision:0,items:defaults()};
      const localKey='warmth.local.widget-view.v1.'+encodeURIComponent(ctx.owner)+'.'+requested;
      const allowed={};
      for(const scope of scopes)allowed[scope]=granted(localKey+'.'+scope);
      const shortcut=granted(localKey+'.shortcut');
      return {board,doc,localKey,allowed,shortcut,ctx};
    }
    function granted(k){
      try{return host.storage.getItem(k)==='yes';}catch{return false;}
    }
    const line=text=>String(text||'').slice(0,84);
    function preview(scope){
      if(scope==='tasks'){
        const total=db.get('SELECT count(*) AS n FROM todos WHERE done_at IS NULL').n;
        const items=db.all('SELECT title,due_at AS at FROM todos WHERE done_at IS NULL ORDER BY due_at IS NULL,due_at,created_at DESC,id LIMIT 4')
          .map(r=>({title:line(r.title),at:r.at}));
        return {total,items};
      }
      if(scope==='agenda'){
        // Task names have a separate grant. Do not include them here.
        const result=host.calendar();
        guard(result&&!result.error&&Array.isArray(result.items));
        const items=result.items.filter(r=>r.src!=='todo').slice(0,4).map(r=>({
          title:line(r.title),at:r.at,allDay:!!r.allDay
        }));
        return {items,total:result.total};
      }
      if(scope==='receipts'){
        const last=host.receipt();
        return {last:last?{topic:last.topic,at:last.at}:null};
      }
      guard(['files','table','stage'].includes(scope));
      const docs=host.files();
      // A deleted ancestor also makes the entry invisible. Do not read
      // history, campaign bodies, GM data, scripts, casts or memory here.
      const what=scope==='files'?'text':scope;
      return {items:docs.recentTitles(what).map(r=>({title:line(r.title),at:r.at}))};
    }
    function read(id,withData=false){
      const {board,allowed,shortcut,ctx,localKey}=context(id);
      const now=host.now(),data={};
      const local=board.id===ctx.active;
      if(withData&&local)for(const {kind} of board.items){
        if(!scopes.includes(kind)||allowed[kind]!==true)continue;
        try{data[kind]=preview(kind);}catch{data[kind]={error:true};}
      }
      ensure();
      const current=host.desks();
      guard(current?.owner===ctx.owner,'profile_changed',409);
      guard(current.active===ctx.active,'desk_changed',409);
      for(const k of Object.keys(data))if(!granted(localKey+'.'+k)){
        allowed[k]=false;delete data[k];
      }
      return {board,allowed,shortcut,active:ctx.active,now,data,
        desks:ctx.desks.map(d=>({id:d.id,name:String(d.name).slice(0,32)}))};
    }
    function write(cmd){
      guard(cmd&&typeof cmd==='object');
      const {board,doc,ctx,localKey,allowed,shortcut}=context(cmd.desk);
      guard(cmd.desk===board.id,'desk_changed',409);
      // Stale layouts cannot grant more access. A revoke with the latest
      // source state is still allowed after another window moved a card.
      if(cmd.op!=='display'||cmd.enable!==false)guard(cmd.revision===board.revision,'board_changed',409);
      if(cmd.op==='layout'){
        if(Object.hasOwn(cmd,'before')){
          // Independent saves can have matching revision numbers after
          // restore. A reviewed draft is bound to the exact starting board.
          guard(same(cmd,['op','desk','revision','items','before']));
          guard(JSON.stringify(layout(cmd.before))===JSON.stringify(board.items),'board_changed',409);
        }else guard(same(cmd,['op','desk','revision','items']));
        const items=layout(cmd.items);
        if(JSON.stringify(board.items)===JSON.stringify(items))return read(board.id);
        guard(Number.isSafeInteger(board.revision+1),'board_changed',409);
        const next={id:board.id,revision:board.revision+1,items};
        const data={...doc,boards:[...doc.boards.filter(b=>b.id!==next.id),next]};
        guard(data.boards.length<=64,'board_capacity',409);
        ensure();
        db.setSetting(key,data);
      } else if(cmd.op==='display'){
        guard(same(cmd,['op','desk','revision','source','before','enable','confirm']));
        const {source,enable}=cmd;
        guard(typeof enable==='boolean'&&(scopes.includes(source)||source==='shortcut'));
        guard(cmd.before===(source==='shortcut'?shortcut:allowed[source]),'board_changed',409);
        if(enable) {
          guard(ctx.active===cmd.desk,'desk_changed',409);
          guard(source==='shortcut'||board.items.some(x=>x.kind===source));
          guard(cmd.confirm===true,'confirm_required',409);
        }
        const path=localKey+'.'+source;
        ensure();
        try{
          if(enable)host.storage.setItem(path,'yes');
          else host.storage.removeItem(path);
          guard(host.storage.getItem(path)===(enable?'yes':null));
        }catch{guard(false,'storage_failed',409);}
      } else guard(false);
      ensure();
      host.changed();
      return read(board.id);
    }
    return {read,write};
  }
  root.YWDeskWidgets=Object.freeze({open,kinds,scopes,sizes,layout,pack,defaults,combine,clean});
})(globalThis);
