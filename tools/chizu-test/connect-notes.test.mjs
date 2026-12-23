// 第三方連接：Notion（走自己的轉接）、Memos、flomo、Obsidian，以及 Markdown 和 Notion 區塊互轉
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { fake, reroute } from './connect-fake.mjs';
import worker from '../../chizu/connect/relay-worker.mjs';
import { addConnection, runAction, filesOf, setRelay, connection, confirmConnection } from '../../chizu/connect/index.mjs';
import { toNotion, fromNotion } from '../../chizu/connect/notion-blocks.mjs';
import { readFlomo, toNotes } from '../../chizu/connect/flomo-import.mjs';
import { zip } from '../../chizu/fmt/zip.mjs';

const PAGE = '1a2b3c4d5e6f4a8b9c0d112233445566', DB = 'aabbccddeeff40018002aabbccddeeff', dash = (s) => s.replace(/^(.{8})(.{4})(.{4})(.{4})/, '$1-$2-$3-$4-'), rich = (t, annotations = {}) => [{ type: 'text', plain_text: t, text: { content: t }, annotations }];
const made = [], vault = new Map(), memos = Array.from({ length: 130 }, (_, i) => ({ name: 'memos/' + (i + 1), content: `第 ${i + 1} 則 #日常`, createTime: new Date(Date.UTC(2026, 4, 30) - i * 3600000).toISOString(), visibility: 'PRIVATE' })), flomo = [];
const s = await fake(({ method, path, query, headers, text, json, body }) => {
  const [, host, ...r] = path.split('/'), p = '/' + r.join('/');
  if (host === 'api.notion.com') return notion(method, p.slice(4), json, headers);
  if (host === 'flomoapp.com') { if (!p.endsWith('/good')) return { body: { code: -1, message: '授權碼錯誤' } }; flomo.push(json.content); return { body: { code: 0, message: '已記錄' } }; }
  if (path.startsWith('/vault') || path.startsWith('/search') || path === '/') return obsidian(method, path, query, headers, text);
  if (headers.authorization !== 'Bearer memos_pat_1') return { status: 401, body: { message: 'unauthorized' } };
  if (path === '/api/v1/memos' && method === 'POST') { const m = { name: 'memos/999', ...json, createTime: new Date().toISOString() }; memos.unshift(m); return { body: m }; }
  if (path === '/api/v1/memos') { const at = +query.pageToken || 0, n = +query.pageSize || 10; return { body: { memos: memos.slice(at, at + n), nextPageToken: at + n < memos.length ? String(at + n) : '' } }; }
  const m = memos.find((x) => '/api/v1/' + x.name === path); if (m) { m.content = json.content; return { body: m }; }
  return { status: 404, body: { message: 'not found' } };
});
function notion(method, p, json, headers) {
  if (headers.authorization !== 'Bearer ntn_good') return { status: 401, body: { object: 'error', status: 401, message: 'API token is invalid.' } };
  if (headers['x-relay-key'] || headers.origin) return { status: 400, body: { message: '轉接的密語不該送到這裡' } };
  if (p === 'users/me') return { body: { bot: { workspace_name: '小明的工作區' } } };
  if (p === 'search') return { body: { results: [{ object: 'page', id: dash(PAGE), url: 'https://www.notion.so/' + PAGE, last_edited_time: '2026-05-01T00:00:00Z', properties: { 名稱: { type: 'title', title: rich('讀書計畫') } } }, { object: 'database', id: dash(DB), title: rich('進度表'), url: 'https://www.notion.so/' + DB }], has_more: false } };
  if (p === 'pages/' + dash(PAGE)) return { body: { object: 'page', id: dash(PAGE), url: 'https://www.notion.so/' + PAGE, properties: { title: { type: 'title', title: rich('讀書計畫') } } } };
  if (p.startsWith('pages/')) return { status: 404, body: { object: 'error', status: 404, message: 'Could not find page' } };
  if (p === `blocks/${dash(PAGE)}/children` && method === 'GET') return { body: { results: [{ id: 'b1', type: 'heading_2', heading_2: { rich_text: rich('這週') } }, { id: 'b2', type: 'to_do', has_children: true, to_do: { rich_text: rich('第三章', { bold: true }), checked: true } }], has_more: false } };
  if (p === 'blocks/b2/children') return { body: { results: [{ id: 'b3', type: 'bulleted_list_item', bulleted_list_item: { rich_text: rich('例題') } }], has_more: false } };
  if (method === 'PATCH') { made.at(-1).children.push(...json.children); return { body: {} }; }
  if (p === 'databases/' + dash(DB)) return { body: { properties: { 項目: { type: 'title' }, 狀態: { type: 'select' }, 分數: { type: 'number' }, 建立: { type: 'created_time' } } } };
  if (p === `databases/${dash(DB)}/query`) return { body: { results: [{ object: 'page', id: 'r1', url: 'https://www.notion.so/r1', properties: { 項目: { type: 'title', title: rich('微積分') }, 狀態: { type: 'select', select: { name: '進行中' } }, 分數: { type: 'number', number: 92 } } }], has_more: false } };
  if (p === 'pages') { made.push(json); return { body: { id: 'new1', url: 'https://www.notion.so/new1' } }; }
  return { status: 404, body: { message: p } };
}
function obsidian(method, path, query, headers, text) {
  if (headers.authorization !== 'Bearer obs-key') return { status: 401, body: { message: 'Authorization required', errorCode: 40101 } };
  if (path === '/') return { body: { status: 'OK', authenticated: true, service: 'Obsidian Local REST API' } };
  if (path === '/search/simple/') return { body: [...vault].filter(([, v]) => v.includes(query.query)).map(([filename, v]) => ({ filename, matches: [{ context: v.slice(0, 40) }] })) };
  const f = path.replace('/vault/', ''); if (method === 'PUT') { vault.set(f, text); return { status: 204 }; } if (method === 'DELETE') return { status: vault.delete(f) ? 204 : 404 };
  if (!f || f.endsWith('/')) return { body: { files: [...new Set([...vault.keys()].filter((k) => k.startsWith(f)).map((k) => { const rest = k.slice(f.length); return rest.includes('/') ? rest.split('/')[0] + '/' : rest; }))] } };
  return vault.has(f) ? { headers: { 'Content-Type': 'text/markdown' }, body: vault.get(f) } : { status: 404, body: { message: 'File does not exist.' } };
}
// 把使用者要部署的那支轉接程式直接跑起來：兩邊的約定對不上，這裡就會壞
const relay = createServer(async (req, res) => { const parts = []; for await (const c of req) parts.push(c); const out = await worker.fetch(new Request('http://relay' + req.url, { method: req.method, headers: req.headers, ...(['GET', 'HEAD'].includes(req.method) ? {} : { body: Buffer.concat(parts) }) }), { KEY: 'relay-pass-1' }); res.writeHead(out.status, Object.fromEntries(out.headers)); res.end(Buffer.from(await out.arrayBuffer())); });
await new Promise((ok) => relay.listen(0, '127.0.0.1', ok)); const RELAY = `http://127.0.0.1:${relay.address().port}`;
const undo = reroute(s.url, ['api.notion.com', 'flomoapp.com']); after(async () => { undo(); relay.closeAllConnections(); relay.close(); await s.close(); });

