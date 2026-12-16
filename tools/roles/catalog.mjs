// 公開圖鑑只列入已出版 docs/characters-*.md 的二創卡，正文沿用設定集。
import { readFileSync, existsSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';
import hub from '../../os/hub-data.js';
const root = new URL('../../', import.meta.url);
const read = path => readFileSync(new URL(path, root), 'utf8');
const packs = JSON.parse(read('tools/roles/series.json'));
const worlds = JSON.parse(read('roles/worlds.json'));
const encoded = read('index.app.js').match(/ZdA\s*=\s*"data:application\/json;base64,([^"]+)/)[1];
const db = JSON.parse(Buffer.from(encoded, 'base64'));
// 檢查尚未上架的角色，避免舊稿在下次匯出時重新進入圖鑑。
const shortStory = /(?:日常|二創|原創|原创)短篇|｜二創故事/;
for (const card of db.filter(c => c.fan && c.library)) {
  assert(!card.showcase?.chapter, card.name + ' 角色卡仍含短篇');
  assert.doesNotMatch(JSON.stringify(card), shortStory, card.name);
}
// 這兩部原有作品只公開簡介及核對過的年齡說明。
const briefNotes = JSON.parse(read('tools/roles/brief-ages.json'));
const briefs = {
  kny: { title: '鬼滅之刃', brief: true },
  blackbutler: { title: '黑執事', brief: true },
};
const rows = [];
for (const [book, pack] of [...Object.entries(packs).reverse(), ...Object.entries(briefs)]) {
  const { title, brief } = pack;
  assert(/^[a-z0-9_-]+$/.test(book));
  const md = read('docs/characters-' + book + '.md');
  assert.doesNotMatch(md, shortStory, title);
  const sections = md.split(/^## /m).slice(1);
  assert(sections.length > 0, title);
  for (const section of sections) {
    const name = section.split('\n')[0].trim();
    const matches = db.filter(c => c.library && c.fan && c.source?.work === title && c.name === name);
    assert.equal(matches.length, 1, title + name);
    const [card] = matches;
    if (pack.dialogues) {
      assert.equal(card.showcase.dialogue.length, 3, name);
      assert(section.includes('### 對話示例（二創）'), name);
    }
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
    const note = card.showcase?.ageNote;
    if (brief) {
      assert.equal(note, briefNotes[card.id], name + ' 簡介年齡與核對清單不同');
      assert(!(age && note), name + ' 簡介歲數與時期說明重複');
    } else if (note) assert(section.includes(note), '公開設定集未列年齡說明 ' + name);
    const ageText = hub.fanAge(card.id, age, note);
    const animeWorld = Boolean(worlds[book]?.anime);
    assert.equal(card.showcase?.animeBook, animeWorld ? book : undefined, name + ' 動漫世界觀索引不同步');
    rows.push({ id: card.id, name, title, book, avatar, focus, aliases: card.aliases || [], ...(brief ? {brief:true} : {}),
      ...(card.showcase?.stillRef ? {stillRef:card.showcase.stillRef} : {}),
      ...(animeWorld ? {animeWorld:true} : {}),
      ...(card.source.type==='virtual' ? {virtual:true} : {}),
      ...(card.showcase?.edition ? {edition:card.showcase.edition, editionTitle:card.showcase.editionTitle} : {}),
      ...(ageText ? {ageText} : {}),
      tags: card.data.tags.core.filter(t => t !== title) });
  }
}
assert.equal(new Set(rows.map(r => r.id)).size, rows.length);
for (const id of Object.keys(briefNotes)) assert(rows.some(c => c.brief && c.id === id), '核對清單中缺少對應簡介 ' + id);
const editions = Object.entries(packs).filter(([, p]) => p.editions);
for (const [book] of editions) assert(Object.hasOwn(worlds, book), book + ' 缺少遊戲世界觀');
const notices = read('THIRD_PARTY_NOTICES.md');
for (const book of Object.keys(worlds)) {
  const pack = packs[book] || briefs[book];
  assert(pack, '不明作品 ' + book);
  assert.deepEqual(Object.keys(worlds[book]).sort(), pack.editions ? [...pack.editions].sort() : ['anime'], pack.title);
  for (const [code, entry] of Object.entries(worlds[book])) {
    if (code === 'anime') {
      assert.equal(entry.name, pack.title);
      assert(rows.some(c => c.book === book && c.animeWorld && !c.edition), book);
    } else {
      const members = rows.filter(c => c.book === book && c.edition === code);
      assert(members.length && members.every(c => c.editionTitle === entry.name), code+' 遊戲版本名稱與世界觀不一致');
    }
    for (const field of ['name','period','place','group','event','scope','source','credit']) {
      assert.equal(typeof entry[field], 'string', code + ' ' + field);
      assert(entry[field].trim(), code + ' ' + field);
    }
    assert.equal(new URL(entry.source).protocol, 'https:');
    assert(notices.includes('(' + entry.source + ')'), book + ' ' + code + ' 來源未登記');
    const terms = Object.entries(entry.terms);
    assert(terms.length >= 2 && terms.every(([term, meaning]) => term.trim() && meaning.trim()), code);
  }
}
// 與「動漫」分頁採用相同的同作規則，包含同作品的小說和遊戲卡。
const builtin = db.filter(c => c.library && c.fan);
const anime = new Set(builtin.filter(c => ['anime','manga'].includes(c.source?.type)).map(c => c.source.work));
const published = new Set(rows.map(c => c.id));
for (const c of builtin) {
  if (anime.has(c.source?.work)) assert(published.has(c.id), '動漫作品缺少公開設定集或簡介 ' + c.name);
}
const out = '[\n' + rows.map(r => JSON.stringify(r)).join(',\n') + '\n]\n';
// 設定集和目錄共用本表，按作品拆開同名角色。單一歲數是卡片記載，不代表已獲官方證實。
const single = r => /^\d+ 歲$/.test(r.ageText);
const exact = rows.filter(single).length;
const pending = rows.filter(r => !r.ageText).length;
const directory = 'https://watermelon0307.github.io/roles/?work=';
const profile = r => '[' + r.name + '](' + directory + r.book + '#' + r.id + ')';
const ageIndex = [
  '# 餘溫角色圖鑑｜依作品核對年齡', '',
  '圖鑑共 ' + rows.length + ' 人。' + exact + ' 張卡列單一歲數，' + (rows.length - pending - exact) + ' 張有約數、時期、學年或外貌說明，' + pending + ' 張待核對。', '',
  '以下沿用二創角色卡選定的故事時間點。單一歲數也可能來自舊卡，不能一概視為原作官方資料。待核對表示本卡尚缺依據。點作品名稱看同作角色，點人名看該卡。本文含劇透。', '',
  '[圖鑑](https://watermelon0307.github.io/roles/) · [製作進度](character-progress.md) · [資料來源及限制](../THIRD_PARTY_NOTICES.md)', ''
];
for (const book of new Set(rows.map(r => r.book))) {
  const group = rows.filter(r => r.book === book);
  const numeric = group.filter(single).map(r => profile(r) + ' ' + r.ageText);
  const notes = group.filter(r => r.ageText && !single(r));
  const missing = group.filter(r => !r.ageText);
  ageIndex.push('## [' + group[0].title + '](' + directory + book + ') · ' + group.length + ' 位', '');
  if (numeric.length) ageIndex.push('- **卡片歲數**　' + numeric.join('、'));
  for (const r of notes) ageIndex.push('- **補充說明**　' + profile(r) + '　' + r.ageText);
  if (missing.length) ageIndex.push('- **待核對**　' + missing.map(profile).join('、'));
  ageIndex.push('');
}
const ageDoc = 'docs/character-ages.md';
const path = 'roles/catalog.json';
if (process.argv.includes('--check')) {
  assert(read(path) === out, '請執行 node tools/roles/catalog.mjs 更新公開圖鑑');
  assert(read(ageDoc) === ageIndex.join('\n'), '請執行 node tools/roles/catalog.mjs 更新年齡表');
} else {
  writeFileSync(new URL(path, root), out);
  writeFileSync(new URL(ageDoc, root), ageIndex.join('\n'));
}
console.log('公開圖鑑共 ' + rows.length + ' 位角色，' + new Set(rows.map(c=>c.title)).size + ' 部作品，' + rows.filter(c=>c.avatar).length + ' 份圖片。');
