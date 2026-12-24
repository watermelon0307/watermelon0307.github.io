// 朋友圈頁（os/Moments.dc.html）接上真人好友：好友的動態、限時、通知和 AI 角色的放在同一條時間線。
//
// 做法：真人動態不放進 inst.state.data（那一份會存進 warmth.moments、上傳雲端存檔），只在畫的時候合進去。
//   編號 = BASE + 伺服器編號（舊的示範資料會刪掉 ≤ 50 的編號）；作者鍵 = u_<好友編號>；標記 real = 伺服器編號。
//   我同時給好友和 AI 看的那一則：本機有一份（AI 角色在上面按讚留言）、伺服器有一份，用 fid 對起來，畫成一張。
// 一定要成立的事：好友不進 inst.NPCS；AI 不能替好友回話；好友寫的字不傳給 /api/*。
import { h, Stage, nameOf, time, paint } from '../social/kit.mjs';
import { uid } from '../social/net.mjs';
import { mediaURL } from '../social/media.mjs';
import { go } from '../social/go.mjs';
import * as D from './data.mjs';
import { body, inside, gist } from './body.mjs';
import { listen as listenAI } from './ai.mjs';

const BASE = 1e12, OLD = new Set(['diary', 'checkin', 'outfit', 'food', 'ach', 'poll', 'qa', 'repost']);
const pid = () => D.meId(), key = (id) => (id === pid() ? 'me' : 'u_' + id);
const HUES = [['#C9D6E4', '#38506B'], ['#D9CFE2', '#554468'], ['#E4D3CC', '#6B4A3E'], ['#CFDDD2', '#3C5A47'], ['#E3DAC4', '#665631'], ['#CBDCE0', '#35575F'], ['#E3CDD6', '#6B4156'], ['#D3D5E4', '#434A70']];
const hash = (s) => { let n = 0; for (const c of String(s)) n = (n * 31 + c.codePointAt(0)) >>> 0; return n; };

const fenced = new WeakSet();
/** 朋友圈那一頁自己有很多短類名（badge、pin、fr、gl、cov、act…），會打到疊在上面的小窩、坑單、好友頁。
    最後一段是類名的規則補上「不在那一層裡」（:where，權重不變）；只寫標籤的共用底（按鈕、輸入框歸零）照舊。不支援的瀏覽器會略過，跟原本一樣。 */
function fence() {
  const OUT = ':where(:not(.mvx-over *))', cut = (t, sep) => { const r = ['']; let d = 0; for (const c of t) { if (c === '(' || c === '[') d++; if (c === ')' || c === ']') d--; if (!d && sep.includes(c)) r.push(''); else r[r.length - 1] += c; } return r; };
  const keep = (t) => (cut(t.trim(), ' >+~').at(-1).includes('.') ? t.trim().replace(/(::[\w-]+(\([^)]*\))?|:(before|after))?$/, (e) => OUT + e) : t);
  const walk = (rules) => { for (const r of rules) { if (r.selectorText) { if (r.selectorText.includes('.')) r.selectorText = cut(r.selectorText, ',').map(keep).join(','); } else if (r.cssRules) walk(r.cssRules); } };
  for (const sh of document.styleSheets) { if (fenced.has(sh) || !(sh.href ? /\/skin\/Moments\.css/.test(sh.href) : /\.MM[,{]/.test(sh.ownerNode?.textContent || ''))) continue; try { walk(sh.cssRules); fenced.add(sh); } catch { /* 還沒載完，下一次再補 */ } }
}

