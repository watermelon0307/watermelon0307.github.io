#!/usr/bin/env node
/* 一起看書：挑一篇自己寫的當書、聊天在書頁旁不跳走（os/read-side.js）。不連外。
   node tools/music-test/read-side.e2e.mjs [phone|night|pad] */
import { boot, role, dropNext, ok, report, sleep } from './lib.mjs';
const only = process.argv[2], now = Date.now(), D = 864e5, today = new Date(now - new Date().getTimezoneOffset() * 6e4).toISOString().slice(0, 10);
const NOTES = { v: 2, folders: [], tags: [], notes: [
  { id: 'n1', title: '海邊那天', smart: 'diary', at: now - D, made: now - D, blocks: [{ id: 'a', t: 'h2', v: '下午三點' }, { id: 'b', t: 'p', v: '風很大，我們沒有說話，只是走。' }, { id: 'c', t: 'p', v: '後來下雨了，傘是你撐的。' }] },
  { id: 'n2', title: '不能給人看的', lock: true, at: now, blocks: [{ id: 'a', t: 'p', v: '祕密甲' }] }, { id: 'n3', title: '刪掉的', del: now, at: now, blocks: [{ id: 'a', t: 'p', v: '祕密乙' }] } ] };
const text = (t, y) => ({ id: 't' + y, k: 'text', x: 1, y, t });
const DIARY = { v: 1, moods: {}, favs: [], books: [
  { id: 'b1', title: '夏天的本子', opened: now - 2 * D, pages: [{ id: 'p1', items: [text('冰室的新口味', 90), text('七月九日', 20)] }, { id: 'p2', items: [text('在車站等了很久', 20)] }], versions: [] },
  { id: 'b2', title: '密碼本名字', vault: { v: 1 }, np: 3, pages: [], versions: [] }, { id: 'b3', title: '舊鎖的名字', priv: true, pin: '1234', pages: [{ id: 'p9', items: [text('祕密丙', 20)] }], versions: [] } ] };
const LINES = ['傘是我撐的，肩膀濕了一半也沒關係。', '那條路我記得。'];
async function start(o) {
  let n = 0; const T = await boot({ llm: () => LINES[n++ % 2], ...o }), R = await role(T);
  await T.p.evaluate(([a, b]) => { localStorage.setItem('warmth.notes', JSON.stringify(a)); localStorage.setItem('warmth.diary', JSON.stringify(b)); }, [NOTES, DIARY]);
  await T.api('/api/life/journal/' + today, { method: 'PUT', body: { note: '今天把窗簾洗了。\n晚上吃了麵。' } });
  const f = await T.open('Read.html'); await f.waitForSelector('#rd-strip [data-r="who"]'); return { T, R, f };
}
const pickOpen = async (f, tab, k) => { await f.click('#rd-books'); await f.click('[data-self]'); await f.click('[data-rs="tab"][data-k="' + tab + '"]'); await f.click('[data-rs="open"][data-k="' + k + '"]'); await sleep(200); };
const chat = async (T, f) => { await f.click('[data-r="ask"]'); await f.fill('#rd-say', '你還記得嗎'); await f.click('[data-r="go"]'); await f.waitForSelector('.rs-side .rs-seg', { timeout: 15000 }); await f.waitForSelector('.rs-side .rs-b:not(.me):not(.rs-dots)', { timeout: 30000 }); };

