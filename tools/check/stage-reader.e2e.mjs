// Simulate the browser speech API locally, without real audio or accounts.
// Exercise the real stage, assignment, permission and file lifecycle.
import assert from 'node:assert/strict'
import { withAngel } from './angel-fixture.mjs'

await withAngel(
  async (page) => {
    page.setDefaultTimeout(12000)
    await page.evaluate(async () => {
      sim.now = Date.now() - 86400000
      angelAdd('singer', { proactiveOff: true })
      const a = (await api('core/stage/actors')).find((c) => c.id === 'singer')
      const script = {
        format: 'warmth.stage/1',
        roles: [{ id: 'light', name: '燈號', part: '為船指引方向' }],
        scenes: [
          {
            id: 'pier',
            title: '碼頭',
            set: 'coast',
            exit: 'end',
            choices: [],
            lines: [{ role: 'light', text: '接近防波堤了。', feeling: 'happy' }],
          },
        ],
      }
      await api('core/stage', {
        script,
        id: crypto.randomUUID(),
        cast: [
          { role: 'light', cid: a.id, name: a.name, created: a.createdAt, actorKey: a.actorKey, look: '' },
        ],
        title: '港灣',
        version: 0,
        rev: 0,
      })
      WarmthOS.nav('Stage.html', {})
    })
    const f = page.frameLocator('iframe[src*="Stage.html"]').last()
    const tap = async (k) => {
      await f
        .locator('[data-op=' + k + ']')
        .first()
        .click()
      await f.locator('#desk[aria-busy=false]').waitFor({ state: 'attached' })
    }
    await f.locator('[data-op=open]').first().waitFor()
    const stage = page.frames().find((x) => x.url().includes('Stage.html'))
    await stage.evaluate(setup)
    await tap('open')
    await tap('run')
    await tap('begin')
    const voice = f.locator('[data-key=voice]')
    assert.equal(await voice.locator('[value="remote:unavailable"]').count(), 0)
    await voice.selectOption('local:stage')
    await tap('speak')
    const audio = () => stage.evaluate(() => window.localVoiceLog)
    assert.deepEqual(await audio(), ['read'])
    const allow = async (on) => {
      const result = await page.evaluate(
        (on) => api('characters/singer/rel', { restrict: { voice: on } }),
        on,
      )
      assert.equal(result.state.voice, on)
    }
    await allow(false)
    await f.locator('#voice[hidden]').waitFor({ state: 'attached' })
    assert.deepEqual(await audio(), ['read', 'stop'])
    assert.equal(await voice.count(), 0)
    await allow(true)
    await voice.waitFor({ state: 'visible' })
    assert.equal(await voice.inputValue(), '')
    await voice.selectOption('local:stage')
    await tap('speak')
    await page.evaluate(async () => {
      await api('characters/singer', {}, 'DELETE')
      angelAdd('singer', { proactiveOff: true })
    })
    await f.locator('#status').filter({ hasText: '舞台名' }).waitFor()
    const done = await audio()
    const current = await voice.inputValue()
    const buttons = await f.locator('[data-op=speak]').count()
    console.log('stage reader after removal', done, current, buttons)
    assert.deepEqual(done, ['read', 'stop', 'read', 'stop'])
    assert.equal(current, '')
    assert.equal(buttons, 0)
  },
  { width: process.env.CHECK_WEBKIT ? 320 : 390, height: 844 },
  (page) => page.addInitScript(setup),
)

function setup() {
  if (window === window.top) return
  const log = (window.localVoiceLog = [])
  const synth = window.speechSynthesis || new EventTarget()
  synth.getVoices = () => [
    { localService: true, name: '試音', lang: 'zh-TW', voiceURI: 'local:stage' },
    { localService: false, name: '線上', lang: 'zh-TW', voiceURI: 'remote:unavailable' },
  ]
  synth.speak = (u) => {
    log.push('read')
    u.onstart?.()
  }
  synth.cancel = () => log.push('stop')
  Object.defineProperty(window, 'speechSynthesis', { configurable: true, value: synth })
  Object.defineProperty(window, 'SpeechSynthesisUtterance', {
    configurable: true,
    value: class {
      constructor(text) {
        this.text = text
      }
    },
  })
}
