/* WARMTH OS · one task list for Settings, Workspace and role tools.
   No provider, network, calendar export or notification calls in this layer.
   Existing rows keep their exact schema, including portable cloud saves. */
(function(root){
  'use strict';
  const fail=(status,msg)=>{throw Object.assign(Error(msg),{status});};
  const exists="SELECT 1 FROM sqlite_master WHERE type='table' AND name='yw_todo_revisions'";
  const schema=`CREATE TABLE IF NOT EXISTS yw_todo_revisions (
    id TEXT PRIMARY KEY, rev INTEGER NOT NULL, completed INTEGER NOT NULL, removed_at INTEGER)`;
  const conflict=()=>fail(409,'待辦已變更，請核對最新內容再操作。');
  function clean(v,max){
    if(typeof v!=='string' || v.length>max || /[\u0000\p{Cs}\u202a-\u202e\u2066-\u2069]/u.test(v))fail(400,'待辦文字格式不正確或超過長度上限。');
    return v;
  }
  function title(v){
    const t=clean(v,120).trim();
    if(!t || /[\p{Cc}\u2028\u2029]/u.test(t))fail(400,'請寫下一行待辦標題。');
    return t;
  }
  function date(v){
    if(v==null || v==='')return null;
    const invalid=()=>fail(400,'請檢查待辦時間。');
    if(typeof v==='string'){
      // Accept ISO dates and the local datetime control used by prior clients.
      // The Date parser alone rolls Feb 30 and skipped local hours forward.
      const m=/^(\d{4})-(\d{2})-(\d{2})(?:T([01]\d|2[0-3]):([0-5]\d)(?::([0-5]\d)(?:\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})?)?$/.exec(v);
      if(!m || +m[2]<1 || +m[2]>12 || +m[3]<1 || +m[3]>new Date(Date.UTC(+m[1],+m[2],0)).getUTCDate())invalid();
      if(m[4] && !m[7]){
        const d=new Date(v);
        if(d.getFullYear()!==+m[1] || d.getMonth()+1!==+m[2] || d.getDate()!==+m[3] ||
           d.getHours()!==+m[4] || d.getMinutes()!==+m[5])invalid();
      }
    }else if(!Number.isSafeInteger(v))invalid();
    const n=new Date(v).getTime();
    if(!Number.isSafeInteger(n)||n<=0||n>=Date.UTC(10000,0,1))invalid();
    return n;
  }
  // Keep the established private prefix. Other builds that know private
  // note-derived tasks will still exclude an appointment from role sharing
  // and automatic subscriptions. No room id or member id in the task key.
  function meetingMinutes(id){
    const m=typeof id==='string'&&/^td_note_meet_(15|30|45|60|90|120|150|180)_(?:[a-f0-9]{48}|merge_[a-f0-9]{40}|copy_[a-f0-9]{32})$/.exec(id);
    return m?Number(m[1]):null;
  }
  function open({db,current,now,createId,item,hash,changed}){
    const active=()=>{if(!current())fail(409,'使用中的身分已變更，請重新開啟待辦。');};
    const snapshot=(t,rev=0)=>({...t,revision:hash(JSON.stringify(
      [t.id,t.title,t.note,t.dueAt,t.doneAt,t.createdBy,t.createdAt,rev]))});
    function select(id){
      const row=db.get('SELECT * FROM todos WHERE id=?',id);
      if(!row)return null;
      const state=db.get(exists)&&db.get('SELECT * FROM yw_todo_revisions WHERE id=?',id);
      const rev=state?.rev??0;
      if(!Number.isSafeInteger(rev)||rev<0||rev>=Number.MAX_SAFE_INTEGER)conflict();
      return {task:snapshot(item(row),rev),rev,completed:!!state?.completed||row.done_at!=null};
    }
    function list(){
      active();
      const versioned=!!db.get(exists);
      const extra=versioned?'r.rev AS prior':'0 AS prior',join=versioned?' LEFT JOIN yw_todo_revisions r ON r.id=t.id':'';
      return db.all('SELECT t.*,'+extra+' FROM todos t'+join+
        ' ORDER BY t.done_at IS NOT NULL,COALESCE(t.due_at,9e15),t.created_at,t.id')
        .map(r=>snapshot(item(r),r.prior??0));
    }
    // Narrow read models for the interactive views. Do not hash, send or
    // render an entire archive to show eight tasks or one notification.
    function query(input){
      active();
      const bad=()=>fail(400,'請核對待辦查詢條件。');
      if(!input || typeof input!=='object' || Array.isArray(input))bad();
      const type=input.view;
      const allowed=type==='settings'?['text','pending','finished','expand']:
        type==='workspace'?['pins']:type==='agent'?['preview']:type==='notify'?['since','tracked','preview','inclusive']:type==='record'?['id']:type==='count'?[]:null;
      if(!allowed || Object.keys(input).some(k=>k!=='view' && !allowed.includes(k)))bad();
      const validId=v=>typeof v==='string' && v.length>0 && v.length<=160 && !/[\p{Cc}\p{Cs}]/u.test(v);
      if(type==='count')return {openTotal:db.get('SELECT count(*) AS n FROM todos WHERE done_at IS NULL').n};
      if(type==='record'){
        if(!validId(input.id))bad();
        const task=read(input.id);
        return {todos:task?[task]:[]};
      }
      if(type==='agent'){
        if(typeof input.preview!=='boolean')bad();
        const totals=db.get('SELECT count(*) AS total,count(CASE WHEN due_at<=? THEN 1 END) AS due FROM todos WHERE done_at IS NULL',now()+1800000);
        const todos=input.preview?db.all('SELECT title FROM todos WHERE done_at IS NULL ORDER BY COALESCE(due_at,9e15),created_at,id LIMIT 6'):[];
        return {...totals,todos};
      }
      if(type==='notify'){
        const {since,tracked=[],preview=false,inclusive=false}=input;
        if(!Number.isSafeInteger(since)||since<0||typeof preview!=='boolean'||typeof inclusive!=='boolean' ||
           !Array.isArray(tracked)||tracked.length>100||!tracked.every(validId))bad();
        // Only display fields requested by the device. A note is never a preview.
        const columns="id,created_by AS createdBy,created_at AS createdAt"+(preview?",title,due_at AS dueAt":"");
        const sql="SELECT "+columns+" FROM todos WHERE done_at IS NULL AND created_by<>'user' AND ";
        const todos=db.all(sql+"created_at"+(inclusive?">=":">")+"? ORDER BY created_at DESC,id LIMIT 100",since);
        const visible=tracked.length?db.all(sql+"id IN ("+tracked.map(()=>'?').join(',')+")",...tracked):[];
        return {todos,visible};
      }
      const {text='',pending=0,finished=0,expand=false,pins=[]}=input;
      if(!Array.isArray(pins) || pins.length>24 || !pins.every(validId) ||
         ![pending,finished].every(n=>Number.isSafeInteger(n)&&n>=0) || typeof expand!=='boolean')bad();
      const term=clean(text,120).trim();
      const search=term?" WHERE (instr(lower(title),lower(?))>0 OR instr(lower(coalesce(note,'')),lower(?))>0)":"";
      const args=term?[term,term]:[];
      const totals=db.get('SELECT count(*) AS n,count(done_at) AS done FROM todos'+search,...args);
      const n=totals.n-totals.done,done=totals.done;
      const openTotal=term?db.get('SELECT count(*) AS n FROM todos WHERE done_at IS NULL').n:n;
      const size=type==='workspace'?8:20;
      const clamp=(p,count)=>Math.max(0,Math.min(p,Math.ceil(count/size)-1));
      const openPage=clamp(pending,n),donePage=clamp(finished,done);
      const versioned=!!db.get(exists);
      const table=versioned?'todos t LEFT JOIN yw_todo_revisions r ON r.id=t.id':'todos t';
      const cols=versioned?'t.*,r.rev AS prior':'t.*,0 AS prior';
      const rows=(suffix,values)=>db.all('SELECT '+cols+' FROM '+table+' '+suffix,...values)
        .map(r=>snapshot(item(r),r.prior??0));
      function fetchPage(isDone,page) {
        const order=isDone?'done_at DESC,t.id':'coalesce(due_at,9e15),created_at,t.id';
        const where=search+(search?' AND ':' WHERE ')+(isDone?'done_at IS NOT NULL':'done_at IS NULL');
        return rows(where+' ORDER BY '+order+' LIMIT ? OFFSET ?',[...args,size,page*size]);
      }
      const tasks=n?fetchPage(false,openPage):[];
      if(done && expand)tasks.push(...fetchPage(true,donePage));
      const extra=[...new Set(pins)].filter(id=>!tasks.some(t=>t.id===id));
      if(extra.length)tasks.push(...rows('WHERE t.id IN ('+extra.map(()=>'?').join(',')+')',extra));
      return {todos:tasks,size,open:n,openTotal,done,openPage,donePage};
    }
    function write(work){
      active();
      const r=db.tx(()=>{
        const value=work();
        active();
        return value;
      });
      if(r.changed)try{changed(r.task,r.dated);}catch{ /* the row is durable */ }
      return r;
    }
    function add(data,{eventKey,operationId,noteCopy=false,meetingMinutes:minutes}={}){
      if(minutes!==undefined && (!noteCopy || ![15,30,45,60,90,120,150,180].includes(minutes)))conflict();
      if(typeof noteCopy!=='boolean' || (noteCopy && (!operationId||eventKey!==undefined||data.createdBy!==undefined)))conflict();
      const {dueAt,createdBy='user'}=data;
      if(eventKey!==undefined && (operationId!==undefined || typeof eventKey!=='string' || !/^[a-z0-9_-]{1,72}$/i.test(eventKey)))fail(400,'活動代碼不正確。');
      if(operationId!==undefined && (typeof operationId!=='string'|| !/^[a-f0-9]{32}$/.test(operationId)))fail(400,'請重新加入待辦。');
      const prefix=minutes?'td_note_meet_'+minutes+'_copy_':noteCopy?'td_note_copy_':'td_add_';
      const id=eventKey?'td_event_'+eventKey:operationId?prefix+operationId:createId();
      const text=title(data.title),note=clean(data.note??'',500),due=date(dueAt);
      return write(()=>{
        const old=select(id)?.task;
        if(old){
          if((operationId || eventKey) && old.createdBy===createdBy && old.title===text && old.note===note && old.dueAt===due)
            return {task:{...old,duplicate:true},changed:false};
          if(eventKey)fail(409,'event_changed');
          return conflict();
        }
        // Keep only a short, content-free deletion marker for retried
        // manual submissions. A lost response cannot recreate a deleted row.
        if(operationId && db.get(exists) && db.get('SELECT 1 FROM yw_todo_revisions WHERE id=?',id))conflict();
        const at=now();
        db.run('INSERT INTO todos(id,title,note,due_at,created_by,created_at) VALUES(?,?,?,?,?,?)',
          id,text,note,due,createdBy,at);
        return {task:select(id).task,changed:true,dated:due!==null};
      }).task;
    }
    // Select in bounded chunks, including revision-only removals. Only
    // metadata and comparison flags are returned to the Notes adapter.
    function noteStates(rows){
      active();
      const states=new Map();
      const tracked=!!db.get(exists);
      for(let i=0;i<rows.length;i+=192){
        const ids=rows.slice(i,i+192).map(r=>r.id);
        const where=' WHERE id IN ('+ids.map(()=>'?').join(',')+')';
        if(tracked)for(const v of db.all('SELECT id,rev,removed_at FROM yw_todo_revisions'+where,...ids)){
          states.set(v.id,{status:'removed',rev:v.rev,removed:v.removed_at});
        }
        for(const t of db.all('SELECT id,title,due_at,done_at,created_by FROM todos'+where,...ids)){
          states.set(t.id,{row:t});
        }
      }
      return rows.map(({id,title,dueAt})=>{
        const v=states.get(id);
        if(!v)return {state:'ready'};
        if(v.row){
          const t=v.row;
          return {state:t.done_at!=null?'done':t.title===title&&t.due_at===dueAt&&t.created_by==='user'?'linked':'edited'};
        }
        if(!Number.isSafeInteger(v.rev)||v.rev<0||!Number.isSafeInteger(v.removed)||v.removed<0)conflict();
        return {state:'removed',rev:v.rev,removed:v.removed};
      });
    }
    // All-or-nothing creation. A fresh review may explicitly bring back a
    // removed source. Its previous revision must never become current again.
    function addFromNote(rows,check){return addPrivate(rows,check,false);}
    function addMeeting(row,check){return addPrivate([row],check,true);}
    // Calendar copies share the private task namespace. An event cannot be
    // added twice by changing the UID or by issuing a new export of a task.
    function calendarStates(rows){
      const prior=noteStates(rows);
      if(!rows.length)return prior;
      const values=rows.map(()=>'(?,?)').join(',');
      // The iCalendar exporter drops fractional seconds. Match its precision
      // so a round trip cannot recreate a task with its milliseconds missing.
      const hits=db.all("SELECT DISTINCT title,due_at-due_at%1000 AS due_at FROM todos WHERE created_by='user' "+
        "AND (title,due_at-due_at%1000) IN (VALUES "+values+")",...rows.flatMap(r=>[r.title,r.dueAt]));
      const key=(n,t)=>JSON.stringify([n,t]);
      const existing=new Set(hits.map(t=>key(t.title,t.due_at)));
      return prior.map((v,i)=>
        (v.state==='ready'||v.state==='removed')&&existing.has(key(rows[i].title,rows[i].dueAt))?
          {state:'exists'}:v);
    }
    function addFromCalendar(rows,check){return addPrivate(rows,check,false,true);}
    function addPrivate(rows,check,meeting,calendar=false){
      active();
      if(!Array.isArray(rows)||rows.length<1||rows.length>20||
        new Set(rows.map(r=>r?.id)).size!==rows.length||typeof check!=='function')conflict();
      const prepared=rows.map(r=>{
        if(!r || typeof r.id!=='string')conflict();
        if(calendar){
          if(!/^td_note_ics_[a-f0-9]{48}$/.test(r.id)||!Number.isSafeInteger(r.dueAt)||r.dueAt%1000)conflict();
        }else if(meeting){
          if(!meetingMinutes(r.id)||!/_\d+_[a-f0-9]{48}$/.test(r.id)||!Number.isSafeInteger(r.dueAt))conflict();
        }else if(!/^td_note_[a-f0-9]{48}$/.test(r.id))conflict();
        return {id:r.id,title:title(r.title),dueAt:date(r.dueAt)};
      });
      if(calendar&&new Set(prepared.map(r=>JSON.stringify([r.title,r.dueAt]))).size!==prepared.length)conflict();
      const first=db.tx(()=>{
        const prior=calendar?calendarStates(prepared):noteStates(prepared);
        const at=now();
        for(let i=0;i<prepared.length;i++){
          const {state,rev,removed}=prior[i],expected=rows[i].prior;
          if(!expected||expected.state!==state||!['ready','removed'].includes(state))conflict();
          const r=prepared[i];
          if(state==='removed'){
            if(rev!==expected.rev||removed!==expected.removed||rev>=Number.MAX_SAFE_INTEGER-1)conflict();
            db.run('UPDATE yw_todo_revisions SET rev=rev+1,completed=0,removed_at=NULL WHERE id=?',r.id);
          }
          db.run("INSERT INTO todos(id,title,note,due_at,created_by,created_at) VALUES(?,?,'',?,'user',?)",
            r.id,r.title,r.dueAt,at);
        }
        active();
        if(check()!==true)conflict();
        return select(prepared[0].id).task;
      });
      const scheduled=prepared.filter(r=>r.dueAt!=null).length;
      // One refresh for the board and one for the dated view regardless of
      // the batch size. User-authored rows never start character replies.
      try{changed(first,scheduled>0);}catch{ /* row already committed */ }
      return {created:prepared.length,scheduled};
    }
    function update(id,patch){
      if(!patch||typeof patch!=='object'||Array.isArray(patch)||
        !['done','title','note','due'].some(k=>Object.hasOwn(patch,k)) ||
        Object.keys(patch).some(k=>!['done','title','note','due','revision'].includes(k)) ||
        (Object.hasOwn(patch,'done')&&typeof patch.done!=='boolean'))fail(400,'請檢查要修改的欄位。');
      return write(()=>{
        const r=select(id);
        if(!r)fail(404,'找不到這件待辦。');
        const t=r.task, wasDone=t.doneAt!=null;
        const next=patch.title===undefined?t.title:title(patch.title);
        const note=patch.note===undefined?t.note:clean(patch.note,500);
        const due=patch.due===undefined?t.dueAt:date(patch.due);
        const done=patch.done===undefined?wasDone:patch.done;
        // Already applied, including a retry carrying the old revision.
        if(done===wasDone && t.title===next && note===t.note && due===t.dueAt)
          return {task:{...t,duplicate:true},changed:false};
        if(patch.revision!==undefined && patch.revision!==t.revision)conflict();
        const completed=done&&!wasDone;
        db.run(schema);
        db.run('UPDATE todos SET title=?,note=?,due_at=?,done_at=? WHERE id=?',
          next,note,due,done?(t.doneAt??now()):null,id);
        db.run('INSERT OR REPLACE INTO yw_todo_revisions(id,rev,completed) VALUES(?,?,?)',
          id,r.rev+1,Number(done||r.completed));
        return {task:select(id).task,changed:true,first:completed&&!r.completed,dated:t.dueAt!==null||due!==null};
      });
    }
    function remove(id,revision){
      const r=write(()=>{
        const record=select(id);
        if(!record)return {changed:false};
        if(revision!==undefined && record.task.revision!==revision)conflict();
        db.run('DELETE FROM todos WHERE id=?',id);
        if(id.startsWith('td_add_')||id.startsWith('td_note_')){
          const at=now();
          db.run(schema);
          db.run('INSERT OR REPLACE INTO yw_todo_revisions(id,rev,completed,removed_at) VALUES(?,?,0,?)',id,record.rev+1,at);
          db.run('DELETE FROM yw_todo_revisions WHERE removed_at IS NOT NULL AND removed_at<?',at-30*864e5);
        }else if(db.get(exists))db.run('DELETE FROM yw_todo_revisions WHERE id=?',id);
        return {task:record.task,changed:true,dated:record.task.dueAt!==null};
      });
      return {ok:true,...(!r.changed?{duplicate:true}:{})};
    }
    function read(id){active();return select(id)?.task??null;}
    return Object.freeze({list,query,add,update,remove,read,noteStates,addFromNote,addMeeting,calendarStates,addFromCalendar});
  }
  const api=Object.freeze({open,meetingMinutes});
  if(typeof module==='object'&&module.exports)module.exports=api;
  else root.YWTaskList=api;
})(globalThis);
