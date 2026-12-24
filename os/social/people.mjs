// 通訊錄、好友頁、申請、標籤、群聊共用的小東西：姓名排在哪個字母、長按選單、改好友設定（先改畫面再送出）。
import { h, icon, btn, nameOf, input, row, switchRow, css, time, tone, okImg, face } from './kit.mjs';
import { rpc, cache } from './net.mjs';

export const style = () => css(import.meta.url, './people.css');

// ---------- 姓名 → 字母 ----------
// 中文照拼音排：拿每個字母的第一個字當界線，比它大就往後一組。界線是照 ICU 的排序表找出來的，不是照讀音猜的
const FIRST = [...'吖丷嚓咑妸\u53d1旮哈丌咔垃呣拏喔妑七呥仨他屲夕丫帀'], LETTER = 'ABCDEFGHJKLMNOPQRSTWXYZ';
const zh = ['zh-Hant-u-co-pinyin', 'zh-u-co-pinyin'].map((l) => new Intl.Collator(l, { numeric: true, sensitivity: 'base' })).find((c) => c.compare('阿', '八') < 0 && c.compare('藍', '馬') < 0 && c.compare('馬', '張') < 0) || new Intl.Collator('zh-Hant', { numeric: true });
// 當姓的時候讀音不同的字：用同音字代替去排，字母和前後都對。括號裡是不當姓的常見詞，照原來的讀音
const SURNAME = [[/^曾(?![經经幾几是])/, '增'], [/^[單单](?![身純纯調调獨独車车字曲人一])/, '善'], [/^仇(?!恨)/, '求'], [/^[區区](?![塊块域長长])/, '歐'], [/^查(?![理爾尔查某])/, '扎'], [/^解(?![憂忧藥药壓压答決决放釋释封])/, '謝'], [/^翟/, '宅'], [/^尉[遲迟]/, '玉'], [/^[長长][孫孙]/, '掌'], [/^万俟/, '墨']];
const KANA = { A: 'あぁ', I: 'いぃ', U: 'うぅゔ', E: 'えぇ', O: 'おぉを', K: 'かきくけこゕゖ', G: 'がぎぐげご', S: 'さしすせそ', Z: 'ざずぜぞ', J: 'じ', T: 'たつってと', C: 'ち', D: 'だぢづでど', N: 'なにぬねのん', H: 'はひへほ', F: 'ふ', B: 'ばびぶべぼ', P: 'ぱぴぷぺぽ', M: 'まみむめも', Y: 'やゆよゃゅょ', R: 'らりるれろ', W: 'わゎゐゑ' };
const ZHUYIN = { B: 'ㄅ', P: 'ㄆ', M: 'ㄇ', F: 'ㄈ', D: 'ㄉ', T: 'ㄊ', N: 'ㄋ', L: 'ㄌ', G: 'ㄍ', K: 'ㄎ', H: 'ㄏ', J: 'ㄐ', Q: 'ㄑ', X: 'ㄒ', Z: 'ㄓㄗ', C: 'ㄔㄘ', S: 'ㄕㄙ', R: 'ㄖ', A: 'ㄚㄞㄠㄢㄤ', O: 'ㄛㄡ', E: 'ㄜㄝㄟㄣㄥㄦ', Y: 'ㄧㄩ', W: 'ㄨ' };
const LEAD = 'KKNDTRMBPSSAJJCKTPH', VOWEL = 'AAYYEEYYOWWOYUWWWYEEI';   // 諺文：初聲十九個；沒有初聲（ㅇ）的看母音
const MAP = new Map(); for (const t of [KANA, ZHUYIN]) for (const k in t) for (const c of t[k]) MAP.set(c, k);
const HAN = /\p{Script=Han}/u, seen = new Map(), said = new Map();
/** 排序用的寫法：去掉開頭的表情與符號，姓氏換成同音字 */
function sound(label) {
  if (said.has(label)) return said.get(label);
  let s = String(label || '').normalize('NFKC').replace(/^[^\p{L}\p{N}]+/u, ''); for (const [re, to] of SURNAME) if (re.test(s)) { s = to + [...s].slice(1).join(''); break; }
  if (said.size > 4000) said.clear(); said.set(label, s); return s;
}
/** 'A'…'Z'；數字開頭、整串都是表情、其他文字放在 '#' */
export function letter(label) {
  if (seen.has(label)) return seen.get(label);
  const c = [...sound(label)][0] || ''; let out = '#';
  if (HAN.test(c)) { let i = FIRST.length - 1; while (i > 0 && zh.compare(FIRST[i], c) > 0) i--; out = LETTER[i]; }
  else if (/[\u30a1-\u30f6]/.test(c)) out = MAP.get(String.fromCharCode(c.charCodeAt(0) - 0x60)) || '#';
  else if (MAP.has(c)) out = MAP.get(c);
  else if (/[\uac00-\ud7a3]/.test(c)) { const n = c.charCodeAt(0) - 0xac00, k = Math.floor(n / 588); out = k === 11 ? VOWEL[Math.floor((n % 588) / 28)] : LEAD[k]; }
  else { const l = c.normalize('NFD')[0]?.toUpperCase(); if (l >= 'A' && l <= 'Z') out = l; }
  if (seen.size > 4000) seen.clear(); seen.set(label, out); return out;
}
const rank = (label) => (HAN.test([...sound(label)][0] || '') ? 0 : 1);   // 同一個字母裡，中文在前、英文假名在後
export const byName = (a, b) => { const x = nameOf(a), y = nameOf(b); return rank(x) - rank(y) || zh.compare(sound(x), sound(y)) || zh.compare(x, y); };
/** 好友 → [[字母, [好友…]], …]，'#' 在最後 */
export function shelves(people) {
  const map = new Map(); for (const p of [...people].sort(byName)) { const k = letter(nameOf(p)); if (!map.has(k)) map.set(k, []); map.get(k).push(p); }
  return [...map].sort(([a], [b]) => (a === '#') - (b === '#') || (a < b ? -1 : 1));
}

