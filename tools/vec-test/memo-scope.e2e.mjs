// A selection is one privacy boundary. A rejected item must never be sent
// to a model or silently turned into an independent memory on save.
import assert from 'node:assert/strict';
import {memoFixture} from './memo-fixture.mjs';

const result=await memoFixture(async()=>{
  const h=window.memo,{db}=h;
  const prepare=(s,change)=>{
    if(change!=='variant')return;
    db.run("INSERT INTO turns(id,conversation_id,active_variant,variant_count,created_at) VALUES(?,?,0,2,?)",'turn_'+s.role,s.room,h.at);
    db.run("UPDATE messages SET turn_id=?,variant=0 WHERE id=?",'turn_'+s.role,s.ids[1]);
  };
  const change=async (s,k)=>{
    const id=s.ids[1];
    let res;
    switch(k){
      case 'offOn':s.rolePrefs({longTerm:false});s.rolePrefs({longTerm:true});return;
      case 'flag':res=await s.flag(true);break;
      case 'flagOnOff':await s.flag(true);res=await s.flag(false);break;
      case 'edit':res=await h.send('messages/'+id,{text:'換了一本書'},'PUT');break;
      case 'seal':case 'recall':res=await h.send('messages/'+id+'/'+k);break;
      case 'variant':res=await h.send('turns/turn_'+s.role+'/variant',{variant:1});break;
      case 'session':localStorage.setItem('yowen_session',JSON.stringify({id:'different_account'}));return;
      case 'other':res=await h.seed('else_'+s.role).flag(true);break;
      case 'pause':document.dispatchEvent(new CustomEvent('yw:writer-paused'));return;
      case 'untracked':db.run('UPDATE messages SET content=? WHERE id=?','這一版的內容不同',id);return;
      default:throw Error('unexpected '+k);
    }
    if(res.status!==200)throw Error(k+' '+res.status);
  };
  const blocked={};
  const cases=['flag','broken','visit','recalled','forgot','badReply','deleted','speaker','variant','sealed','quiet','novel','disabled','pending','superseded','retracted','foreign','mixed','missing','group','secret','sensitive','tooMany','empty'];
  for(const key of cases){
    const meta={flag:{noMem:h.at},visit:{visit:'visit'},recalled:{recalled:true},forgot:{forgot:true},badReply:{error:true}};
    const s=h.seed('skip_'+key,meta[key]),id=s.ids[1];
    let ids=s.ids;
    if(key==='broken')db.run("UPDATE messages SET meta='{' WHERE id=?",id);
    if(key==='deleted')db.run("UPDATE messages SET deleted_at=? WHERE id=?",h.at+9,id);
    if(key==='speaker')db.run("UPDATE messages SET sender='other' WHERE id=?",id);
    if(key==='variant'){prepare(s,'variant');await change(s,'variant');}
    const prefs={sealed:{sealAt:h.at+1},quiet:{quiet:true},novel:{mode:'novel'}};
    if(prefs[key])db.run("UPDATE conversations SET settings=? WHERE id=?",JSON.stringify(prefs[key]),s.room);
    if(key==='disabled')s.rolePrefs({longTerm:false});
    if(['pending','superseded','retracted'].includes(key)){
      db.run("INSERT INTO memories (id,character_id,content,source_message_id,state,retracted_at,superseded_by,created_at) VALUES (?,?,?,?,?,?,?,?)",
        'prior_'+s.role,s.role,'舊版',id,key==='pending'?'待你同意':'',key==='retracted'?h.at:null,key==='superseded'?'later':null,h.at);
    }
    if(key==='foreign')db.run("UPDATE conversations SET members='[\"another\"]' WHERE id=?",s.room);
    if(key==='mixed')ids=[s.ids[0],h.seed('foreign_other').ids[1]];
    if(key==='missing')ids=[s.ids[0],'gone'];
    if(key==='group')db.run("UPDATE conversations SET type='group' WHERE id=?",s.room);
    if(key==='secret'||key==='sensitive')db.run("UPDATE messages SET content=? WHERE id=?",key==='secret'?'測試密碼：DEMO123456':'需要同意的病史紀錄',id);
    if(key==='tooMany')ids=[...ids,...Array.from({length:59},(_,i)=>'gone'+i)];
    if(key==='empty')ids=[];
    const start=h.calls.length;
    const r=await s.draft(ids);
    const save=await s.put({save:true,ids,items:[{content:'不應寫入',kind:'event'}]});
    blocked[key]={status:r.status,shown:!!r.draft,calls:h.calls.length-start,save:save.status,stored:s.count()};
  }
  const positive=h.seed('permitted'),a=await positive.draft([positive.ids[1],...positive.ids]);
  const valid={status:a.status,ticket:!!a.draftId,n:a.count,ai:a.ai,call:h.calls.at(-1)};
  // 貼圖不寫進記憶，但不能讓同一批的其他訊息整批退回；只選貼圖就沒有東西可整理
  const stk=h.seed('sticker');
  db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES('s_stk',?,?,'sticker','人生唉','{}',?)",stk.room,stk.role,h.at+3);
  const sd=await stk.draft([...stk.ids,'s_stk']),so=await stk.draft(['s_stk']),sv=await stk.put({...stk.body(sd),ids:[...stk.ids,'s_stk']});
  valid.sticker={status:sd.status,n:sd.count,only:so.status,save:sv.status,stored:stk.count()};
  h.model='mock';
  const local=await positive.draft();
  valid.local=local.ai===false&&local.draft?.length===1&&local.draft[0].content.includes('圖書館');
  h.model='recording';
  const delay={},saves={};
  const changes=['offOn','flag','flagOnOff','edit','seal','recall','variant','other','untracked','session'];
  for(const k of changes){
    const s=h.seed('wait_'+k);
    prepare(s,k);
    let acknowledged=false,entered=false;
    h.hook=async input=>{
      entered=true;
      await change(s,k);
      acknowledged=!!input.signal?.aborted;
      // Some providers return text anyway after receiving abort.
    };
    let r;
    try {r=await s.draft();} finally {h.hook=null;localStorage.setItem('yowen_session',h.session);}
    delay[k]={entered,acknowledged,status:r.status,draft:!!r.draft};
    const p=h.seed('save_'+k);
    prepare(p,k);
    const d=await p.draft();
    if(!d.draft)throw Error('missing control '+k+' '+d.status);
    let saved;
    try {await change(p,k);saved=await p.put(p.body(d));}finally{localStorage.setItem('yowen_session',h.session);}
    saves[k]={status:saved.status,n:p.count()};
  }
  const mismatches={};
  const s=h.seed('swapped'),other=h.seed('swapped2');
  const d=await s.draft();
  const body=s.body(d);
  for(const [key,custom] of Object.entries({
    noTicket:{draftId:null},unknown:{draftId:'unknown'},missingIds:{ids:[]},
    onlyFirst:{ids:[s.ids[0]]},different:{ids:other.ids}
  }))mismatches[key]=(await s.put({...body,...custom})).status;
  mismatches.wrongRoom=(await other.put({...body,ids:other.ids})).status;
  const injected=s.count()+other.count();
  const expiry=h.seed('expire');
  const preview=await expiry.draft();
  const clock=Date.now;
  let expired;
  try {
    Date.now=()=>clock()+31*60*1000;
    expired=(await expiry.put(expiry.body(preview))).status;
  } finally {Date.now=clock;}
  const cap=h.seed('limit');
  h.model='mock';
  for(let i=0;i<70;i++)await cap.draft();
  const bounded=testMemo.tickets(db);
  const paused=h.seed('paused');
  let interrupted=false;
  h.model='recording';
  h.hook=async input=>{await change(paused,'pause');interrupted=!!input.signal?.aborted;};
  const ended=await paused.draft();
  h.hook=null;
  return {blocked,valid,delay,saves,mismatches,injected,expired,bounded,
    paused:{interrupted,status:ended.status,shown:!!ended.draft},readers:testMemo.readers(db)};
});
assert.equal(Object.keys(result.blocked).length,24);
for(const [key,row] of Object.entries(result.blocked)){
  assert.ok([400,403,404,409].includes(row.status)&&!row.shown&&row.calls===0,key+' must stop before model');
  assert.ok(row.save>=400&&row.save<500&&row.stored===0,key+' must not become an independent memory');
}
assert.deepEqual(result.valid,{status:200,ticket:true,n:2,ai:true,call:{asked:true,second:true},sticker:{status:200,n:2,only:400,save:200,stored:2},local:true});
for(const [key,row] of Object.entries(result.delay)){
  assert.ok(row.entered,key);
  if(key==='other'){
    assert.ok(row.draft&&!row.acknowledged&&row.status===200);
    assert.deepEqual(result.saves[key],{status:200,n:2});
    continue;
  }
  assert.ok(!row.draft&&row.status===409,key+' late draft');
  if(!['untracked','session'].includes(key))assert.ok(row.acknowledged,key+' signal');
  assert.deepEqual(result.saves[key],{status:409,n:0},key+' stale save');
}
assert.ok(Object.values(result.mismatches).every(n=>n===409));
assert.equal(result.injected,0);
assert.equal(result.expired,409);
assert.ok(result.bounded>0&&result.bounded<=64);
assert.deepEqual(result.paused,{interrupted:true,status:409,shown:false});
assert.equal(result.readers,0);
console.log('✓ 24 種來源限制均在模型前阻擋，分支、編輯、封檔、帳號切換及記憶撤權使舊草稿失效');
console.log('✓ 離線範本、其他角色的變更、草稿過期及數量上限驗證通過');