export async function install(inst, W, openOld) {
  const L = window.WarmthLink; if (!L?.session?.()) return;   // 沒登入：朋友圈照舊只有 AI 角色
  let stage = null, box = null;
  // ---------- 疊在朋友圈上面的一層 ----------
  const root = () => document.getElementById('mroot');
  const shut = (r) => { if (!stage) return; if (r?.id && r?.type && r?.by) inst.flash(r.held ? '審核後顯示' : r.edited ? '已儲存' : '已發布'); const b = box, s = stage; stage = box = null; b.classList.add('out'); b.inert = true; setTimeout(() => { s.destroy(); b.remove(); }, 240); };
  const over = (fn) => { if (!stage) { fence(); box = h('div.mvx-over'); root().append(box); try { document.activeElement?.blur?.(); } catch { /* 沒有焦點 */ } stage = new Stage(box, { embedded: true, exit: shut }); } fn(stage); return stage; };
  /** 只有面板、沒有整頁的時候（選單、確認）：關掉面板就把這一層收走 */
  const brief = async (fn) => {
    if (!stage) { over(() => {}); box.classList.add('bare'); }
    const s = stage; s.busy = (s.busy || 0) + 1;   // 提示還在的時候可以再開別的選單：最後一個做完才收
    try { return await fn(s); } catch (e) { s.fail(e); if (!s.views.length) await new Promise((r) => setTimeout(r, 2400)); }
    finally { s.busy--; if (stage === s) { if (s.views.length) box.classList.remove('bare'); else if (!s.busy && !s.layers.length) shut(); } }
  };
  const covers = () => stage && (stage.views.length || stage.layers.length);   // 只剩一句提示時不算蓋著：點擊、返回都照常
  const prevBack = W.handleBack;
  W.handleBack = function () { if (covers()) { stage.back(); return true; } return prevBack ? prevBack.apply(W, arguments) : false; };
  const prevDrag = W.nestDrag; W.nestDrag = function () { return covers() ? stage.drag() : prevDrag ? prevDrag.apply(W, arguments) : null; };   // 左緣往右拖：先拉這一層
  const open = (k, p) => over((s) => { box.classList.remove('bare'); go(s, k, p); });
  const person = (id) => (id === pid() ? inst.setState({ page: 'me', ptab: 'posts' }) : open('person', { id }));
  const view = (list, i) => over((s) => { if (!s.views.length) box.classList.add('bare'); const l = s.viewer(list, i); l.done.then(() => { if (stage === s && !s.views.length) shut(); }); });
  const fail = (e) => brief((s) => { s.fail(e); return new Promise((r) => setTimeout(r, 2600)); });

  // ---------- 內容的畫法（WMomentsExtra 叫的） ----------
  const drawn = new WeakMap();
  window.WMoments = {
    draw(el, m, big) {
      if (!m) return; const sig = JSON.stringify([m.id, m.type, m.data, m.media, m.type === 'mood' && m.text]); if (drawn.get(el) === sig) return; drawn.set(el, sig);
      paint(el, body(m, { view, big, act: (fn) => brief(async (s) => { const n = await fn(s); return n; }), open: () => open('moment', { id: m.id }) }));
    },
    drop(el) { drawn.delete(el); paint(el); }
  };
  // ---------- 認得這些人 ----------
  const named = new Map();
  function names() {
    for (const [id, p] of D.S.people) {
      if (id === pid()) continue; const sig = nameOf(p) + '|' + (p.avatar || '').length + (p.avatar || '').slice(-12); if (named.get(id) === sig) continue; named.set(id, sig);
      const [c, ink] = HUES[hash(id) % 8], n = nameOf(p);
      inst.WHO['u_' + id] = { who: n, mark: p.avatar ? '' : [...n].find((c) => /[^\p{Cc}\p{Cf}\p{M}\p{Z}]/u.test(c)) || '友', color: p.avatar ? 'url("' + p.avatar + '") center / cover no-repeat' : c, ink, job: '好友', tag: '', real: id };
    }
  }
  // ---------- 伺服器的一則 → 這一頁的一則 ----------
  const urls = new Map();
  const url = (id) => { if (!urls.has(id)) { urls.set(id, ''); mediaURL(id).then((u) => { urls.set(id, u); redraw(); }, () => {}); } return urls.get(id); };
  let rt = 0; const redraw = () => { if (!rt) rt = setTimeout(() => { rt = 0; inst.setState({}); }, 60); };
  const made = new WeakMap();
  function shape(m) {
    if (made.has(m)) return made.get(m);
    const p = { id: BASE + m.id, real: m.id, by: key(m.by), at: Date.parse(m.at), t: 'text', text: inside(m) ? '' : m.text || '', imgs: [], hide: [], seen: [], likes: m.likes.map(key),
      comments: m.comments.map((c) => ({ by: key(c.by), to: c.to ? key(c.to) : null, text: c.text, cid: c.id })), x: m, vis: m.see === 'private' ? 2 : 0 };
    made.set(m, p); return p;
  }
  const pics = (m) => m.media.filter((f) => String(f.mime || '').startsWith('image/')).map((f, i) => ({ url: url(m.data?.th?.[i] || f.id) }));
  function join(m, local) {   // 我的一則：把 AI 角色在本機那份上的讚與留言放回來
    const p = shape(m); if (!local) return p;
    return { ...p, lid: local.id, pinned: local.pinned, likes: [...p.likes, ...local.likes.filter((k) => k !== 'me')], comments: [...local.comments.map((c, i) => ({ ...c, li: i })), ...p.comments] };
  }
  const twins = () => { const t = new Map(); for (const p of inst.state.data.posts) if (p.fid) t.set(p.fid, p); return t; };
  const reals = () => { if (D.S.state === 'missing' || D.S.state === 'out') return []; const t = twins(); return D.S.ids.map((id) => D.S.rows.get(id)).filter(Boolean).map((m) => join(m, t.get(m.id))); };
  const find = (id) => { const m = D.S.rows.get(id - BASE); return m ? join(m, twins().get(m.id)) : null; };

  const orig = {}; for (const k of ['gPosts', 'gNew', 'post', 'pvm', 'renderVals', 'panelVals', 'sendRt', 'like', 'dbl', 'openView', 'toggleSave', 'delPost', 'openComp', 'refresh', 'overlayVals', 'say', 'react']) orig[k] = inst[k].bind(inst); if (openOld) orig.openComp = openOld;
  inst.gPosts = (gid) => {
    if (gid === 'real') return faces(reals());
    const list = orig.gPosts(gid === 'ai' ? 'all' : gid); if (gid === 'ai') return list; if (gid !== 'all') return list;
    const mine = reals(), have = new Set(mine.map((p) => p.real)); return [...faces(mine), ...list.filter((p) => !p.fid || !have.has(p.fid))];
  };
  const faces = (list) => (inst.state.mode === 'album' || inst.state.mode === 'imm' ? list.slice(0, 60).map((p) => ({ ...p, imgs: p.x.type === 'image' || p.x.type === 'oc' || p.x.type === 'article' || p.x.type === 'music' ? pics(p.x) : [] })) : list);
  inst.gNew = (gid) => (gid === 'real' ? (D.S.badge.feed ? 1 : 0) : gid === 'ai' ? 0 : orig.gNew(gid));
  inst.post = (id) => (id >= BASE ? find(id) : orig.post(id));
  // AI 角色不替真人說話，也不在真人的動態底下出現
  inst.say = (id, by, ...a) => (id >= BASE || /^u_/.test(String(by)) ? undefined : orig.say(id, by, ...a));
  inst.react = (id, by, ...a) => (id >= BASE || /^u_/.test(String(by)) ? undefined : orig.react(id, by, ...a));
  inst.like = (id) => (id >= BASE ? D.like(id - BASE).catch(fail) : orig.like(id));
  inst.dbl = (id) => { if (id < BASE) return orig.dbl(id); const m = D.row(id - BASE); if (!m) return; if (!m.liked) D.like(id - BASE, true).catch(fail); inst.setState({ burst: null }); inst.later(20, () => inst.setState({ burst: id })); clearTimeout(inst._bt); inst._bt = inst.later(1100, () => inst.setState({ burst: null })); };
  inst.toggleSave = (id) => { if (id < BASE) return orig.toggleSave(id); const m = D.row(id - BASE); if (!m) return; D.keepIt(m.id, !m.kept).then(() => inst.flash(m.kept ? '已取消收藏' : '已收藏'), fail); };
  inst.openView = (p, i) => { if (!p.real) return orig.openView(p, i); const L2 = p.x.media.filter((f) => String(f.mime || '').startsWith('image/')); view(L2.map((f, j) => ({ src: () => mediaURL(f.id), text: p.x.data?.caps?.[j] || '' })), i); };
  let toComment = null;
  const reply = (p, c) => { toComment = c?.cid ?? null; inst.openReply(p.id, c ? c.by : null); };
  inst.sendRt = () => {
    const s = inst.state, r = s.reply; if (!r || r.id < BASE) return orig.sendRt();
    const text = String(s.rtext || '').trim(), p = find(r.id); if (!text || !p) return;
    if (r.to && r.to !== 'me' && !/^u_/.test(r.to) && p.lid) { Object.assign(s, { reply: { id: p.lid, to: r.to } }); return orig.sendRt(); }   // 回覆 AI 角色：只留在本機那一份
    inst.setState({ reply: null, rtext: '', rcur: 0, emo: false, kbT: '', kb: { ...s.kb, on: false, panel: '' } });
    D.say(p.real, text, r.to ? toComment : null).catch((e) => { inst.setState({ reply: r, rtext: text, rcur: text.length }); fail(e); });
  };
  // ---------- 一張卡片 ----------
  inst.pvm = (p, o) => {
    const v = orig.pvm(p, o); if (!p.real) return v;
    const m = p.x, own = p.by === 'me', tap = (c) => () => (c.li != null ? (c.by === 'me' ? inst.setState({ sheet: 'delcm', arg: { id: p.lid, ci: c.li } }) : reply(p, c)) : c.by === 'me' ? menuSay(p, c) : reply(p, c));
    const cs = p.comments.slice(o?.compact ? -2 : -5), at = v.comments.length - cs.length;   // 時間線只放最近幾則，不然一張卡會有好幾個畫面高
    return Object.assign(v, { x: m, hasX: m.type !== 'text', hasImgs: false, isImg: false, place: m.data?.place || '', hasPlace: !!m.data?.place, hasVis: own ? m.see !== 'friends' || m.held : !!m.called || m.open, visTxt: own ? (m.held ? '審核中' : D.SEE[m.see]) : m.called ? '提醒你看' : '公開',
      time: v.time + (m.edited ? '・已編輯' : ''), menu: () => menu(p), face: () => person(m.by), share: () => share(p), saved: !!m.kept, savedOn: String(!!m.kept), cm: () => reply(p, null),
      comments: cs.map((c, i) => ({ ...v.comments[at + i], tap: tap(c) })), cmMore: p.comments.length > cs.length, cmAll: () => open('moment', { id: m.id }), ...(own ? mineFace() : {}), ...(m.co?.length ? { who: joined(m) } : {}), avc: own ? '' : 'mvx-real',
      ibg: p.imgs[0]?.url ? 'url("' + p.imgs[0].url + '") center / cover no-repeat' : m.type === 'mood' ? 'linear-gradient(165deg,' + m.data.a + ',' + m.data.b + ')' : v.ibg });
  };
  /** 共同動態：名字寫每一位作者 */
  const joined = (m) => { const l = [m.by, ...m.co].map((k) => nameOf(k === pid() ? L.me?.() || D.who(k) : D.who(k))); return l.length > 2 ? l[0] + '、' + l[1] + ' 等 ' + l.length + ' 人' : l.join('、'); };
  /** 我發給好友的那一則，頭像和名字用好友看到的那一份 */
  const mineFace = () => { const a = L.me?.() || D.who(pid()), n = a.nickname || '我'; return { who: n, mark: a.avatar ? '' : [...n][0], color: a.avatar ? 'url("' + a.avatar + '") center / cover no-repeat' : HUES[hash(pid()) % 8][0], ink: HUES[hash(pid()) % 8][1] }; };
  // ---------- 選單 ----------
  const menuSay = (p, c) => brief(async (s) => { if ((await s.choose({ title: '我的留言', items: [{ id: 'cut', icon: 'trash', title: '刪除留言', bad: true }] })) === 'cut') await D.unsay(p.real, c.cid); });
  const menu = (p) => brief((s) => import('./menu.mjs').then((x) => x.momentMenu(s, p.x, { open: (k, q) => { box.classList.remove('bare'); return go(s, k, q); }, local: p.lid ? () => orig.delPost(p.lid) : null })));
  const share = (p) => brief((s) => import('./menu.mjs').then((x) => x.sendMoment(s, p.x)));
  // ---------- 發布 ----------
  let turn = 0;
  inst.openComp = (preset) => {
    const old = inst.__plain || preset?.ref != null || OLD.has(preset?.t) || preset?.vis;   // 這幾種一定用原本的發布器，不用等
    if (!old && D.S.state === 'idle' && !D.S.error && !preset?.waited) {
      // 還不知道開哪一個，等一下。連點兩下只算最後一次；等的時候已經打開了（例如點了草稿）就不再開，不然會把寫到一半的清掉
      const t = Date.now(), me = ++turn, had = inst.state.comp, look = () => { if (me !== turn || (!had && inst.state.comp)) return; if (D.S.state !== 'idle' || D.S.error || Date.now() - t > 2500) inst.openComp({ ...preset, waited: true }); else setTimeout(look, 80); };
      look(); return;
    }
    if (preset?.waited) { const { waited, ...rest } = preset; preset = Object.keys(rest).length ? rest : undefined; }
    if (old || D.S.state === 'missing' || D.S.state === 'out') return orig.openComp(preset);
    open('compose', { type: preset?.game ? 'game' : preset?.t === 'story' ? 'story' : 'post', data: preset?.game ? { ...preset.game, from: 'app' } : undefined, text: preset?.game ? '' : preset?.text || '', photos: (preset?.game ? [] : preset?.imgs || []).map((x) => x.d).filter(Boolean), old: (t) => { shut(); setTimeout(() => orig.openComp(t ? { t } : undefined), 200); } });
  };
  inst.refresh = () => { D.soon(); return orig.refresh(); };
  const drain = listenAI(inst);
  // ---------- 整頁 ----------
  const IC = { box: 'M4 13V8.5A4.5 4.5 0 0 1 8.5 4H16a4 4 0 0 1 4 4v9H4v-4M4 17h8.8V8.4A4.4 4.4 0 0 0 8.4 4M9.5 17v3.5M16 8h-3', two: 'M8.5 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM15.5 11a3 3 0 1 0 0-6M3 19a5.5 5.5 0 0 1 11 0M16.5 13.8A5.5 5.5 0 0 1 21 19', book: 'M12 6.5C10 5 7 4.6 3.5 5v13c3.500-.4 6.500 0 8.500 1.500 2-1.500 5-1.900 8.500-1.500V5C17 4.600 14 5 12 6.500zM12 6.500v13', keep: 'M7 4h10v16l-5-4-5 4z', real: 'M9 11a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 20a6.5 6.5 0 0 1 13 0M16 4.3a3.5 3.5 0 0 1 0 6.4M18.5 14.2a6.5 6.5 0 0 1 3 5.8', ai: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z' };
  inst.renderVals = () => {
    names(); const s = inst.state, out = orig.renderVals(), ok = D.S.state === 'ok' || D.S.state === 'old'; if (!ok) return out;
    const chip = (id, n) => { const nw = inst.gNew(id); return { id, n, ic: IC[id], on: String(s.grp === id && s.filter === 'all'), nw: nw || '', hasNw: false, lp: () => null, lpE: () => inst.lpEnd(), go: () => { inst.setState({ grp: id, filter: 'all' }); if (s.mode === 'time' && s.grp !== id) inst.toPosts(); } }; };
    out.gchips = [out.gchips[0], chip('real', '好友'), chip('ai', 'AI 角色'), ...out.gchips.slice(1)];
    if (s.grp === 'real' || s.grp === 'ai') out.feedHead = { ...out.feedHead, on: true, n: s.grp === 'real' ? '好友' : 'AI 角色' };
    if (s.grp === 'real' && out.empty) out.emptyTxt = '還沒有好友的動態';
    // 限時：有新的排前面
    const by = new Map(); for (const x of D.S.stories) { if (!by.has(x.by)) by.set(x.by, []); by.get(x.by).push(x); }
    const RING = 'conic-gradient(from 200deg, var(--acc), var(--acc2), var(--acc))', rows = [...by].filter(([id]) => id !== pid()).map(([id, l]) => ({ id, l, done: l.every((x) => x.seen) })).sort((a, b) => a.done - b.done || b.l.at(-1).id - a.l.at(-1).id);
    out.stories = [...rows.map(({ id, done, l }) => ({ ...inst.face('u_' + id), ring: done ? 'color-mix(in srgb, var(--ink) 16%, transparent)' : RING, n: l.length, go: () => open2(id) })), ...out.stories]; out.hasStories = out.stories.length > 0;
    const own = by.get(pid()); out.myStory = () => (own ? open2(pid()) : inst.openComp({ t: 'story' })); if (own) out.me = { ...out.me, ring: RING };
    out.t = { ...out.t, unread: (out.t.unread || 0) + D.S.badge.notes, hasUn: (out.t.unread || 0) + D.S.badge.notes > 0, notes: openNotes };
    if (out.pc?.acts) { out.pc.acts = out.pc.acts.map((a) => (a.n === '消息' ? { ...a, go: out.t.notes, badge: out.t.unread, hasB: out.t.hasUn } : a)); if (D.S.desk) { const k = D.S.desk, more = (n, ic, key, p, c) => ({ n, ic, go: () => open(key, p), badge: c || 0, hasB: c > 0 }); out.pc.acts.push(more('匿名箱', IC.box, 'anon', {}, k.anon + k.back), more('共同動態', IC.two, 'joint', { list: true }, k.joint), more('年度回顧', IC.book, 'review'), more('收藏', IC.keep, 'wall', { kept: true })); } }
    if (out.pc?.stats) { const L1 = reals().filter((p) => p.by === 'me'), lone = L1.filter((p) => !p.lid); out.pc.stats = [{ ...out.pc.stats[0], l: 'AI 角色' }, { ...out.pc.stats[1], n: out.pc.stats[1].n + lone.length }, { ...out.pc.stats[2], n: out.pc.stats[2].n + L1.reduce((a, p) => a + p.x.likes.length, 0) }]; }
    if (!out.hasMore && D.S.next && s.grp !== 'ai' && s.filter === 'all') { out.hasMore = true; const more = out.loadMore; out.loadMore = () => { more(); D.more().catch(fail); }; }
    if (D.S.state === 'ok' && D.S.badge.feed && s.mode === 'time' && !hiddenNow()) seenSoon();
    return out;
  };
  const openNotes = () => { inst.setState({ panel: 'notes' }); inst.setData((x) => Object.assign({}, x, { unread: 0 })); loadNotes(); };
  const open2 = (id) => over((s) => import('./story.mjs').then((x) => x.openStories(s, { by: id })));
  const hiddenNow = () => L.hidden?.() ?? document.hidden;
  let st = 0; const seenSoon = () => { if (!st) st = setTimeout(() => { st = 0; if (!hiddenNow() && D.S.badge.feed) D.read(Math.max(...D.S.ids, D.S.badge.feed.id)); }, 1500); };
  // ---------- 通知：和 AI 角色的放在同一個面板 ----------
  let notes = [], cleared = 0; const CLR = () => 'warmth.acct.social.moments-clr.' + uid(); try { cleared = +localStorage.getItem(CLR()) || 0; } catch { /* 沒有就全部顯示 */ }
  const loadNotes = () => D.notes().then((r) => { notes = r.list; if (notes[0]) D.read(null, notes[0].id); names(); inst.setState({}); }).catch(() => {});
  const SAID = { mention: '提醒你看這則動態', ask: '向你提問', answer: '回答了你的提問', joint: '發布了你們的共同動態' };
  inst.panelVals = () => {
    const o = orig.panelVals(); if (!o.pn.notes) return o; const d = inst.state.data, at = d.notes.filter((n) => n.rel || !d.cfg.onlyMe).map((n) => n.at);
    const mine = notes.filter((n) => n.id > cleared).map((n) => ({ ...inst.face('u_' + n.by), at: Date.parse(n.at), like: n.kind === 'like', isText: n.kind !== 'like', text: n.kind === 'reply' ? '回覆你：' + (n.text || '') : SAID[n.kind] || n.text || '', kw: false, time: time.ago(n.at), thumb: n.pic ? '' : (n.line || '').slice(0, 8), thumbBg: n.pic && url(n.pic) ? 'url("' + url(n.pic) + '") center / cover no-repeat' : 'color-mix(in srgb, var(--ink) 6%, transparent)', go: () => { inst.setState({ panel: '' }); open('moment', { id: n.moment, comment: n.comment }); } }));
    const all = [...mine, ...o.pn.nlist.map((n, i) => ({ ...n, at: at[i] || 0 }))].sort((a, b) => b.at - a.at), clr = o.pn.clr;
    o.pn = { ...o.pn, nlist: all, noNotes: !all.length, clr: () => { cleared = Math.max(cleared, ...notes.map((n) => n.id), 0); try { localStorage.setItem(CLR(), String(cleared)); } catch { /* 這次有效就好 */ } clr(); } }; return o;
  };

  // ---------- 個人頁：動態、收藏也把真人的放進來 ----------
  let keptOnce = false;
  inst.overlayVals = () => {
    const o = orig.overlayVals(), s = inst.state, ok = D.S.state === 'ok' || D.S.state === 'old'; if (!ok || s.page !== 'me' || !o.pg) return o; const at = (p) => p.at, vm = (p, i) => inst.pvm(p, { compact: true, i });
    if (s.ptab === 'posts') { const mine = reals().filter((p) => p.by === 'me'), have = new Set(mine.map((p) => p.real)), all = [...mine, ...inst.state.data.posts.filter((p) => p.by === 'me' && !have.has(p.fid) && window.WarmthMomentsStories.isCurrent(p, Date.now()))].sort((a, b) => at(b) - at(a)); o.pg.posts = all.map(vm); o.pg.noPosts = !all.length; }
    if (s.ptab === 'saved') { if (!keptOnce) { keptOnce = true; setTimeout(() => D.kept().then(redraw, () => { keptOnce = false; })); } const k = [...D.S.rows.values()].filter((m) => m.kept).sort((a, b) => b.id - a.id).map((m) => vm(join(m, twins().get(m.id)))); o.pg.saved = [...k, ...o.pg.saved]; o.pg.noSaved = !o.pg.saved.length; }
    return o;
  };
  D.on(redraw); let stop = null;
  W.onVisibility((yes) => { if (yes && !stop) { stop = D.start(); drain(); } else if (!yes && stop) { stop(); stop = null; } });
  if (!stop && !document.hidden) stop = D.start();
  route(); addEventListener('hashchange', route); document.addEventListener('wos:shown', route);
  function route() {   // Moments.dc.html#moment=12、#compose、#compose=game；或別頁留在 sessionStorage 的內容
    const [k, v] = decodeURIComponent(location.hash.slice(1)).split('=');
    if ((k === 'moment' || k === 'm') && v) { history.replaceState(null, '', location.pathname + location.search); open('moment', { id: +v }); } else if (k === 'compose') { history.replaceState(null, '', location.pathname + location.search); open('compose', { type: v || 'post' }); }
    try { const j = JSON.parse(sessionStorage.getItem('warmth.moments.card') || 'null'); if (j && Date.now() - j.t < 120000) { sessionStorage.removeItem('warmth.moments.card'); open('compose', j.card); } } catch { /* 內容不對就不開 */ }
  }
  inst.__moments = { open, over, D };   // 測試與其他檔案用
  // 好友（和我自己）戴著的頭像框：動態卡片上的頭像
  import('../profile/wear.mjs').then((m) => m.wearFaces(root(), 'article[data-moment] .ch > .av', (el) => D.S.rows.get(el.closest('article').dataset.moment - BASE)?.by)).catch(() => {});
  import('../profile/homecover.mjs').then((m) => { m.moments(inst, redraw); redraw(); }).catch(() => {});   // 頂部封面和個人主頁同一張
}
export { gist };
