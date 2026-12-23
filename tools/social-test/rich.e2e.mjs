// 聊天裡的排版、譯文、語音字幕、長圖、禮物：兩個人各開一個瀏覽器走一遍。
// 翻譯和語音辨識用假的瀏覽器功能（無頭瀏覽器裡真的那兩個會當掉或不回應），畫面、儲存、伺服器都是真的。
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { account, befriend, open, sleep, done } from './kit.mjs';

const [A, B, C] = await Promise.all(['Haru', '藍瀨', 'Mika'].map((n) => account(n))), room = await befriend(A, B); await befriend(A, C); let n = 0;
const say = (who, body, meta = {}, kind = 'text', r = room) => who.rpc('send', { p_room: r, p_kind: kind, p_body: body, p_meta: meta, p_client_id: 'r' + ++n });
const until = async (fn, what, ms = 9000) => { for (const end = Date.now() + ms; Date.now() < end; await sleep(100)) { const v = await fn(); if (v) return v; } throw new Error('等不到：' + what); };
const list = async (who, r = room) => (await who.rpc('messages', { p_room: r, p_limit: 40 })).messages;
const fake = () => {
  window.Translator = { availability: async () => 'available', create: async ({ targetLanguage: l }) => ({ translate: async (t) => (l === 'ko' ? '늦을 것 같아요' : /later/.test(t) ? '晚點打給你' : '我會晚十分鐘到'), destroy() {} }) };
  window.LanguageDetector = { create: async () => ({ detect: async () => [{ detectedLanguage: 'en', confidence: 1 }] }) };
  window.SpeechRecognition = class extends EventTarget { static async available() { return 'available'; } start() { this.t = [['我在河堤', 200], ['風有點大', 1300]].map(([x, ms], i) => setTimeout(() => { (this.r ||= []).push(Object.assign([{ transcript: x }], { isFinal: true })); this.onresult?.({ resultIndex: i, results: this.r }); }, ms)); } stop() { this.t?.forEach(clearTimeout); setTimeout(() => this.onend?.(), 20); } };
};
const PLAIN = ['3*4*5 = 60', '(*´∀`*) 好耶', '_haru_ 和 __init__', '1. 好', '\\(^o^)/ **', '$5 和 $10', '> 100 元的不要']; for (const t of PLAIN) await say(B, t);
await say(B, '# 週六\n- [x] 買票\n- [ ] 訂位\n\n**十點**集合'); const q = await say(B, 'I will be ten minutes late'); await say(A, '好，藍瀨慢慢來', { reply: q.id });
const enter = async (a, r = room) => { await a.nav('Link.html#room=' + r); const f = await until(() => a.frame('Link.html'), '聊天頁'); await f.waitForSelector('.lk-bub', { timeout: 20000 }); await f.waitForFunction((r) => window.WarmthLinkExt?.S.chat?.id === r && window.WarmthLinkExt.S.chat.msgs.length, r); await sleep(400); return f; };
for (const p of [A, B]) { await open(p, { seed: { 'warmth.lang': 'zh-Hant' } }); await p.ctx.addInitScript(fake); await p.p.reload({ timeout: 60000 }); await p.p.waitForFunction(() => window.WarmthOS && window.YowenID?.session()?.id); await sleep(1200); }
const f = await enter(A), g = await enter(B);
const bub = (w, t) => w.locator('#lkroot .lk-msg', { hasText: t }).last(), tap = (w, sel, t) => w.evaluate(([sel, t]) => { const e = [...document.querySelectorAll(sel)].find((x) => !t || x.textContent.trim() === t); if (!e) throw new Error('沒有 ' + sel + ' ' + (t || '')); e.click(); }, [sel, t]);
const press = async (w, t) => { await w.waitForSelector('.lkc-menu', { state: 'detached' }); await w.evaluate((t) => { const e = [...document.querySelectorAll('#lkroot .lk-msg')].reverse().find((x) => (typeof t === 'number' ? +x.dataset.id === t : x.innerText.includes(t)) && x.querySelector('[data-menu]')).querySelector('[data-menu]'), r = e.getBoundingClientRect(); e.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, composed: true, cancelable: true, clientX: r.left + 20, clientY: r.top + 10 })); }, t); await w.waitForSelector('.lkc-menu'); };
const act = async (w, label) => { const it = w.getByRole('menuitem', { name: label, exact: true }); if (!await it.count()) await w.locator('.lkc-more').click(); await it.click(); };

// 排版：純文字一個字都不動；明確的排版才變
const texts = await f.evaluate(() => [...document.querySelectorAll('#lkroot .lk-msg .lk-bub')].map((x) => ({ t: x.innerText, md: !!x.querySelector('.md') })));
for (const t of PLAIN) { const x = texts.find((y) => y.t.includes(t)); assert.ok(x, '原樣：' + t); assert.equal(x.md, false, t); }
assert.equal(await bub(f, '訂位').locator('.md-task').count(), 2); assert.equal(await bub(f, '訂位').locator('.md b, .md strong').first().innerText(), '十點');

