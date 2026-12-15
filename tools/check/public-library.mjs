// 只讀公開的 GitHub Pages 檔案。請勿將帳號、憑證或對話傳入驗收環境。
import { readFile } from 'node:fs/promises';
import { readerTargets, releasePaths, verifyRelease } from './library-release.mjs';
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
const reader = readerTargets(catalog, (await local('roles/index.html')).toString());
const buildFiles = ['ops/data/officials.json', 'index.app.js', 'warmth-os.js',
  'roles/index.html', 'roles/catalog.js', 'roles/catalog.css', 'roles/worlds.json',
  'os/Library.html', 'os/hub.css', 'os/hub-data.js', 'os/hub-engine.js', 'os/hub-ui.js', 'os/hub-views.js', 'os/bridge.css',
  ...catalog.filter(c => c.book === recent && c.avatar).map(c => c.avatar.slice(1))];
const {markers, files} = releasePaths(version, buildFiles, books, reader);
async function verify(path, timeout) {
  const url = new URL(path, site);
  assert.equal(url.origin, new URL(site).origin);
  const res = await fetch(url, { credentials:'omit', redirect:'error', cache:'no-store', signal:AbortSignal.timeout(timeout) });
  assert.equal(res.status, 200, path + ' HTTP ' + res.status);
  const actual = Buffer.from(await res.arrayBuffer());
  const file = reader.get(path) || url.pathname.slice(1);
  assert.equal(hash(actual), hash(await local(file)), path + ' 尚未更新至提交版本');
  if (file === 'index.app.js') {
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
await verifyRelease(markers, files, verify);
console.log('網站首頁、快取版本、角色索引、' + books.length + ' 部設定集、主程式、角色搜尋與 ' +
  reader.size + ' 個讀者網址（含遊戲版入口和頭像）均符合本次提交。');
