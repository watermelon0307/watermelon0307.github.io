// 「把筆記開在右邊」「日曆和待辦並排」「上下分割」「只留一格」：用說的排畫面，和畫面上那個分割選單同一份邏輯。
import { store } from '../../core/store.mjs';
import { moduleNamed, modules, titleOf, routeOf } from '../../core/registry.mjs';
import { route, go, link, room, shown, paneNow, hashOf, parseHash, addPane, openSplit, onlyPane, focusPane, arrange, savePanes, loadPanes } from '../../core/router.mjs';
import { leaves, swapped, fits, SHAPES } from '../../core/tiles.mjs';
import { same } from '../../core/find.mjs';

const SIDE = { 右: 'right', 左: 'left', 上: 'top', 下: 'bottom' }, SAY = { right: '右邊', left: '左邊', top: '上面', bottom: '下面' }, clean = (s) => String(s || '').trim().replace(/^[「『《]|[」』》]$/g, '').replace(/(?:的)?(?:頁面|畫面|那一?頁|這一?頁)$/, '').trim();
/** 功能的名稱，或某一則的標題 → 網址；認不得、有好幾個同名的回 null */
function pageOf(name) {
  const w = clean(name), m = w && (modules.get(w) || moduleNamed(w)); if (m) return link(m.id); if (!w) return null; if (w.startsWith('#/')) return modules.has(parseHash(w).id) ? w : null; const own = store.peek(w); if (own) return routeOf(own);
  const l = store.everything().filter((o) => o.title && !store.veiled(o) && same(titleOf(o), w) && routeOf(o)); return l.length === 1 ? routeOf(l[0]) : null;
}
const nameOf = (hash) => { const r = parseHash(hash), o = r.path.map((p) => store.peek(p)).find(Boolean); return o ? titleOf(o) : modules.get(r.id)?.name || '這一頁'; };

const WHERE = '(右|左|上|下|旁|隔)(?:邊|面|方|側|壁|半邊)', AND = '(?:和|跟|與|、|及|，|,)', OPEN = '(?:打開|開啟|開|放|擺)';
const RE = {
  close: /^(?:關掉|關閉|關|取消|結束|離開|退出|不要)(?:這個|現在的)?(?:分割|分屏|並排)(?:的)?(?:畫面|視窗|模式)?了?$|^只(?:留|看|要)(?:下)?(?:這?一|這)(?:格|頁|個畫面)(?:就好)?$/,
  swap: /^(?:把)?(?:左右|上下|兩格|兩邊|兩個畫面)(?:的位置)?(?:交換|對調|互換)(?:位置|過來)?$|^交換(?:左右|上下|兩格|兩邊)(?:的?位置)?$/,
  more: /^(?:分割)?(?:再|多)(?:加|開|分|切)(?:出)?一格$|^(?:畫面)?分成三格$/,
  way: /^(?:把)?(?:畫面)?(?:改成|換成|變成|改|分成)?(左右|上下)(?:分割|分屏|並排|排列|兩格)(?:的?畫面)?$/,
  put: new RegExp(`^(?:把|將)(.+?)(?:也|再)?${OPEN}(?:到|在)?(?:畫面的?)?${WHERE}$`), at: new RegExp(`^在?(?:畫面的?)?${WHERE}(?:再|也|同時|幫我)*(?:打開|開啟|開|放|顯示)(.+)$`),
  lay: /^(左|上)(?:邊|面|方|半邊)(?:放|開|看|是)?(.+?)[，,、\s]*(?:右|下)(?:邊|面|方|半邊)(?:放|開|看|是)?(.+)$/,
  two: new RegExp(`^(?:把|將)?(.+?)${AND}(.+?)(?:一起)?(左右|上下)?(?:並排|對照|分割)(?:打開|顯示|著?看)?$`), pair: new RegExp(`^(左右|上下)?(?:並排|對照|分割|同時)(?:著)?(?:打開|開啟|開|顯示|看)?(.+?)${AND}(.+)$`)
};
/** 一句話 → 要怎麼排｜null。說的頁面要真的有，「把杯子放在右邊」不是在說畫面 */
export function readPanesSay(text) {
  const t = String(text || '').trim().replace(/[。.！!？?]+$/, '').replace(/^(?:請|幫我|麻煩|芝芝|可以|我想要?|我要)+/, ''); if (t.length > 40) return null; let m; const pages = (...l) => { const h = l.map(pageOf); return h.every(Boolean) ? { pages: h } : null; };
  if (RE.close.test(t)) return { close: true }; if (RE.swap.test(t)) return { swap: true }; if (RE.more.test(t)) return { more: true }; if ((m = RE.way.exec(t))) return { way: m[1] === '上下' ? 'col' : 'row' };
  if ((m = RE.lay.exec(t))) { const p = pages(m[2], m[3]); if (p) return { ...p, way: m[1] === '上' ? 'col' : 'row' }; }
  if ((m = RE.put.exec(t)) || ((m = RE.at.exec(t)) && (m = [0, m[2], m[1]]))) { const p = pages(m[1]), side = SIDE[m[2]]; if (p) return side ? { ...p, side } : p; }
  const two = (m = RE.two.exec(t)) ? [m[1], m[2], m[3]] : (m = RE.pair.exec(t)) ? [m[2], m[3], m[1]] : null, p = two && pages(two[0], two[1]); return p && { ...p, ...(two[2] && { way: two[2] === '上下' ? 'col' : 'row' }) };
}

