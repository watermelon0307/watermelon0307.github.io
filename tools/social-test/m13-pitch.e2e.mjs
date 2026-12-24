// 共同坑單：推坑的傳單。撕一條就是收下，看完了跟推的人說；先不要可以改回答。
import { account, befriend, done, sleep } from './kit.mjs';
import { F, audits, check, clean, go, guard, mark, panel, poll, put, rows, start, tap, until, view } from './m13-lib.mjs';
const a = await account('小滿'), b = await account('蘇柚'), room = await befriend(a, b); guard('m13-pitch', a, b); await start([a, {}], [b, { width: 820, height: 1180 }]);
const lib = (x, kind) => rows(x, room, 'library', kind);

// ---- 乙寫一張傳單 ----
const w = await put(b, room, 'library', 'work', { title: '來自深淵', data: { kind: 'anime', total: 13, by: '土筆章人', y: '2017' } }); await b.rpc('mini_mark', { p_id: w.id, p_kind: 'mine', p_value: { s: 'done', p: 13, r: 9.5 } });
const [A, B] = await Promise.all([go(a, room, 'library'), go(b, room, 'library', w.id)]); await tap(view(B), '推坑'); await panel(B).getByLabel('為什麼要看').fill('畫面很可愛，然後你就回不去了。第一季配樂先聽，再決定要不要往下。');
await panel(B).getByRole('button', { name: '很虐' }).click(); await panel(B).getByLabel('自己寫一個').fill('第十集請吃飽再看'); await tap(panel(B), '加上'); await panel(B).getByLabel('很像哪一部').fill('風之谷'); await sleep(250); await audits(b, '寬畫面，寫傳單'); await tap(panel(B), '貼出去');
await until(A, '甲這邊自己跳出有人推坑', () => document.querySelector('.library-flyer')?.textContent.includes('你就回不去了')); check((await A.locator('.library-flyer dl').first().textContent()).includes('第十集請吃飽再看'), '先說的那幾件事都在'); await sleep(300); await audits(a, '有人推坑'); await a.shot('m13-flyer');

// ---- 撕一條、看完、跟他說 ----
await A.locator('.library-flyer .strips').first().click(); await poll('撕一條就是收下', async () => mark((await lib(b, 'pitch'))[0], 'take', a)?.a === 'in'); await poll('放進我的想看', async () => { const x = (await lib(a, 'work'))[0]; return mark(x, 'want', a) !== undefined || mark(x, 'mine', a)?.s === 'want'; });
await until(B, '推的人那邊自己看到收下了', () => document.querySelector('.so-view:last-of-type')?.textContent.includes('小滿收下了'));
await A.locator('.library-row').first().click(); await sleep(450); await view(A).getByRole('tab', { name: '看完' }).click(); await until(A, '看完就問要不要跟他說', () => document.querySelector('.so-sheet')?.textContent.includes('你推的《來自深淵》我看完了')); await sleep(300);
await panel(A).getByLabel('想說的').fill('我現在需要一杯熱的。'); await audits(a, '跟推的人說'); await tap(panel(A), '說'); await until(B, '傳單上多了他說的話', () => document.querySelector('.so-view:last-of-type')?.textContent.includes('我現在需要一杯熱的。'));
const cards = async () => JSON.stringify((await b.rpc('messages', { p_room: room })).messages.filter((m) => m.kind === 'activity').map((m) => m.body)); await poll('聊天裡也有一張', async () => (await cards()).includes('你推的《來自深淵》我看完了')); check((await cards()).includes('推你《來自深淵》'), '貼傳單的時候聊天裡也有一張');

// ---- 先不要，再改回答 ----
await b.rpc('mini_put', { p_room: room, p_app: 'library', p_kind: 'pitch', p_id: crypto.randomUUID(), p_ver: null, p_item: { title: '蟲師', body: '一集一個故事，睡前看剛好。', data: { kind: 'anime', total: 26 } } });
await go(a, room, 'library'); const A2 = F(a), second = async () => mark((await lib(a, 'pitch')).find((x) => x.title === '蟲師'), 'take', a)?.a; await until(A2, '第二張傳單也來了', () => document.querySelector('.so-view:last-of-type .library-flyer')?.textContent.includes('蟲師')); await tap(view(A2), '先不要'); await poll('回他先不要', async () => (await second()) === 'no');
await A2.locator('.so-toast').getByRole('button', { name: '復原' }).click(); await poll('可以復原', async () => (await second()) === undefined); await tap(view(A2), '看過了'); await poll('看過了就記成看完', async () => (await second()) === 'seen' && mark((await lib(a, 'work')).find((x) => x.title === '蟲師') || { marks: [] }, 'mine', a)?.s === 'done'); clean(a, b); await done();
