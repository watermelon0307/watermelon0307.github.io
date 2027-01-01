// Disposable profiles only. Compare the real calendar against the same
// engine's single-role gate, including roles without a relationship row.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {withAngel} from './angel-fixture.mjs';

await withAngel(async page=>{
  const report=await page.evaluate(async()=>{
    const {bg,pi,QS,Q7,IJ,ywLifeCalendar}=window.dayVerifier;
    const app=YWVecMemApp, db=app.db, date='2032-04-06';
    const options={from:date,to:date,src:'schedule',limit:500};
    const avatar='data:image/png;base64,'+'A'.repeat(16000);
    const bio='角色紙本創作，行事曆用不到這一段。'.repeat(600);
    const ids=[], expected=[], hidden=new Set();
    const add=(id,rows,on=date)=>db.run("INSERT INTO daily (ref,kind,date,data) VALUES(?,'schedule',?,?)",
      id,on,JSON.stringify(rows));
    const plan=new Set();
    const before=db.get('SELECT COUNT(*) n FROM relationship').n;
    db.tx(()=>{
      for(let i=0;i<129;i++){
        const id=i===17?'agenda-"\\/小頁':'agenda-'+i;
        ids.push(id);
        const data={persona:bio,growth:{enabled:i%6!==0},relation:'',familyLock:i%13===0,
          schoolLock:i%7===0,timezone:i===12?'Asia/Tokyo':undefined,birthday:i===0?'04-06':undefined,
          anniversaries:i===0?[{date:'04-06',label:'出版日'}]:[]};
        db.run("INSERT INTO characters(id,name,data,avatar,pinned,created_at,updated_at) VALUES(?,?,?,?,?,?,?)",
          id,'日程 '+i,JSON.stringify(data),avatar,i===7?1:0,i+1,i+1);
        if(i%6===1||i%6===2)db.run("INSERT INTO relationship(character_id,points,stage,stage_since) VALUES(?,?,?,?)",
          id,0,i%6===1?4:0,sim.now);
        if(i%6>=3){
          // The branch comes first. Deleted and branch messages must
          // never contribute to the inferred stage of the main conversation.
          const room=(name,settings)=>db.run("INSERT INTO conversations(id,type,members,settings,created_at) VALUES(?,'direct',?,?,0)",
            name,JSON.stringify([id]),JSON.stringify(settings));
          room('branch-'+id,{branchOf:id});
          room(id,{});
          db.run(`WITH RECURSIVE n(j) AS(VALUES(1) UNION ALL SELECT j+1 FROM n WHERE j<800)
            INSERT INTO messages(id,conversation_id,sender,content,created_at,deleted_at)
              SELECT ?||j,?,?,'字',j,? FROM n`,id+'-',i%6===3?'branch-'+id:id,'user',i%6===4?sim.now:null);
        }
        add(id,[{time:'12:30',activity:'讀書 '+i,source:i%3===0?'once':i%3===1?'weekly':'ai',inner:'private-thought'}]);
      }
    });
    // Most of a long archive is outside the requested day. Exercise the
    // real partial schedule index alongside other kinds sharing this table.
    db.run(`WITH RECURSIVE days(n) AS(VALUES(0) UNION ALL SELECT n+1 FROM days WHERE n<364)
      INSERT INTO daily(date,kind,ref,data)
        SELECT date('2025-01-01','+'||days.n||' days'),
          CASE WHEN n%4=0 THEN 'diary' ELSE 'schedule' END,characters.id,'[]'
        FROM characters CROSS JOIN days WHERE characters.id LIKE 'agenda-%'`);
    const archive=db.get("SELECT COUNT(*) n FROM daily WHERE ref LIKE 'agenda-%' AND date<'2026-01-01'").n;
    const rows=db.all("SELECT id,kind,name,data FROM characters WHERE id LIKE 'agenda-%' ORDER BY pinned DESC,created_at").map(Q7);
    for(const ch of rows){
      if(pi(ch)&&!QS('schedule',bg(app,ch,true,false).stage,true))hidden.add(ch.id);
      else expected.push(ch.id);
    }
    const measured=q=>{
      const restore=[], cost={queries:0,roles:0,faces:0,profiles:0,history:0,daily:0,rows:0,unapproved:0};
      for(const method of ['get','all']){
        const raw=db[method];
        db[method]=function(sql,...args){
          const result=raw.call(this,sql,...args);
          if(method==='all'&&q===options&&/\bFROM\s+(?:messages|daily)\b/i.test(sql)){
            for(const r of raw.call(this,'EXPLAIN QUERY PLAN '+sql,...args))plan.add(r.detail);
          }
          const list=Array.isArray(result)?result:result?[result]:[];
          cost.queries++;
          if(/\bFROM\s+characters\b/i.test(sql))for(const row of list){
            cost.roles++;
            if(row.avatar===avatar)cost.faces++;
            if(Object.values(row).some(v=>typeof v==='string'&&v.includes(bio)))cost.profiles++;
          }
          if(/\bFROM\s+(?:relationship|messages|conversations)\b/i.test(sql))cost.history++;
          if(/\bFROM\s+daily\b/i.test(sql)){
            cost.daily++;
            cost.rows+=list.length;
            if(list.some(r=>hidden.has(r.ref))||args.some(a=>hidden.has(a)))cost.unapproved++;
          }
          return result;
        };
        restore.push(()=>{db[method]=raw});
      }
      try{
        const start=performance.now(), response=ywLifeCalendar(app,q);
        return {response,cost,ms:Math.round(performance.now()-start)};
      }finally{for(const reset of restore)reset()}
    };
    const count=db.get('SELECT COUNT(*) n FROM relationship').n;
    const run=measured(options), stats=measured({...options,totalOnly:true});
    const selected=measured({...options,char:ids[7]});
    const combo=measured({...options,src:'schedule,birthday,anniversary'});
    const old=await api('life/calendar?'+new URLSearchParams(options));
    const gates=old.notes.filter(x=>x.why==='gate'&&ids.includes(x.char));
    const idsOf=r=>r.items.filter(x=>ids.includes(x.char)).map(x=>x.char);
    const stored=db.get("SELECT avatar,data FROM characters WHERE id=?",ids[7]);
    const after=db.get('SELECT COUNT(*) n FROM relationship').n;
    db.run('UPDATE relationship SET stage=0 WHERE character_id=?',ids[7]);
    const revoked=measured({...options,char:ids[7]});
    const visible=idsOf(run.response);
    const legacy='2032-04-07',actor=rows.find(r=>r.id===ids[0]);
    add(actor.id,IJ((actor.data.occupation??'')+actor.data.persona,20320407%97,actor.data.routine),legacy);
    add(actor.id,[{time:'10:00',activity:'舊日程保留'}],'2032-04-08');
    const older=measured({...options,char:actor.id,to:'2032-04-08'});
    return {plan:[...plan],archive,cost:run.cost,ms:run.ms,selected:selected.cost,expected:expected.length,hidden:hidden.size,
      same:JSON.stringify(visible.sort())===JSON.stringify(expected.sort()) &&
        JSON.stringify(old.items)===JSON.stringify(run.response.items) &&
        JSON.stringify(gates.map(r=>r.char))===JSON.stringify([...hidden]),
      withheld:!JSON.stringify(old).includes('private-thought')&&run.cost.rows===expected.length,
      untouched:stored.avatar===avatar&&JSON.parse(stored.data).persona===bio&&after===count&&count>before&&sim.calls===0,
      count:stats.response.total===expected.length,
      exact:selected.response.items[0]?.char===ids[7]&&revoked.response.items.length===0&&revoked.cost.daily===0,
      dates:combo.response.items.filter(r=>r.char===ids[0]&&r.allDay).length,
      legacy:older.response.notes.some(r=>r.why==='template'&&r.date===legacy)
        &&older.response.items.some(r=>r.title==='舊日程保留'),legacyReads:older.cost.profiles};
  });
  console.log('Schedule reads',JSON.stringify(report));
  assert.ok(report.same&&report.withheld&&report.untouched&&report.count&&report.exact&&report.legacy);
  assert.equal(report.dates,2);
  assert.equal(report.archive,129*365);
  for(const index of ['idx_daily_schedule','idx_direct_members','idx_user_direct_msg'])
    assert.ok(report.plan.some(step=>step.startsWith('SEARCH ')&&step.includes(index)),'expected '+index);
  assert.ok(!report.plan.some(step=>/^SCAN (daily|conversations|messages)\b/.test(step)));
  assert.equal(report.expected+report.hidden,129);
  assert.ok(report.hidden>=21&&report.expected>=43);
  assert.equal(report.cost.unapproved,0);
  assert.equal(report.cost.faces,0);
  assert.ok(report.cost.queries<=30);
  assert.ok(report.cost.daily<=5&&report.cost.history<=10);
  assert.equal(report.cost.profiles,0);
  assert.equal(report.selected.profiles,0);
  assert.ok(report.legacyReads<=1);
},undefined,async page=>{
  const src=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
  await page.route('**/index.app.js*',route=>route.fulfill({contentType:'text/javascript',
    body:src+'\nwindow.dayVerifier={bg,pi,QS,Q7,IJ,ywLifeCalendar};'}));
});
console.log('✓ 行事曆分批查詢已授權的日程，涵蓋分支、刪除訊息、撤回與舊日程。');
