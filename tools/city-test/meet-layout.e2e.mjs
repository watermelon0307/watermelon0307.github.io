import assert from 'node:assert/strict';
import {tour} from './company-fixture.mjs';
import {survey} from './company-survey.mjs';
await tour(async(a,b)=>{
  const meter=survey(b);
  await a.dock('crew');await a.panel('stations');
  await b.dock('crew');await b.panel('stations');
  await meter.inspect('stations');
  await a.panel('offer',0);
  await b.cmd('check-sign').waitFor();
  await meter.inspect('signs');
  await b.panel('check-sign');
  await b.cmd('meet',undefined,'#city-sheet ').waitFor();
  await meter.inspect('check-sign');
  assert.equal((await b.state()).meet.stamps,0,'review must never accept');
  await b.panel('meet');
  await b.cmd('file-stamps').waitFor();
  await meter.inspect('stamped');
  await b.panel('file-stamps');
  const original=await b.get('#city-sheet .ti-log').textContent();
  await meter.inspect('stamp-file');
  assert.equal(await b.get('#city-sheet .ti-log').textContent(),original);
  await b.root.evaluate(()=>WarmthI18n.setLang('en'));
  const en=b.get('#city-sheet .ti-log');
  await en.filter({hasText:/Six-station meetup/}).waitFor();
  const confirmed=await en.textContent();
  await b.panel('save-stamps');
  await b.get('#city-feedback[data-bad=false]').waitFor();
  assert.deepEqual(await b.p.evaluate(()=>YWVecMemApp.db.all(
    "SELECT body FROM os_documents WHERE kind='text' AND title LIKE 'Six-station meetup%' AND removed IS NULL")),
    [{body:confirmed}]);
  assert.equal(meter.count,150);
  assert.deepEqual(meter.issues,[]);
});
