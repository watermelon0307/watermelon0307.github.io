/* WARMTH STUDIO · shared script format, narrative rules and profile-bound
   direction. os_documents owns the revision history, trash and backup.
   A portable script contains no model, media, character or account handles. */
(function(root){
  'use strict';
  const format='warmth.stage/1';
  const sets=Object.freeze(['twilight','library','coast','sky','station','plain']);
  const feelings=Object.freeze(['neutral','happy','angry','sad','surprised','shy','relaxed','think']);
  const max=Object.freeze({roles:8,scenes:40,cues:240,lines:48,choices:6,bytes:128*1024});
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
  function ready(data) {
    try {script(data,true);return null;} catch(e){return e.message;}
  }
  function cast(data,assignments,guest,strict) {
    const result=[],ids=new Set(),players=new Set();
    for (const p of array(assignments,0,max.roles)) {
      record(p,['role','cid','name','created','look']);
      check(data.roles.some(r=>r.id===p.role)&&!ids.has(p.role),'bad_cast');
      check(string(p.cid,160)&&string(p.name,240)&&Number.isSafeInteger(p.created)&&!players.has(p.cid),'bad_cast');
      check(p.look==='' || typeof p.look==='string'&&/^[a-f0-9]{32}$/.test(p.look),'bad_cast');
      ids.add(p.role);players.add(p.cid);
      const g=guest(p.cid);
      if(!g || g.name!==p.name || g.createdAt!==p.created) {
        check(!strict,'role_permission',409);
        continue;
      }
      result.push({role:p.role,cid:p.cid,name:p.name,created:p.created,look:p.look});
    }
    return result.sort((a,b)=>a.role<b.role?-1:1);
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
  function open({db,current,files,guest,finished}) {
    const live=()=>check(current()===true,'profile_changed',409);
    const one=id=>db.get('SELECT castings,position,last FROM os_stage WHERE doc=?',id);
    function read(id) {
      live();
      const row=files.read(id);
      check(row.kind==='stage','missing_file',404);
      const data=script(row.body),entry=one(id);
      check(entry,'missing_file',404);
      const saved=JSON.parse(entry.castings);
      const actors=cast(data,saved,guest,false);
      return {id,title:row.title,rev:row.rev,updated:row.updated,script:data,cast:actors,
        missing:saved.length-actors.length,position:JSON.parse(entry.position),issue:ready(data)};
    }
    function save(request) {
      live();
      const {id,title,rev,version}=request;
      const data=script(request.script);
      const castings=JSON.stringify(cast(data,request.cast,guest,true));
      const text=JSON.stringify(data);
      check(Number.isSafeInteger(rev)&&rev>=0&&Number.isSafeInteger(version)&&version>=0);
      files.commitScript({id,title,text,rev},(old,sameText)=>{
        live();
        const saved=one(id);
        if (old) {
          check(saved,'missing_file',404);
          if(sameText&&saved.castings===castings)return false;
          const pos=JSON.parse(saved.position);
          check(version===pos.version,'position_changed',409);
          if(!sameText&&pos.started)check(request.reset===true,'confirm_required',409);
          db.run("UPDATE os_stage SET castings=?,position=?,last='' WHERE doc=?",castings,
            JSON.stringify(sameText?{...pos,version:version+1}:initial(version+1)),id);
        } else {
          check(!saved&&version===0);
          db.run("INSERT INTO os_stage(doc,castings,position,last) VALUES(?,?,?,'')",id,castings,JSON.stringify(initial()));
        }
        return true;
      });
      return read(id);
    }
    function step(id,body) {
      live();
      const {rev,version,action,choice,key}=body;
      check(typeof key==='string'&&/^[0-9a-f-]{32,40}$/i.test(key));
      const stamp=JSON.stringify([key,rev,version,action,choice]);
      const result=db.tx(()=>{
        live();
        const row=files.read(id);
        check(row.kind==='stage'&&row.rev===rev,'file_changed',409);
        const entry=one(id);
        check(entry,'missing_file',404);
        const data=script(row.body,true);
        const old=JSON.parse(entry.position);
        const actors=cast(data,JSON.parse(entry.castings),guest,false);
        if(entry.last===stamp)return {position:old,cast:actors,duplicate:true};
        check(version===old.version,'position_changed',409);
        if (action==='start'&&old.started&&!old.finished)check(body.reset===true,'confirm_required',409);
        const position=next(data,old,action,choice);
        db.run('UPDATE os_stage SET position=?,last=? WHERE doc=?',JSON.stringify(position),stamp,id);
        live();
        return {position,cast:actors};
      });
      if (!result.duplicate && result.position.finished) {
        try { finished?.(id,rev,result.position.version); } catch { /* progress committed */ }
      }
      return result;
    }
    function festival(id){
      live();
      const row=files.read(id);
      check(row.kind==='stage'&&one(id),'missing_file',404);
      return {id,title:row.title,rev:row.rev,script:projection(row.body)};
    }
    return Object.freeze({read,save,step,festival});
  }
  root.YWStage=Object.freeze({format,sets,feelings,max,script,ready,next,open,projection});
})(typeof globalThis!=='undefined'?globalThis:this);
