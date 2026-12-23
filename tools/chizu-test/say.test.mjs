// 平常會說的話，一句一句問：選對工具了嗎？參數真的能用嗎？（表在 say/*.mjs，寫法見 say-kit.mjs）
import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync } from 'node:fs';
import { withSay, hearAll, wrong } from './say-kit.mjs';

const dir = new URL('./say/', import.meta.url), tables = await Promise.all(readdirSync(dir).filter((f) => f.endsWith('.mjs')).sort().map(async (f) => [f.replace('.mjs', ''), (await import(new URL(f, dir))).default]));
test('用說的', { timeout: 230000 }, async (t) => {
  await withSay(async (page, warned) => {
    for (const [name, table] of tables) await t.test(`${name}：${table.length} 句`, async () => { const got = await hearAll(page, table.map((x) => x[0])); assert.deepEqual(table.map((row, i) => wrong(row, got[i])).filter(Boolean), []); });
    await t.test('判斷時沒有出錯，也沒有問不存在的欄位', () => assert.deepEqual([...new Set(warned)], []));
    assert.deepEqual(page.errors.filter((e) => !/404/.test(e)), []);
  });
});
