// Only the disposable profile's own task service and Home / Workspace.
import {withAngel} from './angel-fixture.mjs'
import assert from 'node:assert/strict'

const width=Number(process.env.FIND_WIDTH||390),height=width>980?856:844
const shots=process.env.TASK_FIND_SHOTS
const mode=process.env.FIND_CASE||'edit'
await withAngel(async page=>{
  page.setDefaultTimeout(12000)
  const shot=async name=>{
    if(!shots)return
    await page.waitForTimeout(285)
    await page.screenshot({path:shots+'/task-'+name+'-'+width+'.png',scale:'css',animations:'disabled'})
  }
  const entry=await page.evaluate(async()=>{
    sim.now=Date.now()
    const db=YWVecMemApp.db,now=sim.now,day=864e5
    const put=(id,title,note,due,done=null,owner='user')=>
      db.run('INSERT INTO todos(id,title,note,due_at,done_at,created_at,created_by) VALUES(?,?,?,?,?,?,?)',
        id,title,note,due,done,now-3*day,owner)
    const copy='td_note_restore_'+'e'.repeat(40)
    put('td_bus','公車站集合','原筆記不轉換',null,now-day)
    put('td_other','北侧车站','僅供比對',null,now-day)
    put('td_earlier','海風採訪 · 校對逐字稿','上回的原件',now-2*day,now-day)
    put(copy,'海風採訪 · 整理錄音 (r1)','第一段，從漁港開始。',null)
    put('td_due','海風採訪 · 整理錄音','聽到第三段。',now+day)
    put('td_vote','海風採訪 · 寄出邀請','先和攝影組核對',now+day*2)
    put('td_notmine','海風 · 角色加入','不應出現',now,null,'role')
    put('td_note_secret','校刊進度','只在備註的地名 七里港',null)
    put('td_bidi','午餐 <img src=x> ＷＩＤＥ４０３','',null)
    for(let i=0;i<25;i++)put('td_book_'+i,'書展 '+String(i).padStart(2,'0'),'清單第 '+i+' 頁',now+i*60000,i<11?now-i*60000:null)
    window.calls=[]
    const orig=window.fetch
    window.fetch=async function(input,options){
      const url=String(input)
      if(url==='/api/core/find'||url==='/api/todos/query'){
        const b=JSON.parse(options.body)
        calls.push(b.op||b.view)
      }
      return orig.call(window,input,options)
    }
    return {copy}
  })
  const top=name=>page.frameLocator('.wos-win.top[data-page="'+name+'"] iframe').first()
  const home=top('Home'),space=top('Workspace')
  const lens=home.locator('.hl-btn[aria-haspopup="dialog"]')
  const input=home.locator('.hl-pane.on input')
  const choose=group=>home.locator('.hl-choice[data-find='+group+']').click()
  const state=code=>home.locator('.hl-status[data-status='+code+']').click()
  const hits=home.locator('.hl-hit')
  const editor=space.locator('.yw-td-editor[open]')
  const title=editor.locator('input[type=text]'),note=editor.locator('textarea')
  const show=async(q,filter='tasks')=>{
    await lens.click()
    await home.locator('.hl-choice[data-find=tasks]').waitFor()
    await choose(filter)
    if(q)await input.fill(q)
  }
  const back=async()=>{
    await page.evaluate(()=>WarmthOS.home())
    await page.waitForFunction(()=>WarmthOS.depth===0)
    await lens.waitFor()
  }
  const saved=id=>page.evaluate(async id=>(await api('todos/query',{view:'record',id})).todos[0],id)
  const starts=async text=>hits.filter({hasText:text}).first().waitFor()
  const fits=async()=>{
    const sizes=await home.locator('.hl-pane.on').evaluate(async p=>{
      // Measure resting hit boxes, after the existing short press feedback.
      await Promise.allSettled([...p.querySelectorAll('button')].flatMap(b=>
        b.getAnimations().filter(a=>Number.isFinite(a.effect?.getTiming().iterations)).map(a=>a.finished)))
      const controls=[...p.querySelectorAll('.hl-filters button,.hl-status,.hl-hit,.hl-q,.hl-close')].filter(b=>b.clientHeight>0)
      return [p.scrollWidth-p.clientWidth,...['.hl-filters','.hl-scroll'].map(k=>{
        const el=p.querySelector(k)
        return el.scrollWidth-el.clientWidth
      }),Math.min(...controls.flatMap(b=>[b.getBoundingClientRect().height,b.getBoundingClientRect().width]))]
    })
    assert.ok(sizes.slice(0,3).every(n=>n<=1)&&sizes[3]>=43,JSON.stringify(sizes))
  }
  try{
    if(mode==='langs'){
      // The locale bundle is intentionally lazy on a fresh Home page.
      await show('')
      await home.locator('.hl-close').click()
      const win=await (await page.locator('.wos-win[data-page=Home] iframe').first().elementHandle()).contentFrame()
      for(const lang of ['ja','ko','en','zh-Hans','zh-Hant']){
        await win.evaluate(lang=>WarmthI18n.setLang(lang),lang)
        await lens.click()
        await choose('tasks')
        await input.fill(lang==='zh-Hans'?'海风':'海風')
        await hits.nth(3).waitFor()
        assert.equal(await hits.locator('mark').first().textContent(),lang==='zh-Hans'?'海风':'海風')
        await fits()
        const labels=await win.evaluate(()=>{
          const s=k=>WarmthI18n.t('find.'+k)
          const status=[...document.querySelectorAll('.hl-status')].map(b=>b.textContent)
          const info=[...document.querySelectorAll('.hl-task-info')].map(b=>b.textContent)
          return [
            status.join('|')===[s('taskAny'),s('taskOpen'),s('taskDone')].join('|'),
            info.some(t=>t.includes(s('taskNone'))),
            info.some(t=>t.includes(s('taskDone'))),
            info.some(t=>t.includes(s('taskDue'))),
            info.some(t=>t.includes(s('taskAdded'))),
            !document.querySelector('.hl-hit img')
          ]
        })
        assert.ok(labels.every(Boolean),lang+' '+JSON.stringify(labels))
        await state('done')
        await starts(lang==='zh-Hans'?'校对逐字稿':'校對逐字稿')
        assert.equal((await saved('td_earlier')).title,'海風採訪 · 校對逐字稿')
        assert.equal(await hits.count(),1)
        await fits()
        if(lang==='zh-Hans'){
          await input.fill('公交站')
          await starts('公交站集合')
          assert.equal(await hits.count(),1)
          assert.equal(await hits.locator('.hl-name mark').textContent(),'公交站')
          assert.equal((await saved('td_bus')).title,'公車站集合')
          await input.fill('校对')
          await starts('校对逐字稿')
          assert.equal(await hits.locator('.hl-name mark').textContent(),'校对')
          assert.equal((await saved('td_earlier')).title,'海風採訪 · 校對逐字稿')
        }
        if(lang==='zh-Hant'){
          await input.fill('公交站')
          await starts('公車站集合')
          await input.fill('北側車站')
          await starts('北侧车站')
        }
        await home.locator('.hl-close').click()
        assert.equal(await win.locator('.hl-status,.hl-task-info').count(),0)
      }
      assert.equal(await page.evaluate(()=>sim.calls),0)
      console.log('✓ five locales, date and state labels, physical targets and disposal',width)
      return
    }
    if(mode==='race'){
      await show('海風')
      await starts('整理錄音 (r1)')
      await page.evaluate(()=>api('todos/td_due',{title:'海風採訪 · 試聽'},'PUT'))
      await home.locator('.hl-retry').waitFor()
      assert.equal(await hits.count(),0)
      await home.locator('.hl-retry').click()
      await starts('試聽')
      await page.context().setOffline(true)
      try{
        await hits.filter({hasText:'試聽'}).click()
        await home.locator('.hl-live').filter({hasText:'連網'}).waitFor({state:'attached'})
        assert.equal(await page.evaluate(()=>WarmthOS.depth),0)
        assert.equal(await hits.count(),4)
      }finally{await page.context().setOffline(false)}
      // Hold only a genuine record read after SQLite answered. A fresh
      // confirmation must catch an edit affecting only its private note.
      await page.evaluate(()=>{
        const read=window.fetch
        let next=2
        window.fetch=async function(input,options){
          const res=await read.call(window,input,options)
          if(next&&String(input)==='/api/todos/query'&&JSON.parse(options.body).view==='record'){
            next--
            await new Promise(resolve=>{window.passResponse=()=>{window.passResponse=null;resolve()}})
            window.completedHolds=(window.completedHolds||0)+1
          }
          return res
        }
      })
      await hits.filter({hasText:'試聽'}).click()
      await page.waitForFunction(()=>!!window.passResponse)
      await space.locator('.ws-task-opening button').click()
      await page.evaluate(()=>passResponse())
      await page.waitForFunction(()=>window.completedHolds===1)
      assert.equal(await editor.count(),0)
      await back()
      await show('試聽')
      await hits.first().click()
      await page.waitForFunction(()=>!!window.passResponse)
      await space.locator('.ws-task-opening button').waitFor()
      await page.evaluate(async()=>{await api('todos/td_due',{note:'剛改好的備註'},'PUT');passResponse()})
      await space.locator('.wos-toast').filter({hasText:'過期'}).waitFor()
      assert.equal(await editor.count(),0)
      await back()
      await show('試聽')
      await hits.first().click()
      await editor.waitFor()
      assert.equal(await note.inputValue(),'剛改好的備註')
      await note.fill('正在改，還沒有存')
      await back()
      await show('海風')
      await hits.filter({hasText:'整理錄音 (r1)'}).click()
      await space.locator('.wos-toast').filter({hasText:'視窗開著'}).waitFor({state:'attached'})
      assert.equal(await editor.count(),1)
      assert.equal(await note.inputValue(),'正在改，還沒有存')
      assert.equal((await saved('td_due')).note,'剛改好的備註')
      assert.equal((await saved(entry.copy)).note,'第一段，從漁港開始。')
      await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:logout')))
      const previous=page.frameLocator('.wos-win[data-page=Workspace] iframe').first()
      await previous.locator('.yw-td-editor').waitFor({state:'detached'})
      assert.equal(await page.evaluate(()=>sim.calls),0)
      console.log('✓ list invalidation, offline cold start, cancel read, late response, preserved unsaved task, logout',width)
      return
    }
    await show('')
    await home.locator('.hl-notice').filter({hasText:'備註不參與搜尋'}).waitFor()
    // The OS independently checks due notifications with a title-free read.
    assert.deepEqual(await page.evaluate(()=>calls.filter(op=>op!=='notify')),[])
    await shot('entry')
    await input.fill('七里港')
    await home.locator('.hl-notice').filter({hasText:'沒有相符'}).waitFor()
    await input.fill('wide403')
    await starts('ＷＩＤＥ４０３')
    assert.equal(await hits.locator('img').count(),0)
    await input.fill('海風')
    await hits.nth(3).waitFor()
    assert.equal(await hits.count(),4)
    assert.doesNotMatch((await hits.allInnerTexts()).join(''),/角色加入|攝影組|漁港|第三段|td_/)
    assert.equal(await hits.locator('[data-id],[data-text]').count(),0)
    await fits()
    await shot('list')
    await state('done')
    await starts('校對逐字稿')
    assert.equal(await hits.count(),1)
    await shot('done')
    await state('open')
    await starts('整理錄音 (r1)')
    assert.equal(await hits.count(),3)
    assert.equal(await page.evaluate(()=>calls.filter(x=>x==='record').length),0)
    await shot('pending')
    await hits.filter({hasText:'整理錄音 (r1)'}).click()
    await editor.waitFor()
    assert.equal(await note.inputValue(),'第一段，從漁港開始。')
    assert.match(await editor.locator('.td-info').innerText(),/不會分享給角色/)
    await shot('edit')
    await note.fill('第一段，從漁港開始。明早整理逐字稿。')
    await title.fill('海風採訪 · 口述紀錄')
    await editor.locator('.td-primary').click()
    await editor.waitFor({state:'detached'})
    assert.equal((await saved(entry.copy)).title,'海風採訪 · 口述紀錄')
    assert.equal((await saved('td_due')).note,'聽到第三段。')
    await back()
    await show('口述紀錄','all')
    await starts('海風採訪 · 口述紀錄')
    await shot('result')
    await choose('tasks')
    await starts('海風採訪 · 口述紀錄')
    await hits.first().click()
    await editor.waitFor()
    assert.equal(await note.inputValue(),'第一段，從漁港開始。明早整理逐字稿。')
    await editor.getByRole('button',{name:'取消',exact:true}).click()
    await editor.waitFor({state:'detached'})
    await back()
    await show('書展')
    await hits.nth(11).waitFor()
    await home.locator('.hl-next').click()
    await hits.nth(11).waitFor()
    await home.locator('.hl-next').click()
    await starts('書展 00')
    assert.equal(await hits.count(),1)
    await home.locator('.hl-previous').click()
    await hits.nth(11).waitFor()
    await hits.filter({hasText:'書展 10'}).click()
    await editor.waitFor()
    assert.equal(await note.inputValue(),'清單第 10 頁')
    assert.match(await editor.locator('.td-info').innerText(),/已完成/)
    await page.evaluate(()=>__yuwenLocal.flush())
    assert.equal(await page.evaluate(()=>sim.calls),0)
    console.log('✓ own titles, no note reads before open, status filters, private draft edit, cached Workspace and 3 pages',width)
  }catch(error){
    await shot('error')
    console.log(await page.evaluate(()=>[calls.slice(-14),...Array.from(document.querySelectorAll('.wos-win.top iframe'),
      f=>[f.src.split('/').at(-1),f.contentDocument?.body?.innerText.slice(0,154)])]))
    throw error
  }
},{width,height})
