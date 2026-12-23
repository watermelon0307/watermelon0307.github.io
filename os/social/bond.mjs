// 關係卡（一張明信片）與認識時間軸的內容。好友頁、聊天裡的卡片、存成的圖片都用這一支。
//   資料來自 rpc('bond', { p_friend })；這裡只負責把數字和日期變成人話，不連網、不存東西。
// 一定要成立的事：
// · 卡片會傳給對方、會存成圖片：上面只有雙方的暱稱與共同暱稱，永遠不放「我給對方取的備註」。
// · 天數用使用者自己的時區算，成為好友那一天是第 1 天。
import { h, svg, icon, avatar, name, time } from './kit.mjs';
import { css } from './dom.mjs';
await css(import.meta.url, './friend.css');

const DAY = 864e5;
export const dayN = (since, at = Date.now()) => Math.max(1, time.dayGap(at, since) + 1);

/** 怎麼認識的，一句話；ref 是群名或推薦人的名字（別人取的，原樣放） */
export function howMet(s) {
  if (!s?.by) return null;
  const q = (t) => ['「', name(t), '」'];
  if ((s.by === 'member' || s.by === 'group') && s.ref) return ['在', q(s.ref), '認識'];
  if (s.by === 'card' && s.ref) return ['由', q(s.ref), '介紹認識'];
  return { match: '從同好匹配認識', handle: '用虹信號找到彼此', uid: '用 UID 找到彼此', name: '搜尋暱稱認識', phone: '從手機聯絡人認識', code: '交換好友碼認識', qr: '掃二維碼認識', invite: '從邀請連結認識', member: '在同一個群認識', group: '在同一個群認識', card: '從名片認識', moment: '從公開動態認識', meet: '面對面加的好友', talk: '從陌生訊息聊起' }[s.by] || null;
}
/** 一起做過的事：[種類, 前面的字, 數量單位]。順序就是重要的順序 */
const DID = [
  ['travel', '一起旅行', '趟'], ['wish', '完成', '個願望'], ['memory', '收藏', '段共同記憶'], ['pet', '養了', '隻寵物'], ['play', '一起玩過', '次'], ['diary', '寫了', '篇共同日記'],
  ['watch', '一起看過', '部'], ['read', '讀完', '本書'], ['meet', '一起赴約', '次'], ['write', '一起寫了', '篇故事'], ['draw', '畫了', '張畫'], ['photo', '留下', '張照片'],
  ['todo', '完成', '件待辦'], ['study', '一起學習', '次'], ['music', '一起聽歌', '次'], ['tacit', '默契問答', '回'], ['call', '通話', '次']
];
const count = (b, k, verb, unit) => [verb, ' ', h('span.fb-nb', b.did[k] + ' ' + unit)];   // 數字和單位不拆成兩行
/** 卡片上的那段話。最多四件事，像寫信，不像報表 */
export function story(b) {
  const did = DID.filter(([k]) => b.did?.[k] > 0).slice(0, 4).map((x, i) => [i ? '，' : '', count(b, ...x)]), met = howMet(b.source), out = [];
  if (met) out.push(met, '。');
  if (did.length) out.push(did, '。');
  if (b.likes?.length) out.push('共同興趣：', b.likes.slice(0, 3).map((x, i) => [i ? '、' : '', name(x)]), '。');
  if (!did.length && !b.likes?.length) out.push('往後的事，都會寫在這裡。');
  return out;
}

// ---------- 郵票與郵戳 ----------
/** 郵票的齒孔：四邊等距的半圓缺口 */
function perforated(w, hh, r, gap) {
  const nx = Math.round(w / gap), ny = Math.round(hh / gap), sx = w / nx, sy = hh / ny; let d = `M0 0`;
  const side = (n, dx, dy, s) => { for (let i = 0; i < n; i++) { const a = s / 2 - r; d += `l${dx * a} ${dy * a}a${r} ${r} 0 0 0 ${dx * r * 2} ${dy * r * 2}l${dx * a} ${dy * a}`; } };
  side(nx, 1, 0, sx); side(ny, 0, 1, sy); side(nx, -1, 0, sx); side(ny, 0, -1, sy);
  return d + 'z';
}
const EDGE = perforated(52, 62, 1.9, 6.2);
const stamp = (p, i) => h('span.fb-stamp', { key: 's' + i, class: i && 'b' }, svg('svg', { viewBox: '0 0 52 62', 'aria-hidden': 'true', 'data-so': '' }, svg('path', { d: EDGE })), h('i', avatar(p, 44, { plain: true })));
const WAVE = [0, 1, 2, 3].map((i) => { let d = `M58 ${19 + i * 7}`; for (let k = 0; k < 4; k++) d += 'q5 -4 10 0t10 0'; return d; }).join('');
const postmark = (since) => {
  const d = new Date(since), two = (n) => String(n).padStart(2, '0');
  return svg('svg.fb-mark', { viewBox: '0 0 140 60', 'aria-hidden': 'true', 'data-so': '' }, svg('circle', { cx: 30, cy: 30, r: 28 }), svg('circle', { cx: 30, cy: 30, r: 24.5 }), svg('path', { d: WAVE }),
    svg('text', { x: 30, y: 20 }, '餘溫'), svg('text.d', { x: 30, y: 34.5 }, d.getFullYear() + '.' + two(d.getMonth() + 1) + '.' + two(d.getDate())), svg('text', { x: 30, y: 47 }, '相識'));
};

