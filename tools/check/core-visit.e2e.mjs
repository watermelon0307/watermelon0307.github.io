import {withAngel} from './angel-fixture.mjs';
import {verifyVisitLinks} from './core-visit.mjs';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';

const src=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const timer='e.scheduler.start(5e3)';
assert.equal(src.split(timer).length,2);
const body=src.replace(timer,'(window.visitLab={ywSoulStep,ywCoreTick})');
const width=Number(process.env.VISIT_WIDTH)||390,height=Number(process.env.VISIT_HEIGHT)||844;
await withAngel(async page=>{
  page.setDefaultTimeout(14000);
  await verifyVisitLinks(page);
},{width,height},page=>page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',body})),
{mobileTouch:width<=430,timezoneId:process.env.VISIT_ZONE});
