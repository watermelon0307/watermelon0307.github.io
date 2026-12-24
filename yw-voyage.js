/* WARMTH WORLD · the journey belongs to one existing dream and one character.
 * No messages, prompts, device permissions or transferable game currency here.
 * SQLite is the authority, including when the shell is offline. */
(function (root) {
  'use strict';
  const trails=['tide','peak','grove','lights'];
  const cities=['center','alley','academy','harbor','green','seawall'];
  const rooms=['ocean','vapor','christmas','valentine','gothic'];
  const storyCodes=trails.flatMap(k=>[0,1,2,3,4].flatMap(i=>[0,1].map(j=>k+i+j)));
  const cards=cities.map(k=>'city-'+k).concat(rooms.map(k=>'room-'+k));
  const all=new Set([...storyCodes,...cards]);
  const weather=['auto','clear','sunset','rain','night','snow'];
  // The cottage grid is six tiles wide and five tiles deep.
  const furniture={
    desk:[2,1], stool:[1,1], shelf:[2,1], pot:[1,1], mat:[2,2], lamp:[1,1],
    basket:[1,1], plant:[1,1], buoy:[1,1,'tide'], chime:[1,1,'peak'],
    fiddle:[1,1,'grove'], mobile:[1,1,'lights'], tower:[1,1,'city'], gem:[1,1,'room']
  };
  const own=(o,k)=>Object.prototype.hasOwnProperty.call(o,k);
  const obj=x=>x&&typeof x==='object'&&!Array.isArray(x);
  const same=(x,keys)=>obj(x)&&Object.keys(x).length===keys.length&&keys.every(k=>own(x,k));
  const int=(x,max=Number.MAX_SAFE_INTEGER)=>Number.isSafeInteger(x)&&x>=0&&x<=max;
  const validId=x=>typeof x==='string'&&x.length<=80&&x.length>0&&!/[\s\p{C}]/u.test(x);
  const validKey=x=>typeof x==='string'&&/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/.test(x);
  const clean=(s,n)=>typeof s==='string'&&s.length<=n&&!/[\u0000-\u0009\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/.test(s);
  const read=s=>{try{return JSON.parse(s)}catch{return null}};
  function check(ok,code='invalid_journey',status=400){
    if(!ok)throw Object.assign(new Error(code),{status});
  }
  function defaults(){
    return {v:1,paths:{},album:[],home:{
      lamp:true,weather:'auto',layout:[
        ['desk',2,0,0],['stool',2,1,0],['shelf',5,0,1],['basket',5,3,0],
        ['mat',1,2,0],['lamp',0,0,0],['plant',4,0,0]
      ],water:0,day:null,pet:'cat'
    }};
  }
  const cleared=(doc,k)=>doc.album.some(e=>e.code.startsWith(k+'4'));
  const unlocked=(doc,k)=>!k||(k==='city'||k==='room'?doc.album.some(e=>e.code.startsWith(k+'-')):cleared(doc,k));
  function layoutOk(items,doc){
    if(!Array.isArray(items)||items.length>Object.keys(furniture).length)return false;
    const tiles=new Set(),ids=new Set();
    for(const val of items){
      if(!Array.isArray(val)||val.length!==4)return false;
      const [kind,x,y,rot]=val;
      if(typeof kind!=='string'||!own(furniture,kind)||ids.has(kind)||!int(x,5)||!int(y,4)||!int(rot,3))return false;
      const size=furniture[kind];
      if(!unlocked(doc,size[2]))return false;
      const w=size[rot%2],h=size[1-rot%2];
      if(x+w>6||y+h>5)return false;
      ids.add(kind);
      for(let i=x;i<x+w;i++)for(let j=y;j<y+h;j++){
        const key=i+j*6;
        if(tiles.has(key))return false;
        tiles.add(key);
      }
    }
    return true;
  }
  function good(doc){
    if(!same(doc,['v','paths','album','home'])||doc.v!==1||!obj(doc.paths)||!Array.isArray(doc.album)||
      doc.album.length>all.size||!Object.entries(doc.paths).every(([k,n])=>trails.includes(k)&&int(n,4)))return false;
    const home=doc.home;
    return doc.album.every(a=>same(a,['code','at','note'])&&all.has(a.code)&&int(a.at)&&clean(a.note,280))&&
      new Set(doc.album.map(a=>a.code)).size===doc.album.length&&
      same(home,['lamp','weather','layout','water','day','pet'])&&typeof home.lamp==='boolean'&&weather.includes(home.weather)&&
      ['cat','fox','none'].includes(home.pet)&&layoutOk(home.layout,doc)&&int(home.water,6)&&(home.day===null||int(home.day));
  }
  function day(now){return Math.floor(now/86400000)}
  function decide(doc,op,p,now,offer){
    const home=doc.home;
    function stamp(code){
      if(doc.album.some(c=>c.code===code))return {code};
      doc.album.unshift({code,at:now,note:''});
      return {code,fresh:true};
    }
    if(op==='step'){
      check(same(p,['path','stop','choice'])&&trails.includes(p.path)&&int(p.stop,4)&&int(p.choice,1));
      const {path,stop,choice}=p;
      check(path!=='lights'||trails.slice(0,3).every(k=>cleared(doc,k)),'locked',409);
      check((doc.paths[path]||0)===stop,'version_changed',409);
      doc.paths[path]=[choice+1,3,3,4,0][stop];
      return stamp(path+stop+choice);
    }
    if(op==='collect'){
      check(same(p,['token','code'])&&validKey(p.token)&&cards.includes(p.code));
      check(offer?.token===p.token&&offer.code===p.code,'expired_card',409);
      check(!doc.album.some(c=>c.code===p.code),'already_collected',409);
      return stamp(p.code);
    }
    if(op==='write'){
      check(same(p,['code','note'])&&all.has(p.code)&&clean(p.note,280));
      const card=doc.album.find(a=>a.code===p.code);
      check(card,'version_changed',409);
      card.note=p.note.trim();
    }else if(op==='decorate'){
      check(same(p,['weather','lamp','layout','pet'])&&weather.includes(p.weather)&&typeof p.lamp==='boolean'&&
        ['cat','fox','none'].includes(p.pet)&&layoutOk(p.layout,doc),'invalid_layout');
      Object.assign(home,p);
    }else if(op==='water'){
      check(same(p,[]));
      check(home.layout.some(a=>a[0]==='plant'),'pot_missing',409);
      check(home.water<6,'blooming',409);
      check(home.day===null||home.day<day(now),'watered',409);
      home.day=day(now);
      home.water++;
    }else check(false);
    return {};
  }
  const schema=`CREATE TABLE IF NOT EXISTS world_journals(
    line TEXT PRIMARY KEY, cid TEXT NOT NULL, born INTEGER NOT NULL, created INTEGER NOT NULL,
    revision INTEGER NOT NULL, updated INTEGER NOT NULL, data TEXT NOT NULL,
    receipt TEXT NOT NULL, stamp TEXT NOT NULL)`;
  const target=['line','cid','born','created'];
  const match=(a,b)=>target.every(k=>a[k]===b[k]);
  function open(host){
    const {db}=host;
    function guard(){
      check(host.current()===true,'profile_changed',409);
      check(host.ready()===true,'dream_store',409);
    }
    function table(){return !!db.get("SELECT 1 AS ok FROM sqlite_master WHERE type='table' AND name='world_journals'")}
    function accessible(ch){
      return ch&&validId(ch.id)&&int(ch.createdAt)&&host.permitted(ch);
    }
    function actor(ch){return {cid:ch.id,born:ch.createdAt,name:String(ch.name).slice(0,80)}}
    function validLine(m){
      return m&&validId(m.id)&&int(m.at)&&typeof m.name==='string'&&typeof m.cid==='string'&&
        (!host.ownsLine||host.ownsLine(m.id,m.cid)===true);
    }
    function meta(r,ch){
      return {...actor(ch),line:r.id,created:r.at,title:r.name.slice(0,80),kind:String(r.tpl||'').slice(0,40)};
    }
    function getTarget(t){
      check(obj(t)&&validId(t.line)&&validId(t.cid)&&int(t.created)&&int(t.born));
      const ch=host.actor(t.cid);
      check(accessible(ch)&&ch.createdAt===t.born,'line_unavailable',409);
      const r=db.get('SELECT id,cid,name,at,tpl FROM dl_lines WHERE id=? AND arc IS NULL',t.line);
      check(validLine(r)&&r.cid===ch.id&&r.at===t.created,'line_unavailable',409);
      return meta(r,ch);
    }
    function listing(){
      guard();
      const actors=host.actors().filter(accessible);
      const cast=new Map(actors.map(ch=>[ch.id,ch]));
      const lines=[];
      const rows=db.all('SELECT id,cid,name,at,tpl FROM dl_lines WHERE arc IS NULL ORDER BY upd DESC, ord, id');
      const saved=new Map((table()?db.all('SELECT line,cid,created,born,revision,updated FROM world_journals'):[]).map(s=>[s.line,s]));
      for(const r of rows){
        const ch=cast.get(r.cid);
        if(!ch||!validLine(r))continue;
        const m=meta(r,ch),last=saved.get(m.line);
        if(last&&!match(m,last))continue;
        lines.push({...m,revision:last?.revision??0,updated:last?.updated||m.created});
      }
      return {actors:actors.map(actor),lines:lines.sort((a,b)=>b.updated-a.updated),full:rows.length>=40,
        offer:host.offer(),retired:saved.size>0&&detached(1).length>0};
    }
    // A temporary absence is not a deletion: the dream store writes the
    // archive and the live list separately. Require its explicit tombstone
    // and check both lists, again within the deletion transaction.
    function detached(limit=32){
      if(!table())return [];
      const gone=db.getSetting('dl:gone',[]);
      if(!Array.isArray(gone)||!gone.length)return [];
      const ids=new Set(gone);
      const rows=db.all(`SELECT j.line,j.created,j.revision,j.updated,j.receipt
        FROM world_journals j WHERE NOT EXISTS(SELECT 1 FROM dl_lines l WHERE l.id=j.line)
        ORDER BY j.updated DESC,j.line`);
      const list=[];
      for(const {line,created,updated,revision,receipt} of rows){
        if(!ids.has(line)||!validId(line)||!int(created)||!int(updated)||!int(revision))continue;
        const key=read(receipt)?.key;
        if(!validKey(key))continue;
        list.push({line,created,updated,revision,key});
        if(list.length>=limit)break;
      }
      return list;
    }
    function retired(){
      guard();
      return {items:detached()};
    }
    function remove(cmd,city){
      guard();
      const keys=['line','created','updated','revision','key'];
      check(same(cmd,[...keys,'confirm'])&&cmd.confirm===true);
      check(host.writable(),'profile_changed',409);
      db.tx(()=>{
        const item=detached().find(o=>keys.every(k=>o[k]===cmd[k]));
        check(item,'version_changed',409);
        const doc=db.get('SELECT * FROM world_journals WHERE line=?',item.line);
        check(doc&&good(read(doc.data)),'newer_journal',409);
        const coast=doc.coast==null?null:read(doc.coast);
        check(doc.coast==null||city?.good(coast),'newer_coast',409);
        check(doc.tide==null||coast&&city?.tides?.good(read(doc.tide),coast.clock),'newer_coast',409);
        db.run(`DELETE FROM world_journals WHERE line=? AND revision=?
          AND NOT EXISTS(SELECT 1 FROM dl_lines WHERE id=?)`,item.line,item.revision,item.line);
        check(db.get('SELECT changes() AS n').n===1,'version_changed',409);
      });
      host.changed({revision:cmd.revision},'');
      return {removed:true};
    }
    function snapshot(m,city){
      const row=table()?db.get('SELECT * FROM world_journals WHERE line=?',m.line):null;
      const s={revision:0,state:defaults(),last:null};
      if(row){
        check(match(m,row),'line_unavailable',409);
        s.state=read(row.data);s.last=read(row.receipt);s.revision=row.revision;
        check(int(s.revision)&&good(s.state)&&validKey(s.last?.key),'newer_journal',409);
      }
      if(city){
        s.coast=row?.coast==null?city.initial():read(row.coast);
        check(city.good(s.coast),'newer_coast',409);
        if(row?.tide!=null){
          s.tide=read(row.tide);
          check(row.coast!=null&&city.tides?.good(s.tide,s.coast.clock),'newer_coast',409);
        }
      }
      return s;
    }
    function view(m,s,result={}){
      const dayNumber=day(host.now());
      return {...m,state:s.state,revision:s.revision,day:dayNumber,offer:host.offer(),...(s.coast?{coast:s.coast}:{}),...(s.tide?{tide:s.tide}:{}),...result};
    }
    function load(t){
      guard();
      const m=getTarget(t);
      return view(m,snapshot(m));
    }
    function create(cmd){
      guard();
      check(same(cmd,['cid','born','key','title','confirm'])&&cmd.confirm===true&&validKey(cmd.key)&&validId(cmd.cid)&&
        int(cmd.born)&&clean(cmd.title,24)&&cmd.title.trim()===cmd.title&&!!cmd.title&&!cmd.title.includes('\n'));
      const ch=host.actor(cmd.cid);
      check(accessible(ch)&&ch.createdAt===cmd.born,'line_unavailable',409);
      const id='dr_v_'+cmd.key;
      let row=db.get('SELECT id,cid,name,at,tpl,arc FROM dl_lines WHERE id=?',id);
      if(row){
        check(row.arc==null&&validLine(row)&&row.cid===ch.id&&row.name===cmd.title&&row.tpl==='custom','version_changed',409);
      }else{
        check(db.get('SELECT COUNT(*) AS n FROM dl_lines WHERE arc IS NULL').n<40,'dream_limit',409);
        check(host.writable(),'profile_changed',409);
        check(host.addLine(id,ch,cmd.title)===true,'dream_write',409);
        row=db.get('SELECT id,cid,name,at,tpl FROM dl_lines WHERE id=? AND arc IS NULL',id);
        check(validLine(row),'dream_write',409);
      }
      return load(meta(row,ch));
    }
    function coast(cmd,city){
      guard();
      if(same(cmd,target)){
        const m=getTarget(cmd);
        return view(m,snapshot(m,city));
      }
      return update(cmd,city);
    }
    function update(cmd,city=null){
      guard();
      check(same(cmd,[...target,'revision','op','payload','key'])&&int(cmd.revision)&&validKey(cmd.key)&&
        typeof cmd.op==='string'&&obj(cmd.payload)&&JSON.stringify(cmd.payload).length<=2048);
      check(host.writable(),'profile_changed',409);
      const info=db.tx(()=>{
        const m=getTarget(cmd),s=snapshot(m,city),now=host.now();
        const {key,op,payload}=cmd;
        const sig=JSON.stringify(city?['coast',cmd.revision,op,payload]:[cmd.revision,op,payload]);
        if(s.last?.key===key){
          check(s.last.sig===sig,'version_changed',409);
          return view(m,s,{...s.last.result,duplicate:true});
        }
        check(s.revision===cmd.revision&&int(s.revision+1),'version_changed',409);
        const islands=city&&op.startsWith('tide-');
        let result;
        if(islands){
          check(city.tides,'newer_coast',409);
          s.tide??=city.tides.initial();
          result=city.tides.advance(s.coast,s.tide,op,payload);
          check(city.good(s.coast),'newer_coast',409);
        }else if(city){
          check(!s.tide?.away||op==='style'||op==='rest','version_changed',409);
          result=city.advance(s.coast,op,payload);
        }else result=decide(s.state,op,payload,now,op==='collect'?host.offer():null);
        if(city&&result.code){
          // A stamp can be claimed from either connected city scene.
          // Both use the same album key, never replacing an existing note.
          check(cities.some(k=>'city-'+k===result.code));
          check(!s.state.album.some(a=>a.code===result.code),'already_collected',409);
          s.state.album.unshift({code:result.code,at:now,note:''});
          result.fresh=true;
        }
        check(good(s.state));
        const data=JSON.stringify(s.state);
        check(data.length<=32768);
        const receipt=JSON.stringify({key,sig,result});
        db.run(schema);
        const stamp=result.fresh?','+key+',':'';
        if(s.revision===0){
          db.run('INSERT INTO world_journals(line,cid,born,created,revision,updated,data,receipt,stamp) VALUES(?,?,?,?,1,?,?,?,?)',
            m.line,m.cid,m.born,m.created,now,data,receipt,stamp);
        }else{
          db.run(`UPDATE world_journals SET revision=revision+1,updated=?,data=?,receipt=?,
            stamp=stamp||? WHERE line=? AND revision=?`,now,data,receipt,stamp,m.line,s.revision);
          check(db.get('SELECT changes() AS n').n===1,'version_changed',409);
        }
        if(city){
          // Leave old v1 data intact. Older clients use explicit columns,
          // so a note edit or room update cannot drop this extension.
          if(!db.all('PRAGMA table_info(world_journals)').some(r=>r.name==='coast')){
            db.run('ALTER TABLE world_journals ADD COLUMN coast TEXT');
          }
          const content=JSON.stringify(s.coast);
          check(content.length<=8192);
          db.run('UPDATE world_journals SET coast=? WHERE line=? AND revision=?',content,m.line,s.revision+1);
          check(db.get('SELECT changes() AS n').n===1,'version_changed',409);
          if(islands){
            // Same transaction, revision and receipt. A mainland-only client
            // can update old fields but never replace a newer island save.
            if(!db.all('PRAGMA table_info(world_journals)').some(r=>r.name==='tide')){
              db.run('ALTER TABLE world_journals ADD COLUMN tide TEXT');
            }
            const islandData=JSON.stringify(s.tide);
            check(islandData.length<=8192);
            db.run('UPDATE world_journals SET tide=? WHERE line=? AND revision=?',islandData,m.line,s.revision+1);
            check(db.get('SELECT changes() AS n').n===1,'version_changed',409);
          }
        }
        s.revision++;
        return view(m,s,result);
      });
      if(!city&&cmd.op==='collect'){
        host.consume(cmd.payload.token);
        info.offer=host.offer();
      }
      if(!info.duplicate)host.changed(info,info.fresh?cmd.key:'');
      return info;
    }
    function visible(cid,stamp){
      if(!host.current()||!validKey(stamp)||!table()||!host.available())return false;
      try{
        const row=db.get('SELECT cid,line,created,born FROM world_journals WHERE cid=? AND instr(stamp,?)>0',cid,','+stamp+',');
        return !!row&&getTarget(row).cid===cid;
      }catch{return false}
    }
    return Object.freeze({listing,load,create,update:cmd=>update(cmd),coast,visible,retired,remove});
  }
  for(const v of Object.values(furniture))Object.freeze(v);
  const catalog=Object.freeze({
    trails:Object.freeze(trails),cities:Object.freeze(cities),rooms:Object.freeze(rooms),
    furniture:Object.freeze(furniture),weather:Object.freeze(weather),layoutOk,cleared,unlocked
  });
  // A stamp is offered by a visible first-party scene. No slot, position,
  // photo, identity or invitation is copied to storage or a URL.
  let token=null,queued=null;
  function scope(){
    if(!root.YWDreamDB||root.YWIdn?.isCurrent?.()===false)return '';
    try{return JSON.stringify([JSON.parse(root.localStorage.getItem('yowen_session')||'{}')?.id||'',root.YWIdn?.scope||''])}
    catch{return ''}
  }
  function wrap(value){
    const owner=scope();
    check(owner,'profile_changed',409);
    return {value,owner,at:Date.now(),store:root.YWDreamDB};
  }
  function valid(e){
    return e&&e.store===root.YWDreamDB&&e.owner===scope()&&Date.now()>=e.at&&Date.now()-e.at<=120000;
  }
  function stationOwner(){
    try{
      const id=root.YowenID?.session()?.id;
      return typeof id==='string'?id:'';
    }catch{return ''}
  }
  function offer(){
    if(!valid(token)||(token?.stationOwner&&token.stationOwner!==stationOwner()))token=null;
    return token?{...token.value}:null;
  }
  function consume(id){
    if(token?.value.token===id)token=null;
  }
  function route(w,page){
    try{
      return w.parent===root&&w.location.origin===root.location.origin&&w.location.pathname.endsWith('/os/'+page+'.html')&&
        !w.document.hidden&&w.frameElement?.isConnected&&w.frameElement.getClientRects().length>0&&
        w.frameElement.closest('.wos-win')?.dataset.page===page&&w.WOS?.isCurrentProfile?.()!==false;
    }catch{return false}
  }
  function present(w){
    try{
      let code;
      if(route(w,'NeonEntry')){
        const s=w.NeonWorld?.snap?.();
        if(s?.scr!=='city'||!cities.includes(s.dist))return false;
        code='city-'+s.dist;
      }else if(route(w,'Space')){
        const room=w.__space;
        if(!room?.stage||!room.room||!rooms.includes(room.state?.room))return false;
        code='room-'+room.state.room;
      }else return false;
      token=wrap({code,token:root.crypto.randomUUID()});
      queued=null;
      root.WarmthOS.nav('Voyage.html',{});
      return true;
    }catch{token=null;return false}
  }
  // A shared station visit can propose one of the existing six district
  // cards. The foreground map checks the current server projection before
  // this hand-off. Do not keep a session, name, stamp list or world record.
  function fromStation(w,district){
    try{
      const owner=stationOwner();
      if(!owner||!route(w,'Voyage')||!cities.includes(district)||offer()||
        !w.document.querySelector('#coast[data-shared="inside"]:not([hidden])'))return false;
      token=wrap({code:'city-'+district,token:root.crypto.randomUUID()});
      token.stationOwner=owner;
      return true;
    }catch{return false}
  }
  function transfer(w,line,code=''){
    try{
      const fromDream=route(w,'Dream');
      if(!fromDream&&!route(w,'Voyage'))return false;
      if(!validId(line.line)||!validId(line.cid)||!int(line.created))return false;
      const dest=fromDream?'Voyage':'Dream';
      const out={line:line.line,cid:line.cid,created:line.created,dest};
      if(!fromDream){
        // Observation references are never added to the v1 stamp catalog.
        // Their content is looked up under the same character and line in Dream.
        const observed=typeof code==='string'&&/^shore-(?:[0-9]|1[01])$/.test(code)&&
          line.tide?.notes?.some(item=>'shore-'+item.id===code);
        check(int(line.born)&&int(line.revision)&&(!code||all.has(code)||observed));
        Object.assign(out,{born:line.born,revision:line.revision,code});
      }
      queued=wrap(out);
      root.WarmthOS.nav(dest+'.html',{});
      return true;
    }catch{queued=null;return false}
  }
  function pending(page){
    if(!valid(queued))queued=null;
    if(!queued||queued.value.dest!==page)return null;
    const r={...queued.value};
    queued=null;
    return r;
  }
  root.YWVoyage=Object.freeze({open,catalog,offer,consume,present,fromStation,transfer,pending});
})(globalThis);
