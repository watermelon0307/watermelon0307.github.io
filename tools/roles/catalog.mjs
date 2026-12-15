// 公開圖鑑只列入已出版 docs/characters-*.md 的二創卡，正文沿用設定集。
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
const root = new URL('../../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const packs = JSON.parse(read('tools/roles/series.json'));
const encoded = read('index.app.js').match(/ZdA\s*=\s*"data:application\/json;base64,([^"]+)/)[1];
const db = JSON.parse(Buffer.from(encoded, 'base64'));
const rows = [];
for (const [book, { title }] of Object.entries(packs).reverse()) {
  assert(/^[a-z0-9_-]+$/.test(book));
  const md = read('docs/characters-' + book + '.md');
  const sections = md.split(/^## /m).slice(1);
  assert(sections.length > 0, title);
  for (const section of sections) {
    const name = section.split('\n')[0].trim();
    const matches = db.filter(c => c.library && c.fan && c.source?.work === title && c.name === name);
    assert.equal(matches.length, 1, title + name);
    const [card] = matches;
    assert(/^official_[a-zA-Z0-9_-]+$/.test(card.id), card.id);
    const avatar = section.match(/^!\[.*?\]\(\.\.(\/avatars\/[\w.-]+)\)/m)?.[1] || '';
    if (avatar) assert(existsSync(new URL('.' + avatar, root)), avatar);
    else assert(section.includes('待補頭像'), name);
    assert(section.includes('### 故事背景') && section.includes('### 人格與內心'), name);
    const key = card.id.slice(('official_' + book + '_').length);
    const side = card.id === 'official_aot_reiner' ? 'left' : packs[book].portraitSide?.[key];
    const focus = packs[book].portraitFocus?.[key] ?? (side === 'left' ? 0 : side === 'right' ? 100 : 50);
    rows.push({ id: card.id, name, title, book, avatar, focus, aliases: card.aliases || [],
      tags: card.data.tags.core.filter(t => t !== title) });
  }
}
assert.equal(new Set(rows.map(r => r.id)).size, rows.length);
const out = '[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]\n';
const path = 'roles/catalog.json';
if (process.argv.includes('--check')) {
  assert(read(path) === out, '請執行 node tools/roles/catalog.mjs 更新公開圖鑑');
} else writeFileSync(new URL(path, root), out);
console.log('公開圖鑑共 ' + rows.length + ' 位角色，' + Object.keys(packs).length + ' 部作品，' + rows.filter(c=>c.avatar).length + ' 份圖片。');
