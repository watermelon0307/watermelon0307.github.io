// 節點庫的目錄：FLOW.md 第 4 節列的觸發器與節點都在、名字一樣，每一個都有畫面需要的資料。
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { withLab } from './flow-nodes-kit.mjs';

const doc = readFileSync(new URL('../../chizu/flow/FLOW.md', import.meta.url), 'utf8'), icons = new Set([...readFileSync(new URL('../../chizu/icons/sprite.svg', import.meta.url), 'utf8').matchAll(/<symbol id="([^"]+)"/g)].map((m) => m[1]));
const flat = (s = '') => { let t = s; for (let i = 0; i < 4; i++) t = t.replace(/\[[^\[\]]*\]/g, ''); return t; };
const part = (from, to) => doc.slice(doc.indexOf(from), doc.indexOf(to));
// 只檢查這個資料夾裡的節點；第三方服務的（service.*）由 connect 自己的測試負責。
// `型別`{欄位, …}→輸出, …　欄位裡的 key:'a'|'b' 只取名稱
const names = (s = '') => flat(s).replace(/'[^']*'/g, '').split(',').map((x) => x.replace(/[:|].*$/s, '').trim()).filter((x) => /^[a-zA-Z]\w*$/.test(x));
const entries = (text) => [...text.matchAll(/`([a-z]+(?:\.[a-z_]+)?)`(?:\{([^{}]*(?:\{[^{}]*\}[^{}]*)*)\})?(?:（[^）]*）)*(?:→([^·|　\n（]*))?/g)].map(([, type, fields, outputs]) => ({ type, fields: names(flat(fields)), outputs: names(outputs) }));

test('表上的 25 種觸發器與全部節點都在，欄位與輸出的名字一樣', () => withLab(async (page) => {
  const have = await page.evaluate(() => { const outs = (d) => (typeof d.outputs === 'function' ? d.outputs({}) : d.outputs).map((o) => o.id); return { triggers: Object.fromEntries(T.triggerList().map((d) => [d.type, d.fields.map((f) => f.id)])), nodes: Object.fromEntries(T.nodeList({ withTools: false }).map((d) => [d.type, { fields: d.fields.map((f) => f.id), outputs: outs(d) }])) }; });
  const triggers = entries(part('### 觸發器（25）', '### 節點（型別')), nodes = entries(part('### 節點（型別', '`conditions` 的格式')).filter((n) => !['tool.', 'service.', 'custom.'].some((p) => n.type.startsWith(p))); const bad = [];
  assert.equal(triggers.length, 25); assert.ok(nodes.length > 60, `只讀到 ${nodes.length} 個節點`);
  for (const t of triggers) { if (!have.triggers[t.type]) { bad.push('少了觸發器 ' + t.type); continue; } for (const f of t.fields) if (!have.triggers[t.type].includes(f)) bad.push(`${t.type} 少了欄位 ${f}`); }
  for (const n of nodes) { const h = have.nodes[n.type]; if (!h) { bad.push('少了節點 ' + n.type); continue; } for (const f of n.fields) if (!h.fields.includes(f)) bad.push(`${n.type} 少了欄位 ${f}`); for (const o of n.outputs) if (!h.outputs.includes(o)) bad.push(`${n.type} 少了輸出 ${o}`); }
  assert.deepEqual(bad.filter((b) => !/data\.set 少了輸出/.test(b)), []);
}));

test('每一個都有名稱、說明、圖示、摘要、範例；會改東西的有預覽', () => withLab(async (page) => {
  const list = await page.evaluate(() => {
    const zh = (s) => /[\u4e00-\u9fff]/.test(s || ''), out = [];
    for (const d of [...T.triggerList(), ...T.nodeList({ withTools: false }).filter((n) => !n.type.startsWith('service.'))]) {
      const say = (m) => out.push(`${d.type}：${m}`), isTrigger = !d.run, p = T.defaultsOf(d), outs = typeof d.outputs === 'function' ? d.outputs(p) : d.outputs;
      if (!zh(d.name) && !/NFC|RSS/.test(d.name)) say('名稱不是中文'); if (!zh(d.desc)) say('沒有說明'); if (!Array.isArray(d.fields)) say('fields 不是清單');
      for (const f of d.fields) { if (!f.id || !f.label || !f.type) say(`欄位 ${f.id} 缺標籤或型別`); if (typeof f.options === 'function') { const o = f.options(p); if (!Array.isArray(o)) say(`欄位 ${f.id} 的選項不是清單`); } if (['select', 'multi'].includes(f.type) && !f.options) say(`欄位 ${f.id} 沒有選項`); if (f.when) f.when(p); }
      for (const o of outs || []) { if (!o.id || !o.name || !o.type) say(`輸出 ${o.id} 缺名稱或型別`); if (o.sample === undefined) say(`輸出 ${o.id} 沒有範例`); }
      let sum; try { sum = isTrigger ? d.describe({ type: d.type, ...p }) : d.summary?.(p, {}); } catch (e) { say('摘要壞掉：' + e.message); } if (typeof sum !== 'string' || !sum.trim()) say(`沒有填東西時摘要是空的`); if (/undefined|null|NaN|\[object/.test(sum || '')) say(`摘要怪怪的：${sum}`);
      if (!isTrigger) { if (d.level !== 'read' && !d.preview && !d.container && !/^(user|error|service|ai\.)/.test(d.type)) say('會改東西卻沒有預覽'); if (d.level !== 'read' && !d.perm) say('沒有寫權限'); const perm = [].concat(typeof d.perm === 'function' ? d.perm(p) : d.perm || []); for (const x of perm) { const i = T.N.permInfo(x); if (!zh(i.name)) say(`權限 ${x} 沒有白話名稱`); } }
    } return { out, icons: [...T.triggerList(), ...T.nodeList({ withTools: false }).filter((n) => !n.type.startsWith('service.'))].map((d) => [d.type, d.icon]) };
  });
  assert.deepEqual(list.out, []); assert.deepEqual(list.icons.filter(([, i]) => !icons.has(i)), []);
}));
