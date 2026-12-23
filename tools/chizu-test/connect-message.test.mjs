// 第三方連接：傳訊息（Discord、Telegram、ntfy）、家裡的裝置、本機模型、RSS
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { fake, reroute } from './connect-fake.mjs';
import { addConnection, runAction, testConnection, feedsIn, serviceOf, draftConnection } from '../../chizu/connect/index.mjs';

const sent = [], calls = [], BOT = '123456789:AAF_abcdefghijklmnopqrstuvwxyz0'; let updates = [];
const RSS = (title, items) => `<?xml version="1.0"?><rss version="2.0"><channel><title>${title}</title>${items.map(([t, d]) => `<item><title>${t}</title><link>https://blog.example.com/${encodeURIComponent(t)}</link><pubDate>${new Date(d).toUTCString()}</pubDate><description>&lt;p&gt;內文 &amp;amp; 圖&lt;/p&gt;</description></item>`).join('')}</channel></rss>`;
const s = await fake(({ method, path, query, headers, text, json, body }) => {
  const [, host, ...r] = path.split('/'), p = '/' + r.join('/');
  if (host === 'discord.com') { if (/\/gone$/.test(p)) return { status: 404, body: { message: 'Unknown Webhook', code: 10015 } }; if (method === 'GET') return { body: { name: '每日提醒', channel_id: '1' } }; sent.push(json || text); return { body: { id: 'm' + sent.length } }; }
  if (host === 'api.telegram.org') { if (!p.startsWith('/bot' + BOT)) return { status: 401, body: { ok: false, error_code: 401, description: 'Unauthorized' } }; const m = p.split('/').pop(), f = Object.fromEntries(new URLSearchParams(text)); if (m === 'getMe') return { body: { ok: true, result: { username: 'chizu_bot', first_name: '芝芝' } } }; if (m === 'getUpdates') return { body: { ok: true, result: updates } }; sent.push(f); return f.chat_id === '404' ? { status: 400, body: { ok: false, description: 'Bad Request: chat not found' } } : { body: { ok: true, result: { message_id: sent.length } } }; }
  if (host === 'ntfy.sh') { if (method === 'POST') { sent.push(json); return { body: { id: 'n1' } }; } return { body: '{"id":"a","time":1777600000,"event":"open"}\n{"id":"b","time":1777600001,"event":"message","title":"門鈴","message":"有人來了"}\n' }; }
  if (path.startsWith('/api/states') || path.startsWith('/api/services') || path === '/api/' || path === '/api/config') { if (headers.authorization !== 'Bearer hass') return { status: 401, body: {} }; if (path === '/api/states') return { body: [{ entity_id: 'light.living', state: 'on', attributes: { friendly_name: '客廳燈' } }, { entity_id: 'sensor.temp', state: '26.5', attributes: { friendly_name: '臥室溫度', unit_of_measurement: '°C' } }] }; if (method === 'POST') { calls.push([path, json]); return { body: [{ entity_id: json.entity_id, state: 'off', attributes: { friendly_name: '客廳燈' } }] }; } return path.startsWith('/api/states/') ? { status: 404, body: { message: 'Entity not found.' } } : { body: { location_name: '我家', version: '2026.5' } }; }
  if (path === '/api/tags') return { body: { models: [{ name: 'my-model:latest', size: 5200000000, details: { parameter_size: '8.2B' } }] } }; if (path === '/api/version') return { body: { version: '0.9' } };
  if (path === '/api/generate') return json.model === 'my-model:latest' ? { body: { response: '<think>想一下</think>\n{"標題":"會議"}' } } : { status: 404, body: { error: `model '${json.model}' not found` } };
  if (path === '/a.xml') return { headers: { 'Content-Type': 'application/rss+xml' }, body: RSS('小明的部落格', [['舊文章', '2020-01-01'], ['新文章', Date.now() - 3600000]]) };
  if (path === '/big5.xml') return { headers: { 'Content-Type': 'text/xml' }, body: Buffer.concat([Buffer.from('<?xml version="1.0" encoding="big5"?><rss version="2.0"><channel><title>'), Buffer.from([0xa4, 0xa4, 0xa4, 0xe5]), Buffer.from('</title><item><title>'), Buffer.from([0xa4, 0xa4, 0xa4, 0xe5]), Buffer.from('</title></item></channel></rss>')]) };
  if (path === '/home') return { headers: { 'Content-Type': 'text/html' }, body: '<!doctype html><html><head><link rel="alternate" type="application/rss+xml" href="/a.xml"></head><body>部落格</body></html>' };
  return { status: 404, body: { message: 'not found' } };
});
const undo = reroute(s.url, ['discord.com', 'api.telegram.org', 'ntfy.sh']); after(() => { undo(); return s.close(); });

