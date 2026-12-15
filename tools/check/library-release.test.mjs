import test from 'node:test';
import assert from 'node:assert/strict';
import { readerTargets, releasePaths, verifyRelease } from './library-release.mjs';

const {markers} = releasePaths('next', [], [], new Map());
const files = ['book', 'avatar'];
function fixture() {
  let time = 0;
  const now = () => time;
  const sleep = async ms => { time += ms; };
  const calls = [];
  const run = (check, opts = {}, paths = files) => verifyRelease(markers, paths, (path, timeout) => {
    calls.push(path);
    return check(path, timeout);
  }, { now, sleep, warn() {}, ...opts });
  return { calls, run, now, sleep };
}

test('部署等待 350 秒期間不下載舊版人物資料，完成後再次核對四個版本網址', async () => {
  const { calls, run, now } = fixture();
  await run(path => {
    if (path === 'sw.js?build=next' && now() < 350_000) throw Error('old');
  });
  assert.equal(now(), 350_000);
  assert.deepEqual(calls.filter(p => files.includes(p)), files);
  assert.deepEqual(calls.slice(-(2 * markers.length + files.length)), [...markers, ...files, ...markers]);
});

test('只重試尚未同步的頭像', async () => {
  const { calls, run, now } = fixture();
  await run(path => {
    if (path === 'avatar' && !now()) throw Error('HTTP 404');
  });
  assert.deepEqual(calls, [...markers, ...files, ...markers, 'avatar', ...markers]);
});

test('結束前版本切換須整批再驗，不能混合兩版結果', async () => {
  const { calls, run } = fixture();
  let reads = 0;
  await run(path => {
    if (path === 'index.html?build=next' && ++reads === 2) throw Error('old');
  });
  const scan = [...markers, ...files, ...markers];
  assert.deepEqual(calls, [...scan, ...scan]);
});

test('舊版未更新時不核准發佈，也不請求設定集', async () => {
  const { calls, run, now } = fixture();
  await assert.rejects(run(path => {
    if (path === 'roles/catalog.json') throw Error('old');
  }), /roles\/catalog\.json/);
  assert.equal(now(), 500_000);
  assert.ok(calls.every(p => markers.includes(p)));
});

test('持續缺檔仍會失敗並指明檔名', async () => {
  const { run } = fixture();
  await assert.rejects(run(path => {
    if (path === 'avatar') throw Error('HTTP 404');
  }), /avatar/);
});

test('每個請求受剩餘時間限制，讀完內容但無時間複核時不能通過', async () => {
  const { run, sleep } = fixture();
  const timeouts = [];
  await assert.rejects(run(async (path, timeout) => {
    timeouts.push(timeout);
    if (path === 'sw.js?build=next') await sleep(1800);
    if (path === 'avatar') await sleep(200);
  }, { budget: 2000 }), /index\.html/);
  assert.deepEqual(timeouts, [2000, 2000, 200, 200, 200, 200]);
});

test('大型設定集同時最多四個請求，單次上限三十秒', async () => {
  const { run } = fixture();
  let readers = 0, peak = 0;
  await run(async (_, timeout) => {
    assert.equal(timeout, 30_000);
    peak = Math.max(peak, ++readers);
    await Promise.resolve();
    readers--;
  }, {}, Array.from({ length: 52 }, (_, i) => 'book' + i));
  assert.equal(peak, 4);
});

const html = '<link rel="stylesheet" href="catalog.css?v=279"><script src="catalog.js?v=287" defer></script>';
test('帶版本與不帶版本的清單都須同步，設定集不額外加參數', () => {
  const {files} = releasePaths('next', ['roles/catalog.js', 'roles/worlds.json'],
    ['docs/characters-dr.md'], readerTargets([], html));
  assert.deepEqual(markers, ['index.html?build=next', 'sw.js?build=next', 'roles/catalog.json?build=next', 'roles/catalog.json']);
  assert.deepEqual(files, ['roles/catalog.js?build=next', 'roles/worlds.json?build=next',
    'docs/characters-dr.md', 'roles/', 'roles/worlds.json', 'roles/catalog.js?v=287', 'roles/catalog.css?v=279']);
});

test('按入口的實際版號檢查圖鑑，作品封面略過缺圖，最新作品核對所有圖片', () => {
  const targets = readerTargets([
    {book:'latest', avatar:'/avatars/first.jpg'},
    {book:'latest', avatar:'/avatars/second.jpg'},
    {book:'anime', avatar:''},
    {book:'anime', avatar:'/avatars/cover.webp'},
    {book:'anime', avatar:'/avatars/next.jpg'}
  ], html);
  assert.deepEqual(Object.fromEntries(targets), {
    'roles/':'roles/index.html',
    'roles/catalog.json':'roles/catalog.json',
    'roles/worlds.json':'roles/worlds.json',
    'roles/catalog.js?v=287':'roles/catalog.js',
    'roles/catalog.css?v=279':'roles/catalog.css',
    'roles/?work=latest&type=anime&read=story':'roles/index.html',
    'avatars/first.jpg':'avatars/first.jpg',
    'avatars/second.jpg':'avatars/second.jpg',
    'avatars/cover.webp':'avatars/cover.webp'
  });
});

test('同一遊戲版只請求一次入口，每位角色都有獨立頭像核對', () => {
  const targets = readerTargets([
    {book:'persona', edition:'P5R', avatar:'/avatars/ren.jpg'},
    {book:'latest'},
    {book:'persona', edition:'P5R', avatar:'/avatars/akechi.jpg'},
    {book:'persona', edition:'P3', avatar:'/avatars/makoto.jpg'},
    {book:'dr', edition:'SDR2', avatar:'/avatars/chiaki.png'}
  ], html);
  assert.equal(targets.get('roles/?work=latest&type=anime&read=story'), 'roles/index.html');
  assert.deepEqual([...targets.keys()].filter(p => p.includes('edition=')), [
    'roles/?work=persona&type=game&edition=P5R&read=story',
    'roles/?work=persona&type=game&edition=P3&read=story',
    'roles/?work=dr&type=game&edition=SDR2&read=story'
  ]);
  assert.equal([...targets.keys()].filter(p => p.startsWith('avatars/')).length, 4);
});

test('拒絕遺漏腳本、站外資源或未預期的作品、版號、頭像路徑', () => {
  assert.throws(() => readerTargets([], ''), /catalog.js/);
  assert.throws(() => readerTargets([], html.replace('catalog.css', '//outside.invalid/catalog.css')));
  for (const card of [{book:'../other'}, {book:'dr', edition:'DR1&other'}, {book:'anime', avatar:'/avatars/../file.jpg'}]) {
    assert.throws(() => readerTargets([card], html));
  }
});
