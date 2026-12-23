import assert from 'node:assert/strict'
import test from 'node:test'
import { randomUUID } from 'node:crypto'
import { appointmentPanel } from '../../os/link-agenda-panel.mjs'

// Exercise only the private UI here. plans.e2e.mjs runs the same buttons
// in a real room. The local API has no method for placing a vote.
function sheet(t) {
  const room = randomUUID()
  const board = { audienceVersion: '1'.repeat(32) }
  const actor = { name: '小禾', character: 'actor', owner: randomUUID(), epoch: randomUUID(), key: 'one' }
  const time = Date.now()
  const begin = time + 2 * 86400000
  const p = { id: randomUUID(), title: '紙花課', vote: 3, starts: [0,1,2,3,4].map(i => begin+i*86400000), chosen: null,
    minutes: 60, ends: begin + 5 * 86400000 }
  const revision = 'a'.repeat(64)
  const counts = ['saved','saved','routine','busy','saved'].map((guest,i) => ({
    overlap: i === 0 ? 1 : 0, day: i === 1 ? 1 : 0, guest,
  }))
  const replies = [], requests = [], chosen = [], messages = []
  const state = { actor, p, board, time, begun:time, chosen, messages, requests, counts, revision }
  const W = {
    api(url, req) {
      assert.equal(url, '/api/link/agenda')
      assert.equal(req.method,'POST')
      assert.deepEqual(req.body, { action:'checkGuest', id:p.id, room, guest:actor,
        vote:p.vote, audienceVersion:board.audienceVersion })
      requests.push(req)
      return new Promise((resolve,reject) => replies.push({resolve,reject}))
    }
  }
  const panel = appointmentPanel({
    W,room,
    el:(kind,props,children=[])=>({kind,props,children}),
    button:(key,label,tap)=>({key,label,tap}),
    acts:(...buttons)=>buttons,lead:(s)=>s,text:(s)=>s,
    plan:()=>p,latest:()=>board,guest:()=>state.actor,now:()=>state.time,live:()=>true,
    draw:note=>messages.push(note),wake:()=>{},choose:slots=>chosen.push(slots),
  })
  t.after(()=>panel.stop())
  const get=key=>(panel.active()?panel.view():panel.buttons(p)).flat().find(x=>x.key===key)
  function tap(key){
    const action=get(key)
    assert.ok(action,key+' must be available')
    return action.tap()
  }
  function reply(patch={}){
    const body={...p,zone:Intl.DateTimeFormat().resolvedOptions().timeZone,revision,counts,...patch}
    replies.shift().resolve(structuredClone(body))
  }
  function fail(message){replies.shift().reject(Error(message))}
  async function show(){
    const op=tap('calendar-guest')
    assert(panel.busy())
    reply()
    await op
    assert(!panel.busy())
    assert.match(get('free-guest').label,/1 個時段/)
  }
  return Object.assign(state,{panel,get,tap,reply,fail,show})
}

test('only actual openings can be selected, and only after a second check',async t=>{
  const s=sheet(t)
  await s.show()
  const op=s.tap('free-guest')
  assert.equal(s.requests.length,2)
  assert.deepEqual(s.chosen,[])
  assert(!s.get('free-guest'))
  s.reply()
  await op
  assert.deepEqual(s.chosen,[[5]])
  assert(!s.panel.active())
})
test('a late or out of date comparison cannot replace earlier choices',async t=>{
  for(const change of ['back','lock','closed','replaced','epoch','vote','schedule','actor','roster','time','no-guest','lost',
    'revision','counts','bad-count','bad-guest','zone','slots','ended','hidden']){
    const s=sheet(t)
    await s.show()
    const op=s.tap('free-guest')
    const patch={}
    if(change==='back')s.panel.back()
    if(change==='lock')s.panel.revoke()
    if(change==='closed')s.time=s.p.starts[0]
    if(change==='replaced')s.actor={...s.actor,character:'new'}
    if(change==='epoch')s.actor={...s.actor,epoch:randomUUID()}
    if(change==='vote')s.p.vote+=1
    if(change==='schedule')s.p.starts[0]+=60000
    if(change==='actor')s.actor.epoch=randomUUID()
    if(change==='roster')s.board.audienceVersion='c'.repeat(32)
    if(change==='time')patch.minutes=90
    if(change==='no-guest')s.actor=null
    if(change==='revision')patch.revision='b'.repeat(64)
    if(change==='counts')patch.counts=s.counts.slice(1)
    if(change==='bad-count')s.counts[4].overlap=-1
    if(change==='bad-guest')s.counts[4].guest='unknown'
    if(change==='zone')patch.zone='bogus'
    if(change==='slots')patch.starts=s.p.starts.slice().reverse()
    if(change==='ended')patch.chosen=1
    if(change==='hidden')s.panel.stop()
    if(change==='lost')s.fail('do not print private context')
    else s.reply(patch)
    await op
    assert.deepEqual(s.chosen,[],change)
    assert(!s.panel.active(),change)
    assert(!s.messages.join('').includes('private'))
  }
})
test('revoked or elapsed results do not trigger a fresh read',async t=>{
  const now=Date.now()
  let clock=now
  t.mock.method(Date,'now',()=>clock)
  for(const delta of [-1,120000]){
    clock=now
    const s=sheet(t)
    await s.show()
    clock+=delta
    await s.tap('free-guest')
    assert(!s.panel.active())
    assert.equal(s.requests.length,1)
    assert.deepEqual(s.chosen,[])
  }
})
test('a cancelled comparison cannot reappear after reopening the same ballot',async t=>{
  const s=sheet(t)
  const old=s.tap('calendar-guest')
  s.panel.back()
  assert(s.requests[0].signal.aborted)
  const next=s.tap('calendar-guest')
  s.reply()
  await old
  assert(s.panel.busy())
  assert(!s.get('free-guest'))
  s.reply({counts:s.counts.map(()=>({guest:'routine',overlap:0,day:0}))})
  await next
  assert(!s.get('free-guest'))
  assert.match(JSON.stringify(s.panel.view()),/推估/)
  assert(!s.panel.busy())
  s.actor=null
  assert(!s.panel.compatible(s.p))
  assert(!s.get('calendar-guest'))
})