/** 明信片。b：{ since, at?, nick, who: [我, 對方], source, did, likes }；who 是 { id, nickname, avatar }，不要給備註 */
export function bondCard(b, { small = false, onclick } = {}) {
  const n = dayN(b.since, b.at), [a, c] = b.who;
  return h((onclick ? 'button' : 'div') + '.fb-post', { key: 'post', class: small && 'sm', onclick, 'aria-label': `關係卡：${a.nickname} 與 ${c.nickname}，認識第 ${n} 天` },
    h('span.fb-l', b.nick && h('span.fb-nick', name(b.nick)), h('span.fb-n', h('i', '認識第'), h('b', String(n)), h('i', '天')), !small && h('span.fb-tx', story(b))),
    h('span.fb-r', h('span.fb-stamps', stamp(a, 0), stamp(c, 1), postmark(b.since)), h('span.fb-to', name(c.nickname)), h('span.fb-to', name(a.nickname))));
}

// ---------- 時間軸 ----------
const FIRST = { play: ['gamepad', '第一次一起玩'], draw: ['brush', '第一次一起畫'], music: ['headphones', '第一次一起聽'], watch: ['film', '第一次一起看'], diary: ['notebook', '第一篇共同日記'], study: ['book-open', '第一次一起學習'], tacit: ['puzzle', '第一次默契問答'], read: ['book', '第一本一起讀完'], write: ['feather', '第一篇共同創作'], photo: ['camera', '第一張共同照片'], pet: ['paw-print', '一起養了寵物'], meet: ['calendar-check', '第一次一起赴約'] };
const KEPT = { wish: ['star', '完成願望'], memory: ['heart-handshake', '共同記憶'], travel: ['luggage', '一起旅行'], capsule: ['mail-open', '打開時間膠囊'], step: ['footprints', '一起留下的'] };
const age = (since, y) => { const d = new Date(since); d.setFullYear(d.getFullYear() + y); return d.getTime(); };
/** 認識到現在的里程碑：百日，之後每一年 */
function milestones(since, until) {
  const out = [], d = new Date(since), hundred = new Date(d.getFullYear(), d.getMonth(), d.getDate() + 99).getTime();
  if (hundred <= until) out.push({ key: 'm100', at: hundred, icon: 'sprout', title: '認識一百天' });
  for (let y = 1; age(since, y) <= until && y < 80; y++) out.push({ key: 'y' + y, at: age(since, y), icon: 'cake', title: '認識滿 ' + y + ' 年' });
  return out;
}
/** 全部排好，新的在上面。每一筆：{ key, at, icon, title, sub, day?（自己記的那一筆）, go?: [小程式, 編號] } */
export function lineOf(b) {
  const now = Date.now(), all = [{ key: 'met', at: Date.parse(b.since), icon: 'handshake', title: '成為好友', sub: howMet(b.source), end: true }, ...milestones(b.since, now)];
  if (b.nick?.nick && b.nick.at) all.push({ key: 'nick', at: Date.parse(b.nick.at), icon: 'signature', title: '有了共同暱稱', sub: name(b.nick.nick) });
  for (const x of b.line || []) {
    const [glyph, title] = (x.k === 'first' ? FIRST[x.w] : KEPT[x.k]) || []; if (!title) continue;
    all.push({ key: x.k + (x.item || x.w), at: Date.parse(x.at), icon: glyph, title: x.k === 'first' ? title : x.t ? name(x.t) : title, sub: x.k === 'first' ? x.t && name(x.t) : x.t ? title : null, go: x.app && x.item ? [x.app, x.item] : null });
  }
  for (const d of b.days || []) all.push({ key: d.id, at: time.fromKey(d.day), icon: d.kind === 'day' ? 'calendar' : 'pencil', title: name(d.title), sub: d.body ? name(d.body) : null, day: d });
  return all.filter((x) => x.at === x.at).sort((x, y) => y.at - x.at || (x.end ? 1 : 0) - (y.end ? 1 : 0));
}
/** 一段時間軸：同一年只寫一次年份 */
export function lineRows(items, open) {
  let year = 0;
  return items.map((x) => {
    const d = new Date(x.at), y = d.getFullYear(), head = y !== year && h('span.fl-y', { key: 'y' + y }, String(y)); year = y;
    const wait = x.day?.shared && x.day.state === 'wait', act = open && (x.day || x.go);
    return [head, h((act ? 'button' : 'div') + '.fl-row', { key: x.key, onclick: act ? () => open(x) : undefined },
      h('time', d.getMonth() + 1 + '.' + d.getDate()), h('span.fl-x', h('b', x.title), x.sub && h('small', x.sub)),
      wait ? h('span.fl-w', x.day.mine ? '待對方同意' : '待你同意') : x.day && !x.day.shared ? icon('lock', 15) : icon(x.icon, 17))];
  });
}
export { DAY };
