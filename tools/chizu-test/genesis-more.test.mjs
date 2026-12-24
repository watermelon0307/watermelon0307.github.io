// 第二批元件的資料與純函式：目錄對得起來、別名、電話地址的整理、螢光筆的寫法
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { kit, compOf, ALIAS, makeNode } from '../../chizu/genesis/catalog.mjs';
import { normalizeApp, validateApp } from '../../chizu/genesis/index.mjs';
import { drawn } from '../../chizu/genesis/node.mjs';
import { tidyPhone, cutAddress } from '../../chizu/genesis/kit/more-input.mjs';
import { markText } from '../../chizu/genesis/kit/more.mjs';
import { moreApp } from './genesis-more-app.mjs';
after(() => setTimeout(() => process.exit(process.exitCode || 0), 50));

const NEW = 'contact highlight announce accordion datetime month weekdays combobox rangeslider tel address otp mood likert slots seats comments versus pricing tagcloud pivot trend cart timetable gantt tree quadrant wall stackbar barcode scoreboard coin random teams bingo scratch breath metronome'.split(' ');
const specOf = (r) => r.spec || r;
const typesOf = (spec) => { const out = new Set(), walk = (l) => (l || []).forEach((n) => { out.add(n.type); walk(n.children); }); spec.pages.forEach((p) => walk(p.children)); return out; };

test('三十八種新元件都有畫面、有事件或能放值，別名都指到真的元件', () => {
  const views = new Set(drawn()), used = typesOf(moreApp); assert.equal(NEW.length, 38); assert.equal(kit().length, 210);   // 161 加上第三批的 49 種（那一批在 genesis-late.test.mjs 逐一檢查）
  for (const t of NEW) { const d = compOf(t); assert.ok(d && views.has(t), t); assert.ok(d.events.length || d.data, t); assert.ok(used.has(t), `試用應用少了 ${t}`); assert.equal(makeNode(t).type, t); } for (const [a, b] of Object.entries(ALIAS)) assert.ok(compOf(b), `${a} → ${b}`);
});
test('試用應用的規格沒有錯；常見的叫法會換成對的元件', () => {
  const spec = specOf(normalizeApp(structuredClone(moreApp))), bad = [validateApp(spec)].flat(); assert.deepEqual((bad[0]?.errors || bad).filter((e) => e && e.level === 'error'), []);
  const one = (n) => specOf(normalizeApp({ name: '試', pages: [{ id: 'a', title: 'a', children: [n] }] })).pages[0].children[0]; assert.equal(one({ type: 'Phone' }).type, 'tel'); assert.equal(one({ type: 'PivotTable' }).type, 'pivot'); assert.equal(one({ type: 'accordion', props: { title: '更多' }, children: [] }).type, 'fold'); assert.equal(one(makeNode('accordion')).type, 'accordion'); assert.equal(one({ type: 'range', props: { min: 0, max: 5 } }).type, 'slider');
});
test('自己寫項目就能用的元件，不會被提醒「還沒選資料」；真的要資料的才提醒', () => {
  const warned = (t) => validateApp({ name: '試', pages: [{ id: 'a', title: 'a', children: [{ id: 'x', ...makeNode(t) }] }] }).some((e) => /還沒選資料從哪來/.test(e.text)); for (const t of ['accordion', 'pricing', 'announce', 'scoreboard', 'teams', 'bingo', 'slots', 'seats']) assert.ok(!warned(t), t); for (const t of ['pivot', 'gantt', 'comments', 'cart']) assert.ok(warned(t), t);
});
test('電話離開欄位時整理，外國號碼照原樣；地址切得開也接得回去', () => {
  assert.equal(tidyPhone('0912345678'), '0912-345-678'); assert.equal(tidyPhone('02 2345 6789'), '(02) 2345-6789'); assert.equal(tidyPhone('+81 3-1234-5678'), '+81 3-1234-5678'); assert.equal(tidyPhone(''), '');
  assert.deepEqual(cutAddress('100台北市中正區起司路1號'), { zip: '100', city: '臺北市', rest: '中正區起司路1號' }); assert.deepEqual(cutAddress('Tokyo 1-2-3'), { zip: '', city: '', rest: 'Tokyo 1-2-3' });
});
test('螢光筆：重疊的合成一段，文字一個字都不會少', () => {
  const raw = '一二==三四==五六'; assert.equal(markText(raw, 0, 1), '==一==二==三四==五六'); assert.equal(markText(raw, 3, 5), '一二==三四五==六'); assert.equal(markText(raw, 0, 6), '==一二三四五六=='); assert.equal(markText('起司', 0, 2).replaceAll('==', ''), '起司');
});