// ---------- 長按 ----------
// iPhone 的網頁長按不會有 contextmenu，所以自己數時間；同一時間只會有一根手指在按，狀態放一份就好
const P = { t: 0, x: 0, y: 0, held: false };
const stop = () => { clearTimeout(P.t); P.t = 0; };
/** 放進 h() 的屬性：點一下做 tap，長按或右鍵打開 menu(元素) */
export const press = (tap, menu) => ({
  onpointerdown: (e) => { P.held = false; stop(); if (e.pointerType === 'mouse') return; const el = e.currentTarget; P.x = e.clientX; P.y = e.clientY; P.t = setTimeout(() => { P.t = 0; P.held = true; menu(el); }, 420); },
  onpointermove: (e) => { if (P.t && Math.hypot(e.clientX - P.x, e.clientY - P.y) > 8) stop(); },
  onpointerup: stop, onpointercancel: stop,
  oncontextmenu: (e) => { e.preventDefault(); stop(); if (!P.held) menu(e.currentTarget); },
  onclick: (e) => { if (P.held) { P.held = false; return; } tap(e); }
});

// ---------- 通訊錄的快取 ----------
const box = () => cache('contacts', 2500000);
export const book = () => box().get();
/** 好友的一列有變：先改快取，別頁回來就是新的。to＝要改的欄位，null＝不再是好友 */
export function keep(id, to) {
  const b = box().get(); if (!b) return;
  b.friends = to ? b.friends.map((f) => (f.id === id ? { ...f, ...to } : f)) : b.friends.filter((f) => f.id !== id);
  if (to?.tags || !to) b.tags = b.tags.map((t) => ({ ...t, n: b.friends.filter((f) => f.tags.includes(t.id)).length }));
  box().set(b);
}
/** 改一位好友的設定：畫面先變，伺服器不收就改回來。paint 會在兩種情況都被叫 */
export async function change(f, to, paint) {
  const old = Object.fromEntries(Object.keys(to).map((k) => [k, f[k]]));
  Object.assign(f, to); keep(f.id, to); paint?.();
  try { await rpc('friend_set', { p_friend: f.id, p_patch: to }); } catch (e) { Object.assign(f, old); keep(f.id, old); paint?.(); throw e; }
}

