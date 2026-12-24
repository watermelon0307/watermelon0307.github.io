// 轉發：一則、多選逐條、合併成一張「聊天記錄」。內容由伺服器用編號去抄（warmth_link_forward），這裡只給編號與要傳給誰。
// 紅包、轉帳、系統訊息、聯機邀請不能轉。點開聊天記錄是一頁唯讀的（X.openBundle），裡面的聊天記錄可以再打開。
import { h, icon, name, waiting, broken, time, pic } from '../social/kit.mjs';
import { rpc, uuid, gist } from '../social/net.mjs';
import { pickRooms } from '../social/share.mjs';

const CAN = ['text', 'voice', 'asset', 'image', 'sticker', 'bot', 'card'];

export default function (X) {
  const { L, S } = X;

  // ---------- 傳給誰 ----------
  /** forward(訊息們, 合併?)；回傳送成了幾個聊天室 */
  async function forward(ms, merge = false) {
    const stage = X.sheets(), ids = ms.map((m) => m.id), to = await pickRooms(stage, { title: merge ? '合併轉發' : ids.length > 1 ? '逐條轉發' : '轉發', note: true }); if (!to) return 0;
    X.toast('傳送中…');
    try {
      const r = await rpc('forward', { p_ids: ids, p_rooms: to.map((x) => x.id), p_merge: merge, p_note: to.note || '', p_client: uuid() });
      const bad = r.rooms.filter((x) => !x.ok), nm = (id) => to.find((x) => x.id === id)?.name || '聊天';
      if (bad.length) X.toast('「' + nm(bad[0].room) + '」沒有送出：' + bad[0].why); else X.toast(r.n > 1 ? '已傳給 ' + r.n + ' 個聊天' : '已傳給 ' + to[0].name);
      if (to.some((x) => x.id === S.chat?.id)) S.chat.watcher?.now();
      return r.n;
    } catch (e) { if (e.code === 'MISSING') X.toast('伺服器還在更新，晚一點再試'); else X.fail(e); return 0; }
  }
  X.forward = forward;
  X.menu(({ C, m, push }) => {
    if (!CAN.includes(m.kind)) return;
    push('轉發', () => forward([m]), { id: 'forward', icon: 'forward' });
    if (m.room === C.id) push('多選', async () => { if (await X.uncover(C, m)) start(C, m); }, { id: 'pick', icon: 'list-checks' });
  });

  // ---------- 多選 ----------
  function start(C, m) {
    X.setPanel(''); C.picking = new Set([m.id]); X.main.classList.add('lkc-picking');
    C.pickHead = h('div.lkc-pickhead', h('button.so-tb', { onclick: () => stop(C) }, '取消'), h('b'), h('span', { style: { width: '60px' } }));
    C.pickBar = h('div.lkc-pickbar'); X.main.append(C.pickHead, C.pickBar); C.dom.inp.blur(); X.paintList(); bar(C);
  }
  function stop(C) { if (!C?.picking) return; C.picking = null; X.main.classList.remove('lkc-picking'); C.pickHead?.remove(); C.pickBar?.remove(); X.paintList(); }
  const chosen = (C) => C.msgs.filter((m) => C.picking.has(m.id) && !m.recalled);
  function bar(C) {
    const n = C.picking.size; C.pickHead.children[1].textContent = '已選 ' + n + ' 則';
    const go = (merge) => async () => { const ms = chosen(C); if (await forward(ms, merge)) stop(C); };
    const items = [['轉發', 'forward', go(false)], ['合併轉發', 'layers', go(true)],
      ['收藏', 'star', async () => { const ids = chosen(C).map((m) => m.id); try { await rpc('favorite', { p_ids: ids }); X.toast('已收藏 ' + ids.length + ' 則'); X.reloadMine(C); stop(C); } catch (e) { X.fail(e); } }],
      ['複製', 'copy', () => { const t = chosen(C).filter((m) => m.body && ['text', 'bot', 'voice'].includes(m.kind)).map((m) => (m.kind === 'bot' ? m.meta.name : X.memName(m.sender)) + '：' + m.body).join('\n'); if (!t) return X.toast('選到的訊息沒有文字'); X.copyText(t); stop(C); }]];
    if (X.shotOf) items.push(['長圖', 'image', () => { const ms = chosen(C); stop(C); X.shotOf(C, ms); }]);
    C.pickBar.replaceChildren(...items.map(([label, ic, fn]) => h('button', { disabled: !n, onclick: fn }, icon(ic, 22), h('span', label))));
  }
  X.onBack((look) => { if (!S.chat?.picking) return null; if (!look) stop(S.chat); return true; });
  X.on('close', (C) => { X.main.classList.remove('lkc-picking'); C.picking = null; C.pickHead?.remove(); C.pickBar?.remove(); });
  X.salt((m, C) => (C.picking ? (C.picking.has(m.id) ? 'on' : 'off') : ''));
  X.look((node, m, C) => {
    if (!C.picking || !node.classList.contains('lk-msg')) return; const can = m.id && CAN.includes(m.kind), on = C.picking.has(m.id);
    node.prepend(h('span.so-check.lkc-check', { class: [on && 'on', !can && 'no'] }, icon('check')));
    if (can) { node.setAttribute('role', 'checkbox'); node.setAttribute('aria-checked', String(on)); node.tabIndex = 0; }
  });
  X.root.addEventListener('click', (e) => {   // 多選的時候，點哪裡都是勾那一則，不會打開圖片或紅包
    const C = S.chat; if (!C?.picking || !C.dom?.list.contains(e.target)) return; e.preventDefault(); e.stopImmediatePropagation();
    const id = Number(e.target.closest('.lk-msg')?.dataset.id), m = id && C.msgs.find((x) => x.id === id); if (!m || !CAN.includes(m.kind)) return;
    if (C.picking.has(id)) C.picking.delete(id); else if (C.picking.size >= 100) { X.toast('一次最多 100 則'); return; } else C.picking.add(id);
    C.atBottom = false; X.paintList(); bar(C);
  }, true);

  // ---------- 聊天記錄卡片 ----------
  X.card('card:merge', (m) => { const c = m.meta.card; return bundleCard(c, { 'data-a': m.pending ? 'noop' : 'bundle', 'data-menu': '1' }); });
  const bundleCard = (c, o) => h('button.lkc-merge', o, h('b', name(c.title)), h('span.ls', (c.lines || []).map((t) => h('span', { 'data-no-hans': '' }, gist(t)))), h('small', '聊天記錄', h('i', c.n + ' 則')));
  X.act('bundle', (b) => { const id = Number(b.closest('.lk-msg')?.dataset.id); if (id) X.over.open((stage) => openBundle(stage, { msg: id })); });
  X.openBundle = openBundle;

  function openBundle(stage, { msg, path = [], title } = {}) {
    return stage.push((v) => {
      v.title(title || '聊天記錄'); let d = null, err = null;
      const load = () => rpc('bundle', { p_msg: msg, p_path: path }).then((r) => { d = r; v.title(r.title, { sub: r.n + ' 則' }); v.redraw(); }, (e) => { err = e; v.redraw(); });
      const urls = new Map(); v.on(() => urls.forEach((p) => p.then((u) => URL.revokeObjectURL(u.url), () => {})));
      const file = (i) => { if (!urls.has(i)) urls.set(i, rpc('bundle_file', { p_msg: msg, p_i: i, p_path: path }).then((f) => ({ ...f, url: URL.createObjectURL(new Blob([Uint8Array.from(atob(f.data.replace(/\s/g, '')), (c) => c.charCodeAt(0))], { type: /^(image|audio|video)\//.test(f.mime) ? f.mime : 'application/octet-stream' })) }))); return urls.get(i); };
      const what = (r) => {
        const t = r.meta || {}, img = r.kind === 'image' || (r.kind === 'asset' && /^image\//.test(t.mime));
        if (r.child) return bundleCard({ title: t.title, lines: t.lines, n: t.n }, { onclick: () => openBundle(stage, { msg, path: [...path, r.child], title: t.title }) });
        if (img) return h('button.lkc-bimg', { style: { 'aspect-ratio': (t.w && t.h ? Math.max(.6, Math.min(1.8, t.w / t.h)) : 1.2).toFixed(2) }, 'aria-label': '看圖片', onclick: () => stage.viewer([{ src: () => file(r.i).then((f) => f.url) }]) }, pic(() => file(r.i).then((f) => f.url)));
        if (r.kind === 'sticker') return t.id && !t.img && X.stickerChar(t.id) ? h('span.lkc-bemo', X.stickerChar(t.id)) : h('span.lkc-bstk', pic(() => file(r.i).then((f) => f.url)));
        if (r.kind === 'asset') return h('button.lkc-file', { onclick: stage.run(async () => { const f = await file(r.i); if (/^audio\//.test(f.mime)) { new Audio(f.url).play(); return; } const a = h('a', { href: f.url, download: f.name || '附件' }); document.body.append(a); a.click(); a.remove(); }) }, icon(/^audio\//.test(t.mime) ? 'mic' : /^video\//.test(t.mime) ? 'film' : 'file', 22), h('span', h('b', name(t.name || '附件')), h('small', t.size ? Math.max(1, Math.round(t.size / 1024)) + ' KB' : '')));
        return h('div.bt', { 'data-no-hans': '' }, r.kind === 'voice' && icon('mic', 15), (r.kind !== 'voice' && X.each(X.ext.formats, r, S.chat)[0]) || r.body);
      };
      v.draw(() => {
        if (!d) return err ? broken(err, () => { err = null; v.redraw(); load(); }) : waiting();
        let day = ''; return h('div.lkc-bundle', d.rows.map((r, i) => { const k = time.dayKey(r.at), sep = k !== day; day = k; const same = !sep && i && d.rows[i - 1].name === r.name;
          return [sep && h('p.day', { key: 'd' + k }, time.fullDate(r.at)), h('div.bl', { key: 'r' + r.i, class: same && 'same' }, h('header', !same && h('b', name(r.name)), h('time', time.clock(r.at))), what(r))]; }));
      });
      load();
    });
  }
}
