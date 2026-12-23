// 一筆壞掉的資料（同步到一半、別的程式改過、舊版格式）不能讓整個功能打不開：每一種東西各放幾筆壞的，再把每個模組的首頁走一遍。
import test from 'node:test';
import assert from 'node:assert/strict';
import { withBrowser } from './browser.mjs';

const only = (process.env.CHIZU_ONLY || '').split(',').filter(Boolean);
test('壞掉的資料不會讓頁面打不開', { timeout: 280_000 }, () => withBrowser(async ({ open }) => {
  const p = await open({ size: 'desktop', path: '/chizu/#/today' }); await p.waitForSelector('html[data-ready]');
  const kinds = await p.evaluate(async () => {
    const { kinds } = await import('/chizu/core/registry.mjs'), { store } = await import('/chizu/core/store.mjs'), { newId } = await import('/chizu/core/id.mjs'), now = new Date().toISOString(), rows = [];
    const base = (k) => ({ id: newId(k), kind: k, createdAt: now, updatedAt: now, version: 1 });
    for (const k of kinds.keys()) {
      rows.push(base(k));                                                                        // 什麼欄位都沒有
      const d = kinds.get(k).defaults || {}, wrong = {}; for (const [f, v] of Object.entries(d)) wrong[f] = Array.isArray(v) ? [null] : v && typeof v === 'object' ? null : typeof v === 'number' ? '很多' : typeof v === 'string' ? 12345 : v === null ? 'x' : null;
      rows.push({ ...base(k), title: 2026, ...wrong });                                             // 每個欄位的種類都不對
      rows.push({ ...base(k), title: '壞掉的' + k, tags: 'x', blocks: [null, 'x'], date: '2026-02-31', due: '昨天', startAt: 'x', endAt: null, items: null, fields: null, steps: [null] });
    }
    await store.importRaw(rows); return [...kinds.keys()];
  });
  assert.ok(kinds.length > 20); p.errors.length = 0;
  const mods = await p.evaluate(async () => { const { modules } = await import('/chizu/core/registry.mjs'); return [...modules.values()].map((m) => m.id); }), bad = [];
  for (const m of mods.filter((x) => !only.length || only.includes(x))) {
    await p.evaluate((x) => import('/chizu/core/router.mjs').then((r) => r.go('#/' + x)), m); await p.waitForTimeout(350);
    const t = await p.evaluate(() => document.querySelector('.cz-guard')?.innerText || ''); if (t) bad.push(`${m}：${t.replace(/\s+/g, ' ').slice(0, 160)}　${(p.errors.findLast((e) => /at /.test(e)) || '').split('\n').slice(1, 5).map((l) => l.replace(/http:\/\/[^/]+\/chizu\//, '').trim()).join(' ← ').slice(0, 330)}`);
  }
  for (const e of new Set(p.errors)) if (/is not defined|is not a function|Cannot read prop/.test(e)) bad.push('背景出錯：' + e.split('\n').slice(0, 3).map((l) => l.replace(/http:\/\/[^/]+\/chizu\//, '').trim()).join(' ← ').slice(0, 300));
  assert.deepEqual(bad, []);
}));
