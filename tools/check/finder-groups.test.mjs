// Run in a separate process from the application. No host clock changes.
import test from 'node:test'
import assert from 'node:assert/strict'
import {localRange} from '../../os/finder/catalog.mjs'

test('calendar bounds follow local midnight across spring, autumn and leap day',()=>{
  const prior=process.env.TZ
  try{
    process.env.TZ='America/New_York'
    for(const [day,hours] of [['2026-03-08',23],['2026-11-01',25],['2028-02-29',24]]){
      const [start,end]=localRange(day)
      assert.equal((end-start)/3600000,hours)
      assert.equal(new Date(start).getHours(),0)
      assert.equal(new Date(end).getHours(),0)
    }
    process.env.TZ='Asia/Taipei'
    assert.deepEqual(localRange('2026-12-21'),[Date.parse('2026-12-20T16:00Z'),Date.parse('2026-12-21T16:00Z')])
    for(const bad of [false,1,{},'2025-02-29','2026-15-16','2026-1-1','2026-01-01T00:00Z','2026-01-01\n']){
      assert.throws(()=>localRange(bad),{status:400})
    }
  }finally{
    if(prior===undefined)delete process.env.TZ
    else process.env.TZ=prior
  }
})