// 譯文：在原文下面、換語言、收起；原訊息不變
await press(f, q.id); await act(f, '翻譯'); const m = f.locator(`#lkroot .lk-msg[data-id="${q.id}"]`); await m.locator('.lkc-tr', { hasText: '我會晚十分鐘到' }).waitFor(); assert.match(await m.innerText(), /I will be ten minutes late[\s\S]*我會晚十分鐘到/);
await m.locator('.lkc-tr button').click(); await tap(f, '.so-menu button', '한국어'); await m.locator('.lkc-tr', { hasText: '늦을' }).waitFor(); await press(f, q.id); await act(f, '收起譯文'); await m.locator('.lkc-tr').waitFor({ state: 'detached' });
assert.equal((await list(B)).find((x) => x.id === q.id).body, 'I will be ten minutes late');
// 自動翻譯：打開之後新的外語自己翻，中文不翻
await f.evaluate(async (r) => { const { prefs } = await import(new URL('./social/net.mjs', location.href)); prefs.set('tr:' + r, { ...(prefs.peek('tr:' + r) || {}), on: true, to: 'zh-Hant' }, 0); }, room).catch((e) => { throw new Error('設定存不進去：' + e.message); });
await say(B, 'call you later'); await bub(f, 'call you later').locator('.lkc-tr', { hasText: '晚點打給你' }).waitFor(); await say(B, '到家了'); await bub(f, '到家了').waitFor(); await sleep(900); assert.equal(await bub(f, '到家了').locator('.lkc-tr').count(), 0);

// 語音字幕：先問、可以改、跟著送出；對方看得到
await f.evaluate(() => { window.WarmthLinkExt.call('record'); }); await tap(f, '.so-sf button', '產生字幕').catch(async () => { await sleep(600); await tap(f, '.so-sf button', '產生字幕'); });
await f.locator('.lkr-hear', { hasText: '風有點大' }).waitFor(); await sleep(300); await f.evaluate(() => document.querySelector('.so-sf button').click()); await sleep(500); await f.evaluate(() => [...document.querySelectorAll('.so-sf button')].at(-1).click());
const area = f.locator('.so-sheet textarea'); await area.waitFor(); assert.equal(await area.inputValue(), '我在河堤\n風有點大'); await area.fill('我在河堤\n風好大'); await tap(f, '.so-sf button', '傳送');
const rec = await until(async () => (await list(B)).find((x) => x.meta?.rec), '語音送到'); assert.match(rec.meta.caption, /^\[0:00\]我在河堤\n\[0:0\d\]風好大$/); await bub(g, '風好大').waitFor({ state: 'attached' });

// 長圖：預設遮住別人，引用與內文裡的名字也換掉
await press(f, '慢慢來'); await act(f, '多選'); await f.evaluate((id) => document.querySelector(`#lkroot .lk-msg[data-id="${id}"]`).click(), q.id); await tap(f, '.lkc-pickbar button', '長圖'); await f.waitForSelector('.sh-page'); await sleep(500);
const page = await f.evaluate(() => [...document.querySelectorAll('.sh-page')].map((x) => x.innerText).join('\n')); assert.match(page, /甲慢慢來/); assert.match(page, /I will be ten minutes late/); assert.doesNotMatch(page, /藍瀨|Haru/);
await tap(f, '.sh-tools > .so-btn'); await f.waitForSelector('.sh-out img', { timeout: 20000 }); const size = await f.evaluate(async () => { const i = document.querySelector('.sh-out img'); await i.decode(); return [i.naturalWidth, i.naturalHeight]; }); assert.equal(size[0], 840); assert.ok(size[1] > 600, String(size));
await f.evaluate(() => document.querySelector('.so-sh .so-ib').click()); await f.evaluate(() => window.WarmthLinkExt.over.close(true)); await enter(A);

// 禮物：從＋送、對方拆開、回謝；收到的禮物；次數由伺服器數
const h = A.frame('Link.html'); await h.click('[data-p="plus"]'); await h.click('[data-a="gift-new"]'); await h.locator('.so-sf .so-btn', { hasText: '今天還有 5 份' }).waitFor(); await tap(h, '.gf-pick button', '紙船'); await h.fill('.gf-note-in input', '早點睡'); await h.click('.so-sf .so-btn');
await g.locator('.gf-card', { hasText: '一份小禮物' }).click(); await g.waitForSelector('.gf-box'); assert.equal(await g.locator('.gf-card', { hasText: '紙船' }).count(), 0, '拆開之前不說是什麼'); await g.click('.so-sf .so-btn'); await g.locator('.gf-stage', { hasText: '早點睡' }).waitFor();
await g.fill('.gf-thank input', '有你真好'); await g.click('.gf-thank .so-btn'); await g.locator('.gf-back', { hasText: '有你真好' }).waitFor(); await h.locator('.gf-card', { hasText: '有你真好' }).waitFor();
await B.nav('Social.html#gifts'); const s = await until(() => B.frame('Social.html'), '收到的禮物'); await s.locator('.gf-it', { hasText: '紙船' }).waitFor(); await s.click('[role=switch]'); await until(async () => (await A.rpc('gifts', { p_user: B.me.id })).show, '好友可見');
for (let i = 0; i < 4; i++) await say(A, '', { card: { t: 'gift', id: randomUUID(), kind: 'star' } }, 'card'); await assert.rejects(say(A, '', { card: { t: 'gift', id: randomUUID(), kind: 'star' } }, 'card'), /LINK_LIMIT/);
await h.click('[data-p="plus"]'); await h.click('[data-a="gift-new"]'); await h.locator('.so-sf .so-btn:disabled', { hasText: '今天送完了' }).waitFor();

assert.deepEqual(A.errors, []); assert.deepEqual(B.errors, []); console.log('排版、譯文、字幕、長圖、禮物：通過'); await done();
