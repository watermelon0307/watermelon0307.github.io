// Wall-clock exercise of the real SQL clock and the same Edge dispatch
// handler in a disposable local PostgreSQL. No pg_cron, pg_net or public traffic.
// FLOW_MINUTES=720 runs for twelve hours, with the final poll up to a minute later.
import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { disposable, job } from './flow-db.mjs'

const minutes = Number(process.env.FLOW_MINUTES || 0)
assert.ok(Number.isInteger(minutes) && minutes >= 0 && minutes <= 1440)
await disposable(async ({ api, tick, owners, send }) => {
  const start = Date.now()
  const due = minutes<12 ? [0,minutes] : [0,1,3,6,...[.02,.05,.1,.16,.25,.33,.5,.67,.75,.9,1].map(x => Math.ceil(x*minutes))]
  const jobs = []
  for (const [i,n] of due.entries()) {
    const owner=owners[i%2],at=start+n*60000
    const {id}=await api(owner,'submit',job({due:new Date(at).toISOString()}))
    assert.ok(id)
    jobs.push({id,owner,at})
  }
  const stop=jobs[1]
  await api(stop.owner,'cancel',stop)
  let lost=false, repeats=0, lastCount=-1, worst=0
  for (let n=0;n<=minutes+6;n++) {
    if (n) await delay(Math.max(0,start+n*60000+600-Date.now()))
    for (const data of await tick()) {
      assert.equal(data.action,'dispatch')
      if(minutes>=12 && n===3 && !lost) {lost=true;continue}
      const r=await send(null,'dispatch',data)
      assert.equal(r.saved,true)
      assert.equal((await send(null,'dispatch',data)).status,403)
      repeats++
    }
    let count=0
    for (const {id,owner,at} of jobs) {
      const j=await api(owner,'journal',{id})
      if(id===stop.id) {assert.equal(j.state,'cancelled');continue}
      if (j.state==='done') {
        count++
        assert.equal(j.completed,1)
        assert.equal(j.events.filter(e=>e.event==='completed').length,1)
        const result=await api(owner,'result',{id})
        assert.equal(result.steps.length,3)
        const lag=Date.parse(result.outputs[0].iso)-at
        assert.ok(lag>=0 && lag<275000,'late or early clock result')
        worst=Math.max(worst,lag)
      } else {
        assert.ok(['queued','running'].includes(j.state))
        assert.ok(Date.now()-at<275000,'missed occurrence')
      }
    }
    if(count!==lastCount||!(n%30))console.log('minute',n,'done',count,'of',jobs.length-1,'duplicates rejected',repeats,'max lag including dropped dispatch (ms)',worst)
    lastCount=count
    if(count===jobs.length-1)break
  }
  assert.equal(repeats,jobs.length-1)
  if(minutes>=12)assert.ok(lost)
  console.log('PASS elapsed seconds',Math.round((Date.now()-start)/1000))
})
