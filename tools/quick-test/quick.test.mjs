#!/usr/bin/env node
/* 快捷中心的純邏輯（yw-quick-core.js）：備註、簽名的先後、AI 更新的門檻、撤銷、快捷鍵衝突、分享碼。node tools/quick-test/quick.test.mjs */
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const m = new Map();
globalThis.localStorage = { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
const Q = createRequire(import.meta.url)('../../yw-quick-core.js');
const at = (h, d = '2026-03-04') => +new Date(`${d}T${String(h).padStart(2, '0')}:00:00`);

Q.setRemark('a', '阿硯'); Q.setRemark('a', '硯硯');
assert.equal(Q.nameOf('a', '沈硯'), '硯硯'); assert.equal(Q.char('a').nh[0][0], '阿硯', '舊備註進歷史'); assert.equal(Q.nameOf('b', '白夜'), '白夜', '沒設就是本名');
Q.setChar('a', { al: ['小硯'], tags: [['貓系', '#C9B4F0']], code: 'NO.057' });
for (const q of ['沈硯', '硯硯', '小硯', '貓系', 'no.057']) assert.ok(Q.match('a', '沈硯', q), q); assert.ok(!Q.match('a', '沈硯', '白夜'));

assert.equal(Q.sigOf('a', '原本的').t, '原本的'); Q.setSig('a', '第一句'); Q.setSig('a', '第二句', { deco: '🌙' });
assert.equal(Q.sigLine('a', '原本的'), '🌙 第二句'); assert.equal(Q.char('a').sig.h[0][0], '第一句');
assert.equal(Q.sigOf('a', '原本的', { now: Date.now() }).t, '第二句');
Q.setSig('a', '暫時的', { until: Date.now() + 1000 }); assert.equal(Q.sigOf('a', '', { now: Date.now() }).t, '暫時的'); assert.equal(Q.sigOf('a', '', { now: Date.now() + 5000 }).t, '第二句', '到期換回上一句');
Q.setSig('a', '平常'); Q.patchSig('a', { schOn: true, sch: { am: '早', nt: '晚' } });
assert.equal(Q.sigOf('a', '', { now: at(8) }).t, '早'); assert.equal(Q.sigOf('a', '', { now: at(15) }).t, '平常'); assert.equal(Q.sigOf('a', '', { now: at(23) }).t, '晚');
Q.patchSig('a', { fest: { '02-14': '情人節' } }); assert.equal(Q.sigOf('a', '', { now: at(8, '2026-02-14') }).t, '情人節', '節日蓋過時段');
Q.patchSig('a', { wl: { conv1: '另一條線' } }); assert.equal(Q.sigOf('a', '', { now: at(8), conv: 'conv1' }).t, '另一條線'); assert.equal(Q.sigOf('a', '', { now: at(8), conv: 'conv2' }).t, '早', '其他世界線不受影響');

assert.equal(Q.sigAuto('b').ok, false, 'AI 更新預設關閉');
Q.patchSig('b', { ai: { mode: 'auto', every: 24, cap: 0 } }); assert.equal(Q.sigAuto('b').ok, false, '上限 0 就不更新');
Q.patchSig('b', { ai: { mode: 'auto', every: 24, cap: 100 } }); assert.equal(Q.sigAuto('b').ok, true);
Q.sigSpent('b', 100); assert.equal(Q.sigAuto('b').ok, false, '花到上限就停'); 
Q.setSig('c', '鎖住的'); Q.patchSig('c', { lock: true, ai: { mode: 'auto', every: 24, cap: 100 } }); assert.equal(Q.sigAuto('c').ok, false); assert.ok(!Q.setSig('c', 'AI 想改', { by: 'ai' }), '鎖定時 AI 不能改'); assert.equal(Q.sigOf('c', '').t, '鎖住的');

Q.setRemark('d', '一'); Q.setRemark('d', '二'); Q.undo(); assert.equal(Q.nameOf('d', '本名'), '一'); Q.undo(); assert.equal(Q.nameOf('d', '本名'), '本名');
Q.setCfg({ box: ['theme'] }, '工具箱'); assert.deepEqual(Q.box(), ['theme']); Q.undo(); assert.equal(Q.box().length, 6);
Q.setChar('a', { box: ['save', '亂寫的'] }); assert.deepEqual(Q.box('a'), ['save'], '只留認得的工具'); assert.equal(Q.box('b').length, 6, '別的角色照共用的');

assert.ok(Q.conflict('save', 'Mod+K')); assert.ok(Q.conflict('save', 'Mod+C')); assert.ok(Q.conflict('save', 'K')); assert.ok(Q.conflict('save', 'Mod+5'), '1–9 整排都算用掉'); assert.equal(Q.conflict('save', 'Alt+S'), '');
assert.equal(Q.keyAction('Mod+4').n, 4);
const t = { th: 'star', fx: 'pop', top: 'line', n: '夜' }; assert.deepEqual(Q.themeParse(Q.themeCode(t)), t);
for (const bad of ['', 'WQ1.', 'WQ1.!!!!', 'abc', Q.themeCode({ wall: 'x);background:url(//a)' }), Q.themeCode({ n: '只有名字' })]) assert.equal(Q.themeParse(bad), null, bad);
assert.equal(Q.short(28650), '28.6K'); assert.equal(Q.num(28650), '28,650');
for (const f of Q.FLOWS) for (const s of f.s) assert.ok(Q.STEPS[s], f.n + ' 的步驟 ' + s);
console.log('快捷中心邏輯：備註、簽名先後、AI 門檻、撤銷、快捷鍵、分享碼都對');
