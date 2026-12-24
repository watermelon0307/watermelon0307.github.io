// 群組各頁共用的東西：一個群在這台裝置上只有一份資料，設定頁、公告、成員、頻道都看同一份，別人改了會一起更新。
//   const g = group(聊天室);  g.join(v);  g.d.members …          讀
//   await g.put(rpc('role_save', { … }));                        改：伺服器把整個群還回來（不含照片），照片接上手邊有的
import { h, icon, css, tone, okImg, waiting, broken, time } from '../kit.mjs';
import { rpc, uid, cache, watch } from '../net.mjs';
import { faces } from '../media.mjs';

export const style = () => css(import.meta.url, '../group.css');
/** 主群在頻道之間要有自己的名字，不然「群」和「頻道」分不清楚 */
export const LOBBY = '大廳';

const all = new Map();
export function group(id) {
  const k = uid() + id; if (all.has(k)) return all.get(k);
  const box = cache('group.' + id, 200000), pages = new Set(); let tap = null, turn = 0;
  const slim = (d) => ({ ...d, avatar: String(d.avatar || '').length < 60000 ? d.avatar : null, members: d.members.map(({ avatar: _, ...m }) => m) });
  const g = {
    id, d: box.get(), error: null, skew: 0,
    may: (r) => !!g.d?.me.rights.includes(r),
    /** 我管得到這個人：地位要比我低 */
    over: (m) => !!g.d && !m.me && m.rank > g.d.me.rank,
    /** 離伺服器時間的某一刻還有幾毫秒（手機的時鐘不一定準） */
    until: (t) => Date.parse(t) - Date.now() - g.skew,
    who: (x) => g.d?.members.find((m) => m.id === x),
    draw() { pages.forEach((f) => f()); },
    set(d) { g.d = d; g.error = null; g.skew = Date.parse(d.now) - Date.now(); box.set(slim(d)); g.draw(); return d; },
    async put(p) {
      const d = await p, had = new Map((g.d?.members || []).map((m) => [m.id, m])); turn++;
      for (const m of d.members) { const o = had.get(m.id); if (!m.avatar && o?.avatar && o.face === m.face) m.avatar = o.avatar; }
      if (d.members.some((m) => !m.avatar)) await faces.fill(d.members);
      return g.set(d);
    },
    async load() {
      const t = turn;
      try { const d = await rpc('group', { p_room: id, p_known: await faces.known() }); if (t !== turn) return g.load(); await faces.fill(d.members); return g.set(d); }
      catch (e) { g.error = e; if (e?.code === 'LINK_FORBIDDEN') { g.d = null; box.drop(); } g.draw(); throw e; }   // 被移出去了：手邊的也不要留
    },
    /** 這一頁開著的時候跟著更新 */
    join(v) {
      const f = () => v.redraw(); pages.add(f);
      tap ||= watch(['group'], g.load, { first: true });
      v.on(() => { pages.delete(f); if (!pages.size) { tap?.stop(); tap = null; } });
      return g;
    }
  };
  if (g.d) faces.fill(g.d.members).then(() => g.draw());
  all.set(k, g); return g;
}
/** 群的一頁：還沒拿到資料、出錯、已經不在群裡都在這裡處理。make(v, g) 回傳 (d) => 內容 */
export const page = (stage, room, make, o) => stage.push((v) => {
  const g = group(room), draw = make(v, g); g.join(v); v.el.classList.add('gr-v');
  v.draw(() => (g.d ? draw(g.d) : g.error ? broken(g.error, () => { g.error = null; v.redraw(); g.load().catch(() => {}); }) : waiting()));
}, null, o);

// ---------- 身分組 ----------
export const OWNER = { id: 'owner', name: '群主', tone: 1 };
/** 名字旁邊只掛最高的那一個，不然一排標籤比名字還長 */
export const topRole = (d, m) => (m.owner ? OWNER : m.roles?.length ? d.roles.find((r) => r.id === m.roles[0]) : null);
export const roleTag = (r) => (r ? h('span.gr-role', { class: 't' + r.tone, key: 'r' + r.id, 'data-no-hans': '' }, r.name) : null);
/** [權限, 名稱, 一句話]。前五個是平常大家都有的，後面是管理用的 */
export const RIGHTS = [
  ['talk', '說話', '傳文字、語音和表情'], ['media', '傳圖片和檔案', '自己做的表情也算'], ['mini', '用小程式', '投票、記帳、共同畫板'], ['invite', '邀請朋友', '拉人進來、做邀請連結'], ['ai', '帶 AI 角色', '讓自己的角色在群裡說話'],
  ['notice', '發公告', '也能在公告頻道說話'], ['pin', '置頂訊息'], ['review', '審核加入', '決定誰能進來'], ['mute', '禁言', '個人、全員、慢速模式'], ['kick', '移出成員'], ['ban', '管黑名單', '讓人不能再加入'],
  ['channel', '管頻道', '看得到每一個頻道'], ['role', '管身分組', '只動得到比自己低的'], ['bot', '管自動訊息', '歡迎詞、自動回覆、定時'], ['edit', '改群資料', '群名、介紹、禁用字詞']
];
export const BASIC = RIGHTS.slice(0, 5), ADMIN = RIGHTS.slice(5);

