// Real memory, prompt and character routes on an isolated SQLite profile.
// No private data, external model or live account is needed.
import assert from 'node:assert/strict'
import {memoFixture} from './memo-fixture.mjs'
const check=await memoFixture(async()=>{
  const h=memo, {app,db}=h, source=h.seed('owner')
  h.seed('first'); h.seed('other')
  await source.rolePrefs({share:true})
  const add=(content,extras={})=>h.send('characters/owner/memories',{content,...extras})
  const set=(note,scopeTo,extra={})=>h.send('memories/'+note.id,
    {characterId:'owner',scope:'some',scopeTo,...extra},'PUT')
  const erase=id=>h.send('characters/'+id,{},'DELETE')
  const copy=(note,recipientStamp)=>h.send('memories/'+note.id+'/share',{
    characterId:'owner',recipient:'first',recipientStamp,confirmed:true,original:{content:note.content}})
  const note=await add('手作課的月光紙船要用淺藍色卡紙',{keys:['月光紙船','卡紙']})
  const allow=await set(note,['first','other'])
  const lone=await add('在展館大廳看見一盆白色風信子',{scope:'some',scopeTo:['first']})
  const all=await add('今天有全班的詩歌朗讀會',{scope:'all'})
  const hidden=await add('只有我看過的彩色筆記',{scope:'me'})
  const old=YWRoleIdentity.get('first')
  const reads=id=>/月光紙船/.test(testMemo.Gm(app,id,'手作課的月光紙船要用哪一種卡紙？',6))
  const grants=id=>testMemo.ywSharedRows(app,id).map(m=>m.id)
  const saved=id=>db.get('SELECT scope,scope_to,content FROM memories WHERE id=?',id)
  const before=[reads('first'),reads('other')]
  if(!grants('first').includes(lone.id))throw new Error('the sole recipient was never granted access')
  // An interrupted deletion must roll back revocation, too.
  // sql.js reopens its connection on every snapshot. A TEMP trigger can
  // disappear during the lazy role import, silently allowing the deletion.
  // Keep this failure injection in the fixture schema until the request ends.
  db.run("CREATE TRIGGER decline_removal BEFORE DELETE ON characters WHEN OLD.id='first' BEGIN SELECT RAISE(ABORT,'hold'); END")
  let rejected=false
  db.raw.exportSnapshot()
  try { rejected=(await erase('first')).status>=400 } catch { rejected=true }
  finally { db.run('DROP TRIGGER decline_removal') }
  const rollback=[rejected,reads('first'),!!db.get("SELECT id FROM characters WHERE id='first'"),
    YWRoleIdentity.get('first')?.revision===old.revision]
  const del=await erase('first')
  h.seed('first')
  const fresh=YWRoleIdentity.get('first')
  const out={id:!!note.id,scope:allow.scope,status:del.status,before,rollback,
    renewed:old.born===fresh.born&&old.revision!==fresh.revision,
    after:[reads('first'),reads('other')],list:JSON.parse(saved(note.id).scope_to),
    unchanged:saved(lone.id).content===lone.content && !saved(lone.id).scope &&
      !saved(lone.id).scope_to && grants('first').includes(all.id) && !grants('first').includes(hidden.id)}
  out.stale=[
    (await set(note,['first','other'])).status,
    (await set(note,['first','other'],{scopeRoles:[{id:'first',roleStamp:old}]})).status,
    (await copy(note,old)).status,(await copy(note)).status,
    (await set(note,['first'],{original:allow,scopeRoles:[{id:'first',roleStamp:fresh}]})).status
  ]
  // A database from before this release can still have the retired id.
  db.run("UPDATE memories SET scope='some',scope_to=? WHERE id=?",JSON.stringify(['first','other']),lone.id)
  out.legacy=[grants('first').includes(lone.id),grants('other').includes(lone.id)]
  const list=await (await fetch('/api/characters?view=hall')).json()
  const roleStamp=list.find(c=>c.id==='first').roleStamp
  const grant={scopeRoles:[{id:'first',roleStamp}]}
  const active=await set(note,['first','other'],grant)
  out.enabled=[active.status,reads('first'),reads('other')]
  const revise=await h.send('memories/'+note.id,{characterId:'owner',original:active,
    content:'手作課的月光紙船要用白色卡紙',state:'',importance:3},'PUT')
  out.corrected=[revise.status,revise.id!==note.id,grants('first').includes(revise.id),grants('other').includes(revise.id)]
  const direct=await add('週一的攝影課改到早上第三堂')
  out.copy=(await copy(direct,roleStamp)).status
  out.key=revise.id
  out.legacyKey=lone.id
  out.previous=note.id
  await db.raw.flush()
  return out
},async prev=>{
  const app=YWVecMemApp,{db}=app
  const reads=id=>testMemo.ywSharedRows(app,id).map(m=>m.id)
  const saved=[reads('first').includes(prev.key),reads('other').includes(prev.key),
    reads('first').includes(prev.legacyKey),reads('other').includes(prev.legacyKey)]
  const previous=db.get("SELECT * FROM characters WHERE id='first'")
  const r=await fetch('/api/characters/first',{method:'DELETE'})
  db.run('INSERT INTO characters(id,name,data,created_at,updated_at) VALUES(?,?,?,?,?)',
    previous.id,previous.name,previous.data,previous.created_at,previous.updated_at)
  const remain=[prev.key,prev.previous,prev.legacyKey].map(id=>JSON.parse(db.get(
    'SELECT scope_to FROM memories WHERE id=?',id).scope_to))
  return {saved,status:r.status,remaining:[reads('first').includes(prev.key),reads('other').includes(prev.key)],remain}
})
assert(check.id&&check.scope==='some'&&check.status===200&&check.renewed&&check.unchanged)
assert.deepEqual(check.rollback,[true,true,true,true])
assert.deepEqual(check.before,[true,true])
assert.deepEqual(check.after,[false,true])
assert.deepEqual(check.list,['other'])
assert.deepEqual(check.stale,[409,409,409,409,409])
assert.deepEqual(check.legacy,[false,true])
assert.deepEqual(check.enabled,[200,true,true])
assert.deepEqual(check.corrected,[200,true,true,true])
assert.equal(check.copy,200)
assert.deepEqual(check.reload,{saved:[true,true,false,true],status:200,remaining:[false,true],remain:[['other'],['other'],['other']]})
console.log('✓ Named recipients, same-id replacement, stale forms, grants, copies, rollback, corrections and reload')
