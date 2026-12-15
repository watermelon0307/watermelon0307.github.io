// 公開圖鑑只列入已出版 docs/characters-*.md 的二創卡，正文沿用設定集。
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import hub from '../../os/hub-data.js';
const root = new URL('../../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const packs = JSON.parse(read('tools/roles/series.json'));
const encoded = read('index.app.js').match(/ZdA\s*=\s*"data:application\/json;base64,([^"]+)/)[1];
const db = JSON.parse(Buffer.from(encoded, 'base64'));
// 這兩部原有作品的正文僅限已選定的簡介。歲數沿用公開索引的年齡欄，其他設定不匯出。
const briefs = {
  kny: { title: '鬼滅之刃', brief: true },
  blackbutler: { title: '黑執事', brief: true },
};
const rows = [];
for (const [book, pack] of [...Object.entries(packs).reverse(), ...Object.entries(briefs)]) {
  const { title, brief } = pack;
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
    if (brief) {
      assert.equal(avatar, card.avatar, name);
      assert.equal(section.trim(), [name, '![角色圖](..' + avatar + ')', '### 故事背景',
        card.data.background, '### 人格與內心', card.data.persona].join('\n\n'), name);
    }
    const side = card.id === 'official_aot_reiner' ? 'left' : pack.portraitSide?.[key];
    const focus = pack.portraitFocus?.[key] ?? (side === 'left' ? 0 : side === 'right' ? 100 : 50);
    const age = card.data.age;
    if (age) assert(/^(?:約\s*)?\d{1,4}(?:\s*歲)?$/.test(age), name + ' 請確認可公開的歲數格式');
    const note = !brief && card.showcase?.ageNote;
    if (note) assert(section.includes(note), '公開設定集未列年齡說明 ' + name);
    const ageText = hub.fanAge(card.id, age, note);
    rows.push({ id: card.id, name, title, book, avatar, focus, aliases: card.aliases || [], ...(brief ? {brief:true} : {}),
      ...(ageText ? {ageText} : {}),
      tags: card.data.tags.core.filter(t => t !== title) });
  }
}
assert.equal(new Set(rows.map(r => r.id)).size, rows.length);
// 與「動漫」分頁採用相同的同作規則，包含同作品的小說和遊戲卡。
const builtin = db.filter(c => c.library && c.fan);
const anime = new Set(builtin.filter(c => ['anime','manga'].includes(c.source?.type)).map(c => c.source.work));
const published = new Set(rows.map(c => c.id));
for (const c of builtin) {
  if (anime.has(c.source?.work)) assert(published.has(c.id), '動漫作品缺少公開設定集或簡介 ' + c.name);
}
const out = '[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]\n';
const path = 'roles/catalog.json';
if (process.argv.includes('--check')) {
  assert(read(path) === out, '請執行 node tools/roles/catalog.mjs 更新公開圖鑑');
} else writeFileSync(new URL(path, root), out);
console.log('公開圖鑑共 ' + rows.length + ' 位角色，' + new Set(rows.map(c=>c.title)).size + ' 部作品，' + rows.filter(c=>c.avatar).length + ' 份圖片。');
