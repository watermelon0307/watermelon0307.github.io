// An existing role with a visible schedule, a second locked phone and a
// real SW upgrade. Never grants a phone permission during the update.
import assert from 'node:assert/strict'
const find=process.env.OFFLINE_PHONE_FIND==='1'
const hours=process.env.OFFLINE_PHONE_HOURS==='1'
const hold=process.env.OFFLINE_PHONE_HOLD==='1'
if(hold)assert(hours)

async function home(page){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'))
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home()})
  await page.waitForFunction(()=>!WarmthOS.depth && !document.querySelector('.wos-moving,.wos-slash') &&
    document.querySelector('.wos-win.top.ready[data-page="Home"]'))
}
async function open(page){
  await home(page)
  await page.evaluate(()=>WarmthOS.nav('TaPhone.html?c=offline_clock',{}))
  const phone=page.frameLocator('.wos-win.top.ready iframe[src*="TaPhone.html"]').last()
  await phone.locator('[data-a=app][data-id=calendar]').first().click()
  await phone.locator('.tp-csch').getByText('圖書館借書',{exact:true}).waitFor()
  return phone
}

export async function prepare(page){
  await page.evaluate(async ([find,hours])=>{
    const {db}=YWVecMemApp, now=Date.now()
    db.tx(()=>{
      if(hours)db.setSetting('yw:initMode','all')
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
        'offline_clock','日和',JSON.stringify({privacyLock:{phone:false,diary:true},timezone:'Asia/Kathmandu',
          proactiveOff:!hours,growth:{enabled:false}}),now,now)
      if(find)for(const key of ['offline_clock_green','offline_clock_blue']){
        db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
          key,'小文',JSON.stringify({privacyLock:{phone:false},proactiveOff:true,growth:{enabled:false}}),now,now)
        db.run("INSERT INTO relations(a,b,description) VALUES('offline_clock',?,'PRIVATE_CONTACT')",key)
      }
      for(const i of [-1,0,1]){
        const day=new Date(now+345*60000+i*86400000).toISOString().slice(0,10)
        db.run("INSERT INTO daily(date,kind,ref,data) VALUES(?, 'schedule', 'offline_clock', ?)",day,JSON.stringify([
          {time:'03:30',source:'weekly',activity:'圖書館借書',inner:'PRIVATE_THOUGHT'},
          {time:'09:45',source:'weekly',activity:'課堂討論',inner:'PRIVATE_THOUGHT'}
        ]))
      }
    })
    await __yuwenLocal.flush()
  },[find,hours])
  await open(page)
  await home(page)
}

