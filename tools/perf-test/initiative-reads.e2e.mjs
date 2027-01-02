// Real in-page SQLite, synthetic data. No model, scheduler or provider calls.
import assert from 'node:assert/strict';
import {withPromptFixture} from './prompt-fixture.mjs';

await withPromptFixture(async page=>{
  const r=await page.evaluate(()=>{
    const e=YWVecMemApp,{db}=e,{id,at,_wA,pc,openings,ywRecallRows}=promptTest;
    const day=86400000,now=at+60000,ctx={...e,db,now:()=>new Date(now)};
    const role={proactiveOff:true,memoryPrefs:{longTerm:true},timezone:'Asia/Taipei'};
    db.run("UPDATE characters SET data=? WHERE id=?",JSON.stringify(role),id);
    db.run("INSERT INTO conversations(id,type,members,settings,created_at) VALUES(?,'direct',?,'{}',?)",
      'r_'+id,JSON.stringify([id]),at);
    const queries=[];
    const all=db.all,project=db.project;
    function profile(fn){
      const record=(sql,rows)=>{
        if(/FROM (memories|unresolved) WHERE character_id=/i.test(sql)){
          queries.push({n:rows.length,chars:JSON.stringify(rows).length});
        }
      };
      db.all=function(sql,...args){
        const rows=all.call(this,sql,...args);
        record(sql,rows);
        return rows;
      };
      db.project=function(sql,args,read){
        const seen=[];
        const result=project.call(this,sql,args,row=>{seen.push(row);return read(row);});
        record(sql,seen);
        return result;
      };
      const offset=queries.length;
      try{
        const result=fn();
        return {result,reads:queries.slice(offset)};
      }finally{db.all=all;db.project=project;}
    }
    const memo=(key,body,level=4,state='',pinned=0,image=null)=>db.run(
      'INSERT INTO memories(id,character_id,kind,content,importance,state,pinned,image,created_at) VALUES(?,?,\'fact\',?,?,?,?,?,?)',
      key,id,body,level,state,pinned,image,at+key.length);
    const sql=`WITH RECURSIVE seq(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<4000)`;
    db.run(sql+` INSERT INTO memories(id,character_id,kind,content,importance,created_at)
      SELECT 'old_f_'||i,?,'fact','在圖書館看第 '||i||' 本書',i%5,?+i FROM seq`,id,at);
    const photo='data:image/png;base64,'+'A'.repeat(360000);
    memo('book','我們一起完成了插畫手冊',3,'',0,photo);
    memo('photo','共同展出作品「窗」',5,'',1);
    memo('model','我们完成了新展覽的模型');
    memo('piece','一起做好了封面');
    memo('hidden','我們完成了手稿',5,'私人日記');
    memo('guess','一起完成了詩集',5,'推測');
    memo('later','共同合作完成了海報',4,'待你同意');
    memo('minor','一起完成了作業',2);
    memo('old','我們一起做好了午餐');
    db.run("UPDATE memories SET retracted_at=? WHERE id='old'",at);
    const originals=()=>ywRecallRows(ctx,id).filter(f=>f.importance>=3 && YWHumanSense.memoryAllowed(f)
      && !YWHumanSense.memoryPrefix(f) && /(?:我們|我们|一起|共同).{0,30}(?:完成|做好|完稿|合作|展出)/.test(f.content));
    const {result:before,reads:whole}=profile(()=>originals().map(m=>m.id));
    const select=()=>openings(ctx,id).map(m=>m.id);
    const selection=profile(select);
    db.run("UPDATE memories SET state='僅自己' WHERE id='book'");
    const edited=select();
    db.run("UPDATE characters SET data=? WHERE id=?",JSON.stringify({...role,memoryPrefs:{longTerm:false}}),id);
    const off=profile(select);
    db.run("UPDATE characters SET data=? WHERE id=?",JSON.stringify(role),id);
    // Card contents must not be copied to a quiz. Correction drafts still
    // need complete, fresh originals, but only after ranking.
    const {ywLifeMemories,ywCorrectionCandidates,ywMemStale}=promptTest;
    db.run("UPDATE memories SET card=? WHERE id='old_f_1'",JSON.stringify({media:photo}));
    db.run("UPDATE memories SET image=? WHERE id='model'",photo);
    db.run("UPDATE memories SET content='新展覽的模型',state='私人日記' WHERE id='old_f_2'");
    const brief=ywLifeMemories(ctx,id,['old_f_1','model','book','old_f_2','other']);
    const visible=originals();
    const text='新展覽的模型';
    const correct=ywCorrectionCandidates(ctx,id,text,ywMind);
    const expected=ywMind.candidates(ywRecallRows(ctx,id).filter(YWHumanSense.memoryAllowed),text,10);
    const chosen=correct.find(c=>c.mem.id==='model')?.mem;
    db.run("UPDATE memories SET image='changed' WHERE id='model'");
    const current=ywRecallRows(ctx,id,['model'])[0];
    const quiz={ids:brief.map(m=>m.id).sort(),card:!!brief.find(m=>m.id==='old_f_1')?.card,
      bytes:JSON.stringify(brief).length,facts:visible.length};
    const correction={count:correct.length,fresh:chosen?.image===photo&&ywMemStale(current,chosen),
      ranked:JSON.stringify(correct)===JSON.stringify(expected)};
    const t=e.data.tuning.inner,cut=now-day*t.thoughts.hookIgnoredDays;
    const since=cut-2*day;
    db.run(sql+` INSERT INTO unresolved(id,character_id,content,created_at)
      SELECT 'todo_'||i,?,'待辦 '||i,?+i FROM seq`,id,since-4000);
    for(const [key,stamp]of [['eligible',cut],['soon',cut+1],['closed',cut-1],['seen',cut-2]]){
      db.run("INSERT INTO unresolved(id,character_id,content,created_at,closed_at) VALUES(?,?,?,?,?)",
        key,id,'裝訂手冊 '+key,stamp,key==='closed'?now:null);
    }
    const w={ctx,now,t,ch:{id,data:role},doc:{seen:{hookAt:since,hooks:['seen'],postAt:now,
      diaryDate:'2099-01-01',interestDay:'2099-01-01'},thoughts:{fleeting:[],lingering:[],steppedAt:now,seq:0},interests:[]}};
    const tick=()=>{_wA(w);return w.doc.thoughts.fleeting.map(m=>m.sourceId);};
    const first=profile(tick),repeat=profile(tick);
    w.now++;
    const later=profile(tick);
    return {before,whole,selection,off,edited,quiz,correction,first,repeat,later,through:w.doc.seen.hookAt-cut,
      image:db.get("SELECT image FROM memories WHERE id='book'").image===photo,all:pc(ctx,id).length};
  });
  console.log(JSON.stringify(r));
  assert.deepEqual([...r.before].sort(),['book','model','photo','piece']);
  assert.equal(r.before[0],'photo');
  assert.deepEqual(r.selection.result,r.before);
  assert.deepEqual(r.edited,r.before.filter(id=>id!=='book'));
  assert.deepEqual(r.off,{result:[],reads:[]});
  assert.deepEqual(r.quiz.ids,['model','old_f_1']);
  assert.ok(r.quiz.bytes<2400 && r.quiz.card && r.quiz.facts===3);
  assert.ok(r.correction.count>0 && r.correction.count<=10 && r.correction.fresh && r.correction.ranked);
  assert.deepEqual(r.first.result,['eligible']);
  assert.deepEqual(r.repeat.result,['eligible']);
  assert.deepEqual(r.later.result.sort(),['eligible','soon']);
  assert.equal(r.through,1);
  assert.ok(r.image);
  assert.equal(r.all,4003);
  assert.equal(r.whole.length,1);
  assert.equal(r.whole[0].n,4007);
  assert.equal(r.selection.reads.length,1);
  assert.ok(r.selection.reads[0].n<=6 && r.selection.reads[0].chars<2400);
  assert.deepEqual([r.first,r.repeat,r.later].map(a=>a.reads.map(m=>m.n)),[[2],[0],[1]]);
  console.log('✓ 主動開場保留排序與權限，待辦按時間增量讀取。原圖和手動檢視的待辦完整保留');
},{initiative:true});