// ---------- 共用的小面板 ----------
export async function askRemark(stage, f, paint) {
  const t = await stage.ask({ title: '備註', value: f.remark || '', max: 24, placeholder: f.nickname, hint: '只有你看得到。清空就顯示對方自己的暱稱。' });
  if (t != null && t !== (f.remark || '')) await change(f, { remark: t }, paint);
}
/** 郵票：四邊打孔，中間是臉。明信片、信封都貼這一種 */
export const stamp = (p) => h('span.pe-stamp', { class: tone(p.id), 'aria-hidden': 'true', 'data-no-hans': '' }, okImg(p.avatar) ? h('img', { src: p.avatar, key: p.avatar.length }) : h('b', face(nameOf(p))));
export const TINTS = 12;
/** 標籤：紙標的樣子，color 是 0–11 */
export const label = (t, o = {}) => h('span.pe-label', { key: o.key, class: ['pe-c' + (t.color % TINTS), o.class], 'data-no-hans': '' }, h('span.so-clip', t.name), o.n != null && h('i', String(o.n)));
/** 幫一個人（或一批人）貼標籤：勾選、當場新增。回傳選好的 [編號…]，取消是 null */
export async function pickTags(stage, value, o = {}) {
  let on = [...(value || [])], tags = book()?.tags || [], name = '';
  const make = async () => {
    const t = name.replace(/\s+/g, ' ').trim(); if (!t) return;
    const used = new Set(tags.map((x) => x.color)), color = Array.from({ length: TINTS }, (_, i) => i).find((i) => !used.has(i)) ?? tags.length % TINTS;
    const r = await rpc('tag_save', { p_name: t, p_color: color }); if (!tags.some((x) => x.id === r.id)) { tags = [...tags, { id: r.id, name: t, color, n: 0 }]; const b = book(); if (b) { b.tags = tags; box().set(b); } }
    if (!on.includes(r.id)) on = [...on, r.id]; name = ''; s.redraw();
  };
  const s = stage.sheet({ title: o.title || '標籤', body: () => [
    tags.length ? h('div.pe-labels', { key: 'all', role: 'group', 'aria-label': '標籤' }, tags.map((t) => h('button.pe-tagbtn', { key: t.id, 'aria-pressed': on.includes(t.id), onclick: () => { on = on.includes(t.id) ? on.filter((x) => x !== t.id) : [...on, t.id]; s.redraw(); } }, label(t)))) : null,
    h('div.pe-newtag', { key: 'new' }, input({ value: name, max: 16, placeholder: '新標籤', label: '新標籤的名字', oninput: (t) => { name = t; s.redraw(); }, onenter: () => stage.run(make)() }), btn('加上', stage.run(make), { kind: 'soft', small: true, disabled: !name.trim() }))
  ], foot: btn(o.ok || '完成', () => s.close(on), { kind: 'main', block: true }) });
  const r = await s.done; return Array.isArray(r) ? r : null;
}
/** 分組的完整路徑：同好／日系 */
export function folderPath(folders, id) { const out = []; for (let f = folders.find((x) => x.id === id), n = 0; f && n < 5; f = folders.find((x) => x.id === f.parent), n++) out.unshift(f.name); return out.join('／'); }
/** 照樹的順序攤平：[{ …分組, depth }] */
export function tree(folders, open = () => true) { const out = []; const walk = (parent, depth) => { for (const f of folders) if ((f.parent || null) === parent) { out.push({ ...f, depth }); if (open(f.id)) walk(f.id, depth + 1); } }; walk(null, 0); return out; }
/** 挑一個分組。回傳 { id }（null＝不放進任何分組），取消是 undefined */
export async function pickFolder(stage, value, o = {}) {
  const items = tree(book()?.folders || []).filter((f) => !o.not?.has(f.id));
  const s = stage.sheet({ title: o.title || '分組', body: h('div.so-list.flat.pe-flat', { role: 'radiogroup' },
    row({ key: '-', title: o.none || '不分組', class: 'bare', checked: !value, onclick: () => s.close({ id: null }) }),
    items.map((f) => row({ key: f.id, lead: h('span.pe-indent', { style: { width: f.depth * 20 + 22 + 'px' } }, icon('folder')), title: f.name, sub: o.full?.(f) || null, class: 'pe-pickrow', checked: value === f.id, disabled: !!o.full?.(f), onclick: () => s.close({ id: f.id }) }))) });
  const r = await s.done; return r && 'id' in r ? r : undefined;
}

