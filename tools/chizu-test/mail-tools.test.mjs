// 用說的看信、摘要、寫草稿、轉待辦；收件箱認得信。跑法：node --test tools/chizu-test/mail-tools.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { fullOf } from '../../chizu/connect/services/gmail.mjs';
import { store } from '../../chizu/core/store.mjs';
import { fromGmail, ingest, mineFirst, threads } from '../../chizu/modules/mail/data.mjs';
import * as T from '../../chizu/modules/mail/tools.mjs';
import { senders } from '../../chizu/modules/mail/subs.mjs';
import { fromPaste } from '../../chizu/modules/mail/import.mjs';
import { digest, template } from '../../chizu/modules/mail/reply.mjs';
import { letters } from './mail-fake.mjs';

// 在 Node 裡沒有檔案庫，只拿純文字的信來測
await ingest(letters().filter((m) => !/^[dhn]/.test(m.id)).map((m) => fromGmail(fullOf(m))), { account: 'c1' });
test('說「小安寄來的信」「有什麼信要處理」找得到對的那封', async () => {
  assert.deepEqual(T.matchRead('看小安寄來的信').args, { from: '小安' }); const r = await T.read({ from: '小安' }); assert.equal(r.data.count, 1); assert.match(r.message, /週五|星期五下午三點/); assert.ok(T.matchRead('有什麼信要處理').score >= 0.92); const all = await T.read({}); assert.equal(all.data.count, mineFirst(threads()).length); assert.equal((await T.read({ kind: 'bill' })).data.mails[0].due.length, 10);
  for (const no of ['相信我', '寫信給小安', '信用卡多少錢', '寄一封信給未來的自己']) assert.equal(T.matchRead(no), null, no); const one = await T.read({ id: r.ids[0] }); assert.equal(one.data.mails.length, 3); assert.equal(one.data.mails[1].mine, true); assert.doesNotMatch(one.data.mails[2].text, /寫道/, '引用的舊信不重複給');
});
test('摘要、寫草稿、轉待辦', async () => {
  assert.equal(T.matchSummary('教務處那封信的重點').args.query, '教務處'); const s = await T.summarize({ query: '選課' }); assert.match(s.message, /完成選課/); assert.equal(s.data.by, 'rules'); assert.equal(await digest(threads()[0]), null, '沒有模型就用規則');
  const d = T.draft({ query: '小安', say: '燈我可以帶兩盞。', want: '答應', tone: '親切' }), o = store.get(d.data.draft); assert.equal(o.state, 'draft'); assert.deepEqual(o.to.map((a) => a.email), ['an@cheese.example']); assert.match(o.body, /燈我可以帶兩盞/); assert.equal(o.threadId, null, '沒有接信箱就不帶串號'); assert.match(T.matchSend('把給小安的草稿寄出去').args.draft, /./);
  const a = await T.toTasks({ query: '選課' }); assert.equal(a.ids.length, 3); assert.match((await T.toTasks({ query: '選課' })).message, /已經都加過/); assert.equal(T.matchTasks('把教務處那封信轉成待辦').args.query, '教務處'); await assert.rejects(T.sendMail({ to: ['沒有這個人'], subject: 'x', body: 'y' }), /不知道「沒有這個人」/);
});
test('英文信用英文回；寄信前的確認有完整內容', () => {
  const emma = threads().find((t) => t.title.includes('AnimFest')), text = template(emma, { intent: 'thanks', tone: 'formal' }); assert.match(text, /^Dear Emma,/); const p = T.previewSend({ to: ['Emma <emma@animfest.example>'], subject: 'Re: hi', body: 'Hello\nthere' })[0].after; for (const k of ['Emma <emma@animfest.example>', 'Re: hi', 'Hello\nthere']) assert.ok(p.includes(k));
});
test('收件箱：.eml 和貼上來的信認得出來；貼上的信拆得開寄件人、主旨、日期', () => {
  assert.equal(T.inboxMail({ id: 'i', files: [{ id: 'blob_1', name: '通知.eml' }] }, '').score, 0.97); const text = '寄件者：教務處 <a@school.example>\n收件者：me@example.com\n主旨：補交照片\n日期：2026年5月8日 下午 2:00\n\n請於 5/12 前補交學生證照片。'; assert.ok(T.inboxMail({ id: 'i', files: [] }, text).score > 0.6); assert.equal(T.inboxMail({ id: 'i', files: [] }, '明天記得買牛奶'), null);
  const m = fromPaste(text); assert.equal(m.subject, '補交照片'); assert.equal(m.from.email, 'a@school.example'); assert.match(m.text, /^請於/); assert.equal(new Date(m.at).getMonth(), 4);
});
test('訂閱整理：同一個寄件人收成一筆，算得出多久寄一次', () => {
  const t = (n, at) => ({ id: 't' + n, bulk: true, cls: 'news', at, unread: true, unsub: n === 1 ? { url: 'https://x.example/u', mail: null } : null, msgs: [{ from: { name: '週刊', email: 'w@x.example' }, at, mine: false }] }), l = senders([t(1, '2026-12-20T00:00:00Z'), t(2, '2026-12-13T00:00:00Z'), t(3, '2026-12-06T00:00:00Z')], '2026-12-23'); assert.equal(l.length, 1); assert.equal(l[0].n, 3); assert.equal(l[0].unread, 3); assert.equal(l[0].unsub.url, 'https://x.example/u'); assert.ok(l[0].gap > 5 && l[0].gap < 8);
});
test.after(() => setTimeout(() => process.exit(process.exitCode || 0), 50).unref?.());
