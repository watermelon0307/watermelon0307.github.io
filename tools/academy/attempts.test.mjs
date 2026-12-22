import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {DatabaseSync} from 'node:sqlite';
import {randomBytes} from 'node:crypto';
import '../../yw-files.js';
import questions from '../../os/academy/questions.js';
import {open} from '../../os/academy/attempts.mjs';
globalThis.window=globalThis;
await import('../../os/academy-index.js');
await import('../../os/academy-data.js');
const courses=globalThis.AcademyIndex;
const library=questions.library(globalThis.AcademyData);
const id=()=>randomBytes(16).toString('hex');
const raw=name=>readFile(new URL('../../os/academy/'+name+'.json',import.meta.url),'utf8');
async function load(lang,entry){
  const data=await questions.read(new Response(await raw(lang)),lang,entry);
  return {...library.lessons(lang,data),digest:entry.digest};
}
const create=(params={})=>({op:'begin',id:id(),lang:'en',minutes:5,size:12,from:null,...params});
const mark=(x,index,pick,flag=false)=>({op:'mark',id:x.id,rev:x.rev,index,pick,flag});
const finish=x=>({op:'finish',id:x.id,rev:x.rev,confirm:true});
const get=x=>({op:'get',id:x.id});
const file=x=>({op:'share',id:x.id,rev:x.rev,target:'file',due:null,confirm:true});
const task=(x,due)=>({...file(x),target:'todo',due});
function fixture(t,loader=load) {
  const raw=new DatabaseSync(':memory:');
  t.after(()=>raw.close());
  const state={now:Date.now(),current:true,writable:true};
  let seq=0;
  const db={
    get:(q,...p)=>raw.prepare(q).get(...p),all:(q,...p)=>raw.prepare(q).all(...p),run:(q,...p)=>raw.prepare(q).run(...p),
    tx(fn) {
      const txn='ex'+(++seq);
      raw.exec('SAVEPOINT '+txn);
      try{const v=fn();raw.exec('RELEASE '+txn);return v;}
      catch(e){raw.exec('ROLLBACK TO '+txn+'; RELEASE '+txn);throw e;}
    }
  };
  db.run('CREATE TABLE todos(id TEXT PRIMARY KEY,title TEXT,due INTEGER)');
  const input={db,courses,now:()=>state.now,current:()=>state.current,writable:()=>state.writable,load:loader};
  input.files=YWFiles.open(input);
  input.remind=(id,data)=>{
    db.run('INSERT INTO todos VALUES(?,?,?)',id,data.title,data.dueAt);
    if(state.fail)throw Error('out_of_space');
  };
  return {db,state,call:open(input).request,reopen:()=>open(input).request};
}
test('validate the actual course inventory, reading links, option sets, trial cards and all 13 mock exams',async t=>{
  const {call}=fixture(t);
  let count=0;
  for(const [lang,entry] of Object.entries(courses)){
    const doc=await questions.read(new Response(await raw(lang)),lang,entry);
    const source=JSON.stringify(doc);
    const b=library.lessons(lang,doc);
    const pristine=library.build(lang,doc);
    // A lesson should not erase cloze markers for the following assessment.
    assert.equal(JSON.stringify(doc)===source,true,lang+' changed input');
    assert.equal(pristine.q.length,b.q.length,lang);
    assert.equal(JSON.stringify(pristine.q)===JSON.stringify(b.q),true,lang+' drift between projections');
    const cards=b.chs.flatMap(c=>c.vocab.map(v=>v.id));
    assert.equal(library.cardCount(lang,entry),new Set(cards).size,lang+' card denominator');
    assert.equal(cards.length,new Set(cards).size,lang+' unique cards');
    const all=b.chs.flatMap(c=>c.q),regular=b.chs.filter(c=>!c.legacy).flatMap(c=>c.q);
    assert.equal(new Set(all.map(q=>q.id)).size,all.length,lang);
    assert.equal(regular.length,entry.q,lang);
    assert.equal(b.q.length,entry.q,lang);
    count+=regular.length;
    for(const c of b.chs){
      const reading=c.read.flatMap(x=>x.q);
      for(const i of c.read)for(const q of i.q)assert.equal(q.ps,i.ps);
      for(const q of c.q){
        assert.ok(q.q&&q.e&&q.o.length>=2&&Number.isInteger(q.a)&&q.o[q.a],lang+' '+q.id);
        assert(new Set(q.o.map(s=>s.trim().normalize('NFKC'))).size===q.o.length);
        if(q.c==='reading')assert(reading.some(i=>i.id===q.id)&&q.ps,lang+' '+q.id);
        if(q.v&&b.course&&!c.legacy) {
          const v=c.vocab.find(x=>x.id===q.v);
          assert.equal(q.o[q.a],q.c==='cloze'?v.cz:q.c==='vocab2'?v.w:v.m);
        }
      }
    }
    if(b.course){
      const trial=library.trialBank(lang);
      assert.deepEqual(b.chs.filter(c=>c.legacy).flatMap(c=>c.q),trial.chs.flatMap(c=>c.q));
    }
    const exam=await call(create({lang,size:18})),allowed=new Map(b.chs.filter(c=>c.free&&!c.legacy).flatMap(c=>c.q.map(q=>[q.id,q.v||q.id])));
    assert.equal(exam.items.length,18);
    assert.equal(new Set(exam.items.map(q=>allowed.get(q.id))).size,18);
    for(const item of exam.items){
      const src=b.q.find(q=>q.id===item.id);
      if(src.c==='cloze' && src.v && src.hint)assert.ok(item.text.includes(src.hint));
      assert(allowed.has(item.id));assert(!('answer' in item||'explanation' in item));
    }
    const end=await call(finish(exam));assert.equal(end.correct,0);
    assert(end.items.every(q=>q.options[q.answer]&&q.explanation));
  }
  assert.equal(count,Object.values(courses).reduce((n,x)=>n+x.q,0));
  assert.equal(Object.keys(courses).length,13);
  await assert.rejects(questions.read(new Response(await raw('fr')),'de',courses.de));
  console.log('Checked',count,'questions and',Object.keys(courses).length,'free chapter projections');
});
test('two windows, duplicate actions, deadline and missed-only retries survive a new service',async t=>{
  const {call,state,reopen}=fixture(t);
  const comm=create();
  const [a,b]=await Promise.all([call(comm),call(comm)]);
  assert.deepEqual(a,b);
  await assert.rejects(call(create()),/attempt_open/);
  await assert.rejects(call({...comm,minutes:15}),/exam_changed/);
  const bank=await load('en',courses.en),first=bank.q.find(q=>q.id===a.items[0].id);
  const cmd=mark(a,0,first.a,true);
  const once=await call(cmd);
  assert.deepEqual(await reopen()(cmd),once);
  assert.equal(once.answered,1);assert(once.items[0].flag);
  await assert.rejects(call(mark(b,0,null)),/exam_changed/);
  await assert.rejects(call({...finish(once),score:12}),/invalid_exam/);
  await assert.rejects(call({...finish(once),confirm:false}),/confirmation/);
  await assert.rejects(call(mark(once,0,9)),/invalid_exam/);
  state.now=a.due;
  const grade=await call(mark(once,1,0));
  assert.equal(grade.correct,1);assert.equal(grade.answered,1);
  assert.equal(grade.closed,a.due);assert.equal(grade.items[1].pick,null);
  assert.deepEqual(grade,await call(finish(once)));
  assert.deepEqual(grade,await reopen()(get(a)));
  const drill=await call(create({from:a.id,minutes:0,size:0}));
  assert.equal(drill.items.length,11);assert.equal(drill.due,null);
  assert(!drill.items.some(q=>q.id===first.id));assert(drill.items.every(q=>q.pick===null&&!q.flag));
  state.now+=900000;
  assert.equal((await call(get(drill))).closed,null);
  const done=await call(finish(drill));
  await assert.rejects(call({...finish(done),op:'remove',confirm:false}),/confirmation/);
  await call({...finish(done),op:'remove'});
  await assert.rejects(call(get(drill)),/missing_exam/);
  assert.equal((await call({op:'history',lang:'en'})).rows.length,1);
});
test('no implicit export. File and reminder each commit once, roll back on errors and remain after clearing an exam',async t=>{
  const {call,state,db}=fixture(t);
  const draft=await call(create());
  await assert.rejects(call(file(draft)),/confirmation/);
  const result=await call(finish(draft));
  await assert.rejects(call({...file(result),confirm:false}),/confirmation/);
  await assert.rejects(call({...file(result),text:'unapproved'}),/invalid_exam/);
  assert.equal(db.get('SELECT count(*) n FROM os_documents').n,0);
  const written=await call(file(result));assert(written.file);
  assert.deepEqual(await call(file(result)),written);
  assert.equal(db.get('SELECT body FROM os_documents').body,result.share.body);
  const req=task(written,state.now+61000);
  await assert.rejects(call({...req,due:state.now}),/invalid_due/);
  state.fail=true;
  await assert.rejects(call(req),/out_of_space/);
  assert.equal(db.get('SELECT count(*) n FROM todos').n,0);
  state.fail=false;
  const sent=await call(req);assert.equal(sent.todo,req.due);
  assert.deepEqual(await call(req),sent);
  await assert.rejects(call({...req,due:req.due+60000}),/exam_changed/);
  await call({...finish(sent),op:'remove'});
  assert.equal(db.get('SELECT count(*) n FROM todos').n,1);
  assert.equal(db.get('SELECT count(*) n FROM os_documents').n,1);
});
test('fail closed after identity transition, aborted loads, malformed input and read-only lock',async t=>{
  let resume;
  const {db,call,state}=fixture(t,async (...args)=>{await new Promise(r=>resume=r);return load(...args);});
  const start=call(create());state.current=false;resume();
  await assert.rejects(start,/profile_changed/);
  state.current=true;
  const ctl=new AbortController();
  const interrupted=call(create(),ctl.signal);ctl.abort();resume();
  await assert.rejects(interrupted,/cancelled/);
  for(const patch of [{entry:{}},{lang:'unknown'},{minutes:-1},{size:30},{answers:[]},{lang:'yue'}])
    await assert.rejects(call(create(patch)));
  state.writable=false;await assert.rejects(call(create()),/profile_changed/);
  assert.equal(db.get('SELECT count(*) n FROM os_assessments').n,0);
});

