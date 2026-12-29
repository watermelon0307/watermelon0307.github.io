// 同步與備份：合併規則、S3 簽章、WebDAV 兩台互傳、加密、備份檔放回。ONLY=關鍵字 只跑其中幾個
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { withTestCases, overflow } from './browser.mjs';
import { reconcile, entries, cmp } from '../../chizu/modules/sync/reconcile.mjs';
import { sign } from '../../chizu/modules/sync/remotes.mjs';

const only = process.env.ONLY, T = (name, fn) => (only && !only.split(',').some((k) => name.includes(k)) ? null : test(name, fn));
const MODS = { S: 'core/store.mjs', R: 'core/registry.mjs', G: 'core/settings.mjs', B: 'core/blobs.mjs', K: 'core/secrets.mjs', V: 'core/versions.mjs', Y: 'modules/sync/run.mjs', U: 'modules/sync/backup.mjs', L: 'ai/rules.mjs' };
// ---------- 不開瀏覽器：假的幾台裝置，檔案就是記憶體 ----------
const cloud = () => ({}), dev = (me) => ({ me, local: new Map(), meta: {}, base: {} });
const go = (d, c) => { const r = reconcile({ local: d.local, meta: d.meta, base: d.base, remotes: Object.entries(c).filter(([k]) => k !== d.me).map(([, v]) => ({ items: structuredClone(v) })), me: d.me }); r.gone.forEach((i) => d.local.delete(i)); r.put.forEach((o) => d.local.set(o.id, o)); c[d.me] = structuredClone(entries(d.local, d.meta)); return r; };
// 對方沒拿過的舊樣子不能當底稿：這裡特別測「我改、對方拿走、兩邊再各改」
let clock = 0; const put = (d, id, p) => { const o = d.local.get(id) || { id, kind: 'note', title: '', tags: [], deletedAt: null, version: 0 }; d.local.set(id, { ...o, ...p, version: o.version + 1, updatedAt: new Date(1.7e12 + ++clock * 1000).toISOString() }); }, view = (d) => JSON.stringify([...d.local.values()].map(({ version: _v, updatedAt: _u, ...o }) => Object.fromEntries(Object.entries(o).sort())).sort((a, b) => (a.id < b.id ? -1 : 1)));
T('規則：新增、修改、兩邊各改各的、刪除對修改、永久刪除', () => {
  const c = cloud(), a = dev('a'), b = dev('b'); put(a, 'n1', { title: '早餐', tags: ['吃'] }); go(a, c); go(b, c); assert.equal(b.local.get('n1').title, '早餐'); put(b, 'n1', { title: '晚餐' }); go(b, c); go(a, c); assert.equal(a.local.get('n1').title, '晚餐');
  put(a, 'n1', { title: '宵夜' }); put(b, 'n1', { tags: ['吃', '喝'] }); go(a, c); go(b, c); go(a, c); assert.equal(view(a), view(b)); assert.deepEqual([a.local.get('n1').title, a.local.get('n1').tags], ['宵夜', ['吃', '喝']]);
  put(a, 'n1', { deletedAt: '2026-01-01T00:00:00Z' }); put(b, 'n1', { title: '還要用' }); go(a, c); go(b, c); go(a, c); assert.equal(view(a), view(b)); assert.deepEqual([a.local.get('n1').title, a.local.get('n1').deletedAt], ['還要用', null], '一邊刪一邊改，留著');
  a.local.delete('n1'); go(a, c); go(b, c); assert.equal(b.local.size, 0); go(a, c); assert.equal(a.local.size, 0, '不會又跑回來');
});
T('規則：同一句話改得不一樣時兩台結果相同，另一份有留；沒同步過就有同編號的內容', () => {
  const c = cloud(), a = dev('a'), b = dev('b'); put(a, 'n', { title: '甲' }); go(a, c); go(b, c); put(a, 'n', { title: '乙' }); put(b, 'n', { title: '丙' }); go(a, c); const r = go(b, c); go(a, c); go(b, c); assert.equal(view(a), view(b)); assert.equal(r.conflicts.length, 1); assert.deepEqual([a.local.get('n').title, r.conflicts[0].lost.title].sort(), ['丙', '乙'].sort()); const before = JSON.stringify(c); go(a, c); go(b, c); assert.equal(JSON.stringify(c), before, '沒有改就不再動');
  const e = dev('e'), f = dev('f'), k = cloud(); put(e, 'x', { title: '舊' }); put(f, 'x', { title: '新' }); go(e, k); go(f, k); go(e, k); assert.equal(e.local.get('x').title, '新'); assert.equal(view(e), view(f));
});
T('規則：三台隨機改一陣子，最後都一樣', () => {
  for (let seed = 1; seed <= 40; seed++) { let x = seed * 7919; const R = (n) => (x = (x * 1103515245 + 12345) & 0x7fffffff) % n, c = cloud(), ds = ['a', 'b', 'c'].map(dev), log = [];
    for (let i = 0; i < 60; i++) { const d = ds[R(3)], id = 'o' + R(4), w = R(9); if (w < 3) put(d, id, { title: 't' + i }); else if (w === 3) put(d, id, { tags: ['k' + R(3)] }); else if (w === 4 && d.local.has(id)) put(d, id, { deletedAt: R(2) ? 'x' : null }); else if (w === 5 && d.local.get(id)?.deletedAt) d.local.delete(id); else go(d, c); log.push(w); }
    for (let i = 0; i < 4; i++) ds.forEach((d) => go(d, c)); assert.equal(view(ds[0]), view(ds[1]), '種子 ' + seed); assert.equal(view(ds[1]), view(ds[2]), '種子 ' + seed); }
  assert.equal(cmp({ a: 1 }, { b: 1 }), 'both');
});
T('規則：S3 簽章和 AWS 文件的範例一樣', async () => {
  const h = await sign({ method: 'GET', url: 'https://examplebucket.s3.amazonaws.com/?max-keys=2&prefix=J', hash: 'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855', region: 'us-east-1', id: 'AKIAIOSFODNN7EXAMPLE', key: 'wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY', now: new Date('2013-05-24T00:00:00Z') }); assert.match(h.authorization, /Signature=34b48302e7b5fa45bde8084f4b7868a86f0a534bc59db6670ed5711ef69dc6f7$/);
});