test('Discord：長訊息分成幾則、不會不小心標記所有人；webhook 被刪掉說得清楚', async () => {
  const url = 'https://discord.com/api/webhooks/123456/good-token_x', c = await addConnection('discord', { secrets: { url }, allow: ['external'] }); assert.equal(c.status.who, '每日提醒'); const line = '今天的重點整理。'.repeat(20) + '\n';
  const n = sent.length; await runAction(c.id, 'send_message', { content: line.repeat(20) + '@everyone 完' }); const got = sent.slice(n); assert.ok(got.length >= 2 && got.every((m) => m.content.length <= 2000)); assert.deepEqual(got[0].allowed_mentions, { parse: [] }); assert.equal(got.map((m) => m.content).join('\n').replace(/\n+/g, '\n'), (line.repeat(20) + '@everyone 完').replace(/\n+/g, '\n'));
  const e = await addConnection('discord', { secrets: { url: 'https://discord.com/api/webhooks/123456/gone' } }).catch((x) => x); assert.ok(e.steps.length); assert.doesNotMatch(e.message, /webhooks\/123/); assert.equal((await addConnection('discord', { secrets: { url: 'https://example.com/hook' } }).catch((x) => x)).code, 'url');
});
test('Telegram：自動找聊天室、傳訊息、收訊息；聊天室不對會說；權杖不會出現在錯誤裡', async () => {
  const draft = draftConnection('telegram', { secrets: { token: BOT } }), find = serviceOf('telegram').auth.fields.find((f) => f.id === 'chat').find; assert.equal((await find.run(draft).catch((e) => e)).code, 'notfound');
  updates = [{ update_id: 1, message: { message_id: 5, text: '記一下：買牛奶', date: 1777600000, from: { first_name: '小明' }, chat: { id: 77, first_name: '小明' } } }]; assert.deepEqual(await find.run(draft), [{ v: '77', label: '小明' }]);
  const c = await addConnection('telegram', { config: { chat: '77' }, secrets: { token: BOT }, allow: ['read', 'external'] }); await runAction(c.id, 'send_message', { text: '早安' }); assert.deepEqual([sent.at(-1).chat_id, sent.at(-1).text], ['77', '早安']); const read = serviceOf('telegram').actions.find((a) => a.level === 'read'); assert.equal((await runAction(c.id, read.id, {})).messages[0].text, '記一下：買牛奶');
  const e = await runAction(c.id, 'send_message', { text: 'x', chat: '404' }).catch((x) => x); assert.ok(e.steps.length); const bad = await addConnection('telegram', { secrets: { token: '987654321:BBF_abcdefghijklmnopqrstuvwxyz0' } }).catch((x) => x); assert.equal(bad.code, 'auth'); assert.doesNotMatch(JSON.stringify(bad) + bad.message, /BBF_abc/);
});
test('ntfy：推播、讀回主題裡的訊息', async () => {
  const c = await addConnection('ntfy', { secrets: { topic: 'chizu-a1b2c3d4' }, allow: ['read', 'external'] }); await runAction(c.id, 'send', { title: '晚上七點', message: '該出門了 🎒' }); assert.deepEqual([sent.at(-1).topic, sent.at(-1).title, sent.at(-1).message], ['chizu-a1b2c3d4', '晚上七點', '該出門了 🎒']);
  const read = serviceOf('ntfy').actions.find((a) => a.level === 'read'), r = await runAction(c.id, read.id, { since: '10m' }); assert.equal(r.count, 1); assert.match(r.text, /門鈴：有人來了/);
});
test('Home Assistant：狀態、開關燈；不會幫忙開鎖；代號打錯會說格式', async () => {
  const c = await addConnection('homeassistant', { config: { url: s.url }, secrets: { token: 'hass' }, allow: ['read', 'external'] }), l = await runAction(c.id, 'get_states', {}); assert.match(l.text, /客廳燈：開著/); assert.match(l.text, /臥室溫度：26\.5 °C/); assert.equal(l.devices.find((d) => d.id === 'sensor.temp').number, 26.5);
  await runAction(c.id, 'turn', { entity: 'light.living', to: 'off' }); assert.deepEqual(calls.at(-1), ['/api/services/homeassistant/turn_off', { entity_id: 'light.living' }]); await runAction(c.id, 'turn', { entity: 'light.living', to: 'on', brightness: 40 }); assert.deepEqual(calls.at(-1), ['/api/services/light/turn_on', { entity_id: 'light.living', brightness_pct: 40 }]);
  const n = calls.length, e = await runAction(c.id, 'turn', { entity: 'lock.door', to: 'off' }).catch((x) => x); assert.match(e.message, /不會幫你開鎖/); assert.equal(calls.length, n); assert.equal((await runAction(c.id, 'turn', { entity: '客廳燈' }).catch((x) => x)).code, 'bad'); assert.equal((await runAction(c.id, 'get_state', { entity: 'light.none' }).catch((x) => x)).code, 'notfound');
});
test('Ollama：列出模型、寫字、要 JSON 會去掉思考過程；沒下載的模型給下載指令', async () => {
  const c = await addConnection('ollama', { config: { url: s.url }, allow: ['read', 'external'] }); assert.match(c.status.note, /1 個模型/); const r = await runAction(c.id, 'generate', { prompt: '整理', json: true }); assert.deepEqual(r.json, { 標題: '會議' }); assert.equal(r.model, 'my-model:latest');
  const e = await runAction(c.id, 'generate', { prompt: 'x', model: 'other-model' }).catch((x) => x); assert.equal(e.code, 'notfound'); assert.match(e.steps[0], /ollama pull other-model/); assert.equal((await addConnection('ollama', { config: { url: 'http://127.0.0.1:9' } }).catch((x) => x)).code, 'unreachable');
});
test('RSS：貼首頁也找得到訂閱、一個讀不到不影響其他、只看最近幾天、Big5 不會變亂碼', async () => {
  const c = await addConnection('rss', { config: { urls: `${s.url}/home\n${s.url}/big5.xml\n${s.url}/none.xml` } }); assert.equal(c.status.ok, true); assert.match(c.status.warn, /讀不到/); assert.match(c.config.urls, /a\.xml/);
  const logs = [], r = await runAction(c.id, 'read_items', { days: 1 }, { log: (m) => logs.push(m) }); assert.ok(r.items.some((i) => i.title === '新文章' && i.from === '小明的部落格' && i.summary === '內文 & 圖')); assert.ok(!r.items.some((i) => i.title === '舊文章')); assert.ok(r.items.some((i) => i.title === '中文')); assert.equal(logs.length, 1);
  assert.equal((await addConnection('rss', { config: { urls: s.url + '/none.xml' } }).catch((e) => e)).code, 'notfound');
  assert.deepEqual(feedsIn('<opml><body><outline text="新聞"><outline text="甲" xmlUrl="https://a.com/feed"/><outline title="乙" xmlUrl="https://b.com/rss"/></outline></body></opml>'), [{ title: '甲', url: 'https://a.com/feed' }, { title: '乙', url: 'https://b.com/rss' }]);
});
test('連線壞掉之後修好：狀態會自己恢復', async () => {
  const { connections } = await import('../../chizu/connect/index.mjs'), c = connections.value.find((x) => x.service === 'ntfy'); assert.equal((await testConnection(c.id)).ok, true);
});
