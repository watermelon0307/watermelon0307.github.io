// Review every localized title, caption and glyph, including after direct
// pagination. Check the layout while adjacent pages are preloaded.
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { localBrowser } from '../check/browser-fixture.mjs'
import { languages, registry } from '../../os/onboarding/engine.mjs'
const files = new URL('../../os/onboarding/', import.meta.url)
const load = (key) => JSON.parse(readFileSync(new URL(key + '.json', files), 'utf8'))
const book = registry(load('scripts'))
const { page, base, browser, srv } = await localBrowser()
const errors = []
page.on('pageerror', (e) => errors.push(e.message))
try {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.goto(base + '/os/Onboarding.dc.html#center')
  await page.locator('.hub').waitFor()
  for (const [width, height] of [
    [320, 568],
    [390, 844],
    [844, 390],
    [768, 1024],
    [1440, 900],
  ]) {
    await page.setViewportSize({ width, height })
    for (const lang of Object.keys(languages)) {
      await page.evaluate((code) => {
        document.querySelector('[data-do=lang]').click()
        document.querySelector('[data-do="language:' + code + '"]').click()
      }, lang)
      await page.waitForFunction(
        (l) => document.documentElement.lang === l && !document.querySelector('dialog[open]'),
        lang,
      )
      const { count, issues } = await page.evaluate(
        ({ groups, strings }) => {
          const main = document.getElementById('guide')
          const click = (op) => main.querySelector('[data-do="' + op + '"]').click()
          let count = 0
          const issues = []
          for (const [group, ids] of Object.entries(groups)) {
            click('category:' + group)
            click('lesson:' + ids[0])
            for (const id of ids) {
              const slide = main.querySelector('.slide[aria-hidden=false]')
              if (
                slide.querySelector('h1').textContent !== strings[id] ||
                slide.querySelector('p').textContent !== strings[id + '.info']
              )
                issues.push(id + ' copy')
              if (slide.querySelector('path[d="undefined"]')) issues.push(id + ' glyph')
              if (main.scrollWidth > main.clientWidth + 1 || main.scrollHeight > main.clientHeight + 1)
                issues.push(id + ' overflow')
              for (const node of main.querySelectorAll(
                'button,.heading,.slide[aria-hidden=false] h1,.slide[aria-hidden=false] p',
              )) {
                const r = node.getBoundingClientRect()
                if (r.x < 0 || r.right > innerWidth + 1 || node.scrollWidth > node.clientWidth + 2)
                  issues.push(id + ' ' + node.className)
              }
              count++
              click('next')
            }
            click(group === 'quick' ? 'center' : 'back')
          }
          return { count, issues }
        },
        { groups: book.groups, strings: load(lang) },
      )
      assert.equal(count, book.ids.length)
      assert.deepEqual(issues, [], lang + ' ' + width + '×' + height + ' ' + issues.join(', '))
    }
    console.log('PASS', width, height, book.ids.length, 'lessons in five languages')
  }
  assert.deepEqual(errors, [])
} finally {
  await browser.close()
  srv.close()
}