async function phone() {
  console.log('\n挑自己寫的、書頁旁聊天（手機）'); const { T, R, f } = await start({});
  await f.click('#rd-books'); await sleep(200); await f.click('[data-self]'); await f.waitForSelector('.rs-it');
  ok(await f.evaluate(() => /窗簾/.test(document.querySelector('.rs-list').textContent)), '日誌：這個月寫的列得出來'); await T.shot('x5-pick-day');
  await f.click('[data-rs="tab"][data-k="note"]'); let t = await f.evaluate(() => document.querySelector('.rs-pick').textContent);
  ok(/海邊那天/.test(t) && !/不能給人看|祕密|刪掉的/.test(t) && /1 則沒有列出來/.test(t), '上鎖、刪掉的不列，說有幾則', t); await T.shot('x5-pick-note');
  await f.click('[data-rs="tab"][data-k="diary"]'); t = await f.evaluate(() => document.querySelector('.rs-pick').textContent);
  ok(/夏天的本子/.test(t) && !/密碼本名字|舊鎖的名字|祕密/.test(t) && /2 本/.test(t), '手帳：密碼日記本與上鎖的連名字都不列', t); await T.shot('x5-pick-diary');
  await f.click('[data-rs="open"][data-k="diary:b1:p1"]'); ok(await f.evaluate(() => document.querySelector('#rd-text').innerText.replace(/\s+/g, '|') === '七月九日|冰室的新口味'), '只拿那一頁，照版面由上往下');
  await pickOpen(f, 'note', 'note:n1'); ok(await f.evaluate(() => document.querySelectorAll('.rd-text p').length === 3 && /你自己寫的/.test(document.querySelector('#rd-byline').textContent)), '打開備忘錄那一篇');
  ok(await T.p.evaluate(() => !/風很大/.test(Object.keys(localStorage).filter((k) => /books|read/.test(k)).map((k) => localStorage[k]).join())), '書架只記哪一篇，沒有複製內容');
  const calls = T.log.llm.length; ok(!T.log.llm.some((x) => /風很大|窗簾/.test(x.all)), '還沒按「聊這段」，內容沒有送出去');
  await f.click('[data-r="who"]'); await f.click('[data-pick="' + R.id + '"]'); await sleep(200); await T.shot('x5-read');
  await chat(T, f); await sleep(900);
  ok(!T.frame('Main.dc.html') && await f.evaluate(() => { const r = document.querySelector('.rs-side').getBoundingClientRect(), b = document.querySelector('.rd-body').getBoundingClientRect(); return r.height > 250 && b.height > 200 && b.bottom <= r.top + 2; }), '聊天開在書頁下方，沒有跳走，書還看得到');
  const last = T.log.llm.slice(calls).map((x) => x.all).join('\n'); ok(/我自己寫的《海邊那天》/.test(last) && !/冰室|窗簾|祕密/.test(last), 'TA 只拿到你帶的那一段'); await T.shot('x5-side');
  await f.fill('.rs-side textarea', '下次還去嗎'); await dropNext(T); await f.press('.rs-side textarea', 'Enter'); await f.waitForFunction(() => { const t = document.querySelector('.rs-side textarea'); return !t.disabled && t.value === '下次還去嗎'; }, null, { timeout: 15000 }); await f.press('.rs-side textarea', 'Enter'); await f.waitForFunction(() => document.querySelectorAll('.rs-side .rs-b:not(.me):not(.rs-dots)').length >= 2, null, { timeout: 30000 });
  ok(await f.evaluate(() => [...document.querySelectorAll('.rs-side .rs-b.me')].some((b) => /下次還去嗎/.test(b.textContent))), '在旁邊直接回話，TA 也在旁邊回');
  const ms = (await T.api('/api/conversations/' + R.conv + '/messages?limit=50')).body; ok(ms.filter((m) => m.sender === 'user' && /下次還去嗎/.test(m.content)).length === 1, '是同一個聊天室的訊息；斷線再送一次也只有一則', ms.map((m) => m.content));
  await f.click('[data-rs="shut"]'); ok(await f.evaluate(() => !document.querySelector('#rd').classList.contains('talk') && getComputedStyle(document.querySelector('.rs-side')).display === 'none'), '收得起來');
  await T.p.evaluate(() => { const d = JSON.parse(localStorage['warmth.notes']); d.notes[0].lock = true; localStorage.setItem('warmth.notes', JSON.stringify(d)); });
  await f.click('#rd-books'); ok(await f.evaluate(() => !/海邊那天/.test(document.querySelector('#rd-cardbody').textContent)), '原本那篇鎖上後，書架跟著看不到'); await T.shot('x5-shelf');
  await f.click('[data-rs="drop"]'); await sleep(300); ok(await f.evaluate(() => !document.querySelector('[data-rs="drop"]')), '可以從書架拿掉');
  ok(!T.errs.length, '沒有程式錯誤', T.errs); await T.close();
}
async function look(o, name) { const { T, R, f } = await start(o); await pickOpen(f, 'note', 'note:n1'); await f.click('[data-r="who"]'); await f.click('[data-pick="' + R.id + '"]'); await sleep(200); await chat(T, f); await sleep(900); ok(await f.evaluate(() => { const r = document.querySelector('.rs-side').getBoundingClientRect(); return r.width > 250 && r.right <= innerWidth + 1 && document.documentElement.scrollWidth <= innerWidth + 1; }), name + '：排得下'); await T.shot(name); ok(!T.errs.length, '沒有程式錯誤', T.errs); await T.close(); }
const night = () => (console.log('\n夜間（窄手機）'), look({ width: 320, height: 640, dark: true }, 'x5-side-night')), pad = () => (console.log('\niPad'), look({ width: 1024, height: 768 }, 'x5-side-ipad'));
const all = { phone, night, pad };
for (const k in all) { if (only && only !== k) continue; try { await all[k](); } catch (e) { ok(false, k + ' 中途停住', String(e.stack || e).slice(0, 600)); } }
process.exit(report() ? 1 : 0);
