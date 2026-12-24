// 同好匹配共用的東西：搭子、偏好的說法（代碼要跟 20270502 的白名單一致），以及設定的四步（第一次一步一步走，之後在設定頁單獨打開）。
import { h, icon, svg, row, list, section, switchRow, chips, segmented, input, waiting, css } from '../social/kit.mjs';
import { den } from './store.mjs';
import { kindOf } from './kinds.mjs';
await Promise.all([css(import.meta.url, './den.css'), css(import.meta.url, './match.css')]);

/** [代碼, 名稱, 圖示, 一句話的提示字] */
export const BUDDY = [['anime', '動漫', 'tv', '想一起補哪一部'], ['film', '觀影', 'clapperboard', '喜歡哪種電影'], ['rhythm', '音遊', 'music', '玩哪一款、多久了'], ['oc', 'OC', 'user', '你的 OC 是什麼樣的人'], ['ja', '日語學習', 'languages', '現在學到哪裡'], ['trpg', '跑團', 'map', '想跑什麼團'], ['make', '創作', 'feather', '畫圖、寫文還是別的'], ['game', '遊戲', 'gamepad', '最近在玩什麼']];
const NAME = new Map(BUDDY.map((b) => [b[0], b[1]]));
export const buddyName = (k) => (NAME.get(k) || '同好') + '搭子';
export const GAME = [['類型', [['rpg', 'RPG'], ['act', '動作'], ['gacha', '二遊'], ['rhythm', '音遊'], ['vn', '視覺小說'], ['sim', '模擬經營'], ['puzzle', '解謎'], ['fps', '射擊'], ['card', '卡牌'], ['indie', '獨立遊戲']]],
  ['平台', [['phone', '手機'], ['pc', 'PC'], ['switch', 'Switch'], ['ps', 'PlayStation'], ['xbox', 'Xbox']]],
  ['玩法', [['solo', '自己玩'], ['coop', '合作'], ['versus', '對戰'], ['story', '看劇情'], ['chill', '輕鬆玩'], ['hard', '認真打']]]];
export const TALK = [['reply', '回訊息', [['fast', '很快'], ['free', '有空就回'], ['slow', '慢慢回']]], ['way', '聊天方式', [['text', '打字'], ['voice', '語音'], ['any', '都可以']]], ['time', '常在的時間', [['day', '白天'], ['eve', '晚上'], ['late', '深夜']]],
  ['spoil', '劇透', [['no', '不要劇透'], ['warn', '先說一聲'], ['ok', '不介意']]], ['depth', '聊什麼', [['chat', '日常閒聊'], ['long', '深入討論'], ['any', '都可以']]], ['first', '誰先開口', [['me', '我先'], ['you', '等對方'], ['any', '都可以']]]];
const GAMES = new Map(GAME.flatMap((g) => g[1])), TALKS = new Map(TALK.flatMap(([k, , o]) => o.map(([v, t]) => [k + v, t])));
export const gameText = (a) => a.map((x) => GAMES.get(x)).filter(Boolean);
export const talkText = (o) => TALK.map(([k, t]) => o[k] && o[k] !== 'any' && [t, TALKS.get(k + o[k])]).filter((x) => x?.[1]);   // 「都可以」單獨寫出來看不懂在說哪一題，不列
/** 可以自己決定公開的欄位 */
export const SHOW = [['nick', '暱稱'], ['avatar', '頭像'], ['sign', '個性簽名'], ['topics', '常看題材'], ['game', '遊戲偏好'], ['talk', '交流習慣']];
/** 預設沒有、自己填了才公開的（跟一句話存在一起：lines.area、lines.link）：[代碼, 名稱, 提示字, 字數] */
export const OWN = [['area', '地區', '縣市就好', 12], ['link', '社交帳號', '如：IG 帳號', 40]];
export const opened = (f) => [...SHOW.filter((x) => f.show.includes(x[0])), ...OWN.filter((x) => String(f.lines?.[x[0]] || '').trim())].map((x) => x[1]);
export const NOTE = '興趣相似度不代表真實的人際關係契合程度';
export const blank = () => ({ kinds: [], lines: {}, lists: [], card: false, game: [], talk: {}, show: [] });

/** 沒有公開頭像的人：照代號畫的一小片星圖，每張都不一樣 */
export function sigil(seed, size = 56) {
  let n = 2166136261; for (const c of String(seed)) n = Math.imul(n ^ c.charCodeAt(0), 16777619) >>> 0;
  const rnd = () => ((n = (Math.imul(n, 1103515245) + 12345) >>> 0) >>> 8) / 16777216, pts = Array.from({ length: 6 }, (_, i) => { const a = i / 6 * 6.283 + rnd() * .8, r = 9 + rnd() * 13; return [32 + Math.cos(a) * r, 32 + Math.sin(a) * r]; });
  const skip = 1 + Math.floor(rnd() * 4), d = pts.map((p, i) => (i === 0 || i === skip ? 'M' : 'L') + p.map((x) => x.toFixed(1)).join(' ')).join('') + 'L' + pts[Math.floor(rnd() * 3)].map((x) => x.toFixed(1)).join(' ');
  return svg('svg.mt-sig', { viewBox: '0 0 64 64', width: size, height: size, 'data-so': '', 'aria-hidden': 'true' }, svg('circle', { cx: 32, cy: 32, r: 30.5, class: 'ring' }), svg('path', { d, class: 'ln' }),
    pts.map(([x, y], i) => (i === skip ? svg('path', { d: `M${x} ${y - 5}q.6 4.400 5 5q-4.400.6-5 5q-.6-4.400-5-5q4.400-.6 5-5z`, class: 'dot' }) : svg('circle', { cx: x, cy: y, r: i % 2 ? 1.6 : 2.2, class: 'dot' }))));
}