function run({ pages = [], side, way, close, swap, more } = {}) {
  const list = pages.map((x) => { const h = pageOf(x); if (!h) throw new Error(`找不到「${x}」這一頁。`); return h; }).slice(0, 3), now = shown.peek(), l = leaves(now), cur = paneNow.peek(), box = room.peek(), was = savePanes(), home = route.peek().hash;
  const undo = () => { loadPanes(was); go(home, { replace: true, pane: 'main' }); }, done = (message) => ({ message, open: null, undo });
  if (close) { if (l.length < 2) return { message: '現在只有一格。' }; onlyPane(cur); return done(`只留「${nameOf(hashOf(cur))}」了。`); }
  if (box.one) { if (list[0]) go(list[0]); return { message: list[0] ? `手機的畫面小，一次看一頁：先打開「${nameOf(list[0])}」。` : '手機的畫面小，一次只看得到一頁。平板和電腦可以分割。' }; }
  if (swap) { if (l.length < 2) return { message: '現在只有一格，沒有可以交換的。' }; arrange(swapped(now, cur, l.find((k) => k !== cur))); return done('換過來了。'); }
  if (list.length > 1) {
    onlyPane(cur); go(list[0]); const dir = way === 'col' ? 'bottom' : way === 'row' ? 'right' : undefined, made = [list[0]]; for (const h of list.slice(1)) if (addPane(h, dir) || (dir && addPane(h))) made.push(h);
    return done(made.length === list.length ? `${way === 'col' ? '上下' : ''}並排打開${made.map((h) => `「${nameOf(h)}」`).join('')}了。` : `畫面放不下 ${list.length} 格，先打開${made.map((h) => `「${nameOf(h)}」`).join('')}。`);
  }
  if (list.length) { const h = list[0], key = side && l.length < 3 ? addPane(h, side) : openSplit(h); if (key) focusPane(key); return done(key ? `${side && l.length < 3 ? SAY[side] : '旁邊'}打開「${nameOf(h)}」了。` : `${side ? SAY[side] : '旁邊'}放不下，畫面再大一點才能分。`); }
  const next = l.length > 1 && !more && SHAPES.find((s) => s.n === l.length && s.id === (l.length === 2 ? way || 'row' : way === 'col' ? 'rows' : 'cols'))?.make(l);
  if (next) { if (!fits(next, box)) return { message: '這個畫面放不下這種排法。' }; arrange(next); return done(way === 'col' ? '改成上下排了。' : '改成左右排了。'); }
  const key = addPane(hashOf(cur), more ? undefined : way === 'col' ? 'bottom' : way === 'row' ? 'right' : undefined); if (!key) return { message: l.length > 2 ? '最多三格。' : '這個畫面放不下再多一格。' }; focusPane(key); return done('多開了一格，打開想看的頁面就會在這裡。');
}
const B = (description) => ({ type: 'boolean', description });
export const paneTool = {
  name: 'split_view', title: '並排打開畫面', icon: 'columns-2', perm: 'read', keywords: '分割 分屏 並排 左右 上下 多欄 旁邊打開', desc: '把畫面分成兩三格，或改變怎麼排。pages 是要打開的頁（功能名稱、內容標題或編號）：一個會開在旁邊，兩三個會並排。只有平板和電腦能分割。',
  params: { type: 'object', properties: { pages: { type: 'array', items: { type: 'string' }, maxItems: 3, description: '要打開的頁' }, side: { type: 'string', enum: ['right', 'left', 'top', 'bottom'], description: '開在哪一邊' }, way: { type: 'string', enum: ['row', 'col'], description: 'row 左右排、col 上下排' }, more: B('再加一格'), swap: B('交換位置'), close: B('只留現在這一格') } },
  brief: (a) => (a.close ? '只留一格' : a.swap ? '交換兩格' : a.pages?.length ? `並排打開${a.pages.map((x) => { const h = pageOf(x); return `「${h ? nameOf(h) : x}」`; }).join('')}` : '分割畫面'), match: (t) => { const a = readPanesSay(t); return a && { args: a, score: 0.93 }; }, run
};
