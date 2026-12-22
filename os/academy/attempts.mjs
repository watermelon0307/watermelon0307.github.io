// Timed practice in the profile's SQLite save. The browser view supplies
// choices, never answers, scores, clock values, file contents or privileges.
const integer=Number.isSafeInteger;
const token=x=>typeof x==='string'&&/^[0-9a-f]{32}$/.test(x);
const digest=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x);
const str=(s,max)=>typeof s==='string'&&s.length<=max;
const bytes=new TextEncoder();
function need(value,error='invalid_exam',status=400){
  if(!value)throw Object.assign(new Error(error),{status});
}
function keys(row,list) {
  need(row&&typeof row==='object'&&!Array.isArray(row)&&Object.keys(row).length===list.length&&
    list.every(name=>Object.hasOwn(row,name)));
}
const max=80,day=86400000;
const meta='id,lang,label,created,updated,due,closed,correct,total,answered,rev,review,file,todo';
const closed=r=>r.closed!==null;
function shuffle(values,random) {
  const shuffled=values.slice();
  for(let i=shuffled.length-1;i>0;i--){
    const pick=Math.floor(random()*(i+1));
    [shuffled[i],shuffled[pick]]=[shuffled[pick],shuffled[i]];
  }
  return shuffled;
}
function problem(q){
  const {id,c,q:stem,o:options,a:answer,e:explanation,ps:passage=''}=q;
  // A translated example disambiguates generated clozes ("She has ___ books"
  // can take "white", "new" and "many"). Snapshot this cue once when creating
  // the attempt. Old attempts already have final text and must not be rebuilt.
  const cue=c==='cloze' && q.v ? (q.hint??'') : '';
  need(str(stem,2500)&&stem.trim()&&str(cue,1200),'invalid_bank',409);
  const text=cue ? stem+'　（'+cue+'）' : stem;
  need(str(id,100)&&id&&str(c,40)&&str(text,2500)&&Array.isArray(options)&&
    options.length>=2&&options.length<=8&&options.every(o=>str(o,1200)&&o.trim())&&
    new Set(options).size===options.length&&integer(answer)&&answer>=0&&answer<options.length&&
    str(explanation,3500)&&str(passage,7000)&&(c!=='reading'||passage.trim()),'invalid_bank',409);
  return {id,c,text,options,answer,explanation,passage};
}
function choose(list,n,random) {
  // Round-robin across question types. Avoid showing the answer to a
  // translation by testing the same vocabulary item in the reverse direction.
  const groups=new Map(),words=new Set(),prompts=new Set(),chosen=[];
  for(const q of shuffle(list,random)){
    if(!groups.has(q.c))groups.set(q.c,[]);
    groups.get(q.c).push(q);
  }
  while(chosen.length<n){
    const previous=chosen.length;
    for(const bank of groups.values()){
      while(bank.length){
        const q=bank.pop(),word=q.v||q.id,stem=q.q+'\n'+(q.ps||'');
        if(words.has(word)||prompts.has(stem))continue;
        words.add(word);prompts.add(stem);chosen.push(problem(q));break;
      }
      if(chosen.length===n)break;
    }
    if(previous===chosen.length)break;
  }
  need(chosen.length===n,'short_bank',409);
  return chosen;
}
const empty=questions=>questions.map(q=>({...q,pick:null,flag:false}));
function validChoice(choice,q){
  return choice===null||integer(choice)&&choice>=0&&choice<q.options.length;
}
function readItems(row){
  let items;
  try{items=JSON.parse(row.items);}catch{}
  need(Array.isArray(items)&&items.length>0&&items.length<=18&&items.length===row.total,'bad_attempt',409);
  return items.map(q=>{
    need(q&&typeof q==='object','bad_attempt',409);
    const normalized=problem({id:q.id,c:q.c,q:q.text,o:q.options,a:q.answer,e:q.explanation,ps:q.passage});
    need(validChoice(q.pick,normalized)&&typeof q.flag==='boolean','bad_attempt',409);
    return {...normalized,pick:q.pick,flag:q.flag};
  });
}
const title=row=>row.label+'複習 · '+new Date(row.created).toISOString().slice(0,10)+' · '+row.id.slice(0,6);
function summary(row){
  return {id:row.id,lang:row.lang,label:row.label,rev:row.rev,created:row.created,updated:row.updated,
    total:row.total,answered:row.answered,due:row.due,closed:row.closed,correct:row.correct,
    review:!!row.review,file:!!row.file,todo:row.todo};
}
function view(row,now) {
  const publicPart=summary(row);
  const items=readItems(row);
  const done=closed(row);
  const details=items.map(({answer,explanation,...q})=>done?{...q,answer,explanation}:q);
  if(!done)return {...publicPart,now,items:details};
  const missed=items.filter(q=>q.pick!==q.answer);
  const body=[row.label+' · 模擬考',new Date(row.closed).toISOString(),
    '答對 '+row.correct+' / '+row.total,'未作答 '+(row.total-row.answered),'',
    ...items.flatMap((q,i)=>q.pick===q.answer&&!q.flag?[]:[
      (i+1)+'. '+q.text,...(q.passage?[q.passage]:[]),
      '我的選擇　'+(q.options[q.pick]??'未作答'),'答案　'+q.options[q.answer],q.explanation,''
    ])].join('\n');
  return {...publicPart,now,items:details,wrong:missed.length,
    share:{title:title(row),body,canFile:bytes.encode(body).length<=128*1024}};
}
export function open(host) {
  const {db,load,random=Math.random}=host;
  function clock(){
    need(host.current()&&host.writable(),'profile_changed',409);
    const now=host.now();
    need(integer(now)&&now>0,'clock',409);
    return now;
  }
  clock();
  db.tx(()=>{
    db.run(`CREATE TABLE IF NOT EXISTS os_assessments(
      id TEXT PRIMARY KEY,lang TEXT NOT NULL,label TEXT NOT NULL,created INTEGER NOT NULL,
      updated INTEGER NOT NULL,due INTEGER,closed INTEGER,total INTEGER NOT NULL,
      correct INTEGER,answered INTEGER NOT NULL,rev INTEGER NOT NULL,review INTEGER NOT NULL,
      file INTEGER NOT NULL,todo INTEGER,config TEXT NOT NULL,items TEXT NOT NULL)`);
    db.run('CREATE UNIQUE INDEX IF NOT EXISTS os_exam_open ON os_assessments(lang) WHERE closed IS NULL');
    db.run('CREATE INDEX IF NOT EXISTS os_exam_history ON os_assessments(lang,created DESC)');
  });
  function read(id) {
    const row=db.get('SELECT * FROM os_assessments WHERE id=?',id);
    need(row,'missing_exam',404);
    return row;
  }
  function fresh(row,rev) {
    need(row.rev===rev,'exam_changed',409);
  }
  function finish(row,at) {
    if(closed(row))return row;
    const items=readItems(row);
    const score=items.filter(q=>q.pick===q.answer).length;
    db.run('UPDATE os_assessments SET closed=?,updated=?,correct=?,rev=rev+1 WHERE id=? AND rev=? AND closed IS NULL',
      at,at,score,row.id,row.rev);
    return read(row.id);
  }
  function expire(row,at) {
    return !closed(row)&&row.due!==null&&row.due<=Math.max(at,row.updated)?finish(row,row.due):row;
  }
  function language(code){
    need(typeof code==='string'&&/^[a-z]{2}$/.test(code)&&Object.hasOwn(host.courses,code),'unknown_course');
    const entry=host.courses[code];
    need(str(entry.n,25)&&entry.n&&digest(entry.digest),'invalid_bank',409);
    return entry;
  }
  function history(req){
    keys(req,['op','lang']);
    const course=language(req.lang);
    return db.tx(()=>{
      const now=clock();
      const pending=db.get('SELECT id FROM os_assessments WHERE lang=? AND closed IS NULL',req.lang);
      if(pending)expire(read(pending.id),now);
      const rows=db.all(`SELECT ${meta} FROM os_assessments WHERE lang=? ORDER BY closed IS NULL DESC,created DESC,id DESC LIMIT ?`,req.lang,max);
      return {lang:req.lang,label:course.n,now,rows:rows.map(summary),limit:max,
        count:db.get('SELECT COUNT(*) AS n FROM os_assessments').n};
    });
  }
  async function begin(req,signal) {
    keys(req,['op','id','lang','minutes','size','from']);
    need(token(req.id)&&[0,5,15].includes(req.minutes));
    const entry=language(req.lang),retry=req.from!==null;
    need(retry?token(req.from)&&req.size===0:[6,12,18].includes(req.size));
    const config=JSON.stringify([req.lang,req.minutes,req.size,req.from]);
    function existing() {
      const prior=db.get('SELECT * FROM os_assessments WHERE id=?',req.id);
      if(!prior)return;
      need(prior.config===config,'exam_changed',409);
      const now=clock();
      return view(expire(prior,now),now);
    }
    const previous=db.tx(existing);
    if(previous)return previous;
    const bank=retry?null:await load(req.lang,entry,signal);
    return db.tx(()=>{
      const now=clock();
      need(!signal?.aborted,'cancelled',409);
      const result=existing();
      if(result)return result;
      const open=db.get('SELECT id FROM os_assessments WHERE lang=? AND closed IS NULL',req.lang);
      if(open)need(closed(expire(read(open.id),now)),'attempt_open',409);
      need(db.get('SELECT COUNT(*) AS n FROM os_assessments').n<max,'exam_limit',409);
      let questions;
      if(retry){
        const prior=read(req.from);
        need(prior.lang===req.lang&&closed(prior),'exam_changed',409);
        questions=shuffle(readItems(prior).filter(q=>q.pick!==q.answer),random);
        need(questions.length>0,'short_bank',409);
      }else{
        need(bank.id===req.lang&&bank.digest===entry.digest,'bank_changed',409);
        const list=bank.chs.filter(c=>c.free===true&&!c.legacy).flatMap(c=>c.q);
        questions=choose(list,req.size,random);
      }
      const items=JSON.stringify(empty(questions));
      need(bytes.encode(items).length<=192*1024,'invalid_bank',409);
      db.run(`INSERT INTO os_assessments(id,lang,label,created,updated,due,total,answered,rev,review,file,config,items)
              VALUES(?,?,?,?,?,?,?,0,1,?,0,?,?)`,
        req.id,req.lang,entry.n,now,now,req.minutes?now+req.minutes*60000:null,questions.length,Number(retry),config,items);
      return view(read(req.id),now);
    });
  }
  function share(req,row,now){
    keys(req,['op','id','rev','target','confirm','due']);
    need(closed(row)&&req.confirm===true,'confirmation',409);
    const task=req.target==='todo';
    need(task?integer(req.due):req.target==='file'&&req.due===null);
    if(task?row.todo!==null:row.file){
      if(task)need(row.todo===req.due,'exam_changed',409);
      return view(row,now);
    }
    fresh(row,req.rev);
    const {share}=view(row,now),id='exam_'+row.id;
    if(task){
      need(req.due>=now+30000&&req.due<=now+366*day,'invalid_due');
      host.remind(id,{title:share.title,dueAt:req.due});
      db.run('UPDATE os_assessments SET todo=?,updated=?,rev=rev+1 WHERE id=?',req.due,now,row.id);
    }else{
      need(share.canFile,'out_of_space',409);
      host.files.write({op:'create',kind:'text',id,title:share.title,text:share.body});
      db.run('UPDATE os_assessments SET file=1,updated=?,rev=rev+1 WHERE id=?',now,row.id);
    }
    return view(read(row.id),now);
  }
  function act(req) {
    const now=clock();
    need(token(req.id));
    const row=expire(read(req.id),now);
    if(req.op==='get'){
      keys(req,['op','id']);return view(row,now);
    }
    need(integer(req.rev)&&req.rev>=1);
    if(req.op==='mark') {
      keys(req,['op','id','rev','index','pick','flag']);
      if(closed(row))return view(row,now);
      const items=readItems(row);
      need(integer(req.index)&&req.index>=0&&req.index<items.length);
      const item=items[req.index];
      need(validChoice(req.pick,item)&&typeof req.flag==='boolean');
      // One lost acknowledgement can be retried without a second write.
      if(item.pick===req.pick&&item.flag===req.flag&&[req.rev,req.rev+1].includes(row.rev))
        return view(row,now);
      fresh(row,req.rev);
      need(row.updated<=now+30000,'clock',409);
      item.pick=req.pick;item.flag=req.flag;
      db.run('UPDATE os_assessments SET items=?,answered=?,updated=?,rev=rev+1 WHERE id=? AND rev=?',
        JSON.stringify(items),items.filter(q=>q.pick!==null).length,Math.max(now,row.updated),row.id,req.rev);
      return view(read(row.id),now);
    }
    if(req.op==='finish'||req.op==='remove'){
      keys(req,['op','id','rev','confirm']);
      need(req.confirm===true,'confirmation',409);
      if(req.op==='finish'&&closed(row))return view(row,now);
      fresh(row,req.rev);
      if(req.op==='finish')return view(finish(row,Math.max(row.updated,now)),now);
      db.run('DELETE FROM os_assessments WHERE id=? AND rev=?',row.id,row.rev);
      return {removed:true,id:row.id};
    }
    if(req.op==='share')return share(req,row,now);
    need(false);
  }
  return Object.freeze({async request(req,signal){
    clock();
    need(req&&typeof req.op==='string'&&!signal?.aborted);
    if(req.op==='history')return history(req);
    if(req.op==='begin')return begin(req,signal);
    return db.tx(()=>act(req));
  }});
}
