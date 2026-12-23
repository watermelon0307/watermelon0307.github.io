import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

export async function checkComparison({ page, inspect, press, button, mine, observed, batch, actions, errors, wk, job }) {
  assert(mine.length >= 2 && mine.length <= 10)
  await page.goto(new URL('Flow.html?check=receipts#cloud', page.url()).href)
  const pick = button('cloudCompare')
  const list = page.locator('[data-flow-chooser]')
  const run = button('cloudCompareRead')
  const boxes = list.locator('[type="checkbox"]')
  const summary = page.locator('[data-flow-summary]')
  const rows = page.locator('[data-measurement]')
  await pick.waitFor()
  const ids = await page.locator('[data-action=cloudJournal]').evaluateAll(items => items.map(b => b.dataset.id))
  assert.deepEqual(ids.slice().sort(), mine.slice().sort())
  await inspect('entry')
  await press(pick)
  await list.waitFor()
  assert.equal(await boxes.count(), ids.length)
  assert(await run.isDisabled())
  await press(boxes.first())
  assert(await run.isDisabled())
  await inspect('one')
  // Include the interrupted transmission and, if present, a cancelled task.
  const subset = [...new Set([ids[0], job, ids.find(id => observed[id].cancelled), ids[1], ids[2]])].filter(Boolean)
  const chosen = ids.filter(id => subset.includes(id))
  for (const id of chosen.slice(1)) await press(boxes.nth(ids.indexOf(id)))
  assert(await run.isEnabled())
  await run.scrollIntoViewIfNeeded()
  await inspect('choose')
  assert.equal(batch.read.length, 0)

  // Stop while two real requests are returning. No other receipt may be
  // read. Resolve both responses after stopping to check late arrivals.
  let resume
  batch.mode = { pause: new Promise(resolve => { resume = resolve }) }
  try {
    await press(run)
    await page.locator('[data-reading]').waitFor()
    const until = Date.now() + 12000
    while(batch.read.length < 2 && Date.now() < until)
      await new Promise(resolve => setTimeout(resolve, 25))
    assert.equal(batch.read.length, 2)
    await inspect('reading')
    await press(pick)
    await list.waitFor()
  } finally {
    resume()
    batch.mode = null
  }
  assert.equal(await summary.count(), 0)
  assert.equal(await boxes.evaluateAll(ls => ls.filter(b => b.checked).length), chosen.length)
  // Simulate a lost HTTP response. Never replace it with a fixture.
  batch.mode = { fail:true }
  await press(run)
  await page.getByText(/這次沒有合計/).waitFor()
  assert.equal(await summary.count(),0)
  assert.equal(await button('cloudCompareFile').count(), 0)
  await inspect('failed')
  await press(pick)
  await list.waitFor()
  batch.mode = null
  batch.read.length = 0
  await press(run)
  await summary.waitFor()
  assert.deepEqual(batch.read.slice().sort(),chosen.slice().sort())
  assert.equal(await rows.count(), chosen.length)
  assert.deepEqual(await rows.locator('[data-action=cloudJournal]').evaluateAll(ls=>ls.map(b=>b.dataset.id)),chosen)
  const timings = chosen.map(id => observed[id]).filter(x => !x.cancelled)
  const sorted = timings.map(x => x.ms).sort((a,b) => a-b)
  const retries = timings.reduce((n,x)=>n+x.retry,0)
  const description = await summary.innerText()
  assert(description.includes('所選 ' + chosen.length + ' 筆任務'))
  assert(description.includes('雲端完成 ' + sorted.length + ' 次'))
  assert(description.includes('登記重試 ' + retries + ' 次'))
  assert(description.includes('有 ' + timings.filter(x=>x.retry).length + ' 個完整回合補送成功'))
  assert(!description.includes('沒有可以完整計時'))
  await inspect('results')
  await press(summary.locator('summary'))
  assert.match(await summary.innerText(), /等首次派送.*成功派送到接收.*接收到寫回/s)
  await inspect('worst')
  await button('cloudCompareFile').scrollIntoViewIfNeeded()
  await inspect('file')
  if (!wk) {
    const saving=page.waitForEvent('download')
    await press(button('cloudCompareFile'))
    const file=await saving
    const raw=await readFile(await file.path(),'utf8')
    const doc=JSON.parse(raw)
    assert.deepEqual(doc, {
      format:'warmth.flow.comparison.v1',jobs:chosen.length,
      states:{queued:0,running:0,paused:0,cancelled:chosen.length-sorted.length,done:sorted.length,failed:0},
      coverage:{complete:chosen.length,partial:0,empty:0},
      runs:{cloud:sorted.length,device:0,retries,recovered:timings.filter(x=>x.retry).length},
      dueToResult:{count:sorted.length,medianMs:sorted[Math.ceil(sorted.length/2)-1],p95Ms:null,maxMs:sorted.at(-1)}
    })
    assert.doesNotMatch(raw,/校時|ticket|lease|receipt|payload|outputs|token|[0-9a-f]{8}-|T\d\d:\d\d:/i)
    await file.delete()
  }
  await rows.first().evaluate(el=>el.scrollIntoView({behavior:'instant',block:'start'}))
  await inspect('rows')
  await press(rows.first().locator('[data-action=cloudJournal]'))
  await page.locator('[data-timing]').waitFor()
  assert.equal(batch.read.at(-1),chosen[0])
  await press(button('cloud'))
  await pick.waitFor()
  await press(pick)
  await list.waitFor()
  assert(await run.isDisabled())
  await press(boxes.nth(0))
  await press(boxes.nth(1))
  let release
  batch.mode = { pause:new Promise(resolve=>{release=resolve}) }
  try {
    await press(run)
    await page.locator('[data-reading]').waitFor()
    await page.evaluate(()=>document.dispatchEvent(new Event('yw:owner-leaving')))
    await page.locator('[data-flow-cloud]').waitFor({ state:'detached' })
  } finally { release() }
  assert(!actions.some(x=>!['list','journal'].includes(x)))
  assert.deepEqual(errors,[])
  console.log('PASS task comparison',wk?'WebKit':'Chromium','measured',sorted.length,
    'retries',retries,'chosen',chosen.length,'of',mine.length,'stop, offline, late response, export and logout')
}