test('retain translation cues for ambiguous generated clozes on new attempts, reload and retry',async t=>{
  const bank=await load('en',courses.en);
  const examples=bank.q.filter(q=>q.c==='cloze'&&q.lv==='A1');
  const books=examples.find(q=>q.id==='c:en-A1-v028');
  assert.ok(books.o.includes('white')&&books.o.includes('many')&&books.o.includes('new'));
  const list=[books,...examples.filter(q=>q!==books).slice(0,5)];
  const {call,reopen,db}=fixture(t,async()=>({...bank,chs:[{free:true,q:list}]}));
  const a=await call(create({size:6}));
  const getBooks=x=>x.items.find(i=>i.id===books.id);
  const snapshot=getBooks(a).text;
  assert.match(snapshot,/She has ＿＿＿ books in her room\..*很多書/u);
  assert(!snapshot.includes('many'));
  assert.equal(getBooks(await reopen()(get(a))).text,snapshot);
  const review=await call(finish(a));
  const b=await call(create({from:a.id,size:0}));
  assert.equal(getBooks(review).text,snapshot);
  assert.equal(getBooks(b).text,snapshot);
  assert.equal(getBooks(b).pick,null);
  // Pre-upgrade snapshots used the short stem, even if their bank is still installed.
  const stored=JSON.parse(db.get('SELECT items FROM os_assessments WHERE id=?',b.id).items);
  stored.find(i=>i.id===books.id).text=books.q;
  db.run('UPDATE os_assessments SET items=? WHERE id=?',JSON.stringify(stored),b.id);
  assert.equal(getBooks(await reopen()(get(b))).text,books.q);
});