export async function verify(page,updated,disconnected){
  const checkConnection=async()=>{
    if(disconnected)disconnected()
    // For a dropped origin the device remains online. Its only permitted
    // server is stopped. The caller verifies zero bytes until reconnection.
    assert.equal(await page.evaluate(()=>navigator.onLine),!!disconnected)
  }
  await checkConnection()
  const phone=await open(page)
  const body=phone.locator('#tpbody')
  assert.doesNotMatch(await body.innerText(),/PRIVATE_THOUGHT/)
  if(updated){
    const toggle=phone.getByRole('switch',{name:'兩地時間'})
    assert.equal(await toggle.getAttribute('aria-checked'),'false')
    await toggle.click()
    const readings=phone.locator('.tp-csch .tp-twin')
    await readings.first().waitFor()
    assert.equal(await toggle.getAttribute('aria-checked'),'true')
    const day=await phone.locator('.tp-cday.on').getAttribute('data-d')
    const previous=new Date(Date.parse(day+'T00:00Z')-86400000).toISOString().slice(0,10)
    const lines=await readings.allInnerTexts()
    assert.deepEqual(lines.map(t=>t.replace(/\s+/g,' ')),[previous+' 21:45',day+' 04:00'].map(t=>
      'TA UTC+5:45 · 你 UTC+0 你的裝置 '+t.replaceAll('-','/')))
    const locked=await body.evaluate(()=>WOS.api('/api/characters/offline_char/phone/calendar?clock=role'))
    assert.equal(locked.locked,true)
    assert.equal(locked.items,undefined)
    // Minimising WARMTH OS may legitimately resume the same calendar.
    // Return to this role's phone desktop to close the app.
    await phone.getByRole('button',{name:'回到桌面',exact:true}).last().click()
    await phone.locator('[data-a=app][data-id=calendar]').first().click()
    await phone.locator('.tp-csch').getByText('圖書館借書',{exact:true}).waitFor()
    assert.equal(await toggle.getAttribute('aria-checked'),'false')
    assert.equal(await readings.count(),0)
    if(hours){
      const protectedRole=await body.evaluate(()=>WOS.api('/api/characters/offline_char/phone/calendar?hours=1'))
      assert.equal(protectedRole.locked,true)
      assert.equal('hoursKey' in protectedRole,false)
      await phone.locator('[data-a=chours]').click()
      assert.equal(await phone.locator('[data-a=chpersonal]').getAttribute('aria-checked'),'false')
      await phone.locator('[data-a=chcheck]').click()
      const free=phone.locator('.tp-hours-result')
      await free.waitFor()
      const text=await free.innerText()
      assert.match(text,/未查你的個人行程/)
      assert.match(text,/UTC\+05:45/)
      assert.doesNotMatch(text,/PRIVATE_|offline_|圖書館借書|課堂討論/)
      assert.equal(await phone.locator('[data-a=chhold]').count(),0)
      if(hold){
        // Stay on the same side of a half-hour while exercising this flow
        // even if the suite launched seconds before the next boundary.
        await page.evaluate(()=>{
          const t=Date.now()
          if(18e5-t%18e5<90000)YWVecMemApp.now=()=>new Date(t-90000)
        })
        await phone.locator('[data-a=chpersonal]').click()
        await phone.locator('[data-a=chcheck]').click()
        await phone.locator('[data-a=chhold]').first().click()
        const review=phone.locator('.tp-hold')
        await review.waitFor()
        const confirmed=await review.innerText()
        assert.match(confirmed,/你 .*UTC[+]00:00/)
        assert.match(confirmed,/TA .*UTC[+]05:45/)
        assert.doesNotMatch(confirmed,/PRIVATE_|offline_|日和|圖書館借書|課堂討論/)
        const tasks=()=>page.evaluate(()=>YWVecMemApp.db.all("SELECT id,title,note,due_at,created_by FROM todos WHERE id LIKE 'td_note_meet_%'"))
        assert.deepEqual(await tasks(),[])
        await phone.locator('[data-a=chsave]').click()
        await page.waitForFunction(()=>YWVecMemApp.db.get("SELECT count(*) n FROM todos WHERE id LIKE 'td_note_meet_%'").n===1)
        await review.waitFor({state:'detached'})
        const rows=await tasks(), task=rows[0]
        assert.equal(rows.length,1)
        assert.deepEqual([task.title,task.note,task.created_by],['預留時間','','user'])
        assert.match(task.id,/^td_note_meet_60_[a-f0-9]{48}$/)
        const d=new Date(task.due_at)
        assert.ok(confirmed.includes('你 '+(d.getUTCMonth()+1)+'/'+d.getUTCDate()+' '+d.toISOString().slice(11,16)),confirmed)
        await phone.locator('[data-a=chours]').click()
        assert.equal(await phone.locator('[data-a=chpersonal]').getAttribute('aria-checked'),'false')
        await phone.locator('[data-a=chours]').click()
        assert.doesNotMatch(await body.innerText(),/預留時間|td_note_meet_/)
        const locked=await body.evaluate(()=>WOS.api('/api/characters/offline_char/phone/calendar?hours=1'))
        assert.equal(locked.locked,true)
        assert.equal('hoursKey' in locked,false)
        await checkConnection()
        await page.evaluate(()=>__yuwenLocal.flush())
        console.log('PASS saved one private interval from the offline phone without changing either role')
      }else{
        await phone.locator('[data-a=chours]').click()
        console.log('PASS role hours without a network, personal check or change to a locked phone')
      }
      assert.equal(await free.count(),0)
    }
    if(find){
      await phone.getByRole('button',{name:'回到桌面',exact:true}).last().click()
      await phone.locator('.tp-row[data-a=directory]').click()
      const q=phone.locator('[data-dir-find]')
      await q.waitFor()
      const contacts=phone.locator('[data-dir-rows] article b')
      const labels=await contacts.allTextContents()
      assert.equal(labels.length,2)
      assert.equal(new Set(labels).size,2)
      for(const value of labels)assert.match(value,/^小文 · [A-Z0-9]{1,4}$/)
      assert.doesNotMatch(await body.innerText(),/PRIVATE_|offline_clock/)
      await q.fill(labels[0].split(' · ')[1].toLowerCase())
      assert.deepEqual(await contacts.allTextContents(),[labels[0]])
      await phone.locator('[data-t=activity]').click()
      await phone.locator('[data-t=contacts]').click()
      await q.waitFor()
      assert.equal(await q.inputValue(),'')
      assert.deepEqual(await contacts.allTextContents(),labels)
      console.log('PASS offline contact matching, no private descriptions and no retained filter')
    }
  }
  await home(page)
}