/** 一列裡放得下的標籤：前兩張，其他的寫數字 */
export const few = (tags) => h('span.pe-mini', tags.slice(0, 2).map((t) => label(t, { key: t.id })), tags.length > 2 && h('i', '+' + (tags.length - 2)));
/** 新朋友要先想好的那幾列：標籤、分組、讓不讓對方看動態。o＝{ tags, folder, see_me }，選了就寫回 o。申請和接受共用 */
export const newcomer = (stage, o, redraw) => { const b = book(), on = (b?.tags || []).filter((t) => o.tags.includes(t.id)); return h('div.so-list.flat.pe-flat', { key: 'new', style: { marginTop: '16px' } },
  row({ key: 'tags', title: '標籤', class: 'bare', chevron: true, end: on.length ? few(on) : null, onclick: async () => { const t = await pickTags(stage, o.tags); if (t) { o.tags = t; redraw(); } } }),
  b?.folders.length > 0 && row({ key: 'folder', title: '分組', class: 'bare', value: o.folder ? folderPath(b.folders, o.folder) : '', onclick: async () => { const f = await pickFolder(stage, o.folder); if (f) { o.folder = f.id; redraw(); } } }),
  switchRow({ key: 'see', title: '讓對方看我的動態', class: 'bare', on: o.see_me, onchange: (on) => { o.see_me = on; } })); };
/** 只送有填的：空的欄位照伺服器原本的 */
export const filled = (o) => Object.fromEntries(Object.entries(o).filter(([, x]) => (Array.isArray(x) ? x.length : x)));

// ---------- 句子 ----------
/** 怎麼認識的。source.out＝我去加對方 */
export function metText(s) {
  if (!s?.by) return ''; const by = s.by, me = !!s.out;
  if (by === 'group' || by === 'member') return s.ref ? '在「' + s.ref + '」認識' : '在群聊裡認識';
  if (by === 'meet') return '面對面加的好友';
  if (by === 'again') return '分開過，又加了回來';
  if (by === 'match') return '同好匹配認識的' + (s.ref ? '，都喜歡「' + s.ref + '」' : '');
  if (by === 'card') return '朋友推薦名片認識';
  if (by === 'qr') return me ? '你掃了對方的二維碼' : '對方掃了你的二維碼';
  if (by === 'invite') return me ? '你打開了對方的邀請' : '對方打開了你的邀請';
  if (by === 'name') return me ? '你搜尋暱稱找到對方' : '對方搜尋暱稱找到你';
  const what = { handle: '虹信號', uid: ' UID ', phone: '手機號碼' }[by] || '好友碼'; return me ? '你用' + what + '找到對方' : '對方用' + what + '找到你';
}
/** 最近在線：越久越粗略 */
export function seenText(p) {
  if (p.online) return p.online === 'busy' ? '忙碌' : '在線';
  if (!p.seen) return ''; const ms = Date.now() - Date.parse(p.seen), g = -time.dayGap(p.seen);
  return ms < 36e5 ? Math.max(1, Math.round(ms / 6e4)) + ' 分鐘前在線' : g === 0 ? '今天在線過' : g === 1 ? '昨天在線過' : g < 8 ? g + ' 天前在線' : '';
}
/** 日子離現在多遠：{ gap 天數（過了是負的）, years 第幾年, next 毫秒 } */
export function when(d) {
  if (d.yearly) { const y = time.yearly(d.day), at = time.fromKey(d.day); if (at > Date.now()) return { gap: time.dayGap(at), years: 0, next: at }; return { gap: y.days, years: y.years, next: y.next }; }
  const at = time.fromKey(d.day); return { gap: time.dayGap(at), years: 0, next: at };
}
export const farText = (w) => (w.gap === 0 ? '今天' : w.gap === 1 ? '明天' : w.gap > 0 ? '還有 ' + w.gap + ' 天' : '過了 ' + -w.gap + ' 天');
