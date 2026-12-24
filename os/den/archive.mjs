// 個人興趣檔案：一座檔案櫃，十五種興趣一格一個抽屜。用過的拉開一點，看得到最近放進去的幾張索引卡；還沒用的收在最下面。
//   openArchive(stage)            我的（小窩頁的「圖鑑」分頁）
//   openArchive(stage, { user })  他讓我看的那幾格
// 抽屜裡就是坑單、推角、OC、周邊本身，這裡不另外存東西。
import { h, svg, iconBtn, row, list, empty, waiting, broken, nameOf, css } from '../social/kit.mjs';
import { go } from '../social/go.mjs';
import { den } from './store.mjs';
import { kindOf } from './kinds.mjs';
import { thing, toneOf, TONES } from './covers.mjs';
import { ownRoom } from './library.mjs';
await css(import.meta.url, './archive.css');

/** [代號, 名稱, 單位, 坑單的種類…] */
export const FILES = [['anime', '動漫坑單', '部', 'anime'], ['game', '遊戲坑單', '款', 'game'], ['music', '音樂收藏', '張', 'music'], ['read', '閱讀書架', '本', 'manga', 'novel'], ['oshi', '推角圖鑑', '位', 'oshi'], ['oc', 'OC圖鑑', '位', 'oc'], ['movie', '電影片單', '部', 'movie'], ['seiyuu', '聲優收藏', '位', 'seiyuu'],
  ['vocaloid', 'VOCALOID', '首', 'vocaloid'], ['trpg', '跑團紀錄', '團', 'trpg'], ['cosplay', 'COS紀錄', '套', 'cosplay'], ['goods', '周邊收藏', '件', 'goods'], ['event', '展會紀錄', '場', 'event'], ['vtuber', 'Vtuber關注', '位', 'vtuber'], ['doujin', '同人收藏', '本', 'doujin']];
/** OC 的小插圖：一頁設定稿 */
const sheet = (size) => svg('svg.dn-thing', { viewBox: '0 0 120 120', width: size, height: size, 'data-so': '', 'aria-hidden': 'true' }, [['rect', { x: 30, y: 16, width: 66, height: 96, rx: 3, fill: '#C9C2DE', transform: 'rotate(5 63 64)' }], ['rect', { x: 24, y: 18, width: 66, height: 94, rx: 3, fill: '#FAF7F0' }], ['path', { d: 'M57 34a11 11 0 0 1 11 11c0 7-5 12-11 12s-11-5-11-12a11 11 0 0 1 11-11z', fill: '#A299C9' }], ['path', { d: 'M46 47q-6 14-3 24 5-3 6-11zM68 47q6 14 3 24-5-3-6-11z', fill: '#7F76AB' }], ['path', { d: 'M50 60h14l9 38H41z', fill: '#A299C9' }], ['path', { d: 'M57 60l-5 9 5 4 5-4z', fill: '#FAF7F0' }], ['path', { d: 'M30 28h9M30 34h6M77 72h8M77 78h8M77 84h5M30 104h54', stroke: '#CFC8BA', 'stroke-width': 1.6, 'stroke-linecap': 'round', fill: 'none' }], ['circle', { cx: 81, cy: 30, r: 3.2, fill: '#CB98A6' }], ['circle', { cx: 81, cy: 40, r: 3.2, fill: '#8AA6C6' }], ['circle', { cx: 81, cy: 50, r: 3.2, fill: '#CDB079' }]].map(([t, a], i) => svg(t, { key: i, ...a })));
const pic = (f, size) => (f.id === 'oc' ? sheet(size) : thing(f.kinds[0], { size, tone: f.lists[0] ? toneOf(f.lists[0]) : undefined }));

/** 一格抽屜：前面是名牌與把手，後面露出兩三張索引卡 */
function drawer(f, tap) {
  const tone = f.lists[0] && f.id !== 'oc' ? TONES[toneOf(f.lists[0])]?.[0] : '#A299C9';
  return h('button.ar-dr', { key: f.id, onclick: () => tap(f), style: { '--c': tone }, 'aria-label': f.name + '，' + f.n + ' ' + f.unit }, h('span.back', f.peek.slice(0, 3).reverse().map((t, i, a) => h('span.cd', { key: i, style: { '--i': a.length - 1 - i } }, h('b', { 'data-no-hans': '' }, t)))),
    h('span.front', h('span.pic', pic(f, 62)), h('span.lb', h('b', f.name), h('small', h('i', String(f.n)), ' ' + f.unit)), h('i.pull')));
}
const shut = (f, tap) => h('button.ar-no', { key: f.id, onclick: () => tap(f) }, pic(f, 46), h('span', f.name));

