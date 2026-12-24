// 共同坑單：從我自己的坑單帶進來、之後兩邊對進度（私密的不會跑出去）；被移出群組的人改不動。
import { account, befriend, done, sleep } from './kit.mjs';
import { F, audits, check, clean, go, guard, mark, more, panel, poll, put, rows, start, tap, until, view } from './m13-lib.mjs';
const a = await account('小滿'), b = await account('蘇柚'), c = await account('藍瀨'), room = await befriend(a, b); await befriend(a, c); guard('m13-sync', a, b); await start([a, {}], [b, { width: 820, height: 1180 }]);
const lib = (x, kind) => rows(x, room, 'library', kind), mine = (fn, arg) => F(a).evaluate(async ([src, arg]) => { const m = await import('/os/den/lib/store.mjs'); await m.boot(); return new Function('m', 'arg', 'return (' + src + ')(m, arg)')(m, arg); }, [String(fn), arg]);

// ---- 我的坑單：帶進來、對進度，私密的不會送出去 ----
await put(b, room, 'library', 'work', { title: '來自深淵', data: { kind: 'anime', total: 13 } }); const A = await go(a, room, 'library'); await mine((m) => { m.add({ title: '進擊的巨人', kind: 'anime', state: 'doing', progress: 40, total: 87 }); m.add({ title: '只有我知道的那部', kind: 'novel', state: 'doing', progress: 3, private: true }); return m.flush(); });
await more(A, '從我的坑單帶進來'); await until(A, '清單裡有公開的', () => document.querySelector('.so-sheet')?.textContent.includes('進擊的巨人')); check(!(await panel(A).textContent()).includes('只有我知道的那部'), '標成只有自己看得到的，連挑都挑不到'); await sleep(300); await audits(a, '從我的坑單挑');
await panel(A).getByRole('checkbox', { name: /進擊的巨人/ }).click(); await tap(panel(A), /^帶進來/); const titan = await poll('帶進來的時候進度一起帶', async () => { const x = (await lib(b, 'work')).find((q) => q.title === '進擊的巨人'); return x && mark(x, 'mine', a)?.p === 40 && x; });
await more(A, '和我的坑單同步'); await panel(A).getByRole('switch').click(); await sleep(300); await audits(a, '同步的開關'); await panel(A).getByRole('button', { name: '關閉' }).click(); await sleep(900);
await a.rpc('mini_mark', { p_id: titan.id, p_kind: 'mine', p_value: { s: 'doing', p: 52 } }); await poll('這裡改了，我的坑單跟著改', () => mine((m) => m.all().find((x) => x.title === '進擊的巨人')?.progress === 52));
await mine((m) => { m.change(m.all().find((x) => x.title === '進擊的巨人').id, { progress: 60 }, 0); return m.flush(); }); await poll('我的坑單改了，這裡也跟著改', async () => mark((await lib(b, 'work')).find((q) => q.id === titan.id), 'mine', a)?.p === 60);
await put(b, room, 'library', 'work', { title: '只有我知道的那部', data: { kind: 'novel' } }); await sleep(3000); check(!(await lib(b, 'work')).find((x) => x.title === '只有我知道的那部').marks.length, '乙自己加了同一部，我私密的進度也沒有送出去');
clean(a, b);

// ---- 群組：被移出去的人改不動，東西留給還在的人 ----
const g = await a.rpc('group_create', { p_name: '週五追番', p_ids: [b.me.id, c.me.id] }), group = typeof g === 'string' ? g : g.id || g.room; const x3 = await put(c, group, 'library', 'work', { title: '乒乓', data: { kind: 'anime', total: 11 } });
await c.rpc('mini_mark', { p_id: x3.id, p_kind: 'mine', p_value: { s: 'doing', p: 4 } }); const B3 = await go(b, group, 'library', x3.id); await until(B3, '群組裡看得到誰在第幾集', () => document.querySelector('.so-view:last-of-type .library-dig')?.textContent.includes('藍瀨')); await audits(b, '寬畫面，群組的一部', ['mist']);
await view(B3).getByRole('tab', { name: '在看' }).click(); await sleep(500); await a.rpc('remove', { p_room: group, p_user: b.me.id }); await tap(view(B3), '看完第 1 集').catch(() => {}); await until(B3, '說清楚為什麼不能改', () => /不在|移出|離開|沒有權限|看不到|不能/.test(document.querySelector('.so-toast.on')?.textContent || document.querySelector('.so-empty')?.textContent || ''));
check(mark((await rows(a, group, 'library', 'work'))[0], 'mine', b)?.p === undefined, '沒有寫進去'); check((await rows(a, group, 'library', 'work')).length === 1, '作品還在群組裡'); await done();