// 可以拿去比作品的坑單（周邊、店家、人物這些不算作品）
const NOT = new Set(['goods', 'oshi', 'cafe', 'place', 'event', 'trpg', 'cosplay', 'artist', 'seiyuu', 'vtuber', 'vault']);
export const shelves = () => den.lists().filter((l) => !NOT.has(l.kind));
const counts = (l) => den.items(l.id).filter((x) => x.state && !['wait', 'drop', 'out', 'heard', 'unsure'].includes(x.state) && !x.hide).length;
export const worksIn = (ids) => shelves().filter((l) => ids.includes(l.id)).reduce((n, l) => n + counts(l), 0);

/** 四步。每一步是 (草稿 f, 重畫) → 內容；ok(f) 回傳為什麼還不能往下，可以就是 '' */
export const STEPS = {
  kinds: { title: '想找的搭子', ok: (f) => (f.kinds.length ? '' : '至少選一種'), body: (f, redraw) => [
    h('div.mt-kinds', { key: 'k', role: 'group', 'aria-label': '搭子' }, BUDDY.map(([k, t, ic]) => h('button', { key: k, 'aria-pressed': f.kinds.includes(k), onclick: () => { f.kinds = f.kinds.includes(k) ? f.kinds.filter((x) => x !== k) : [...f.kinds, k]; redraw(); } }, icon(ic, 22), h('span', t), h('i', icon('check', 14))))),
    f.kinds.length > 0 && section('各說一句（對方看得到）', { key: 'l' }, h('div.mt-lines', BUDDY.filter((b) => f.kinds.includes(b[0])).map(([k, t, , hint]) => h('label', { key: k }, h('span', t), input({ value: f.lines[k] || '', max: 40, placeholder: hint, label: t + '搭子的一句話', oninput: (x) => { f.lines = { ...f.lines, [k]: x }; } })))))
  ] },
  from: { title: '拿什麼去比', ok: () => '', body: (f, redraw) => {
    const all = shelves(), n = worksIn(f.lists), flip = (id) => { f.own = true; f.lists = f.lists.includes(id) ? f.lists.filter((x) => x !== id) : [...f.lists, id]; redraw(); };
    return [section('坑單', { key: 's', note: n < 5 ? '少於 5 部作品，就不計算作品相似度。' : '對方僅看得到你們都有的作品。' }, all.length ? list(all.map((l) => row({ key: l.id, icon: kindOf(l.kind).id === 'game' ? 'gamepad' : 'library', title: l.title, value: counts(l) + ' ' + kindOf(l.kind).unit, checked: f.lists.includes(l.id), square: true, onclick: () => flip(l.id) }))) : list(row({ title: '還沒有坑單', value: '先不比作品', chevron: false }))),
      section('名片', { key: 'c' }, list(switchRow({ title: '公開名片的興趣', on: f.card, onchange: (x) => { f.card = x; redraw(); } })))];
  } },
  taste: { title: '交友偏好', ok: () => '', body: (f, redraw) => [
    section('遊戲偏好', { key: 'g', note: f.game.length && f.game.length < 3 ? '選滿 3 項才計算相似度。' : null }, GAME.map(([t, o]) => h('div.mt-chips', { key: t }, h('span', t), chips(o, f.game, (x) => { f.game = x; redraw(); }, { multi: true, max: 20, label: t })))),
    section('交流習慣', { key: 't', note: Object.keys(f.talk).length < 3 ? '選滿 3 項才計算相似度。' : null }, h('div.mt-talk', TALK.map(([k, t, o]) => h('div', { key: k }, h('span', t), segmented(o, f.talk[k], (v) => { f.talk = { ...f.talk, [k]: v }; redraw(); }, { label: t, name: 'mt-' + k })))))
  ] },
  show: { title: '給對方看的', ok: () => '', body: (f, redraw) => [
    section('自己決定公開', { key: 's' }, list(SHOW.map(([k, t]) => switchRow({ key: k, title: t, on: f.show.includes(k), onchange: (on) => { f.show = on ? [...f.show, k] : f.show.filter((x) => x !== k); redraw(); } })))),
    section('填了才公開', { key: 'o' }, h('div.mt-lines', OWN.map(([k, t, hint, max]) => h('label', { key: k }, h('span', t), input({ value: f.lines[k] || '', max, placeholder: hint, label: t, oninput: (x) => { f.lines = { ...f.lines, [k]: x }; } }))))),
    section('對方一定看得到', { key: 'a' }, h('p.mt-plain', '搭子類型、你寫的一句話、你們都有的作品、相似度。')),
    section('對方不會看到', { key: 'n' }, h('p.mt-plain', '精確位置、手機、Email、虹信號、UID，以及你獨有的作品。'))
  ] }
};
export const ready = (redraw) => den.ready().then(redraw, redraw);
export { waiting };