const sort = (lists, peek) => FILES.map(([id, name, unit, ...kinds]) => { const l = lists.filter((x) => kinds.includes(x.raw || x.kind)); return { id, name, unit, kinds, lists: l, n: l.reduce((n, x) => n + (x.n || 0), 0), peek: l.flatMap(peek) }; });

export function openArchive(stage, { user } = {}) {
  if (user) return theirs(stage, typeof user === 'string' ? { id: user } : user);
  return stage.push((v) => {
    let ready = false, err = null; v.title('興趣檔案', { big: true });
    v.right(iconBtn('search', '搜尋作品', () => import('./library.mjs').then((m) => m.openSearch(stage))));
    const load = () => den.ready().then(() => { ready = true; err = null; if (v.alive) v.redraw(); }, (e) => { err = e; if (v.alive) v.redraw(); });
    const tap = async (f) => {
      try {
        if (['oshi', 'oc', 'goods'].includes(f.id)) return go(stage, f.id);
        let l = f.lists.filter((x) => x.n); if (!l.length) l = f.lists; let k = f.kinds[0];
        if (l.length > 1) { const id = await stage.choose({ title: f.name, items: l.map((x) => ({ id: x.id, title: x.title, sub: x.n + ' ' + kindOf(x.kind).unit })) }); if (!id) return; return go(stage, 'list', { id }); }
        if (!l.length && f.kinds.length > 1) { k = await stage.choose({ title: f.name, items: f.kinds.map((x) => ({ id: x, title: kindOf(x).name })) }); if (!k) return; }
        const x = l[0] || (k === 'anime' ? await den.needMain() : await den.one(k, { title: kindOf(k).name, fields: kindOf(k).fields })); return go(stage, 'list', { id: x.id });
      } catch (e) { stage.fail(e); }
    };
    v.draw(() => {
      if (!ready || den.fresh) return err ? broken(err, load) : waiting();
      const all = sort([...den.lists(), ...den.lists({ kind: 'oc' })], (l) => den.items(l.id, { sort: 'at' }).filter((i) => i.state !== 'wait').slice(0, 3).map((i) => i.title)), on = all.filter((f) => f.n), off = all.filter((f) => !f.n);
      return [on.length > 0 && h('div.ar-cab', { key: 'on' }, on.map((f) => drawer(f, tap))), off.length > 0 && h('section.ar-off', { key: 'off', class: !on.length && 'all' }, h('h2', on.length ? '還沒打開的' : '從一格開始'), h('div', off.map((f) => shut(f, tap)))),
        h('div.ar-more', { key: 'v' }, list(row({ icon: 'gem', title: '虛擬收藏', value: (() => { const n = den.lists({ kind: 'vault' }).reduce((a, l) => a + l.n, 0); return n ? n + ' 件' : '還沒有'; })(), onclick: () => go(stage, 'vault') })))];
    });
    v.on(den.on(() => v.redraw())); load();
  });
}
function theirs(stage, user) {
  return stage.push((v) => {
    let all = null, err = null; const nm = user.id && (user.remark || user.nickname || user.nick) ? nameOf(user) : ''; v.title(nm ? h('span', { 'data-no-hans': '' }, nm + ' 的興趣檔案') : '興趣檔案', { big: true });
    const load = () => den.of(user.id).then((l) => { all = sort(l, (x) => (x.peek || []).map((p) => p.title)).filter((f) => f.n); }, (e) => { err = e; }).then(() => v.alive && v.redraw());
    const tap = async (f) => { let l = f.lists[0]; if (f.lists.length > 1) { const id = await stage.choose({ title: f.name, items: f.lists.map((x) => ({ id: x.id, title: x.title, sub: x.n + ' ' + f.unit })) }); if (!id) return; l = f.lists.find((x) => x.id === id); } const room = ownRoom(l); if (!room) return go(stage, 'list', { id: l.id }); try { const [m, d] = await Promise.all([room(), den.open({ id: l.id })]); if (d) m.openShared(stage, d); else stage.toast('這一份已經收回了'); } catch (e) { stage.fail(e); } };
    v.draw(() => (!all ? (err ? broken(err, () => { err = null; v.redraw(); load(); }) : waiting()) : all.length ? h('div.ar-cab', all.map((f) => drawer(f, tap))) : empty({ icon: 'archive', title: '沒有給你看的檔案' }))); load();
  });
}
