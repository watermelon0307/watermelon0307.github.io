/* WARMTH STUDIO · shared script format, narrative rules and profile-bound
   direction. os_documents owns the revision history, trash and backup.
   A portable script contains no model, media, character or account handles. */
(function(root){
  'use strict';
  const format='warmth.stage/1';
  const sets=Object.freeze(['twilight','library','coast','sky','station','plain']);
  const feelings=Object.freeze(['neutral','happy','angry','sad','surprised','shy','relaxed','think']);
  const max=Object.freeze({roles:8,scenes:40,cues:240,lines:48,choices:6,bytes:128*1024});
  // The envelope may contain a full script plus a full side table.
  const maxEdition=max.bytes+64*1024+1024;
  const encode=new TextEncoder();
  function check(test,code='bad_script',status=400) {
    if (!test) throw Object.assign(new Error(code),{status});
  }
  function string(s,n,multiline=false) {
    check(typeof s==='string' && s.length<=n && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f\u202a-\u202e\u2066-\u2069]/u.test(s));
    check(multiline||!/[\n\r\t]/.test(s));
    return s;
  }
  const canon=s=>s.trim().normalize('NFKC').toLowerCase();
  function record(data,keys) {
    check(data && typeof data==='object' && !Array.isArray(data) && Object.keys(data).length===keys.length &&
      keys.every(k=>Object.hasOwn(data,k)));
    return data;
  }
  function array(value,min,limit) {
    check(Array.isArray(value)&&value.length>=min&&value.length<=limit);
    return value;
  }
  function code(id) {check(typeof id==='string'&&/^[a-zA-Z0-9_-]{1,64}$/.test(id));return id;}
  function unique(id,ids){check(!ids.has(code(id)));ids.add(id);return id;}
  const size=text=>{check(typeof text==='string'&&text.length<=max.bytes&&encode.encode(text).length<=max.bytes,'too_large');};
  // Saving a draft permits empty lines. A presentation or a portable import
  // additionally needs complete text and a terminating, reachable graph.
  function script(raw,playable=false) {
    if (typeof raw==='string') {
      size(raw);
      try {raw=JSON.parse(raw);} catch {check(false);}
    }
    record(raw,['format','roles','scenes']);
    check(raw.format===format);
    const ids=new Set(),names=new Set(),scenes=new Set();
    const roles=array(raw.roles,0,max.roles).map(x=>{
      record(x,['id','name','part']);
      const name=string(x.name,32);
      if (playable) check(canon(name)&&!names.has(canon(name)),'role_name');
      names.add(canon(name));
      return {id:unique(x.id,ids),name,part:string(x.part,220,true)};
    });
    let count=0;
    const frames=array(raw.scenes,1,max.scenes).map(s=>{
      record(s,['id','title','set','lines','exit','choices']);
      unique(s.id,scenes);
      const title=string(s.title,60);
      if (playable)check(title.trim(),'empty_scene');
      check(sets.includes(s.set) && ['next','end','choose'].includes(s.exit));
      const lines=array(s.lines,1,max.lines).map(l=>{
        check(++count<=max.cues,'max_lines');
        record(l,['role','feeling','text']);
        check(l.role===''||ids.has(l.role),'role_missing');
        check(feelings.includes(l.feeling));
        const text=string(l.text,600,true);
        if (playable)check(text.trim(),'empty_scene');
        return {role:l.role,feeling:l.feeling,text};
      });
      const seen=new Set();
      const choices=array(s.choices,0,s.exit==='choose'?max.choices:0).map(v=>{
        record(v,['caption','to']);
        const caption=string(v.caption,72);
        if(playable)check(canon(caption)&&!seen.has(canon(caption)),'bad_choice');
        seen.add(canon(caption));
        return {caption,to:v.to===''?'':code(v.to)};
      });
      if (playable&&s.exit==='choose')check(choices.length>=2,'bad_choice');
      return {id:s.id,title,set:s.set,lines,exit:s.exit,choices};
    });
    if (playable) {
      const path=new Set(),done=new Set();
      function visit(i) {
        check(i>=0&&i<frames.length,'bad_choice');
        if(done.has(i))return;
        check(!path.has(i),'loop');
        path.add(i);
        const s=frames[i];
        if (s.exit==='next'&&i+1<frames.length)visit(i+1);
        for(const choice of s.choices)visit(frames.findIndex(x=>x.id===choice.to));
        path.delete(i);
        done.add(i);
      }
      visit(0);
      check(done.size===frames.length,'unreachable');
    }
    const result={format,roles,scenes:frames};
    size(JSON.stringify(result));
    return result;
  }
  // A live showcase can use the public dialogue and stage directions.
  // Regenerate reference IDs so even hand-crafted private identifiers stay
  // local. Castings, role notes and rehearsal state never enter the payload.
  function projection(input){
    const story=script(input,true);
    const roles=new Map(story.roles.map((r,i)=>[r.id,'r'+(i+1)]));
    const scenes=new Map(story.scenes.map((s,i)=>[s.id,'s'+(i+1)]));
    const result={format,
      roles:story.roles.map(r=>({id:roles.get(r.id),name:r.name,part:''})),
      scenes:story.scenes.map(a=>({
        id:scenes.get(a.id),title:a.title,set:a.set,exit:a.exit,
        lines:a.lines.map(c=>({role:roles.get(c.role)||'',feeling:c.feeling,text:c.text})),
        choices:a.choices.map(o=>({caption:o.caption,to:scenes.get(o.to)}))
      }))
    };
    return script(result,true);
  }
  // Optional collaborative directions. Scene and role IDs are generated
  // by projection(). Each shareable field has a finite vocabulary. No
  // private ID, image locator, raw markup or unperformed branch is needed
  // to draw and score a frame.
  function production(input,views){
    const story=script(input,true),shared=projection(story);
    const settings=new Map(directions(story,views).map(row=>[row.id,row]));
    shared.cues=Object.fromEntries(story.scenes.map(({id},i)=>{
      const {art,figures:cast,id:ignored,...light}=settings.get(id)??visual(id);
      const paint=new Map(cast.map(r=>[r.role,r.figure]));
      const people=Object.fromEntries(story.roles.map((r,j)=>
        [shared.roles[j].id,paint.get(r.id)||'none']));
      return [shared.scenes[i].id,{...light,figures:people}];
    }));
    size(JSON.stringify(shared));
    return shared;
  }
  function splitProduction(raw){
    const directed=Object.hasOwn(raw||{},'cues');
    record(raw,['format','roles','scenes',...(directed?['cues']:[])]);
    const {cues,...data}=raw;
    const text=script(data,true);
    check(JSON.stringify(text)===JSON.stringify(projection(text)),'bad_script');
    if(!directed)return {script:text,visual:[]};
    size(JSON.stringify(raw));
    record(cues,text.scenes.map(s=>s.id));
    const views=text.scenes.map(({id})=>{
      const {figures:cast,...values}=record(cues[id],[...Object.keys(visualKeys),'figures']);
      record(cast,text.roles.map(r=>r.id));
      const actors=Object.entries(cast).filter(([,v])=>v!=='none').map(([role,figure])=>({role,figure}));
      return {...values,id,art:null,figures:actors};
    });
    return {script:text,visual:directions(text,views,true)};
  }
  function ready(data) {
    try {script(data,true);return null;} catch(e){return e.message;}
  }
  function sameActor(p,g) {
    return !!g && g.name===p.name && g.createdAt===p.created &&
      (Object.hasOwn(p,'actorKey') ? g.actorKey===p.actorKey : !g.requiresKey);
  }
  function cast(data,assignments,guest,strict) {
    const result=[],ids=new Set(),players=new Set();
    for (const p of array(assignments,0,max.roles)) {
      const has=!!p && Object.hasOwn(p,'actorKey');
      record(p,['role','cid','name','created','look',...(has?['actorKey']:[])]);
      if (has)check(typeof p.actorKey==='string' && /^[0-9a-f]{64}$/.test(p.actorKey),'bad_cast');
      check(data.roles.some(r=>r.id===p.role)&&!ids.has(p.role),'bad_cast');
      check(string(p.cid,160)&&string(p.name,240)&&Number.isSafeInteger(p.created)&&!players.has(p.cid),'bad_cast');
      check(p.look==='' || typeof p.look==='string'&&/^[a-f0-9]{32}$/.test(p.look),'bad_cast');
      ids.add(p.role);players.add(p.cid);
      const g=guest(p.cid);
      if(!sameActor(p,g)) {
        check(!strict,'role_permission',409);
        continue;
      }
      result.push({role:p.role,cid:p.cid,name:p.name,created:p.created,look:p.look,
        ...(g.actorKey?{actorKey:g.actorKey}:{})});
    }
    return result.sort((a,b)=>a.role<b.role?-1:1);
  }
  // Scene directions are private adjuncts to a stage script. Portable editions
  // never carry an album reference, a bookmark or a private actor assignment.
  const edition='warmth.story/1';
  const visualKeys=Object.freeze({
    frame:Object.freeze(['center','left','right','close','wide']),
    light:Object.freeze(['natural','warm','cyan','dusk','mono']),
    air:Object.freeze(['clear','rain','snow','leaves','glow']),
    tone:Object.freeze(['glass','paper','ink']),
    sound:Object.freeze(['mute','surf','shower','chimes','breeze'])
  });
  const figures=Object.freeze(['station','bell','cat','post']);
  const slotCount=6;
  function visual(id){
    return {id,frame:'center',light:'natural',air:'clear',tone:'glass',sound:'mute',art:null,figures:[]};
  }
  function directions(data,raw,portable=false){
    const seen=new Set(),settings=Object.keys(visualKeys);
    const items=array(raw,0,max.scenes).map(v=>{
      record(v,['id',...settings,'art',...(Object.hasOwn(v||{},'figures')?['figures']:[])]);
      check(data.scenes.some(s=>s.id===v.id),'bad_scene');
      unique(v.id,seen);
      const row=visual(v.id);
      for(const k of settings){
        check(visualKeys[k].includes(v[k]),'bad_scene');
        row[k]=v[k];
      }
      if(v.figures!==undefined){
        const used=new Set();
        row.figures=array(v.figures,0,max.roles).map(item=>{
          record(item,['role','figure']);
          check(data.roles.some(r=>r.id===item.role)&&figures.includes(item.figure),'bad_scene');
          return {role:unique(item.role,used),figure:item.figure};
        }).sort((a,b)=>a.role<b.role?-1:1);
      }
      if(v.art!==null){
        check(!portable,'private_art');
        const a=record(v.art,['id','mt','hash']);
        check(typeof a.id==='string'&&/^[A-Za-z0-9_-]{1,120}$/.test(a.id)&&
          Number.isSafeInteger(a.mt)&&a.mt>0&&typeof a.hash==='string'&&/^[a-f0-9]{64}$/.test(a.hash),'bad_art');
        row.art={id:a.id,mt:a.mt,hash:a.hash};
      }
      return row;
    });
    return items.filter(v=>v.art||v.figures.length||settings.some(k=>v[k]!==visualKeys[k][0]))
      .sort((a,b)=>a.id<b.id?-1:1);
  }
  function portable(data,raw) {
    const text=script(data);
    const views=directions(text,raw).map(x=>({...x,art:null}));
    return {format:edition,script:text,visual:directions(text,views,true)};
  }
  function unpack(raw,playable=true){
    if(typeof raw==='string'){
      check(raw.length<=maxEdition&&encode.encode(raw).length<=maxEdition,'too_large');
      try{raw=JSON.parse(raw);}catch{check(false);}
    }
    if(raw?.format!==edition)return {script:script(raw,playable),visual:[]};
    record(raw,['format','script','visual']);
    const story=script(raw.script,playable);
    return {script:story,visual:directions(story,raw.visual,true)};
  }
  // Only a previously visited position can be memorised. Recheck reachability
  // against the current script before resuming even a restored local backup.
  function checkpoint(data,raw) {
    const m=record(raw,['slot','name','at','path','line']);
    check(Number.isInteger(m.slot)&&m.slot>=0&&m.slot<slotCount&&Number.isSafeInteger(m.at)&&m.at>0,'bad_slot');
    const path=array(m.path,1,max.scenes);
    check(path[0]===0&&new Set(path).size===path.length,'bad_slot');
    path.forEach((x,i)=>{
      check(Number.isInteger(x)&&x>=0&&x<data.scenes.length,'bad_slot');
      if(!i)return;
      const prev=data.scenes[path[i-1]];
      check(prev.exit==='choose'?prev.choices.some(v=>v.to===data.scenes[x].id):prev.exit==='next'&&x===path[i-1]+1,'bad_slot');
    });
    check(Number.isInteger(m.line)&&m.line>=0&&m.line<data.scenes[path.at(-1)].lines.length,'bad_slot');
    return {slot:m.slot,name:string(m.name,32),at:m.at,path:path.slice(),line:m.line};
  }
  function slotsOf(data,raw){
    const seen=new Set();
    return array(raw,0,slotCount).map(v=>{
      const m=checkpoint(data,v);
      check(!seen.has(m.slot),'bad_slot');
      seen.add(m.slot);
      return m;
    }).sort((a,b)=>a.slot-b.slot);
  }
  function bookmark(data,old,slots,body,now){
    const {action,slot}=body;
    check(Number.isInteger(slot)&&slot>=0&&slot<slotCount,'bad_slot');
    const found=slots.find(x=>x.slot===slot);
    const position={...old,version:old.version+1};
    const other=slots.filter(x=>x.slot!==slot);
    if(action==='mark'){
      check(old.started&&!old.finished,'position_changed',409);
      if(found)check(body.confirm===true,'confirm_required',409);
      const mark=checkpoint(data,{slot,name:body.name,at:now,path:old.path,line:old.line});
      return {position,slots:slotsOf(data,[...other,mark])};
    }
    check(found,'bad_slot',409);
    check(body.confirm===true,'confirm_required',409);
    if(action==='erase')return {position,slots:other};
    check(action==='recall','bad_slot');
    return {position:{...position,started:true,finished:false,path:found.path.slice(),
      scene:found.path.at(-1),line:found.line},slots};
  }
  function initial(version=0,endings=[]) {
    return {version,scene:0,line:0,started:false,finished:false,path:[],endings};
  }
  function next(data,old,action,choice) {
    const v=old.version+1;
    if (action==='start') {
      const start=initial(v,old.endings);
      return {...start,started:true,path:[0]};
    }
    const s=data.scenes[old.scene];
    check(s&&s.lines[old.line]&&old.started&&!old.finished,'position_changed',409);
    const state={...old,version:v},last=state.line+1===s.lines.length;
    if (action==='choose') {
      check(last&&s.exit==='choose'&&Number.isInteger(choice)&&s.choices[choice],'bad_choice');
      state.scene=data.scenes.findIndex(row=>row.id===s.choices[choice].to);
    } else {
      check(action==='next','bad_choice');
      if (!last) return {...state,line:state.line+1};
      check(s.exit!=='choose','bad_choice');
      if(s.exit==='end'||old.scene+1===data.scenes.length) {
        return {...state,finished:true,endings:[...new Set([...state.endings,old.scene])]};
      }
      state.scene++;
    }
    state.path=[...old.path,state.scene];
    state.line=0;
    return state;
  }
  function open({db,current,files,guest,finished,now=Date.now}) {
    const live=()=>check(current()===true,'profile_changed',409);
    const one=id=>db.get('SELECT castings,position,last FROM os_stage WHERE doc=?',id);
    function book(id,data,rev){
      const saved=db.get('SELECT base,visual,slots FROM os_stage_story WHERE doc=?',id);
      const empty={visual:[],slots:[],detached:false};
      if(!saved)return empty;
      // Old clients may change a script without knowing about the side table.
      // Renames and moves do not add a revision body. Script changes do.
      if(saved.base>rev||db.get('SELECT 1 AS n FROM os_revisions WHERE doc=? AND rev>=? LIMIT 1',id,saved.base))
        return {...empty,detached:true};
      return {visual:directions(data,JSON.parse(saved.visual)),slots:slotsOf(data,JSON.parse(saved.slots)),detached:false};
    }
    function writeBook(id,rev,visual,slots){
      if(!visual.length&&!slots.length){
        db.run('DELETE FROM os_stage_story WHERE doc=?',id);
        return;
      }
      const text=JSON.stringify(visual),marks=JSON.stringify(slots);
      const bytes=encode.encode(text).length+encode.encode(marks).length;
      check(bytes<=64*1024,'too_large');
      db.run('INSERT OR REPLACE INTO os_stage_story(doc,base,visual,slots,size) VALUES(?,?,?,?,?)',id,rev,text,marks,bytes);
      files.checkCapacity();
    }
    function read(id) {
      live();
      const row=files.read(id);
      check(row.kind==='stage','missing_file',404);
      const data=script(row.body),entry=one(id);
      check(entry,'missing_file',404);
      const saved=JSON.parse(entry.castings);
      const actors=cast(data,saved,guest,false);
      return {id,title:row.title,rev:row.rev,updated:row.updated,script:data,cast:actors,
        ...book(id,data,row.rev),
        missing:saved.length-actors.length,position:JSON.parse(entry.position),issue:ready(data)};
    }
    function save(request) {
      live();
      const {id,title,rev,version}=request;
      const data=script(request.script);
      const castings=JSON.stringify(cast(data,request.cast,guest,true));
      const text=JSON.stringify(data);
      check(Number.isSafeInteger(rev)&&rev>=0&&Number.isSafeInteger(version)&&version>=0);
      const visual=request.visual===undefined?undefined:directions(data,request.visual);
      files.commitScript({id,title,text,rev},(old,sameText)=>{
        live();
        const saved=one(id);
        if (old) {
          check(saved,'missing_file',404);
          const before=book(id,sameText?data:script(files.read(id).body),old.rev);
          if(before.detached)check(request.resetBook===true,'book_changed',409);
          if(!sameText&&visual===undefined&&before.visual.length)check(false,'book_changed',409);
          const look=visual??before.visual;
          if(sameText&&saved.castings===castings&&!before.detached&&
            JSON.stringify(look)===JSON.stringify(before.visual))return false;
          const pos=JSON.parse(saved.position);
          check(version===pos.version,'position_changed',409);
          if(!sameText&&(pos.started||before.slots.length))check(request.reset===true,'confirm_required',409);
          db.run("UPDATE os_stage SET castings=?,position=?,last='' WHERE doc=?",castings,
            JSON.stringify(sameText?{...pos,version:version+1}:initial(version+1)),id);
          writeBook(id,rev+1,look,sameText?before.slots:[]);
        } else {
          check(!saved&&version===0);
          db.run("INSERT INTO os_stage(doc,castings,position,last) VALUES(?,?,?,'')",id,castings,JSON.stringify(initial()));
          if(visual?.length)writeBook(id,1,visual,[]);
        }
        return true;
      });
      return read(id);
    }
    function step(id,body) {
      live();
      const {rev,version,action,choice,key}=body;
      check(typeof key==='string'&&/^[0-9a-f-]{32,40}$/i.test(key));
      const admin=['mark','erase','recall'].includes(action);
      if(admin){
        check(Number.isInteger(body.slot)&&body.slot>=0&&body.slot<slotCount,'bad_slot');
        if(action==='mark')string(body.name,32);
      }
      const stamp=JSON.stringify(admin?[key,rev,version,action,body.slot,action==='mark'?body.name:null,body.confirm===true]:
        [key,rev,version,action,choice]);
      const result=db.tx(()=>{
        live();
        const row=files.read(id);
        check(row.kind==='stage'&&row.rev===rev,'file_changed',409);
        const entry=one(id);
        check(entry,'missing_file',404);
        const data=script(row.body,true);
        const old=JSON.parse(entry.position);
        const actors=cast(data,JSON.parse(entry.castings),guest,false);
        const bookData=book(id,data,row.rev);
        if(admin)check(!bookData.detached,'book_changed',409);
        if(entry.last===stamp)return {position:old,cast:actors,slots:bookData.slots,duplicate:true};
        check(version===old.version,'position_changed',409);
        if (action==='start'&&old.started&&!old.finished)check(body.reset===true,'confirm_required',409);
        const {position,slots}=admin?bookmark(data,old,bookData.slots,body,now()):
          {position:next(data,old,action,choice),slots:bookData.slots};
        if(admin&&action!=='recall')writeBook(id,rev,bookData.visual,slots);
        db.run('UPDATE os_stage SET position=?,last=? WHERE doc=?',JSON.stringify(position),stamp,id);
        live();
        return {position,cast:actors,slots};
      });
      if (!admin && !result.duplicate && result.position.finished) {
        try { finished?.(id,rev,result.position.version); } catch { /* progress committed */ }
      }
      return result;
    }
    // The virtual file service also hides every descendant of a trashed
    // folder. Never inspect or export scenes to count their costume uses.
    function lookUsage(cid,look) {
      live();
      check(typeof cid==='string' && cid && cid.length<=160 &&
        typeof look==='string' && /^[0-9a-f]{32}$/.test(look),'bad_cast');
      const actor=guest(cid);
      if (!actor)return null;
      const ids=new Set();
      for (const row of db.all('SELECT doc,castings FROM os_stage WHERE instr(castings,?)>0',look)) {
        let assignments;
        try { assignments=JSON.parse(row.castings); }
        catch { throw Error('cast_unavailable'); }
        if (array(assignments,0,max.roles).some(p=>p?.cid===cid && p.look===look && sameActor(p,actor)))
          ids.add(row.doc);
      }
      live();
      return ids.size ? files.stageTitles(ids) : [];
    }
    function festival(id,withCues=false){
      live();
      const row=files.read(id);
      check(row.kind==='stage'&&one(id),'missing_file',404);
      const body=script(row.body,true);
      if(!withCues)return {id,title:row.title,rev:row.rev,script:projection(body)};
      const staging=book(id,body,row.rev);
      check(!staging.detached,'book_changed',409);
      return {id,title:row.title,rev:row.rev,script:production(body,staging.visual)};
    }
    return Object.freeze({read,save,step,festival,lookUsage});
  }
  root.YWStage=Object.freeze({format,sets,feelings,max,script,ready,next,open,projection,production,splitProduction,
    edition,maxEdition,visualKeys,figures,visual,directions,portable,unpack,slotCount});
})(typeof globalThis!=='undefined'?globalThis:this);
