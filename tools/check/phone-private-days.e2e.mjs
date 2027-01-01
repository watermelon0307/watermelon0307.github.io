// The personal calendar can list dates that have not been shared with a role.
// Check both calendar routes, including a positive control and revocation.
import assert from 'node:assert/strict'
import {withAngel} from './angel-fixture.mjs'

await withAngel(async page=>{
  const data=await page.evaluate(async()=>{
    angelAdd('reader',{privacyLock:{phone:false}})
    const day='2027-02-12', month=day.slice(0,7)
    const privateTitle='私人紀念卡', privateBirthday='未分享的生日', shared='圖書館借書'
    await api('life/days',{kind:'birthday',who:'user',date:'2000-02-12'})
    await api('life/days',{kind:'birthday',title:privateBirthday,date:'2001-02-12'})
    await api('life/days',{kind:'anniversary',title:privateTitle,date:'2025-02-12'})
    await api('life/share',{todos:true},'PUT')
    await api('todos',{title:shared,due:new Date(2027,1,12,12,30).getTime()})
    const own=await api('life/calendar?from='+day+'&to='+day)
    const phone=()=>{
      const path='characters/reader/phone/calendar?month='+month
      return Promise.all([api(path),api(path+'&clock=role')])
    }
    const open=await phone()
    await api('life/share',{todos:false},'PUT')
    const off=await phone()
    return {own,open,off,privateTitle,privateBirthday,shared,calls:sim.calls}
  })
  for(const item of [data.privateTitle,data.privateBirthday,data.shared])
    assert.ok(JSON.stringify(data.own.items).includes(item),'personal date not present '+item)
  for(const row of [...data.open,...data.off]){
    assert.ok(Array.isArray(row.items),'role calendar unavailable')
    assert.equal(row.items.filter(r=>r.kind==='bday' && r.title==='你的生日').length,1)
    for(const item of [data.privateTitle,data.privateBirthday])
      assert.ok(!JSON.stringify(row).includes(item),'unshared date crossed into the role calendar')
    assert.equal(JSON.stringify(row.items).includes(data.shared),data.open.includes(row),'todo sharing')
  }
  assert.equal(data.calls,0)
  console.log('PASS birthday, private anniversaries, shared task and revocation in both calendar clocks')
})
