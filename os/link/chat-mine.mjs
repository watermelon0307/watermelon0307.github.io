// 這個聊天室裡「只有我看得到」的東西：收藏、書籤、提醒、定時訊息、訊息串未讀。
// 伺服器一次給（warmth_link_mine），有變會收到 'mine' 通知；其他人不會知道我標了什麼。
//
//   C.mine = { favs:Set, books:Map(訊息→主題), reminds:[…], later:{ n, fail, next }, threads:[…] }；伺服器還沒更新時是 null
//   X.reloadMine(C)
import { h, icon, time, btn, input, row, list, field } from '../social/kit.mjs';
import { rpc, uuid } from '../social/net.mjs';

const old = (X, e) => { if (e?.code === 'MISSING') X.toast('伺服器還在更新，晚一點再試'); else X.fail(e); };
const HOUR = 36e5, at = (d, hh) => { const x = new Date(); x.setDate(x.getDate() + d); x.setHours(hh, 0, 0, 0); return x.getTime(); };
/** 選時間：幾個常用的，加上自己選。取消是 null。定時傳送與提醒共用 */
export async function pickTime(stage, { title, ok = '確定', value, extra, body } = {}) {
  const now = Date.now(), quick = [['一小時後', now + HOUR], now < at(0, 20) && ['今晚', at(0, 21)], ['明天早上', at(1, 9)], ['明天晚上', at(1, 21)]].filter(Boolean);
  const next = new Date(now + 2 * HOUR); next.setMinutes(0, 0, 0); let t = value || next.getTime(), err = '';
  const ref = { close: (v) => s.close(v) };   // body 在 sheet() 裡就會先畫一次，那時還沒有 s
  const s = stage.sheet({ title, body: () => [
    body && body(ref),
    !value && list(quick.map(([label, when]) => row({ key: label, title: label, value: time.at(when), chevron: false, onclick: () => s.close(when) }))),
    h('div', { style: { marginTop: value ? 0 : '20px' } }, field(value ? '時間' : '自選時間', input({ type: 'datetime-local', value: time.toInput(t), min: time.toInput(now), max: time.toInput(now + 365 * 864e5), oninput: (v) => { t = time.fromInput(v); err = ''; } }), { error: err })), extra && extra(ref)],
    foot: btn(ok, () => { if (!t || t < Date.now() + 30e3) { err = '這個時間已經過了'; s.redraw.now(); return; } s.close(t); }, { kind: 'main', block: true }) });
  const r = await s.done; return typeof r === 'number' ? r : null;
}

