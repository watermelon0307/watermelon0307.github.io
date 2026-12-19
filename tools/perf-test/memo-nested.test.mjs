// 列快取（os/lib/dc-runtime.js 的 wMemoRows）：同一段 <sc-for memo> 包在外層迴圈裡（主畫面的格子和 Dock）時，
// 每個外層列要各記各的。以前共用一份紀錄，兩邊互相蓋掉，畫面什麼都沒變也會把每個圖示重組一次。
// 直接取出那一段程式在 node 裡跑，不開瀏覽器。
import assert from 'node:assert/strict';
import fs from 'node:fs';

const source = fs.readFileSync(new URL('../../os/lib/dc-runtime.js', import.meta.url), 'utf8');
const from = source.indexOf('const wNo={},wFn={};'), to = source.indexOf('// WARMTH PATCH: measured chat rows');
assert.ok(from > 0 && to > from, '找不到列快取那一段');
// 同一個執行環境才認得出一般物件（wSnap 只接受自己環境的純物件）。
const {wMemoDeps, wMemoRows} = new Function('window', 'performance',
  'const Frag=Symbol("F");const S=(t,p,...ch)=>({t,p,ch});const L=()=>({Fragment:Frag});\n' + source.slice(from, to) + '\n;return {wMemoDeps,wMemoRows};')({top: {}}, performance);

const body = '<a href="{{a.href}}" style="left:{{a.x}}px">{{a.name}}<i>{{kind}}</i></a>';
const icons = (prefix, count, patch = {}) => Array.from({length: count}, (_, i) =>
  ({xid: prefix + i, name: prefix + i, x: i * 10, href: 'X.html', tap() {}, ...(patch[i] || {})}));

function page() {
  const deps = wMemoDeps({innerHTML: body}, 'a'), host = {logic: {}};
  let builds = 0;
  const row = [(scope) => { builds++; return scope.a.name + '@' + scope.kind; }];
  // 每次重畫都是新的但內容相同的資料，跟頁面的 renderVals 一樣。列裡用到的外層值（kind）是單純的值；
  // 外層那一列本身（layer，裡面有函式）列裡沒用到，不影響快取。
  return (layers) => {
    builds = 0;
    const out = layers.map((layer, index) => wMemoRows(deps, layer.icons, {layer, kind: layer.id, $index: index}, host, 0, 'a', row));
    return {builds, text: out.map(part => part.ch.flat().map(el => el.ch.flat().join('')).join(','))};
  };
}
const two = (patch) => [{id: 'grid', icons: icons('g', 8, patch)}, {id: 'dock', icons: icons('d', 4)}];

{
  const render = page();
  assert.equal(render(two()).builds, 12, '第一次全部組出來');
  assert.equal(render(two()).builds, 0, '沒變：格子和 Dock 都不重組');
  assert.equal(render(two()).builds, 0);
  const changed = render(two({3: {name: '改名'}}));
  assert.equal(changed.builds, 1, '只有改到的那一個圖示重組');
  assert.ok(changed.text[0].includes('改名@grid'));
  assert.equal(render(two({3: {name: '改名'}})).builds, 0);
  console.log('✓ 外層迴圈裡的列快取：沒變不重組，改一個只重組那一個');
}
{
  const render = page();
  render(two());
  // Dock 那一層的外層值變了：只重組 Dock，格子不動。
  const moved = render([{id: 'grid', icons: icons('g', 8)}, {id: 'dock2', icons: icons('d', 4)}]);
  assert.equal(moved.builds, 4);
  assert.ok(moved.text[1].startsWith('d0@dock2'));
  // 空的 Dock 不能把格子的紀錄清掉。
  const render2 = page(), empty = () => [{id: 'grid', icons: icons('g', 8)}, {id: 'dock', icons: []}];
  assert.equal(render2(empty()).builds, 8);
  assert.equal(render2(empty()).builds, 0);
  console.log('✓ 一層的外層值變了只重組那一層；空的那一層不影響另一層');
}
{
  // 不在外層迴圈裡的列表（聊天訊息）維持原本的行為。
  const deps = wMemoDeps({innerHTML: '<p>{{m.text}}</p>'}, 'm'), host = {logic: {}};
  let builds = 0;
  const row = [(scope) => { builds++; return scope.m.text; }], list = () => Array.from({length: 6}, (_, i) => ({xid: 'm' + i, text: 't' + i}));
  wMemoRows(deps, list(), {who: 'a'}, host, 0, 'm', row);
  assert.equal(builds, 6);
  wMemoRows(deps, list(), {who: 'a'}, host, 0, 'm', row);
  assert.equal(builds, 6, '沒變不重組');
  wMemoRows(deps, [...list(), {xid: 'm6', text: 't6'}], {who: 'a'}, host, 0, 'm', row);
  assert.equal(builds, 7, '多一則只組新的那一則');
  console.log('✓ 一般列表照舊');
}
