// 觀影清單：散場之後說的話、兩個人同時剪票、「一起看」看完的收得進片單、從自己的坑單挑（私密的不會出現）、看了多少、抽一部。
import { account, befriend, done, sleep } from './kit.mjs';
import { F, audits, check, clean, go, guard, key, mark, more, panel, poll, put, rows, shut, start, tap, until, view } from './m13-lib.mjs';
const a = await account('小滿'), b = await account('蘇柚'), room = await befriend(a, b); guard('m13-films', a, b); await start([a, {}], [b, { width: 820, height: 1180, reduced: true }]);
const film = async (t, x = a) => (await rows(x, room, 'watch', 'film')).find((i) => i.title === t), reviews = async (x, id) => (await rows(x, room, 'watch', 'review')).filter((r) => r.parent === id);
const cut = async (f, n) => { const l = view(f).locator('.watch-strip.live .watch-nums'), q = await l.boundingBox(); await l.click({ position: { x: q.width * (n - .5) / 10, y: q.height / 2 } }); };

// ---- 斷線：打的字還在 ----
const first = await put(a, room, 'watch', 'film', { title: '花樣年華', data: { by: '王家衛', y: '2000', min: 98, day: key(-1), with: [a.me.id, b.me.id] } }), [A, B] = await Promise.all([a, b].map((x) => go(x, room, 'watch', first.id))), say = view(A).getByLabel('看完想說什麼'); await a.ctx.setOffline(true); await say.fill('下次換你選。'); await tap(view(A), '送出'); await until(A, '斷線說得清楚', () => /網路|連線|連不上/.test(document.querySelector('.so-toast.on')?.textContent || '')); check((await say.inputValue()) === '下次換你選。', '打的字還給我'); await a.ctx.setOffline(false); await sleep(700); await tap(view(A), '送出'); await until(B, '連上再送，對方就看到', () => document.querySelector('.so-view:last-of-type .watch-talk')?.textContent.includes('下次換你選。'));

// ---- 同時剪另一部 ----
const two = await put(b, room, 'watch', 'film', { title: '在車上', data: { by: '濱口竜介', y: '2021', min: 179, day: key(-6), with: [a.me.id, b.me.id] } }); await Promise.all([go(a, room, 'watch', two.id), go(b, room, 'watch', two.id)]); const A2 = F(a), B2 = F(b); await cut(A2, 8); await cut(B2, 8); await Promise.all([tap(view(A2), '剪票'), tap(view(B2), '剪票')]);
for (const f of [A2, B2]) await until(f, '同時剪，兩邊都打開', () => /一模一樣/.test(document.querySelector('.so-view:last-of-type .watch-sum')?.textContent || '')); check((await reviews(a, two.id)).length === 2, '一人一筆，沒有多');

// ---- 「一起看」看完的，收進片單 ----
const show = await put(b, room, 'cinema', 'show', { title: '海街日記', data: { src: { t: 'ext' } } }); for (const x of [a, b]) await x.rpc('play', { p_id: show.id, p_act: 'here', p_data: { s: 'm13' + x.nick.length } }); await b.rpc('play', { p_id: show.id, p_act: 'start', p_data: {} }); await b.rpc('play', { p_id: show.id, p_act: 'end', p_data: {} });
await go(a, room, 'watch'); await until(F(a), '片單問要不要收進來', () => document.querySelector('.so-view:last-of-type .watch-ask')?.textContent.includes('海街日記')); await audits(a, '這個月的片單'); await a.shot('m13-watch-main'); await tap(view(F(a)), '收進片單'); const sea = await poll('收進來，日期和一起看的人都有', () => film('海街日記')); check(sea.data.day === key() && sea.data.with.length === 2 && sea.data.show === show.id, '記得是哪一場', sea.data);

// ---- 從我的坑單帶進來，私密的不會出現 ----
await F(a).evaluate(async () => { const m = await import('/os/den/lib/store.mjs'); await m.boot(); m.add({ title: '東京物語', kind: 'film', state: 'done', rating: 10, creator: '小津安二郎', year: 1953 }); m.add({ title: '不想讓人知道我看了的那部', kind: 'film', state: 'done', private: true }); await m.flush(); });
await tap(view(F(a)), '加片子'); await panel(F(a)).getByRole('button', { name: /從我的坑單挑/ }).click(); await until(F(a), '清單裡有公開的', () => [...document.querySelectorAll('.so-sheet')].at(-1)?.textContent.includes('東京物語')); check(!(await panel(F(a)).textContent()).includes('不想讓人知道'), '標成只有自己看得到的不會出現'); await panel(F(a)).getByRole('checkbox', { name: /東京物語/ }).click(); await tap(panel(F(a)), /^帶進來/);
const tokyo = await poll('帶進來，記成我看過', async () => { const x = await film('東京物語'); return x && mark(x, 'seen', a) && x; }); check((await reviews(a, tokyo.id))[0]?.data.r === 10, '分數也帶進來'); check((await reviews(b, tokyo.id))[0]?.sealed, '對方剪票之前看不到我打幾分');

// ---- 看了多少、抽一部、全部片子 ----
await go(a, room, 'watch'); const A3 = F(a); await more(A3, '看了多少'); await until(A3, '這一年看了幾部', () => /看了 \d+ 部/.test(document.querySelector('.so-view:last-of-type .watch-stat')?.textContent || '')); await sleep(300); await audits(a, '看了多少'); await a.shot('m13-watch-stats');
for (const [t, min] of [['乒乓', 114], ['橫山家之味', 115]]) { const x = await put(b, room, 'watch', 'film', { title: t, data: { min } }); await b.rpc('mini_mark', { p_id: x.id, p_kind: 'want', p_value: true }); }
await go(a, room, 'watch'); await tap(view(F(a)), '抽一部'); await tap(panel(F(a)), '抽'); await until(F(a), '抽到還沒看的', () => /乒乓|橫山家之味/.test([...document.querySelectorAll('.so-sheet')].at(-1)?.querySelector('.watch-drawn')?.textContent || '')); await sleep(400); await audits(a, '抽一部'); await shut(F(a)); await view(F(a)).getByRole('button', { name: '找片子' }).click(); await until(F(a), '全部片子', () => document.querySelectorAll('.so-view:last-of-type .watch-row').length === 6); await audits(a, '全部片子');
clean(a, b); await done();
