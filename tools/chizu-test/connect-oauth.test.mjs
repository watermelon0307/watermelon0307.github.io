// 第三方連接：Dropbox、OneDrive 的自動續期（PKCE），Google 日曆與 Gmail 的內容格式
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { fake, reroute } from './connect-fake.mjs';
import { addConnection, connection, filesOf, runAction, testConnection } from '../../chizu/connect/index.mjs';
import { secrets } from '../../chizu/core/secrets.mjs';
import { mimeOf, encodeHeader } from '../../chizu/connect/services/gmail.mjs';

let access = 'at-1', refresh = 'rt-1', exchanges = 0, dead = false; const box = new Map(), events = [];
const s = await fake(({ method, path, headers, text, json, body }) => {
  const [, host, ...rest] = path.split('/'), p = '/' + rest.join('/');
  if (p.endsWith('/token')) { exchanges++; const f = new URLSearchParams(text); if (dead || f.get('refresh_token') !== refresh) return { status: 400, body: { error: 'invalid_grant', error_description: 'refresh token expired' } }; access = 'at-' + (exchanges + 1); refresh = 'rt-' + (exchanges + 1); return { body: { access_token: access, refresh_token: refresh, expires_in: 3600 } }; }
  if (!host.endsWith('.googleapis.com') && headers.authorization !== 'Bearer ' + access) return { status: 401, body: { error_summary: 'expired_access_token/' } };
  if (host === 'api.dropboxapi.com' && p.includes('get_current_account')) return { body: { name: { display_name: '小明' }, email: 'ming@example.com' } };
  if (host === 'content.dropboxapi.com') { const a = JSON.parse(headers['dropbox-api-arg']); if (p.endsWith('/upload')) { box.set(a.path, body); return { body: { rev: 'r1', size: body.length, path_display: a.path } }; } return box.has(a.path) ? { body: box.get(a.path) } : { status: 409, body: { error_summary: 'path/not_found/' } }; }
  if (host === 'gmail.googleapis.com') return mail(method, p.replace('/gmail/v1/users/me', ''), json);
  if (host === 'www.googleapis.com' && /\/events$/.test(p)) { if (method === 'POST') { events.push(json); return { body: { id: 'e9', htmlLink: 'https://calendar.google.com/e9', ...json } }; } return { body: { items: [{ id: 'e1', summary: '專題會議', start: { dateTime: '2026-05-01T16:00:00+08:00' }, end: { dateTime: '2026-05-01T17:00:00+08:00' } }, { id: 'e2', summary: '勞動節', start: { date: '2026-05-01' }, end: { date: '2026-05-02' } }] } }; }
  if (host === 'www.googleapis.com') return { body: { id: 'primary', summary: '我的日曆', items: [] } };
  return { body: {} };
});
const box2 = { labels: [{ id: 'L1', name: '帳單' }], changes: [], drafts: [] };
function mail(method, p, json) {
  if (p === '/profile') return { body: { emailAddress: 'ming@example.com' } };
  if (p === '/labels') { if (method === 'POST') { const l = { id: 'L' + (box2.labels.length + 1), ...json }; box2.labels.push(l); return { body: l }; } return { body: { labels: box2.labels } }; }
  if (p === '/messages/batchModify') { box2.changes.push(json); return { status: 204 }; }
  if (p === '/drafts') { box2.drafts.push(json.message); return { body: { id: 'd1' } }; }
  if (p === '/messages') return { body: { messages: [{ id: 'm1', threadId: 't1' }] } };
  return { body: { id: 'm1', threadId: 't1', internalDate: '1777600000000', snippet: '請在期限前完成', payload: { mimeType: 'text/plain', headers: [{ name: 'Subject', value: '選課通知' }, { name: 'From', value: '"教務處, 王老師" <school@example.com>' }, { name: 'Message-ID', value: '<abc@mail.example.com>' }], body: { data: Buffer.from('請在期限前完成選課').toString('base64url') } } } };
}
const undo = reroute(s.url, ['dropboxapi.com', 'googleapis.com', 'microsoftonline.com']); after(() => { undo(); return s.close(); });
const past = () => new Date(Date.now() - 1000).toISOString();