// ---------- 小東西 ----------
/** 內容頁的標題：宋體，右邊最多一個動作 */
export const head = (text, more) => h('header.gr-h', { key: 'h' + text }, h('h2', text), more && h('button', { onclick: more.run }, more.label));
/** 狀態章：兩個字一行 */
export const seal = (text, tone = 't5') => h('span.gr-seal', { class: tone, key: 'seal' + text, role: 'img', 'aria-label': text }, [...text].map((x) => h('i', x)));
/** 群的臉：有照片用照片，沒有就把名字頭兩個字直著寫，像一塊門牌 */
export const crest = (d, size = 44) => { const c = [...String(d.name || '').trim()], han = /[\u3040-\u30ff\u3400-\u9fff\uac00-\ud7af]/.test(c[0] || ''); return okImg(d.avatar) ? h('span.gr-crest', { key: 'crest', style: { '--d': size + 'px' }, 'aria-hidden': 'true' }, h('img', { src: d.avatar })) : h('span.gr-crest', { key: 'crest', class: [tone(d.id || d.name), han && 'han'], style: { '--d': size + 'px' }, 'aria-hidden': 'true', 'data-no-hans': '' }, han ? c.slice(0, 2).map((x) => h('i', x)) : (c[0] || '群').toUpperCase()); };
export const mins = (n) => (n < 60 ? n + ' 分鐘' : n < 1440 ? n / 60 + ' 小時' : n / 1440 + ' 天');
export const secs = (n) => (n < 60 ? n + ' 秒' : n < 3600 ? n / 60 + ' 分鐘' : n / 3600 + ' 小時');
export const month = (t) => { const d = new Date(t); return d.getFullYear() + ' 年 ' + (d.getMonth() + 1) + ' 月'; };
export const later = (g, t) => time.span(Math.max(1000, g.until(t)));

// ---------- 拖著換順序 ----------
// 把手（右邊六個點）抓著上下移，放手才算數；鍵盤在把手上按上下鍵。每一列（含分類標題）要有 data-row，父節點就是清單。
//   grip('閒聊', (從第幾列, 到第幾列) => …, { lock: 1 })       lock＝最上面幾列不能動
export const grip = (label, done, { lock = 0 } = {}) => h('button.gr-grip', { 'aria-label': label + '，換順序', 'aria-keyshortcuts': 'ArrowUp ArrowDown', 'data-no-press': '', key: 'grip', onpointerdown: (e) => drag(e, done, lock),
  onkeydown: (e) => { const s = { ArrowUp: -1, ArrowDown: 1 }[e.key]; if (!s) return; e.preventDefault(); const el = e.currentTarget, me = el.closest('[data-row]'), rows = [...me.parentNode.children].filter((x) => x.dataset.row != null), i = rows.indexOf(me), to = i + s; if (to >= lock && to < rows.length) { done(i, to); requestAnimationFrame(() => el.isConnected && el.focus()); } } }, icon('grip'));
function drag(e, done, lock) {
  if (e.button) return;
  const hold = e.currentTarget, me = hold.closest('[data-row]'), box = me.parentNode, rows = [...box.children].filter((x) => x.dataset.row != null), from = rows.indexOf(me), body = box.closest('.so-body, .so-sb');
  const k = box.getBoundingClientRect().height / box.offsetHeight || 1, tops = rows.map((r) => r.offsetTop), high = rows.map((r) => r.offsetHeight), y0 = e.clientY, s0 = body.scrollTop;   // 平板上畫布會放大，手指的座標要除回來
  let to = from, y = y0, raf = 0;
  const put = () => {
    const dy = (y - y0) / k + body.scrollTop - s0, mid = tops[from] + high[from] / 2 + dy; to = lock;
    for (let i = lock; i < rows.length; i++) if (i !== from && tops[i] + high[i] / 2 < mid) to = i < from ? i + 1 : i;
    rows.forEach((r, i) => { r.style.transform = i === from ? `translate3d(0,${dy}px,0)` : i > from && i <= to ? `translate3d(0,${-high[from]}px,0)` : i < from && i >= to ? `translate3d(0,${high[from]}px,0)` : ''; });
  };
  const roll = () => { const b = body.getBoundingClientRect(), up = b.top + 70 - y, down = y - b.bottom + 70, d = up > 0 ? -up : down > 0 ? down : 0; if (d) { body.scrollTop += d / 7; put(); } raf = requestAnimationFrame(roll); };   // 拖到邊邊會自己捲
  const move = (x) => { if (x.pointerId === e.pointerId) { y = x.clientY; put(); } };
  const end = (x) => {
    if (x.pointerId !== e.pointerId) return; cancelAnimationFrame(raf);
    hold.removeEventListener('pointermove', move); hold.removeEventListener('pointerup', end); hold.removeEventListener('pointercancel', end);
    box.classList.remove('gr-sort'); me.classList.remove('held'); rows.forEach((r) => { r.style.transform = ''; });
    if (to !== from && x.type === 'pointerup') done(from, to);
  };
  try { hold.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ }
  hold.addEventListener('pointermove', move); hold.addEventListener('pointerup', end); hold.addEventListener('pointercancel', end);
  box.classList.add('gr-sort'); me.classList.add('held'); raf = requestAnimationFrame(roll);
}
export const moved = (list, from, to) => { const l = [...list]; l.splice(to, 0, l.splice(from, 1)[0]); return l; };