// ---------- 開瀏覽器：假的 WebDAV 伺服器 ----------
const files = new Map(), srv = createServer((q, r) => {
  const p = decodeURIComponent(q.url), H = { 'access-control-allow-origin': '*', 'access-control-allow-methods': '*', 'access-control-allow-headers': 'authorization, depth, content-type' }, end = (c, b = '') => { r.writeHead(c, H); r.end(b); }, body = []; if (q.method === 'OPTIONS') return end(204); q.on('data', (d) => body.push(d)); q.on('end', () => {
    if (q.headers.authorization !== 'Basic ' + Buffer.from('mei:芝麻開門').toString('base64')) return end(401); if (q.method === 'MKCOL') return end(405); if (q.method === 'PUT') { files.set(p, { b: Buffer.concat(body), t: `"${files.size}-${Date.now()}"` }); return end(201); } if (q.method === 'GET') return files.has(p) ? end(200, files.get(p).b) : end(404); if (q.method === 'DELETE') { files.delete(p); return end(204); }
    const l = [...files].filter(([k]) => k.startsWith(p) && !k.slice(p.length).includes('/')); return l.length ? end(207, `<?xml version="1.0"?><D:multistatus xmlns:D="DAV:"><D:response><D:href>${p}</D:href><D:propstat><D:prop><D:resourcetype><D:collection/></D:resourcetype></D:prop></D:propstat></D:response>${l.map(([k, f]) => `<D:response><D:href>${encodeURI(k)}</D:href><D:propstat><D:prop><D:getetag>${f.t.replace(/"/g, '&quot;')}</D:getetag><D:getcontentlength>${f.b.length}</D:getcontentlength><D:resourcetype/></D:prop></D:propstat></D:response>`).join('')}</D:multistatus>`) : end(404); });
});
await new Promise((ok) => srv.listen(0, '127.0.0.1', ok)); const PORT = srv.address().port;
if (!only || only.split(',').some((k) => !k.startsWith('規則'))) await withTestCases(async ({ open }) => {
  const start = async (size = 'desktop', seed, hash = '#/today') => {
    const p = await open({ size, path: '/chizu/#/today', clock: '10:00' }); p.setDefaultTimeout(6000); await p.waitForSelector('.cz-page'); await p.waitForTimeout(900);
    p.S = (fn, a) => p.evaluate(`Promise.all(${JSON.stringify(Object.values(MODS))}.map((u) => import('/chizu/' + u))).then((l) => { const m = Object.fromEntries(${JSON.stringify(Object.keys(MODS))}.map((k, i) => [k, l[i]])); m.S = m.S.store; m.G = m.G.settings; m.a = ${JSON.stringify(a) ?? 'undefined'}; return (${fn})(m); })`);
    p.hash = () => p.evaluate(() => location.hash); p.go = async (h) => { await p.evaluate((x) => { location.hash = x; }, h); await p.waitForTimeout(500); }; if (seed) p.id = await p.S(seed); await p.go(hash); return p;
  };
  const wait = (p, ms = 400) => p.waitForTimeout(ms), btn = (p, name, o = {}) => p.getByRole('button', { name, ...o });
  const join = async (p, room, pass = '', pw = '芝麻開門') => { await p.go('#/sync'); await btn(p, /^WebDAV/).click(); await wait(p); await p.getByLabel('網址').last().fill(`http://127.0.0.1:${PORT}/${room}`); await p.getByLabel('帳號').last().fill('mei'); await p.getByLabel('密碼', { exact: true }).last().fill(pw); if (pass) await p.getByLabel('加密密碼').last().fill(pass); await btn(p, '接上並同步').click(); };
  const titles = (p) => p.S(({ S }) => S.everything().map((o) => o.title).sort());
  await Promise.all([
    T('同步：兩台接同一個地方，內容、圖片、偏好互相到；各改各的都留著；刪除會跟', async () => {
      const a = await start('desktop', async ({ S, B, G }) => { const r = await B.blobs.put(new Blob(['圖'], { type: 'image/png' }), { name: 'a.png', private: true }), id = r.id || r; G.set('ai.about', '養貓'); return [S.create('note', { title: '第一篇', cover: id }).id, id]; }), b = await start('phone', ({ S }) => S.create('task', { title: '手機的待辦' }).id), [n, img] = a.id;
      await join(a, 'r1'); await a.getByText('都一樣了').waitFor(); await join(b, 'r1'); await b.getByText('都一樣了').waitFor(); assert.deepEqual(await titles(b), ['手機的待辦', '第一篇'].sort()); assert.equal(await b.S(async ({ B, a: x }) => { const f = await B.blobs.get(x); return (await f.blob.text()) + f.name; }, img), '圖a.png');
      assert.equal(await b.S(async ({ B, a: x }) => (await B.blobs.get(x)).private, img),true);
      assert.equal(await b.S(({ G }) => G.peek('ai.about')), '養貓'); assert.deepEqual(await overflow(b), []);
      await b.S(({ S, a: x }) => S.update(x, { title: '手機改的' }), n); await a.S(({ S, a: x }) => S.update(x, { tags: ['電腦加的'] }), n); await btn(a, '現在同步').click(); await wait(a, 900); await btn(b, '現在同步').click(); await wait(b, 900); await btn(a, '現在同步').click(); await wait(a, 900); for (const p of [a, b]) assert.deepEqual(await p.S(({ S, a: x }) => [S.peek(x).title, S.peek(x).tags], n), ['手機改的', ['電腦加的']]); assert.match(await a.locator('.sy').innerText(), /手機|iPhone|Android|電腦/); assert.match(await a.locator('.sh-save').innerText(), /已同步/);
      await a.S(({ S, a: x }) => S.remove(x), n); await a.S(({ Y }) => Y.sync()); await b.S(({ Y }) => Y.sync()); assert.ok(await b.S(({ S, a: x }) => !!S.peek(x).deletedAt, n)); await b.S(({ S, a: x }) => S.destroy(x), n); await b.S(({ Y }) => Y.sync()); await a.S(({ Y }) => Y.sync()); assert.equal(await a.S(({ S, a: x }) => S.has(x), n), false); assert.deepEqual([...a.errors, ...b.errors].filter((x) => !/status of 40[45]/.test(x)), []);
    }),
    T('同步：同一句改得不一樣，畫面會說、另一份在之前的版本；密碼錯、加密密碼不同都擋下來', async () => {
      const a = await start('desktop', ({ S }) => S.create('note', { title: '原本' }).id), b = await start('desktop'); await join(a, 'r2', '月亮'); await a.getByText('都一樣了').waitFor(); assert.ok(![...files].some(([k, f]) => k.startsWith('/r2/') && f.b.toString('utf8').includes('原本')));
      await join(b, 'r2', '', '錯的'); await b.getByText('帳號或密碼不對').first().waitFor(); await b.getByLabel('密碼', { exact: true }).last().fill('芝麻開門'); await btn(b, '接上並同步').click(); await b.getByText('有上密碼').first().waitFor(); await b.getByLabel('加密密碼').last().fill('太陽'); await btn(b, '接上並同步').click(); await b.getByText('密碼不對，打不開').first().waitFor(); assert.deepEqual(await titles(b), []); await b.getByLabel('加密密碼').last().fill('月亮'); await btn(b, '接上並同步').click(); await b.getByText('都一樣了').waitFor(); assert.deepEqual(await titles(b), ['原本']);
      await a.S(({ S, a: x }) => S.update(x, { title: '電腦版' }), a.id); await b.S(({ S, a: x }) => S.update(x, { title: '平板版' }), a.id); await a.S(({ Y }) => Y.sync()); await b.S(({ Y }) => Y.sync()); await a.S(({ Y }) => Y.sync()); const ta = await titles(a); assert.deepEqual(ta, await titles(b)); assert.match(await b.locator('.sy').innerText(), /兩台都改了同一個地方/); const kept = await b.S(async ({ V, a: x }) => (await V.versionsOf(x)).map((v) => v.data.title), a.id); assert.deepEqual([...ta, ...kept].sort(), ['平板版', '電腦版'].sort());
      assert.equal(await b.S(({ G }) => JSON.stringify(G.dump()).includes('月亮')), false);
    }),
    T('同步：放在資料夾；重新接上不會蓋掉新改的；少了很多東西會先停', async () => {
      const p = await start('desktop', ({ S }) => Array.from({ length: 30 }, (_, i) => S.create('note', { title: '篇' + i }).id)); const link = () => p.S(async ({ Y }) => { const d = await (await navigator.storage.getDirectory()).getDirectoryHandle('room', { create: true }); return Y.connect({ type: 'folder', name: 'room' }, { dir: d }); }); await link(); await p.S(({ S, a }) => S.update(a, { title: '第一版' }), p.id[0]); await p.S(({ Y }) => Y.sync()); await p.S(({ Y }) => Y.disconnect()); await p.S(({ S, a }) => S.update(a, { title: '斷線後改的' }), p.id[0]); await link(); assert.equal(await p.S(({ S, a }) => S.peek(a).title, p.id[0]), '斷線後改的');
      await p.S(({ S, a }) => S.destroy(a), p.id.slice(1));
      await p.go('#/sync');
      const status = p.locator('.sy-now');
      await btn(p, '現在同步').click();
      await status.filter({hasText:'少了 29 樣'}).waitFor();
      const accept = async () => {
        await btn(p, '看怎麼辦').click();
        await btn(p, '照樣同步', {exact:true}).click();
      };
      // 卡在寫入快照時，阻擋第二次確認。模擬空間不足，舊狀態要能重試。
      await p.S(async ({Y})=>{
        const {db}=await import('/chizu/core/db.mjs');
        const put=db.kvSet, issue=Y.state.peek().error;
        window.checkpointTest={issue,restore(){db.kvSet=put;}};
        db.kvSet=async (key,value)=>{
          if(!key.startsWith('cp:'))return put(key,value);
          await new Promise(resolve=>{window.checkpointTest.release=resolve;});
          throw new DOMException('quota','QuotaExceededError');
        };
      });
      try {
        await accept();
        await status.filter({hasText:'正在儲存同步前的快照'}).waitFor();
        await p.waitForFunction(()=>!!window.checkpointTest.release);
        assert.equal(await btn(p,'看怎麼辦').count(),0);
        assert.equal(await p.S(async ({Y})=>{
          try { await Y.syncReviewed(window.checkpointTest.issue,Y.target()); }
          catch(e){return e.review;}
        }),true);
      } finally {
        await p.evaluate(()=>{window.checkpointTest.restore();window.checkpointTest.release?.();});
      }
      await p.getByText(/快照未能完整儲存/).waitFor();
      await status.filter({hasText:'少了 29 樣'}).waitFor();
      assert.equal(await p.S(({Y})=>Y.state.peek().error===window.checkpointTest.issue),true);
      await accept();
      await status.filter({hasText:'都一樣了'}).waitFor();
      assert.equal(await p.S(({S})=>S.all('note').length),1,'重連後的舊紀錄不會把已移除的筆記放回來');
      assert.equal(await p.S(async ({Y})=>{
        try { await Y.syncReviewed(window.checkpointTest.issue,Y.target()); }
        catch(e){return e.review;}
      }),true,'已使用的確認不能套用兩次');
      await p.S(({ G })=>G.set('ai.localOnly',true));
      assert.ok(await p.S(({Y})=>Y.sync()));
    }),
    T('備份：上密碼、放回（加進來、整個換掉）、金鑰不在裡面、壞檔案說清楚', async () => {
      const p = await start('phone', async ({ S, B, K, G }) => { const r = await B.blobs.put(new Blob(['照片'])); S.create('note', { title: '有圖', cover: r.id || r }); S.create('task', { title: '乙' }); await K.secrets.set('k', 'super-secret-key'); G.set('cal.step', 30); return S.all('note')[0].id; }, '#/sync'); await btn(p, '備份成檔案').click(); await wait(p); await p.getByLabel('密碼', { exact: true }).last().fill('喵'); const [d] = await Promise.all([p.waitForEvent('download'), btn(p, '存成檔案').click()]), path = await d.path(); assert.match(d.suggestedFilename(), /^芝芝備份-.+\.chizu$/); await wait(p); assert.match(await p.locator('.sy-top').innerText(), /上次備份/); assert.equal(await p.S(async ({ U }) => { const r = await U.makeBackup(); return new TextDecoder().decode(await r.blob.arrayBuffer()).includes('super-secret'); }), false);
      await p.S(async ({ S, B, G, a }) => { S.update(a, { title: '改掉了' }); S.create('note', { title: '後來的' }); await S.destroy(S.all('task')[0].id); await B.blobs.remove(await B.blobs.keys()); G.set('cal.step', 5); }, p.id); const pick = async (f) => { const [c] = await Promise.all([p.waitForEvent('filechooser'), btn(p, '放回備份').click()]); await c.setFiles(f); await wait(p, 500); }; const { readFile, writeFile, mkdtemp } = await import('node:fs/promises'), dir = await mkdtemp('/tmp/cz-'), f = dir + '/a.chizu'; await writeFile(f, await readFile(path)); await writeFile(dir + '/b.chizu', '亂寫的');
      await pick(dir + '/b.chizu'); await p.getByText('這不是芝芝的備份檔').waitFor(); await p.keyboard.press('Escape'); await wait(p); await pick(f); await p.getByLabel('這份備份的密碼').last().fill('汪'); await btn(p, '打開', { exact: true }).click(); await p.getByText('密碼不對').waitFor(); await p.getByLabel('這份備份的密碼').last().fill('喵'); await btn(p, '打開', { exact: true }).click(); await wait(p, 900); await btn(p, /^放回 1 筆/).click(); await wait(p, 600); assert.deepEqual(await titles(p), ['乙', '後來的', '改掉了'].sort()); assert.equal(await p.S(async ({ B }) => (await B.blobs.all()).length), 1);
      await pick(f); await p.getByLabel('這份備份的密碼').last().fill('喵'); await btn(p, '打開', { exact: true }).click(); await wait(p, 900); await p.getByRole('radio', { name: '整個換掉' }).or(p.locator('.cz-seg').getByText('整個換掉')).first().click(); await wait(p, 200); await p.locator('.cz-form').getByRole('button', { name: '整個換掉' }).last().click(); await wait(p); await btn(p, '整個換掉').last().click(); await wait(p, 900); assert.deepEqual(await titles(p), ['乙', '有圖'].sort()); assert.equal(await p.S(({ G }) => G.peek('cal.step')), 30); assert.deepEqual(p.errors, []);
    })
  ]);
});
srv.close();
