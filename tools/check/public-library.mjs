// 只讀公開的 GitHub Pages 檔案。請勿將帳號、憑證或對話傳入驗收環境。
import { readFile } from 'node:fs/promises';
import { setTimeout as delay } from 'node:timers/promises';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const root = new URL('../../', import.meta.url);
const local = path => readFile(new URL(path, root));
const site = 'https://watermelon0307.github.io/';
const hash = b => createHash('sha256').update(b).digest('hex');
const index = JSON.parse(await local('ops/data/officials.json'));
const app = await local('index.app.js');
const roster = s => {
  const data = s.toString().match(/ZdA\s*=\s*"data:application\/json;base64,([^"]+)/);
  assert.ok(data, '找不到內嵌角色清單');
  return JSON.parse(Buffer.from(data[1], 'base64'));
};
const ids = a => a.map(c => c.id);
const db = roster(app);
assert.equal(db.length, index.count);
assert.deepEqual(ids(db), ids(index.list));
const works = [...new Set(db.filter(c => c.fan).map(c => c.source?.work).filter(Boolean))];
const version = (await local('index.html')).toString().match(/name="yw-build" content="([^"]+)"/)[1];
const catalog = JSON.parse(await local('roles/catalog.json'));
const recent = catalog.find(c => !c.brief)?.book;
assert.match(recent, /^[a-z0-9_-]+$/);
// 舊作品也會有整批改版。公開圖鑑以不帶版本參數的網址讀取每份設定集。
const books = [...new Set(catalog.map(c => c.book))].map(book => {
  assert.match(book, /^[a-z0-9_-]+$/);
  return 'docs/characters-' + book + '.md';
});
const samples = catalog.filter(c => c.book === recent && c.avatar).map(c => {
  assert.match(c.avatar, /^\/avatars\/[\w.-]+$/);
  return c.avatar.slice(1);
});
const files = ['index.html', 'sw.js', 'ops/data/officials.json', 'index.app.js', 'warmth-os.js',
  'roles/index.html', 'roles/catalog.js', 'roles/catalog.json', 'roles/catalog.css', 'roles/worlds.json',
  ...books, ...samples,
  'os/Library.html', 'os/hub.css', 'os/hub-data.js', 'os/hub-engine.js', 'os/hub-ui.js', 'os/hub-views.js', 'os/bridge.css'];
async function verify(path) {
  const url = new URL(path, site);
  assert.equal(url.origin, new URL(site).origin);
  if (!path.startsWith('docs/characters-')) url.searchParams.set('build', version);
  const res = await fetch(url, { credentials:'omit', redirect:'error', cache:'no-store', signal:AbortSignal.timeout(30000) });
  assert.equal(res.status, 200, path + ' HTTP ' + res.status);
  const actual = Buffer.from(await res.arrayBuffer());
  assert.equal(hash(actual), hash(await local(path)), path + ' 尚未更新至提交版本');
  if (path === 'index.app.js') {
    const published = roster(actual);
    assert.deepEqual(ids(published), ids(db));
    console.log('公開主程式內嵌 ' + published.length + ' 張卡，二創來自 ' + works.length + ' 部作品。');
    console.log('最後五張卡 ' + published.slice(-5).map(c=>c.name).join('、'));
  }
  if (path === 'roles/catalog.json') {
    const live = JSON.parse(actual);
    console.log('公開圖鑑 ' + new Set(live.map(c => c.book)).size + ' 部作品、' + live.length + ' 張角色卡。');
    console.log('最新作品 ' + live.filter(c => c.book === recent).map(c => c.name).join('、'));
  }
  console.log('✓ ' + path + ' · ' + actual.length + ' bytes');
}
console.log('驗證 ' + site + ' 版本 ' + version);
const pending = new Set(files);
for (let i=0; i<12 && pending.size; i++) {
  if (i) await delay(25000);
  const batch = [...pending];
  for (let start = 0; start < batch.length; start += 4) {
    await Promise.all(batch.slice(start, start+4).map(async path => {
      try { await verify(path); pending.delete(path); }
      catch (e) { console.warn(path, e.message.slice(0,170)); }
    }));
  }
}
assert.equal(pending.size,0,'尚未讀到本次公開版本的檔案 ' + [...pending].join(', '));
console.log('網站首頁、快取版本、角色索引、' + books.length + ' 部設定集、主程式、角色搜尋與抽查頭像均符合本次提交。');