export default function (X) {
  const { L, S } = X;
  const load = async (C) => {
    const r = await L.rpc('mine', { p_room: C.id }).catch((e) => { if (e?.code !== 'MISSING') C.mineAgain = true; return null; });
    if (S.chat !== C || !r) return;
    C.mine = { favs: new Set(r.favs.map(Number)), books: new Map(Object.entries(r.books).map(([k, v]) => [Number(k), v])), reminds: r.reminds, later: r.later, threads: r.threads };
    X.emit('mine', C); X.paintHead(); X.paintList();
  };
  X.reloadMine = load;
  X.on('open', load);
  L.listen?.((topic, net) => { const C = S.chat; if (!C?.opened || net) return; if (topic === 'mine' || (topic === 'read' && C.mine?.threads.length) || (topic === 'room' && C.mine)) { clearTimeout(C.mineT); C.mineT = setTimeout(() => S.chat === C && load(C), topic === 'mine' ? 80 : 900); } });

  // ---------- 訊息旁的小記號 ----------
  const marks = (m, C) => { const M = C.mine; return [m.meta?.silent && ['bell-off', '靜音傳送'], M?.favs.has(m.id) && ['star', '已收藏'], M?.books.has(m.id) && ['bookmark', '已加書籤'], M?.reminds.some((r) => r.mid === m.id && r.state === 'wait') && ['clock', '已設提醒']].filter(Boolean); };
  X.salt((m, C) => (m.id ? marks(m, C).map((x) => x[0]).join() : m.meta?.silent ? 's' : ''));
  X.look((node, m, C) => {
    const a = marks(m, C); if (!a.length || m.kind === 'system') return; const col = node.querySelector('.lk-col'); if (!col) return;
    // 文字泡泡：記號貼在泡泡外側的下緣，不多佔一行；圖片、卡片：放在下面那一行
    const dots = h('span.lkc-marks', a.map(([ic, label]) => h('i', { role: 'img', 'aria-label': label, title: label }, icon(ic, 13)))), bub = col.querySelector(':scope > .lk-bub');
    if (bub) { bub.append(dots); dots.classList.add('side'); return; }
    let st = col.querySelector(':scope > .lk-st:last-child:not(.bad)'); if (!st) col.append(st = h('div.lk-st')); st.prepend(dots);
  });

  // ---------- 收藏 ----------
  X.menu(({ C, m, push }) => {
    if (!['text', 'voice', 'asset', 'image', 'sticker', 'bot', 'card'].includes(m.kind)) return;
    const on = C.mine?.favs.has(m.id);
    push(on ? '取消收藏' : '收藏', async () => { await X.manage(m.id, on ? 'unsave' : 'save'); if (C.mine) { if (on) C.mine.favs.delete(m.id); else C.mine.favs.add(m.id); } X.touch(m); X.toast(on ? '已取消收藏' : '已收藏'); }, { id: 'favorite', icon: 'star' });
    push('提醒', () => remind(C, m), { id: 'remind', icon: 'clock' });
    push('書籤', () => bookmark(C, m), { id: 'bookmark', icon: 'bookmark' });
  });

  // ---------- 書籤 ----------
  async function bookmark(C, m) {
    const stage = X.sheets(); let topics = null, err = null; const has = C.mine?.books.has(m.id), cur = C.mine?.books.get(m.id) || '';
    const save = async (topic) => { await rpc('bookmark', { p_msg: m.id, p_topic: topic || null }); C.mine?.books.set(m.id, topic || ''); X.touch(m); s.close(); X.toast('已加書籤'); };
    const add = stage.run(async () => { const name = await stage.ask({ title: '新的主題', placeholder: '例如 旅行', max: 20, allowEmpty: false, ok: '建立' }); if (!name) return; const t = await rpc('topic', { p_name: name, p_id: uuid() }); await save(t.id); });
    const mark = (id) => has && cur === id && icon('check', 'mark');
    const s = stage.sheet({ title: '加書籤', body: () => (err ? h('p.so-lead', err) : [
      list(row({ key: 'none', icon: 'bookmark', title: '未分類', chevron: false, end: mark(''), onclick: stage.run(() => save('')) }),
        (topics || []).map((t) => row({ key: t.id, icon: 'folder', title: t.name, chevron: false, end: mark(t.id), onclick: stage.run(() => save(t.id)) })),
        row({ key: 'new', icon: 'plus', title: '新增主題', chevron: false, onclick: add })),
      has && h('div', { style: { marginTop: '14px' } }, btn('移除書籤', stage.run(async () => { await rpc('bookmark', { p_msg: m.id, p_on: false }); C.mine?.books.delete(m.id); X.touch(m); s.close(); X.toast('已移除書籤'); }), { kind: 'bad', block: true }))]) });
    try { topics = (await rpc('bookmarks', { p_room: C.id })).topics; } catch (e) { err = e.code === 'MISSING' ? '伺服器還在更新，晚一點再試。' : e.message; } s.redraw();
  }

  // ---------- 提醒 ----------
  async function remind(C, m) {
    const stage = X.sheets(), was = C.mine?.reminds.find((r) => r.mid === m.id);
    const off = async () => { await rpc('remind', { p_msg: m.id }); await load(C); X.toast('已取消提醒'); };
    const due = await pickTime(stage, { title: '提醒', ok: '設定提醒', extra: (s) => [
      list(X.mini && row({ key: 'todo', icon: 'list-checks', title: '改成共同待辦', onclick: () => { s.close(); toTodo(m); } }), was && row({ key: 'off', icon: 'bell-off', title: '取消提醒', value: time.at(was.due), chevron: false, bad: true, onclick: stage.run(async () => { await off(); s.close(); }) }))].map((x) => h('div', { style: { marginTop: '16px' } }, x)) });
    if (!due) return;
    try { await rpc('remind', { p_msg: m.id, p_due: new Date(due).toISOString() }); X.toast(time.at(due) + ' 提醒你'); await load(C); } catch (e) { old(X, e); }
  }
  /** 開共同待辦，把這句話放進輸入框；要不要加由使用者決定（加了大家都看得到） */
  function toTodo(m) { X.mini('todo', null, () => { const box = X.over.stage?.top?.el.querySelector('.mi-quick input'); if (box) { box.value = X.summary(m).slice(0, 120); box.focus(); } }); }

  // 到時間的提醒、有新回覆的訊息串：頂列下面，只有自己看得到
  X.head((C) => {
    const M = C.mine; if (!M) return null; const out = [];
    for (const r of M.reminds.filter((r) => r.state === 'due').slice(0, 2)) out.push(h('div.lkc-note', { key: r.id }, icon('bell-ring', 18),
      h('button', { onclick: () => { done(C, r); if (r.thread) X.openThread?.({ id: r.thread }); else X.locate(r.mid).catch(X.fail); } }, h('small', '提醒' + (r.who ? '・' + r.who : '')), h('b', r.text || '原訊息已收回')),
      h('button.so-ib', { 'aria-label': '完成提醒', onclick: () => done(C, r) }, icon('check', 20))));
    if (M.threads.length) { const n = M.threads.reduce((a, t) => a + t.unread, 0), one = M.threads.length === 1; out.push(h('div.lkc-note', { key: 'th' }, icon('messages', 18), h('button', { onclick: () => (one ? X.openThread?.({ id: M.threads[0].id }) : X.openThreads?.()) }, h('small', one ? '訊息串' : M.threads.length + ' 個訊息串'), h('b', n + ' 則新回覆')), icon('chevron-right', 16))); }
    return out;
  });
  const done = async (C, r) => { C.mine.reminds = C.mine.reminds.filter((x) => x !== r); X.paintHead(); try { await rpc('remind', { p_msg: r.mid }); } catch (e) { X.fail(e); } };
}