test('Dropbox：權杖過期會自動換新的，新的更新權杖也存起來；中文檔名放得進標頭', async () => {
  const c = await addConnection('dropbox', { config: { clientId: 'app-key', expiresAt: past() }, secrets: { access: '舊的不會送出去', refresh: 'rt-1' }, allow: ['read', 'update'] }); assert.equal(exchanges, 1); assert.match(c.status.who, /小明|ming/);
  const f = filesOf(c.id); await f.put('備份/筆記 一.md', '內容'); assert.equal(await f.get('備份/筆記 一.md', { as: 'text' }), '內容'); assert.ok([...box.keys()].some((k) => /筆記 一\.md$/.test(k))); assert.equal(exchanges, 1);
  assert.equal(await secrets.use(connection(c.id).secrets.refresh, 'api.dropboxapi.com'), 'rt-2'); assert.equal((await f.get('沒有.md').catch((e) => e)).code, 'notfound');
});
test('同時很多步驟都在用、又剛好過期：只換一次', async () => {
  const { settings } = await import('../../chizu/core/settings.mjs'), c = settings.peek('connect.list')[0]; settings.set('connect.list', (l) => l.map((x) => ({ ...x, config: { ...x.config, expiresAt: past() } })));
  const n = exchanges, f = filesOf(c.id); await Promise.all(Array.from({ length: 6 }, () => f.get('備份/筆記 一.md', { as: 'text' }))); assert.equal(exchanges, n + 1);
});
test('更新權杖被撤銷：說要重新授權，不會一直重試', async () => {
  const { settings } = await import('../../chizu/core/settings.mjs'), c = settings.peek('connect.list')[0]; dead = true; settings.set('connect.list', (l) => l.map((x) => ({ ...x, config: { ...x.config, expiresAt: past() } })));
  const r = await testConnection(c.id); assert.equal(r.error.code, 'expired'); assert.match(r.error.steps.join(), /重新授權/); assert.equal(connection(c.id).status.ok, false); dead = false;
});
test('Google 日曆：讀行程分得出整天；新增時間帶時區，整天的結束日是隔天', async () => {
  const c = await addConnection('gcal', { config: { clientId: 'x', expiresAt: new Date(Date.now() + 3600000).toISOString() }, secrets: { access: 'ya29.x' }, allow: ['read', 'create'] }), r = await runAction(c.id, 'list_events', { range: 'custom', from: '2026-05-01', to: '2026-05-01' });
  assert.equal(r.count, 2); assert.equal(r.events.find((e) => e.id === 'e2').allDay, true); assert.match(r.text, /專題會議/);
  await runAction(c.id, 'create_event', { title: '看牙醫', start: '2026-05-03T15:00' }); const e = events.at(-1); assert.equal(e.summary, '看牙醫'); assert.match(e.start.dateTime, /^2026-05-03T15:00/); assert.equal(new Date(e.end.dateTime) - new Date(e.start.dateTime), 3600000); assert.ok(e.start.timeZone);
  await runAction(c.id, 'create_event', { title: '連假', start: '2026-05-03' }); assert.deepEqual([events.at(-1).start.date, events.at(-1).end.date], ['2026-05-03', '2026-05-04']);
  assert.equal((await runAction(c.id, 'create_event', { title: '反了', start: '2026-05-03T15:00', end: '2026-05-03T14:00' }).catch((x) => x)).code, 'bad');
});
test('信件：中文主旨、附件、收件人；標頭不能被塞進多的一行', async () => {
  const m = await mimeOf({ to: '小明 <a@example.com>, b@example.com', subject: '會議紀錄：五月第一週的重點整理與下週待辦事項 🎉', body: '你好\n第二行', files: [{ blob: new Blob(['x,y\n1,2'], { type: 'text/csv' }), name: '統計 表.csv' }] });
  const subject = [...m.matchAll(/=\?UTF-8\?B\?([^?]+)\?=/g)].map((x) => Buffer.from(x[1], 'base64').toString()).join(''); assert.match(subject, /會議紀錄：五月第一週的重點整理與下週待辦事項 🎉/); assert.match(m, /filename\*=UTF-8''%E7%B5%B1/); assert.match(m, /<b@example\.com>|b@example\.com/); assert.ok(m.split('\r\n').every((l) => l.length <= 200));
  assert.ok(!/\nBcc:/i.test(encodeHeader('哈囉\r\nBcc: evil@example.com'))); await assert.rejects(mimeOf({ to: '不是信箱', subject: 'x', body: '' }), (e) => e.code === 'bad');
});
test('Gmail：找信、接在同一串的回覆草稿、整理（沒有的標籤會建立）；沒開讀取就不能回覆', async () => {
  const at = { config: { clientId: 'x', expiresAt: new Date(Date.now() + 3600000).toISOString() }, secrets: { access: 'ya29.x' } }, c = await addConnection('gmail', { ...at, allow: ['read', 'create', 'update'] }), found = await runAction(c.id, 'search_mail', {}); assert.equal(found.mails[0].text, '請在期限前完成選課');
  await runAction(c.id, 'reply_draft', { id: found.mails[0].id, body: '收到，謝謝老師' }); const d = box2.drafts.at(-1), raw = Buffer.from(d.raw, 'base64url').toString(); assert.equal(d.threadId, 't1'); assert.match(raw, /To: school@example\.com/); assert.match(raw, /In-Reply-To: <abc@mail\.example\.com>/); assert.match(Buffer.from(/=\?UTF-8\?B\?([^?]+)/.exec(raw)[1], 'base64').toString(), /^Re: 選課通知/);
  await runAction(c.id, 'tidy_mail', { ids: found.mails, todo: 'archive' }); assert.deepEqual(box2.changes.at(-1), { ids: ['m1'], removeLabelIds: ['INBOX'] }); await runAction(c.id, 'tidy_mail', { ids: 'm1, m2', todo: 'label', label: '學校' }); assert.deepEqual(box2.changes.at(-1), { ids: ['m1', 'm2'], addLabelIds: ['L2'] }); assert.equal(box2.labels[1].name, '學校');
  const w = await addConnection('gmail', { ...at, name: '只寫', allow: ['create'] }), e = await runAction(w.id, 'reply_draft', { id: 'm1', body: 'x' }).catch((x) => x); assert.equal(e.code, 'denied'); assert.match(e.steps[0], /打開「讀取」/);
});