test('Chinese keeps the original trial and readings; full material is distinct and contextual',async()=>{
  const b=await load('zh',courses.zh);
  assert.deepEqual(b.chs.map(c=>[c.id,c.free,c.vocab.length,c.q.length,c.read.length]),[
    ['CY1',true,80,265,3],['CY2',false,80,265,3],['TS',false,80,265,3],['WY',false,80,265,3],
    ['zh-idiom',true,12,12,5]
  ]);
  const legacy=b.chs.at(-1);
  assert.equal(legacy.read[0].ps,'床前明月光，疑是地上霜。舉頭望明月，低頭思故鄉。');
  assert.ok(legacy.read[0].t.includes('靜夜思')&&legacy.read[0].t.includes('李白'));
  assert.ok(legacy.read[0].pz.includes('井欄'));
  const duplicateWords=new Set(b.chs.flatMap(ch=>ch.vocab.map(v=>v.w)));
  assert.equal(duplicateWords.size,332);
  for(const ch of b.chs.filter(ch=>!ch.legacy)){
    for(const v of ch.vocab){
      const [m,w,c]=ch.q.filter(q=>q.v===v.id);
      const sameTheme=ch.vocab.filter(x=>x.t===v.t&&x!==v);
      for(const x of sameTheme){
        assert(!m.o.includes(x.m)&&!w.o.includes(x.w)&&!c.o.includes(x.cz),v.w+' '+x.w);
      }
      assert(c.q.includes(v.cx)&&!c.hint);
      if(ch.id==='WY')assert(m.q.includes(v.ex)&&w.q.includes(v.r)&&c.q.includes(v.m));
      if(ch.id==='TS')assert(m.q.includes(v.ex)&&v.ex.includes('〈')&&c.q.includes('原文'));
    }
  }
  const collision=b.chs[3].vocab.filter(v=>['咸','具','皆'].includes(v.w));
  for(const v of collision)for(const q of b.chs[3].q.filter(q=>q.v===v.id)){
    for(const x of collision.filter(x=>x!==v))assert(!q.o.includes(x.w)&&!q.o.includes(x.m));
  }
  const letter=b.chs[2].vocab.find(v=>v.ex.includes('張籍'));
  assert(letter.exz.includes('歸書')&&letter.ex.includes('家書'));
  for(const q of b.chs[2].q.filter(q=>q.v===letter.id))assert(q.o.every(x=>!x.includes('歸書')));
});