test('Markdown → Notion：粗體、連結、程式、勾選、巢狀清單、表格；一段太長會切開', () => {
  const b = toNotion('## 這週\n\n看 **第三章** 和 [講義](https://a.com) 的 `f(x)`\n\n- [x] 買書\n- 一\n  - 一之一\n\n```js\nlet a = 1;\n```\n\n| 科目 | 分數 |\n| --- | --- |\n| 微積分 | 92 |\n\n' + '字'.repeat(4500));
  assert.deepEqual(b.map((x) => x.type), ['heading_2', 'paragraph', 'to_do', 'bulleted_list_item', 'code', 'table', 'paragraph']); const t = b[1].paragraph.rich_text;
  assert.equal(t.map((x) => x.text.content).join(''), '看 第三章 和 講義 的 f(x)'); assert.equal(t.find((x) => x.text.content === '第三章').annotations.bold, true); assert.equal(t.find((x) => x.text.content === '講義').text.link.url, 'https://a.com'); assert.equal(t.find((x) => x.text.content === 'f(x)').annotations.code, true);
  assert.equal(b[2].to_do.checked, true); assert.equal(b[3].bulleted_list_item.children[0].bulleted_list_item.rich_text[0].text.content, '一之一'); assert.equal(b[4].code.language, 'javascript'); assert.equal(b[5].table.children.length, 2); assert.ok(b[6].paragraph.rich_text.length >= 3 && b[6].paragraph.rich_text.every((x) => x.text.content.length <= 2000));
});
test('Notion → Markdown：再轉回來意思一樣', () => {
  const md = '# 標題\n\n一段 **粗** 和 [連結](https://a.com)\n\n- [x] 做完\n- [ ] 沒做\n\n1. 一\n2. 二\n\n> 引用\n\n---'; const back = (b) => ({ ...b, [b.type]: { ...b[b.type], rich_text: (b[b.type].rich_text || []).map((r) => ({ ...r, plain_text: r.text.content })) } });
  assert.equal(fromNotion(toNotion(md).map(back)), md);
});
test('Notion：沒設定轉接會帶去設定；密語錯說是密語錯；設好就連得上，密語不會跟著送到 Notion', async () => {
  const connect = (token = 'ntn_good') => addConnection('notion', { config: { mode: 'relay' }, secrets: { token }, allow: ['read', 'create', 'update'] }), e = await connect().catch((x) => x); assert.equal(e.code, 'setup'); assert.equal(e.open, 'relay');
  await setRelay(RELAY, 'wrong-pass'); const bad = await connect().catch((x) => x); assert.match(bad.message + bad.detail, /密語|通關|權限/);
  await setRelay(RELAY, 'relay-pass-1'); assert.equal((await connect('ntn_bad').catch((x) => x)).code, 'auth'); const c = await connect(); assert.equal(c.status.who, '小明的工作區'); globalThis.N = c.id;
});
test('Notion：找頁面、讀內容（含縮排裡的）、查資料庫、照欄位型別新增一列、很長的內容分批寫', async () => {
  const l = await runAction(globalThis.N, 'search_pages', { query: '' }); assert.deepEqual(l.pages.map((p) => [p.title, p.kind]), [['讀書計畫', '頁面'], ['進度表', '資料庫']]);
  assert.equal((await runAction(globalThis.N, 'read_page', { page: `https://www.notion.so/xx/讀書計畫-${PAGE}?pvs=4` })).text, '## 這週\n\n- [x] **第三章**\n  - 例題');
  const q = await runAction(globalThis.N, 'query_database', { database: DB }); assert.deepEqual([q.rows[0].title, q.rows[0].狀態, q.rows[0].分數], ['微積分', '進行中', 92]);
  const logs = []; await runAction(globalThis.N, 'create_page', { parent: DB, title: '線性代數', content: Array.from({ length: 200 }, (_, i) => `- 第 ${i} 點`).join('\n'), props: { 狀態: '進行中', 分數: '88', 建立: '昨天', 沒有這欄: 'x' } }, { log: (m) => logs.push(m) });
  const p = made.at(-1); assert.deepEqual(p.properties.狀態, { select: { name: '進行中' } }); assert.deepEqual(p.properties.分數, { number: 88 }); assert.equal(p.properties.項目.title[0].text.content, '線性代數'); assert.equal(p.children.length, 200); assert.equal(logs.length, 2);
  assert.equal((await runAction(globalThis.N, 'read_page', { page: '讀書計畫' }).catch((e) => e)).code, 'bad');
});
test('轉接程式：密語不對、沒放行的主機、轉去別的主機，都不會送出去', async () => {
  const go = (to, key = 'relay-pass-1') => worker.fetch(new Request('https://r.example/?to=' + encodeURIComponent(to), { headers: { 'X-Relay-Key': key, Authorization: 'Bearer ntn_good' } }), { KEY: 'relay-pass-1' }), n = s.hits.length;
  assert.equal((await go('https://api.notion.com/v1/users/me', 'wrong')).status, 403); assert.equal((await go('https://evil.example.com/')).status, 403); assert.equal((await go('http://api.notion.com/')).status, 403); assert.equal(s.hits.length, n);
  const real = globalThis.fetch, seen = []; globalThis.fetch = async (u) => { seen.push(String(u)); return new Response(null, { status: 302, headers: { Location: 'https://evil.example.com/x' } }); }; const r = await go('https://api.notion.com/v1/a'); globalThis.fetch = real; assert.equal(r.status, 403); assert.deepEqual(seen, ['https://api.notion.com/v1/a']);
});
test('Memos：翻頁讀到需要的量、只看某個字、新增、修改', async () => {
  const c = await addConnection('memos', { config: { url: s.url }, secrets: { token: 'memos_pat_1' }, allow: ['read', 'create', 'update'] }); const all = await runAction(c.id, 'list_memos', { days: 0, limit: 120 }); assert.equal(all.count, 120); assert.equal(all.memos[0].text, '第 1 則 #日常');
  assert.equal((await runAction(c.id, 'list_memos', { days: 0, query: '第 77 則', limit: 5 })).count, 1); await runAction(c.id, 'create_memo', { content: '新的想法' }); assert.equal(memos[0].content, '新的想法'); assert.equal((await addConnection('memos', { config: { url: s.url }, secrets: { token: 'x' } }).catch((e) => e)).code, 'auth');
});
test('flomo：送出時帶標籤；記錄網址錯說得清楚；看不到回覆的要使用者自己確認', async () => {
  const c = await addConnection('flomo', { secrets: { url: 'https://flomoapp.com/iwh/abc/good' }, allow: ['external'] }); await runAction(c.id, 'send_memo', { content: '讀完第三章', tags: ['讀書', '#微 積分'] }); assert.equal(flomo.at(-1), '讀完第三章\n#讀書 #微_積分');
  assert.equal((await addConnection('flomo', { secrets: { url: 'https://flomoapp.com/iwh/abc/bad' } }).catch((e) => e)).code, 'auth'); assert.equal((await addConnection('flomo', { secrets: { url: 'https://flomoapp.com/mine' } }).catch((e) => e)).code, 'url');
  const b = await addConnection('flomo', { config: { blind: true }, secrets: { url: 'https://flomoapp.com/iwh/abc/good' } }); assert.ok(b.status.ask); confirmConnection(b.id); assert.ok(!connection(b.id).status.ask);
});
test('flomo 匯出檔：時間、標籤、圖片都帶過來；不是 flomo 的檔案會說', async () => {
  const page = '<html><body><div class="memos"><div class="memo"><div class="time">2026-05-01 08:30:00</div><div class="content"><p>#讀書/微積分 今天看了 <strong>第三章</strong></p><ul><li>極限</li></ul></div><div class="files"><img src="file/a.png"></div></div><div class="memo"><div class="time">2025-12-31 23:59:00</div><div class="content"><p>新年快樂</p></div><div class="files"></div></div></div></body></html>';
  const got = await readFlomo(new Blob([zip({ 'flomo@小明/小明的筆記.html': page, 'flomo@小明/file/a.png': new Uint8Array([137, 80, 78, 71]) })])), kept = [], notes = await toNotes(got, async (b, o) => { kept.push(b.size); return o?.id || 'blob1'; });
  assert.equal(notes.length, 2); assert.deepEqual(notes[0].tags, ['讀書/微積分']); assert.match(notes[0].title, /今天看了 第三章/); assert.equal(notes[0].at.getHours(), 8); assert.equal(kept.length, 1); assert.equal(notes[0].files[0].type, 'image'); await assert.rejects(readFlomo(new Blob(['<p>別的網頁</p>'])), (e) => e.code === 'format' && e.steps.length > 0);
});
test('Obsidian 外掛：寫、接在後面、沒有就建立、搜尋、當備份位置', async () => {
  const c = await addConnection('obsidian', { config: { mode: 'api', url: s.url }, secrets: { key: 'obs-key' }, allow: ['read', 'update'] }); await runAction(c.id, 'append_note', { path: '日記/今天', content: '第一行' }); await runAction(c.id, 'append_note', { path: '日記/今天.md', content: '第二行' }); assert.match(vault.get('日記/今天.md'), /第一行\n+第二行/);
  assert.equal((await runAction(c.id, 'search_notes', { query: '第二行' })).notes[0].path, '日記/今天.md'); assert.deepEqual((await filesOf(c.id).list('')).map((f) => [f.name, f.dir]), [['日記', true]]); assert.equal((await runAction(c.id, 'read_note', { path: '沒有' }).catch((e) => e)).code, 'notfound');
});
