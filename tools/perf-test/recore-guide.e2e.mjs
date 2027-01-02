// Offline, self-contained handout. No real account, role, wallet or external service.
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {localBrowser} from '../check/browser-fixture.mjs'

const {browser,context,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true})
const errors=[], requests=[]
const url=base+'/docs/warmth-recore.html', key='warmth.recore.acceptance.v1'
const el=sel=>page.locator(sel)
const checked=async()=>el('.taskbox input:checked').evaluateAll(list=>list.map(x=>x.value))
const pick=async data=>{
  await page.evaluate(()=>document.getElementById('status').textContent='')
  await el('#pick').setInputFiles({name:'check.json',mimeType:'application/json',buffer:Buffer.from(data)})
  await page.waitForFunction(()=>/已合併進度|無法辨識進度檔/.test(document.getElementById('status').textContent))
}
const fit=async()=>{
  const overflow=await page.evaluate(()=>{
    const elems=[...document.querySelectorAll('body,header,nav,.sheet,.summary-block,.actions,.row,.copy,.hero,.line,.drag,.metrics,.lab-method,.lab-method table,.lab-search,.lab-search table')]
    return elems.filter(x=>x.scrollWidth>x.clientWidth+1).map(x=>x.className||x.tagName)
  })
  assert.deepEqual(overflow,[])
}
try {
  page.on('pageerror',e=>errors.push(e.message))
  page.on('request',req=>{if(!req.url().startsWith('blob:')&&!req.url().startsWith('data:'))requests.push(req.url())})
  // Progress written by the earlier ten-page edition must survive upgrades.
  await page.addInitScript(storageKey=>{
    if (!localStorage.getItem(storageKey))
      localStorage.setItem(storageKey,JSON.stringify({schema:'warmth-recore-checks',version:1,checked:['folders','tasks']}));
  },key)
  await page.goto(url)
  assert.deepEqual(requests,[url])
  const fields=el('.taskbox input')
  const ids=await fields.evaluateAll(list=>list.map(x=>x.value))
  assert.equal(new Set(ids).size,24)
  assert.equal(ids.length,24)
  assert.deepEqual(ids,'rates swipe cancel folders pages dock tasks alerts search privacy link load lists leak freeze sync stream memory voice devices offline soak preserve ledger'.split(' '))
  assert.deepEqual(await checked(),['folders','tasks'])
  const anchors=await el('[id]').evaluateAll(elements=>elements.map(x=>x.id))
  assert.equal(new Set(anchors).size,anchors.length)
  assert.equal(await el('.sheet').count(),61)
  assert.deepEqual(await el('.folio span:last-child').allTextContents(),
    Array.from({length:61},(_,i)=>String(i+1).padStart(2,'0')+' / 61'))
  const recovery=await el('#protect').innerText()
  assert.match(recovery,/資料與儲存[\s\S]+跨分頁保留聊天草稿[\s\S]+明文/)
  assert.match(recovery,/本機存檔失敗[\s\S]+匯出備份[\s\S]+重試儲存/)
  assert.match(recovery,/存檔讀取中斷[\s\S]+重新讀取/)
  assert.match(await el('#startup').innerText(),/Web Vitals[\s\S]+HTTP 快取命中率[\s\S]+Service Worker/)
  assert.match(await el('#recent').innerText(),/防誤關/)
  assert.match(await el('#switch').innerText(),/P95/)
  await page.emulateMedia({media:'print'})
  const sheets=await el('.sheet').evaluateAll(items=>items.map(s=>Math.round(s.getBoundingClientRect().height)))
  assert.ok(sheets.every(height=>height>690 && height<=696),String(sheets))
  await page.emulateMedia({media:'screen'})
  assert.equal(await el('link[rel=stylesheet],script[src],iframe,img[src],form').count(),0)
  assert.equal(await el('#pdf').evaluate(a=>a.href),base+'/docs/warmth-recore.pdf')
  assert.equal(await el('#download').evaluate(a=>a.href),url)
  const method=el('.lab-method')
  await method.locator('summary').tap()
  assert.equal(await method.locator('table:visible').count(),1)
  const numeric=cell=>Number(cell.replaceAll(',',''))
  const pairs=await method.locator('tbody tr').evaluateAll(rows=>rows.map(row=>[...row.querySelectorAll('td')].map(el=>el.textContent)))
  assert.equal(pairs.length,4)
  for (const [index,row] of pairs.entries()) {
    assert.equal(row.length,2)
    for (const [i,value] of row.map(numeric).entries()) {
      assert.ok(value>0)
      if(index%2)assert.ok(value>=numeric(pairs[index-1][i]),'cannot see desktop before ready')
    }
  }
  for(const [width,height] of [[320,625],[390,844],[820,1024],[1024,768],[1366,768]]) {
    await page.setViewportSize({width,height})
    await page.emulateMedia({colorScheme:width===320?'dark':'light',reducedMotion:'reduce'})
    await fit()
  }
  await page.setViewportSize({width:320,height:690})
  await page.evaluate(()=>document.documentElement.style.fontSize='125%')
  await fit()
  await page.evaluate(()=>document.documentElement.style.fontSize='')
  await page.evaluate(()=>localStorage.setItem('other.test','keep'))
  await context.setOffline(true)
  const [samples]=await Promise.all([page.waitForEvent('download'),el('#sample-csv').tap()])
  assert.equal(samples.suggestedFilename(),'WARMTH-RECORE-home-20261230.csv')
  const [header,...opened]=(await readFile(await samples.path(),'utf8')).trim().split(/\r?\n/).map(row=>row.split(','))
  assert.equal(opened.length,64)
  assert.equal(header.length,18)
  const timing=metric=>header.indexOf(metric)
  const versions=['1.7.46','1.10.29']
  const medians=await el('#numbers .metrics .bar b').allTextContents()
  assert.equal(medians.length,4)
  for (const [index,version] of versions.entries()) {
    for (const [phase,mode] of ['首開','快取重開'].entries()) {
      const group=opened.filter(row=>row[0]===version&&row[2]===mode)
      assert.equal(group.length,16)
      assert.equal(new Set(group.map(row=>row[1])).size,16)
      assert.ok(group.every(row=>Number(row[timing('啟動角色數')])===[510,26][index]))
      if(!phase){
        const median=key=>group.map(r=>Number(r[timing(key)])).sort((a,b)=>a-b)[7]
        assert.equal(numeric(medians[index]),median('桌面就緒ms'))
        assert.equal(medians[index+2],(median('瀏覽器回報傳輸量B')/1e6).toFixed(2))
      }
      for (const [column,label] of ['桌面就緒ms','遮罩消失ms'].entries()) {
        const slow=group.map(row=>Number(row[timing(label)])).sort((a,b)=>a-b)[11]
        assert.equal(slow,numeric(pairs[phase*2+column][index]))
      }
    }
  }
  await method.locator('summary').tap()
  assert.equal(await method.locator('table').isVisible(),false)
  const search=el('#lab-search')
  await search.locator('summary').tap()
  const tables=search.locator('table:visible')
  assert.equal(await tables.count(),4)
  const [measurements]=await Promise.all([page.waitForEvent('download'),el('#search-csv').tap()])
  assert.equal(measurements.suggestedFilename(),'WARMTH-RECORE-search-20261230-v11031.csv')
  const [labels,...rows]=(await readFile(await measurements.path(),'utf8')).trim().split(/\r?\n/).map(row=>row.split(','))
  assert.equal(labels.length,9)
  assert.equal(rows.length,556)
  assert.ok(rows.every(row=>row.length===9 && +row[6]>=0 && +row[7]>0))
  const compare=async(index,engine,keys,versions)=>{
    const observed=await tables.nth(index).locator('tbody tr').evaluateAll(items=>
      items.map(row=>[...row.querySelectorAll('td')].map(cell=>cell.textContent)))
    assert.equal(observed.length,keys.length)
    for(const [i,[category,pct,mode]] of keys.entries()){
      for(const [col,version] of versions.entries()){
        const group=rows.filter(r=>r[0]===category && r[1]===engine && r[2]===version && (!mode||r[5]===mode))
        assert.equal(group.length,mode==='首次'?7:mode==='後續'?42:45)
        const values=group.map(r=>+r[6]).sort((a,b)=>a-b)
        assert.equal(values[Math.ceil(values.length*pct/100)-1],numeric(observed[i][col]))
        const requests=category==='聊天首頁' && col===0 ? 20:1
        assert.ok(group.every(r=>+r[7]===requests))
      }
    }
  }
  for(const [i,engine] of ['Chromium','WebKit'].entries()){
    await compare(i,engine,[['聊天首頁',50],['聊天首頁',95],['全聊天搜尋',50],['全聊天搜尋',95]],['1.10.29','1.10.31'])
    await compare(i+2,engine,[['大型對話',50,'首次'],['大型對話',50,'後續'],['大型對話',95,'後續']],['1.10.28','1.10.29'])
  }
  await page.evaluate(()=>document.documentElement.style.fontSize='125%')
  await fit()
  await page.evaluate(()=>document.documentElement.style.fontSize='')
  await search.locator('summary').tap()
  const apps=el('#lab-apps')
  await apps.locator('summary').tap()
  const [tapData]=await Promise.all([page.waitForEvent('download'),el('#app-csv').tap()])
  assert.equal(tapData.suggestedFilename(),'WARMTH-RECORE-apps-20261230-v11031.csv')
  const [tapKeys,...taps]=(await readFile(await tapData.path(),'utf8')).trim().split(/\r?\n/).map(row=>row.split(','))
  assert.equal(taps.length,320)
  assert.equal(tapKeys.length,10)
  assert.ok(taps.every(r=>r.length===10 && +r[6]>=+r[7] && +r[7]>0 && +r[8]>0))
  const bars=(await el('#switch .bar b').allTextContents()).map(numeric)
  assert.equal(bars.length,4)
  for(const [i,engine] of ['Chromium','WebKit'].entries()){
    const grid=await apps.locator('table:visible').nth(i).locator('tbody tr').evaluateAll(items=>
      items.map(row=>[...row.querySelectorAll('td')].map(cell=>cell.textContent)))
    assert.equal(grid.length,8)
    for(const [j,v] of ['1.10.28','1.10.31'].entries()){
      const all=taps.filter(row=>row[0]===engine && row[1]===v)
      assert.equal(all.length,80)
      let n=0
      for(const mode of ['重用','新開','返回']){
        const returning=mode==='返回'
        const times=all.filter(r=>returning||r[5]===mode).map(r=>Number(r[returning?8:6])).sort((a,b)=>a-b)
        assert.ok(times.length)
        if(!returning)assert.equal(times.length,numeric(grid[n++][j]))
        for(const p of [50,95]){
          const observed=times[Math.ceil(times.length*p/100)-1]
          assert.equal(numeric(grid[n++][j]),observed)
          if(j===1 && mode==='重用')assert.equal(bars[i+(p===95?2:0)],observed)
        }
      }
    }
  }
  await page.evaluate(()=>document.documentElement.style.fontSize='125%')
  await fit()
  await page.evaluate(()=>document.documentElement.style.fontSize='')
  await apps.locator('summary').tap()
  const picker=el('#lab-picker')
  await picker.locator('summary').tap()
  assert.equal(await picker.locator('table:visible').count(),2)
  const [pickerfile]=await Promise.all([page.waitForEvent('download'),el('#picker-csv').tap()])
  assert.equal(pickerfile.suggestedFilename(),'WARMTH-RECORE-picker-20261230-v11031.csv')
  const [picklabels,...pickdata]=(await readFile(await pickerfile.path(),'utf8')).trim().split(/\r?\n/).map(row=>row.split(','))
  assert.equal(picklabels.length,12)
  assert.equal(pickdata.length,20)
  const pickvals=(await el('#room-search .bar b').allTextContents()).map(numeric)
  const roomvals=(await el('#inbox-search .bar b').allTextContents()).map(numeric)
  for(const [i,engine] of ['Chromium','WebKit'].entries()){
    const cells=await picker.locator('table tbody').nth(i).locator('tr').evaluateAll(items=>
      items.map(row=>[...row.querySelectorAll('td')].map(cell=>cell.textContent)))
    assert.equal(cells.length,5)
    for(const [j,v] of ['1.10.30','1.10.31'].entries()){
      const samples=pickdata.filter(r=>r[0]===engine && r[1]===v)
      assert.equal(samples.length,5)
      assert.ok(samples.every(r=>r.length===12 && +r[5]+ +r[6]===+r[7] && +r[8]+ +r[9]===+r[10] &&
        +r[11]===j && (j ? +r[6]===0 && +r[9]===0 : +r[6]>0 && +r[9]>0)))
      for(const [n,col] of [3,4,6,7,10].entries()){
        const median=samples.map(r=>+r[col]).sort((a,b)=>a-b)[2]
        assert.equal(numeric(cells[n][j]),col===10 ? Number((median/1e6).toFixed(2)) : median)
        if(col===4)assert.equal(pickvals[i*2+j],median)
      }
      const inbox=rows.filter(r=>r[0]==='聊天首頁' && r[1]===engine && r[2]===(j?v:'1.10.29'))
      assert.equal(roomvals[i*2+j],inbox.map(r=>+r[6]).sort((a,b)=>a-b)[22])
    }
  }
  await page.evaluate(()=>document.documentElement.style.fontSize='125%')
  await fit()
  await page.evaluate(()=>document.documentElement.style.fontSize='')
  await picker.locator('summary').tap()
  // Re-read the downloadable measurements while offline, then validate
  // each chart independently. Keep small-device text scaling enabled.
  const series={}
  for(const [key,sets] of [
    ['previews',[['previews',200]]],
    ['library',[['library',240],['idle',48]]],
    ['chatprep',[['prepare',1792],['previewwork',32]]],
    ['longchat',[['longchat',984]]],
    ['branches',[['branches',64]]],
    ['edits',[['edits',768]]],
    ['refresh',[['refresh',840]]],
    ['growth',[['growth',64]]],
    ['comparison',[['comparison',128]]],
    ['livechanges',[['livechanges',768]]],
    ['repairs',[['repairs',1472]]],
    ['glyphs',[['glyphs',120]]],
    ['film',[['film',28],['card',4]]],
    ['usage',[['usage',80]]],
    ['desktop',[['desktop',80]]],
    ['dispatch',[['dispatch',48]]],
    ['ink',[['ink',1024]]],
    ['transactions',[['transactions',512]]],
    ['opening',[['opening',512]]],
    ['launches',[['launches',80]]],
    ['lookup',[['lookup',192]]],
    ['slices',[['slices',768],['stalls',18]]],
    ['cycles',[['cycles',1200],['sampling',124],['lifetime',69]]],
  ]) {
    const method=el('#lab-'+key)
    await method.locator('summary').tap()
    await page.evaluate(()=>document.documentElement.style.fontSize='125%')
    await fit()
    await page.evaluate(()=>document.documentElement.style.fontSize='')
    for(const [group,n] of sets) {
      const [file]=await Promise.all([page.waitForEvent('download'),el('#'+group+'-csv').tap()])
      assert.equal(file.suggestedFilename(),'WARMTH-RECORE-'+group+(group==='lookup'?'-20270102-v11191.csv':['dispatch','ink','transactions','opening','launches'].includes(group)?'-20270101-v11154.csv':['usage','desktop'].includes(group)?'-20270101-v11095.csv':['repairs','glyphs','film','card'].includes(group)?'-20261231-v11069.csv':group==='livechanges'?'-20261231-v11061.csv':group==='comparison'?'-20261231-v11060.csv':['growth','slices','stalls'].includes(group)?'-20261231-v11058.csv':group==='refresh'?'-20261231-v11055.csv':['branches','edits'].includes(group)?'-20261231-v11054.csv':group==='longchat'?'-20261231-v11053.csv':['prepare','previewwork'].includes(group)?'-20261231-v11051.csv':'-20261231-v11033.csv'))
      const [titles,...data]=(await readFile(await file.path(),'utf8')).trim().split(/\r?\n/).map(row=>row.split(','))
      assert.equal(data.length,n)
      assert.ok(data.every(row=>row.length===titles.length && !row.some(cell=>/^[=+@-]/.test(cell))))
      series[group]=data
    }
    await method.locator('summary').tap()
  }
  const halves=rows=>{
    const values=rows.sort((a,b)=>a-b),k=Math.floor(values.length/2)
    return (values[k]+values[Math.floor((values.length-1)/2)])/2
  }
  const labs=['Chromium','WebKit']


  const growthRounds=8
  const matrix=async (key,j)=>el('#lab-'+key+' table').nth(j).locator('tbody tr').evaluateAll(items=>
    items.map(tr=>[...tr.querySelectorAll('td')].map(td=>Number(td.textContent))))
  const verifyMetric=(rows,pos,v,samples,convert=x=>x)=>{
    assert.equal(samples.length,growthRounds)
    assert.equal(rows[pos*2][v],convert(halves(samples)))
    assert.equal(rows[pos*2+1][v],convert(samples[Math.ceil(.75*samples.length)-1]))
  }
  const deltaBars=(await el('#edit-growth .bar b').allTextContents()).map(Number)
  const retryBars=(await el('#verify-slices .bar b').allTextContents()).map(Number)
  const scenarios='cold four before activated arrivals also-four sub recall edited wider race recovered'.split(' ')
  for(const [i,engine] of labs.entries()){
    const r=await matrix('slices',4+i)
    for(const [v,label] of ['A','B'].entries()){
      const pick=row=>row[0]===engine && row[1]===label
      const cases=series.stalls.filter(pick)
      assert.equal(cases.length,v?5:4)
      for (const [j,stage] of ['timeout','after-turn','few'].entries()){
        const test=cases.find(rec=>rec[5]===stage)
        assert.equal(r[j][v],+test[6])
        if(v){
          assert.ok(+test[7]===0 && +test[10]===0 && +test[11]<2)
          assert.equal(+test[9],j===2?512:2304)
        }
      }
    }
    for(const j of [0,1]){
      const grid=await matrix('growth',i*2+j)
      const timings=await matrix('slices',i*2+j)
      for(const [v,label] of ['A','B'].entries()){
        const pick=row=>row[0]===engine && row[1]===label
        const log=series.growth.filter(row=>pick(row) && row[2]===(j?'long':'short'))
        const ledger=series.slices.filter(row=>pick(row) && row[4]===(j?'deltamix':'deltaex'))
        assert.equal(ledger.length,scenarios.length*growthRounds)
        for(const row of log){
          assert.equal(+row[5],j?20000:100000)
          assert.equal(+row[9],+row[5]-7)
          assert.equal(+row[12],593)
          assert.equal(+row[19],+row[17]-row[16])
          assert.ok(+row[15]>0)
        }
        for(const [y,k] of [7,8,19].entries())
          verifyMetric(grid,y,v,log.map(row=>+row[k]),x=>k===19?Math.round(x*10/1024)/10:x)
        for(const [y,k] of scenarios.entries()){
          const history=ledger.filter(row=>row[5]===k)
          verifyMetric(timings,y,v,history.map(r=>+r[6]))
          if(k==='arrivals')assert.ok(history.every(r=>v ?
            +r[7]===0 && +r[9]===1280 && +r[10]===0 : +r[7]===10))
          if(k==='race' && v)assert.ok(history.every(r=>+r[7]>=1 && +r[8]>=20 && +r[10]===0 && +r[11]===1))
        }
        if(j) {
          assert.equal(grid[4][v],deltaBars[2*i+v])
          assert.equal(timings[2*scenarios.indexOf('arrivals')][v],retryBars[2*i+v])
        }
      }
    }
  }

  const followup=6
  const measures=[['editable','new'],['editable','stale'],['editmixed','new'],['editmixed','stale'],
    ...'four before activated arrivals also-four sub recall edited race recovered'.split(' ').map(k=>['deltamix',k])]
  const updateBars=await el('#search-updates .bar b').allTextContents()
  for(const [i,engine] of labs.entries()) {
    const rows=await el('#lab-refresh table').nth(i).locator('tbody tr').evaluateAll(items=>
      items.map(tr=>[...tr.querySelectorAll('td')].map(td=>Number(td.textContent))))
    for (const [j,[name,stage]] of measures.entries()) for(const [v,version] of ['A','B'].entries()) {
      const records=series.refresh.filter(r=>r[0]===engine && r[1]===version && r[2]===name && r[5]===stage)
      const ms=records.map(r=>Number(r[6]))
      assert.deepEqual(records.map(r=>Number(r[3])),Array.from({length:followup},(_,i)=>i+1))
      assert.equal(rows[2*j][v],halves(ms))
      assert.equal(rows[2*j+1][v],ms[Math.ceil(.75*ms.length)-1])
      if (stage==='arrivals') {
        assert.ok(records.every(r=>Number(r[7])===(v?10:198)))
        assert.equal(Number(updateBars[2*i+v]),halves(ms))
      }
      if (stage==='race' && v) assert.ok(records.every(r=>r[11]==='0' && +r[7]>=12 && +r[7]<=32))
    }
  }

  assert.match(await el('#branch-copy').innerText(),/建立分支[\s\S]*管理分支[\s\S]*比較/)
  const stages='cold edit new stale tie sub caption recalled old-caption other-block other-room rollback'.split(' ')
  const batches=[
    ['branches','#branch-copy',['short','long'],['edit_ms','compare_ms'],0,0],
    ['edits','#edit-search',['edit','mixed'],stages,1,2]
  ]
  const rounds=8
  for(const [i,engine] of labs.entries()){
    const data=await el('#lab-branches table').nth(4+i).locator('tbody tr').evaluateAll(rows=>
      rows.map(tr=>[...tr.querySelectorAll('td')].map(td=>Number(td.textContent))))
    assert.equal(data.length,8)
    for(const [j,name] of ['short','long'].entries()) for(const [v,version] of ['A','B'].entries()){
      const samples=series.branches.filter(row=>row[0]===engine && row[1]===version && row[2]===name)
      for(const [z,column] of [16,17,19,19].entries()){
        const sizes=samples.map(row=>Number(row[column])).sort((a,b)=>a-b)
        const center=z===3?sizes[Math.ceil(.75*sizes.length)-1]:halves(sizes)
        assert.equal(data[4*j+z][v],Math.round(center*10/1024)/10)
      }
    }
  }
  for(const [key,selector,cases,steps,testCase,chart] of batches){
    const bars=(await el(selector+' .bar b').allTextContents()).map(Number)
    assert.equal(bars.length,4)
    for(const [i,engine] of labs.entries()) for(const [j,name] of cases.entries()) {
      const cells=await el('#lab-'+key+' table').nth(2*i+j).locator('tbody tr').evaluateAll(rows=>
        rows.map(tr=>[...tr.querySelectorAll('td')].map(td=>Number(td.textContent))))
      assert.equal(cells.length,2*steps.length)
      for(const [v,version] of ['A','B'].entries()) {
        const rows=series[key].filter(r=>r[0]===engine && r[1]===version && r[2]===name)
        if (key==='branches') for(const row of rows) {
          const copied=(name==='short'?100000:20000)-7
          assert.equal(+row[9],copied)
          assert.equal(+row[10],v ? Math.ceil(copied/512) : copied)
          assert.equal(+row[12],593)
          assert.equal(+row[13],v?0:2*copied)
          assert.equal(+row[17]-Number(row[16]),+row[19])
        }
        for(const [k,stage] of steps.entries()) {
          const selected=key==='branches'?rows:rows.filter(r=>r[5]===stage)
          assert.deepEqual(selected.map(r=>Number(r[3])),Array.from({length:rounds},(_,i)=>i+1))
          const times=selected.map(r=>Number(r[key==='branches'?7+k:6]))
          assert.ok(times.every(x=>x>0))
          assert.equal(cells[2*k][v],halves(times))
          assert.equal(cells[2*k+1][v],times[Math.ceil(.75*times.length)-1])
          if(j===testCase && k===chart)assert.equal(bars[2*i+v],halves(times))
        }
      }
    }
  }

  assert.match(await el('#page-order').innerText(),/兩指[\s\S]*套用排列[\s\S]*排列檔案/)
  const ranges=await el('#search-range .bar b').allTextContents()
  for(const [i,lab] of labs.entries()) {
    const body=await el('#lab-longchat table').nth(i).locator('tbody tr').evaluateAll(rows=>
      rows.map(tr=>[...tr.querySelectorAll('td')].map(el=>Number(el.textContent))))
    const steps=['plain','mixed','picker'].flatMap(t=>(t==='picker'?['first','prepared','typed']:['initial','query','final']).map(key=>[t,key]))
    for(const [j,[category,phase]] of steps.entries()) for(const [v,version] of ['A','B'].entries()) {
      const values=series.longchat.filter(r=>r[0]===lab && r[1]===version && r[2]===category && r[4]===phase).map(r=>Number(r[5]))
      assert.equal(values.length,phase==='query'?category==='mixed'?108:84:6)
      assert.equal(body[2*j][v],halves(values))
      assert.equal(body[2*j+1][v],values[Math.ceil(.75*values.length)-1])
      if (category==='mixed' && phase==='final') assert.equal(Number(ranges[2*i+v]),halves(values))
    }
  }

  // The complete index is usable offline, with an enlarged font and an IME.
  assert.deepEqual(await el('.chapters a').evaluateAll(links=>links.map(l=>l.hash.slice(1))),['start','launch','recent','privacy','numbers','switch','inbox-search','room-search','protect','startup','update-save','repeat-search','library-cost','endurance','chat-cost','world-cost','keep-sms','desktop-recovery','page-order','search-range','branch-copy','edit-search','search-updates','timeline','edit-growth','verify-slices','speak','large-save','diverge','live-search','prepare-home','repair-search','mixed-search','memory-view','keepsake','call-consent','same-time','mobile-release','asset-count','load-budget','group-names','agent-review','wait-help','group-delay','hand-input','local-edits','reopen-db','latest-load','run-motion','role-invite','voice-bills','reading-position','offline-index','index-speed','chat-bills'])
  const catalog=el('#contents'),query=el('#handbook-query')
  await catalog.locator('summary').tap()
  await page.evaluate(()=>document.documentElement.style.fontSize='125%')
  await fit()
  assert.equal(await el('.chapters a:visible').count(),55)
  for(const [term,section] of [['待辦讀取測試','#memory-view'],['分句語音讀取測試','#speak']]){
    await query.fill(term)
    assert.deepEqual(await el('.chapters a:visible').evaluateAll(list=>list.map(link=>link.hash)),[section])
  }
  await query.fill('已讀標記與長對話')
  assert.deepEqual(await el('.chapters a:visible').evaluateAll(list=>list.map(link=>link.hash)),['#inbox-search'])
  await query.fill('持續詞條')
  assert.deepEqual(await el('.chapters a:visible').evaluateAll(list=>list.map(link=>link.hash)),['#world-cost'])
  await query.fill('只同意這一則')
  assert.deepEqual(await el('.chapters a:visible').evaluateAll(list=>list.map(link=>link.hash)),['#chat-bills'])
  await query.fill('長間隔次數')
  assert.deepEqual(await el('.chapters a:visible').evaluateAll(list=>list.map(link=>link.hash)),['#run-motion'])
  await query.fill('群聊')
  const roomHits=await el('.chapters a:visible').evaluateAll(links=>links.map(l=>l.hash))
  assert.ok(roomHits.includes('#group-names')&&roomHits.includes('#group-delay'))
  await query.fill('No-such-data-364592')
  assert.equal(await el('.chapters a:visible').count(),0)
  assert.match(await el('#matches').textContent(),/找不到/)
  await query.fill('暫時的內容　回滾')
  assert.equal(await el('.chapters a:visible').count(),1)
  assert.equal(await el('.chapters a:visible').getAttribute('href'),'#local-edits')
  await query.fill('手寫')
  await el('.chapters a[href="#hand-input"]').tap()
  await page.waitForFunction(()=>location.hash==='#hand-input' && document.activeElement.id==='hand-input')
  assert.ok(!await catalog.evaluate(e=>e.open))
  assert.equal(await el('.sheet .to-index').count(),55)
  await el('#hand-input .to-index').tap()
  await page.waitForFunction(()=>location.hash==='#contents' && document.getElementById('contents').open)
  assert.equal(await query.inputValue(),'手寫')
  await query.fill('ＷｅｂＫｉｔ')
  assert.equal(await el('.chapters a:visible').count(),await el('article.sheet').evaluateAll(sheets=>
    sheets.filter(s=>Array.from(s.querySelectorAll('.sheet-head span:first-child,h2,.lede,.reading,aside,details summary,details p')).some(x=>/webkit/i.test(x.textContent))).length))
  await query.fill('同名時')
  await query.dispatchEvent('keydown',{key:'Enter',isComposing:true,bubbles:true})
  assert.ok(await catalog.evaluate(e=>e.open))
  await query.press('Enter')
  await page.waitForFunction(()=>location.hash==='#group-names' && document.activeElement.id==='group-names')
  await page.evaluate(()=>document.documentElement.style.fontSize='')
  assert.equal(await el('#large-save .guide li').count(),3)
  assert.match(await el('#large-save').innerText(),/匯出備份[\s\S]+請勿清除網站資料[\s\S]+無痕視窗/)
  // Recalculate each new measurement from the downloadable rows.
  const versions17=['1.10.84','1.10.94']
  const byVersion=(v,rows,k)=>rows.filter(row=>row[k]===versions17[v])
  const q=(rows,k,n)=>rows.map(row=>+row[k]).sort((a,b)=>a-b)[n-1]
  const cacheTimes=[],homeTimes=[]
  const cacheMatrix=await matrix('usage',0)
  const readyMatrix=await matrix('desktop',0)
  for(let j=0;j<2;j++)for(let v=0;v<2;v++){
    const rows=byVersion(v,series.usage,1).filter(row=>row[0]===labs[j])
    assert.equal(rows.length,20)
    assert.equal(new Set(rows.map(row=>row[2])).size,20)
    assert.ok(rows.every(row=>+row[4]===128 && +row[5]===131072 && +row[6]===(v?0:128)))
    const m=halves(rows.map(row=>+row[7]))
    assert.deepEqual(cacheMatrix[2*j+v],[m,q(rows,7,15),q(rows,7,19)])
    cacheTimes.push(m)
    const runs=byVersion(v,series.desktop,0).filter(row=>row[4]===(j?'repeat':'cold'))
    assert.equal(runs.length,20)
    assert.equal(new Set(runs.map(row=>[row[1],row[2]].join('-'))).size,20)
    assert.ok(runs.every(row=>+row[5]>0 && +row[6]>=+row[5] && +row[7]>=+row[6] && +row[11]===(v?1275449:1316503)))
    assert.deepEqual(readyMatrix[2*j+v],[5,6,7].map(k=>q(runs,k,15)))
    homeTimes.push(q(runs,5,15))
  }
  assert.deepEqual((await el('#asset-count .bar b').allTextContents()).map(Number),cacheTimes)
  assert.deepEqual((await el('#load-budget .bar b').allTextContents()).map(Number),homeTimes)
  assert.match(await el('#call-consent').innerText(),/只看不記[\s\S]+重試關閉/)
  assert.match(await el('#same-time').innerText(),/兩地時間[\s\S]+確認加入私人待辦/)
  assert.match(await el('#mobile-release').innerText(),/未簽章[\s\S]+網頁版/)
  // Compare every new table and chart with its underlying paired runs.
  const releases18=['1.11.45','1.11.54'],patches18=['1.11.53','1.11.54']
  const compare18=(actual,expected)=>{
    assert.equal(actual.length,expected.length)
    expected.forEach((n,k)=>assert.ok(Math.abs(actual[k]-n)<.011,String([k,n,actual[k]])))
  }
  const bars18=async (id,values)=>compare18((await el('#'+id+' .bar b').allTextContents()).map(Number),values)
  const paired18=(runs,v,n,r)=>{
    assert.equal(runs.length,n)
    runs.forEach((row,i)=>{
      assert.equal(+row[r],i+1)
      assert.equal(+row[r+1],Number(i%2===v))
    })
  }
  const dispatch18=[],ink18=[],tx18=[],opening18=[],load18=[]
  for(const [i,engine] of labs.entries())for(let v=0;v<2;v++){
    const slot=2*i+v
    const group=series.dispatch.filter(r=>r[0]===releases18[v] && r[1]===engine)
    paired18(group,v,12,2)
    assert.ok(group.every(r=>+r[4]>0 && +r[5]>0 && +r[6]>0 && +r[7]===(v?1:2)))
    compare18((await matrix('dispatch',0))[slot],[4,5,6].map(k=>q(group,k,9)))
    dispatch18.push(q(group,5,9))
    const strokes=series.ink.filter(r=>r[0]===engine && r[1]===(v?'SIMD':'JS'))
    paired18(strokes,v,256,2)
    assert.ok(strokes.every(r=>+r[4]===240 && +r[5]>=0))
    compare18((await matrix('ink',0))[slot],[128,192,244].map(n=>q(strokes,5,n)))
    ink18.push(q(strokes,5,244))
    for(const [j,limit] of [256,1024].entries()){
      const edits=series.transactions.filter(r=>r[0]===patches18[v] && r[1]===engine && +r[4]===limit)
      paired18(edits,v,64,2)
      assert.ok(edits.every(r=>+r[5]>0))
      compare18((await matrix('transactions',j))[slot],[32,48,61].map(n=>q(edits,5,n)))
      if(!j)tx18.push(q(edits,5,32))
    }
    for(const [j,scene] of ['fresh','repeat'].entries()){
      const db=series.opening.filter(r=>r[0]===patches18[v] && r[1]===engine && r[2]===scene)
      paired18(db,v,64,3)
      assert.ok(db.every(r=>+r[5]===5 && +r[6]>0 && +r[7]===(v?1:10) && +r[8]===(v?0:117)))
      compare18((await matrix('opening',j))[slot],[32,61].map(n=>q(db,6,n)))
      if(j)opening18.push(q(db,6,61))
    }
    const loads=series.launches.filter(r=>r[0]===releases18[v] && r[3]===(i?'repeat':'cold'))
    paired18(loads,v,20,1)
    assert.ok(loads.every(r=>+r[4]>0 && +r[5]>=+r[4] && +r[6]>=+r[5] && +r[7]>=0 && +r[10]>0))
    compare18((await matrix('launches',0))[slot],[4,5,6].map(k=>q(loads,k,15)))
    load18.push(q(loads,4,15))
  }
  await bars18('group-delay',dispatch18)
  await bars18('hand-input',ink18)
  await bars18('local-edits',tx18)
  await bars18('reopen-db',opening18)
  await bars18('latest-load',load18)
  // Check the paired local index builds, including the slower WebKit case.
  const compared=[]
  const lookupTable=await el('#lab-lookup tbody tr').evaluateAll(rows=>
    rows.map(row=>Array.from(row.querySelectorAll('td'),td=>Number(td.textContent))))
  assert.equal(lookupTable.length,8)
  let r19=0
  for(const [browser,engine] of ['Chromium','WebKit'].entries()){
    for(const name of ['純文字','混合文字','純文字加圖說','混合文字加圖說']){
      const times=[]
      for(const [variant,build] of ['A','B'].entries()){
        const results=series.lookup.filter(row=>row[0]===engine && row[1]===name && row[2]===build)
        assert.equal(results.length,12)
        results.forEach((row,i)=>{
          assert.equal(+row[3],i+1)
          assert.equal(+row[4],1+(i+browser+variant)%2)
          assert.equal(+row[9],98)
          assert.ok(+row[10]>=190 && +row[8]>0 && +row[8]<=+row[5]+1)
        })
        times.push((q(results,5,6)+q(results,5,7))/2)
      }
      const reported=lookupTable[r19++]
      assert.ok(times.every((v,i)=>Math.abs(v-reported[i])<.051))
      if(name==='混合文字加圖說')compared.push(...reported)
      if(name==='混合文字' && browser===1)assert.ok(times[1]>times[0])
    }
  }
  await bars18('index-speed',compared)
  assert.match(await el('#index-speed').innerText(),/沒有測到加速/)
  assert.match(await el('#voice-bills').innerText(),/交易編號[\s\S]+重新核對/)
  assert.match(await el('#role-invite').innerText(),/請他打來[\s\S]+邀請[\s\S]+拒接/)
  const diffBars=(await el('#diverge .bar b').allTextContents()).map(Number)
  const expectedDiff=[]
  for (const [i,browser] of labs.entries()){
    const rows=await matrix('comparison',i)
    assert.equal(rows.length,4)
    for(const [j,group]of ['short','long'].entries()) for(const [k,at]of ['early','late'].entries()){
      const cells=rows[2*j+k].slice(-4).map(Number)
      for(const [l,version] of ['A','B'].entries()){
        const samples=series.comparison.filter(r=>r[0]===browser&&r[1]===group&&r[4]===at&&r[8]===version)
        assert.equal(samples.length,8)
        assert.equal(new Set(samples.map(r=>r[5]+'-'+r[7])).size,8)
        assert.ok(samples.every(r=>Number(r[10])===(at==='early'?593:Number(r[2])-26)))
        const times=samples.map(r=>Number(r[9])).sort((a,b)=>a-b)
        assert.ok(Math.abs(cells[l]-halves(times))<0.01)
        assert.equal(cells[l+2],times[5])
        if(group==='short' && at==='late')expectedDiff.push(cells[l])
      }
    }
  }
  assert.deepEqual(diffBars,expectedDiff)
  const liveBars=(await el('#live-search .bar b').allTextContents()).map(Number)
  const expectedLive=[]
  assert.ok(series.livechanges.every(r=>r[10]==='0'))
  for (const [i,browser] of labs.entries()){
    const rows=await matrix('livechanges',i)
    assert.equal(rows.length,6)
    for(const [j,group]of ['deltaex','deltamix'].entries()) for(const [k,stage]of ['cold','arrivals','race'].entries()){
      const cells=rows[3*j+k].slice(-4).map(Number)
      for(const [l,version] of ['A','B'].entries()){
        const samples=series.livechanges.filter(r=>r[0]===browser&&r[4]===group&&r[5]===stage&&r[1]===version)
        assert.equal(samples.length,8)
        assert.equal(new Set(samples.map(r=>r[2])).size,8)
        const times=samples.map(r=>Number(r[6])).sort((a,b)=>a-b)
        assert.equal(cells[l],halves(times))
        assert.equal(cells[l+2],times[5])
        if(group==='deltamix' && stage==='race')expectedLive.push(cells[l])
      }
    }
  }
  assert.deepEqual(liveBars,expectedLive)

  // Check the displayed summary and bars against each downloaded file.
  const expectedRepairs=[],expectedGlyphs=[]
  assert.ok(series.repairs.every(r=>r[10]==='0'))
  for(const [i,browser] of labs.entries()){
    const rows=await matrix('repairs',i),timings=await matrix('glyphs',i)
    assert.equal(rows.length,4)
    assert.equal(timings.length,3)
    for(const [j,group] of ['deltaex','deltamix','symbols'].entries()){
      for(const [v,version] of ['A','B'].entries()){
        const pick=r=>r[0]===browser&&r[1]===version&&r[4]===group
        if(j<2)for(const after of [0,1]){
          const cells=rows[j*2+after].slice(-4).map(Number)
          const samples=series.repairs.filter(r=>pick(r)&&(after?r[5].startsWith('repaired-'):r[5]==='wide-recovered'))
          assert.equal(samples.length,after?56:8)
          assert.equal(new Set(samples.map(r=>r[2]+'/'+r[5])).size,samples.length)
          if(after)assert.ok(samples.every(r=>v?r[7]==='0'&&r[13]==='0':+r[7]>=31&&+r[7]<=33))
          const times=samples.map(r=>+r[6]).sort((a,b)=>a-b)
          assert.equal(cells[v],halves(times))
          assert.equal(cells[v+2],times[after?41:5])
          if(after&&j===1)expectedRepairs.push(cells[v])
        }
        const sample=series.glyphs.filter(r=>r[0]===browser&&r[1]===group&&r[2]===version)
        assert.equal(sample.length,10)
        assert.equal(new Set(sample.map(r=>r[3])).size,10)
        assert.ok(sample.every(r=>r[9]==='198'))
        const times=sample.map(r=>+r[5]).sort((a,b)=>a-b)
        const line=timings[j].slice(-4).map(Number)
        assert.ok(Math.abs(line[v]-halves(times))<.011)
        assert.ok(Math.abs(line[v+2]-times[7])<.011)
        if(j===2)expectedGlyphs.push(line[v])
      }
    }
    for (const [j,version] of ['A','B'].entries()){
      const pick=r=>r[0]===browser&&r[1]===version
      const r=series.film.find(r=>pick(r)&&r[2]==='later')
      assert.equal(+r[6],24)
      assert.deepEqual((await matrix('film',0)).map(row=>row[j]),r.slice(3,6).map(Number))
      const c=series.card.find(pick)
      assert.deepEqual((await matrix('film',1)).map(row=>row[j]),c.slice(2).map(Number))
    }
  }
  assert.deepEqual((await el('#repair-search .bar b').allTextContents()).map(Number),expectedRepairs)
  assert.deepEqual((await el('#mixed-search .bar b').allTextContents()).map(Number),expectedGlyphs)
  assert.match(await el('#keepsake').innerText(),/時光切片[\s\S]+未鎖定[\s\S]+1080 × 1350/)
  assert.match(await el('#memory-view').innerText(),/最近想起的[\s\S]+Esc/)
  assert.match(await el('#speak').innerText(),/自動播放語音[\s\S]+取消排隊[\s\S]+停止生成[\s\S]+雲端語音/)
  assert.equal(await el('#speak .guide li').count(),3)
  assert.match(await el('#timeline').innerText(),/僅自己[\s\S]+另存[\s\S]+已取消[\s\S]+本機儲存空間/)
  assert.equal(await el('#timeline .guide li').count(),3)
  const room=await el('#chat-cost .bar b').allTextContents()
  for(const [id,pattern] of [['initiative',/4,007.*6 筆/],['voice-read',/12,483,660.*1,212/]]){
    const detail=el('#lab-'+id)
    await detail.locator('summary').tap()
    assert.match(await detail.innerText(),pattern)
    await fit()
    await detail.locator('summary').tap()
  }
  const reading=el('#lab-read-batch')
  await reading.locator('summary').tap()
  assert.match(await reading.innerText(),/122 個本機請求.*只送 1 個/)
  await fit()
  await reading.locator('summary').tap()
  const scope=el('#lab-worldscope')
  await scope.locator('summary').tap()
  await page.evaluate(()=>document.documentElement.style.fontSize='125%')
  await fit()
  await page.evaluate(()=>document.documentElement.style.fontSize='')
  for (const [i,engine] of labs.entries()){
    const grid=await scope.locator('table').nth(i).locator('tbody tr').evaluateAll(rows=>
      rows.map(row=>[...row.querySelectorAll('td')].map(cell=>Number(cell.textContent))))
    for (const [v,version] of ['1.10.48-touch','1.10.51'].entries()){
      const mine=r=>r[0]===engine && r[1]===version
      const data=series.prepare.filter(mine)
      const times=data.filter(r=>r[3]==='readyNext').map(r=>Number(r[5]))
      assert.equal(times.length,56)
      assert.equal(series.previewwork.filter(mine).length,8)
      assert.ok(Math.abs(halves(times)-Number(room[i*2+v]))<.006)
      for(const [k,name] of ['plain','regex','group'].entries()) {
        const values=data.filter(r=>r[3]===name+'Worker').map(r=>Number(r[5])).sort((a,b)=>a-b)
        assert.equal(values.length,8)
        assert.equal(grid[2*k][v],halves(values))
        assert.equal(grid[2*k+1][v],values[5])
        const flags=data.filter(r=>r[3]===name+'Private')
        assert.equal(flags.length,8)
        if(v===1)assert.ok(flags.every(r=>Number(r[5])===0))
      }
    }
  }
  await scope.locator('summary').tap()
  assert.match(await el('#desktop-recovery').innerText(),/下載目前排列[\s\S]*重新讀取[\s\S]*重試儲存/)
  assert.match(await el('#keep-sms').innerText(),/另存副本[\s\S]*重試儲存/)

  const previews=await el('#repeat-search .bar b').allTextContents()
  const library=await el('#library-cost .bar b').allTextContents()
  const cycles=await el('#endurance .bar b').allTextContents()
  for(const [i,engine] of labs.entries()){
    for(let v=0;v<2;v++){
      const matches=(row,rev)=>row[0]===engine && row[1]===rev
      const repeat=series.previews.filter(r=>matches(r,v?'1.10.32測試版':'1.10.31') &&
        r[3]==='2' && ['absent-1','sparse','absent-2'].includes(r[4]))
      assert.equal(repeat.length,15)
      assert.equal(halves(repeat.map(r=>+r[5])),+previews[i*2+v])
      const reopen=series.library.filter(r=>matches(r,v?'1.10.33測試版':'1.10.32') && r[3]!=='1')
      assert.equal(reopen.length,54)
      assert.ok(Math.abs(halves(reopen.map(r=>+r[6]))-(+library[i*2+v]))<.051)
      const warm=series.cycles.filter(r=>r[0]===engine && r[3]==='1').map(r=>+r[4]).sort((a,b)=>a-b)
      assert.equal(warm.length,[477,478][i])
      assert.equal(warm[Math.ceil(warm.length*(v ? .95 : .5))-1],+cycles[i*2+v])
    }
  }
  assert.deepEqual(series.lifetime.at(-1).slice(2,10),['5','123','119','119','0','0','0','0'])
  assert.deepEqual(['1.10.31','1.10.32測試版'].map(rev=>{
    const cpu=series.idle.filter(r=>r[0]===rev && r[2]==='返回前段')
    assert.equal(cpu.length,6)
    return Number(halves(cpu.map(r=>+r[6])).toFixed(2))
  }),[51.30,23.88])
  assert.match(await el('#update-save').innerText(),/稍後再說[\s\S]+重試/)

  await el('a[href="#list"]').tap()
  await fields.nth(ids.indexOf('folders')).uncheck()
  await fields.nth(ids.indexOf('tasks')).uncheck()
  await el('.taskbox label').first().tap()
  await el('.taskbox label').last().tap()
  assert.deepEqual(await checked(),[ids[0],ids.at(-1)])
  assert.match(await el('#total').innerText(),/^2 \/ 24 · 8%$/)
  const [download]=await Promise.all([page.waitForEvent('download'),el('#export').tap()])
  assert.equal(download.suggestedFilename(),'warmth-recore-checks.json')
  const raw=await readFile(await download.path(),'utf8')
  const doc=JSON.parse(raw)
  assert.deepEqual(doc,{schema:'warmth-recore-checks',version:1,checked:[ids[0],ids.at(-1)]})
  await el('#transfer summary').tap()
  await el('#showCode').tap()
  assert.equal(await el('#code').inputValue(),raw)
  await context.setOffline(false)
  await page.reload()
  await context.setOffline(true)
  assert.deepEqual(await checked(),doc.checked)
  await el('#clear').tap()
  await el('#cancel').tap()
  assert.deepEqual(await checked(),doc.checked)
  await el('#clear').tap()
  await el('#reset').tap()
  assert.deepEqual(await checked(),[])
  await fields.nth(1).check()
  const [chooser]=await Promise.all([page.waitForEvent('filechooser'),el('#import').tap()])
  await chooser.setFiles({name:'check.json',mimeType:'application/json',buffer:Buffer.from(raw)})
  await page.waitForFunction(()=>/已合併進度|無法辨識進度檔|無法讀取檔案/.test(document.getElementById('status').textContent))
  // Offline mode in WebKit can block reads of even local File objects.
  // The same validation and merge must be possible without File APIs.
  if ((await el('#status').innerText()).includes('無法讀取檔案')) {
    assert.equal(process.env.CHECK_WEBKIT,'1')
    assert.deepEqual(await checked(),[ids[1]])
    assert.ok(await el('#code').isVisible())
  } else {
    assert.match(await el('#status').innerText(),/已合併進度/)
    assert.deepEqual(await checked(),[ids[0],ids[1],ids.at(-1)])
    await fields.first().uncheck()
    await el('#transfer summary').tap()
  }
  // Exercise late reads without relying on the host's file picker. A
  // later edit wins, a stalled provider unlocks and unrelated input stays.
  await page.evaluate(()=>{
    const input=document.getElementById('pick')
    window.testRead=read=>{
      Object.defineProperty(input,'files',{value:[{size:50,text:read}],configurable:true})
      try {input.dispatchEvent(new Event('change'))} finally {delete input.files}
    }
    testRead(()=>new Promise(resolve=>{ window.finishRead=resolve }))
  })
  assert.ok(await el('#import').isDisabled())
  await fields.nth(3).check()
  const revised=await checked()
  assert.ok(await el('#import').isEnabled())
  await page.evaluate(text=>finishRead(text),raw)
  assert.deepEqual(await checked(),revised)
  await fields.nth(3).uncheck()
  await el('#code').fill('未完成的進度文字')
  await page.evaluate(k=>testRead(async()=>localStorage.getItem(k)),key)
  assert.equal(await el('#code').inputValue(),'未完成的進度文字')
  assert.ok(await el('#code').isVisible())
  await page.evaluate(()=>testRead(()=>new Promise(resolve=>{window.finishRead=resolve})))
  const preTimeout=await checked()
  await page.waitForFunction(()=>document.getElementById('status').textContent.includes('無法讀取檔案'))
  assert.ok(await el('#import').isEnabled())
  await page.evaluate(text=>finishRead(text),raw)
  assert.deepEqual(await checked(),preTimeout)
  assert.equal(await el('#code').inputValue(),'未完成的進度文字')
  await el('#code').fill('{"bad":0}')
  const before=await checked()
  await el('#mergeCode').tap()
  assert.match(await el('#status').innerText(),/無法辨識進度檔/)
  assert.deepEqual(await checked(),before)
  await el('#code').fill(raw)
  await el('#mergeCode').tap()
  assert.match(await el('#status').innerText(),/已合併進度/)
  const merged=[ids[0],ids[1],ids.at(-1)]
  assert.deepEqual(await checked(),merged)
  await context.setOffline(false)
  await fields.first().uncheck()
  await pick(raw)
  assert.deepEqual(await checked(),merged)
  for(const s of ['{','null',raw+' '.repeat(16384),JSON.stringify({...doc,version:2}),
                  JSON.stringify({...doc,checked:['bad-id']}),JSON.stringify({...doc,checked:[ids[0],ids[0]]})]){
    await pick(s)
    assert.match(await el('#status').innerText(),/保留/)
    assert.deepEqual(await checked(),merged)
  }
  await page.evaluate(()=>Object.defineProperty(navigator,'clipboard',{value:{writeText:async text=>{window.copied=text}}}))
  await el('#copy').tap()
  const lines=await page.evaluate(()=>copied.split('\n'))
  assert.equal(lines.filter(x=>x.startsWith('[x]')).length,3)
  assert.equal(lines.filter(x=>x.startsWith('[ ]')).length,21)
  await page.evaluate(()=>{
    navigator.clipboard.writeText=async()=>{throw Error('denied')}
    document.execCommand=()=>false
  })
  await el('#copy').tap()
  assert.ok(await el('#manualCopy').isVisible())
  assert.equal(await el('#manualCopy').inputValue(),lines.join('\n'))
  assert.equal(await page.evaluate(()=>localStorage.getItem('other.test')),'keep')
  assert.deepEqual(requests,[url,url])
  await page.evaluate(key=>localStorage.setItem(key,'future format'),key)
  await context.setOffline(false)
  await page.reload()
  await fields.first().check()
  assert.equal(await page.evaluate(key=>localStorage.getItem(key),key),'future format')
  assert.match(await el('#status').innerText(),/匯出/)
  assert.deepEqual(errors,[])
  console.log('PASS offline controls, 24 unique rows, restore, export, merge, validation, copy fallback, data isolation, viewport fit')
} finally {await browser.close();srv.close()}
