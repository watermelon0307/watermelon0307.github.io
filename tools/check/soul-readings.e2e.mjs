import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {withAngel} from './angel-fixture.mjs'
import {prepareReadings,inspectReadings} from './soul-readings.mjs'
const marker='e.scheduler.start(5e3)'
const code=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8')
assert.equal(code.split(marker).length,2)
const body=code.replace(marker,'(window.dayLab={ywSoulStep,ywPauseSet,ywCoreTick,fc,EmA,jn})')
const width=Number(process.env.READING_WIDTH)||390,height=Number(process.env.READING_HEIGHT)||844
const touch=width<=820
await withAngel(async page=>{
  page.setDefaultTimeout(18000)
  await inspectReadings(page,await prepareReadings(page),{dir:process.env.READING_SHOTS,touch})
},{width,height},page=>page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',body})),
{mobileTouch:touch,timezoneId:'America/New_York'})
