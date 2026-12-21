// Real, disposable cloud session. Cancel after loading begins, then compare
// the same account again and test the cross-page selection budget.
import assert from 'node:assert/strict'
import { createAccount, withDevices } from './live-devices.mjs'
const account = await createAccount()
const enable = (d) =>
  d.page.evaluate(async () => {
    await YWCloud.enable()
    return YWCloud.status().state
  })
await withDevices(async (open) => {
  const a = await open(account.first)
  await a.page.evaluate(() => {
    const letters = '經過河堤看見的花。'.repeat(48)
    const notes = Array.from({ length: 1800 }, (_, i) => ({
      id: 'sample_' + i,
      title: '讀書會紀錄 ' + String(i).padStart(4, '0'),
      lock: false,
      arch: false,
      del: 0,
      blocks: [{ id: 'block_' + i, t: 'p', v: letters + i }],
    }))
    localStorage.setItem('warmth.notes', JSON.stringify({ v: 2, notes, folders: [], tags: [], tpls: [] }))
  })
  assert.equal(await enable(a), 'idle')
  await a.page.evaluate(() => YWCloud.disable())
  const b = await open(await account.signIn(), { phone: true, width: 360, name: '小螢幕' })
  const p = b.page,
    box = p.locator('#ywcm')
  const step = (name) => box.locator('[data-do="' + name + '"]').click()
  const compared = () => box.locator('#ywcm-count').waitFor()
  const unchanged = async () => {
    assert.equal(await p.evaluate(() => localStorage.getItem('warmth.notes')), null)
    assert.equal(await p.evaluate(() => localStorage.getItem('warmth.cloud.review')), null)
    assert.equal(b.requests.filter((r) => r.path.includes('warmth_save_commit')).length, 0)
  }
  assert.equal(await enable(b), 'wait')
  const started = p.waitForResponse((r) => r.url().endsWith('/yw-cloud-notes.mjs') && r.status() === 200)
  await b.click('compare-notes')
  await started
  await step('back')
  await box.waitFor({ state: 'detached' })
  await unchanged()
  await b.click('compare-notes')
  await compared()
  const articles = box.locator('article')
  assert.equal(await articles.count(), 10)
  assert.match(await box.innerText(), /全部 1800/)
  await unchanged()
  for (let i = 0; i < 6; i++) {
    if (i) await step('more')
    await step('page')
    assert.equal(await box.locator('input:checked').count(), 10)
    assert.equal(await box.locator('[data-do=review]').isEnabled(), i < 5)
  }
  assert.match(await box.locator('#ywcm-count').innerText(), /60 \/ 50/)
  await step('page')
  assert.equal(await box.locator('[data-do=review]').isEnabled(), true)
  await step('review')
  assert.equal(await articles.count(), 50)
  await step('revise')
  await step('back')
  await unchanged()
  console.log(
    '✓ Cancelled a comparison, reopened 1800 records at 360px, blocked the 60-item batch, reviewed 50 and left without writing.',
  )
})
