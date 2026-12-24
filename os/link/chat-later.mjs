// 長按送出鈕：定時傳送、靜音傳送、常用回覆。也在這裡：定時訊息清單、常用回覆的整理、跨裝置草稿。
// 定時訊息存在伺服器（warmth_link_later*），時間到了由伺服器送，手機關著也會送；送之前重新檢查好友與封鎖，送不出去會說原因。
// 常用回覆在 prefs 'templates'：[{ id, t }]；字裡的 {名字} {日期} {時間} 用的時候換成對方的名字、今天、現在。
// 草稿在 prefs 'draft:<聊天室>'：{ t }；這台裝置自己的那份（link.js 的 sessionStorage）優先。
import { h, icon, btn, name, row, list, empty, area, field, finder, time, waiting, broken, iconBtn } from '../social/kit.mjs';
import { rpc, uuid, prefs, gist } from '../social/net.mjs';
import { pickTime } from './chat-mine.mjs';

const TOKENS = [['{名字}', '對方名字'], ['{日期}', '今天日期'], ['{時間}', '現在時間']];

export default function (X) {
  const { S } = X, d = (t) => time.at(t);

  // ---------- 送出鈕：點一下送出，長按或右鍵開選單 ----------
  X.on('composer', (C) => {
    const b = C.dom.comp.querySelector('.lk-send'); let t = 0, held = false;
    const openMenu = () => { held = true; navigator.vibrate?.(8); menu(C, b); };
    b.addEventListener('pointerdown', (e) => { held = false; if (e.button) return; clearTimeout(t); t = setTimeout(openMenu, 450); });
    for (const ev of ['pointerup', 'pointercancel', 'pointerleave']) b.addEventListener(ev, () => clearTimeout(t));
    b.addEventListener('contextmenu', (e) => { e.preventDefault(); clearTimeout(t); if (!held) openMenu(); });
    b.addEventListener('click', (e) => { if (held) { held = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    b.setAttribute('aria-haspopup', 'menu');
    // 輸入框空著的時候，右邊有一顆常用回覆
    if (!C.dom.quick) { C.dom.quick = h('button.lkc-quick', { 'aria-label': '常用回覆', onclick: () => quick(C) }, icon('zap', 19));
      if (C.dom.inp.classList.contains('cr-input')) { C.dom.quick.classList.add('stkbtn', 'tpbtn'); C.dom.inp.after(C.dom.quick); }   // 跟著聊天主題：跟私聊輸入列的小按鈕同一種
      else { const box = h('div.lkc-inbox'); C.dom.inp.replaceWith(box); box.append(C.dom.inp, C.dom.quick); } }
    strip(C); fromCloud(C);
  });
  function menu(C, b) {
    const txt = C.dom.inp.value.trim(), ok = txt && !C.editing && !C.toGuest;   // 點名角色要在送出的當下核對授權，不能排時間
    X.sheets().menu(b, [ok && { icon: 'clock', label: '定時傳送', run: () => schedule(C) }, ok && { icon: 'bell-off', label: '靜音傳送', run: () => { C.silent = true; X.sendText(); C.silent = false; } },
      !C.toGuest && { icon: 'zap', label: '常用回覆', run: () => quick(C) }, { icon: 'timer', label: '定時訊息', sub: C.mine?.later.n ? C.mine.later.n + ' 則' : '', run: () => X.over.open((stage) => openLater(stage, C)) }]);
  }
  X.before((C, out) => { if (C.silent) out.meta.silent = true; });

  // ---------- 定時傳送 ----------
  async function schedule(C) {
    const body = C.dom.inp.value.trim(), meta = C.reply ? { reply: C.reply } : {}, due = await pickTime(X.sheets(), { title: '定時傳送', ok: '排定傳送' }); if (!due || S.chat !== C) return;
    try {
      await rpc('later_set', { p_id: uuid(), p_room: C.id, p_body: body, p_due: new Date(due).toISOString(), p_meta: meta });
      C.dom.inp.value = ''; X.draft(C, ''); C.reply = null; X.paintReply(C); X.grow(); X.toast(d(due) + ' 送出'); X.reloadMine(C);
    } catch (e) { if (e.code === 'MISSING') X.toast('定時傳送還沒開通'); else X.fail(e); }
  }
  /** 輸入框上面一條：還有幾則會自己送出、哪一則沒送成 */
  function strip(C) {
    const at = C.dom?.comp, l = C.mine?.later; if (!at) return; let el = C.dom.later;
    if (!l || (!l.n && !l.fail)) { el?.remove(); C.dom.later = null; return; }
    if (!el) { el = C.dom.later = h('button.lkc-later', { onclick: () => X.over.open((stage) => openLater(stage, C)) }); at.before(el); }
    el.classList.toggle('bad', !!l.fail);
    el.replaceChildren(icon(l.fail ? 'circle-alert' : 'clock', 16), h('span', l.fail ? l.fail + ' 則定時訊息沒有送出' : l.n + ' 則定時訊息・' + d(l.next)), icon('chevron-right', 15));
  }
  X.on('mine', strip);
  function openLater(stage, C) {
    stage.push((v) => {
      v.title('定時訊息'); let rows = null, err = null;
      const load = () => rpc('later', { p_room: C.id }).then((r) => { rows = r; v.redraw(); }, (e) => { err = e; v.redraw(); });
      const off = X.L.listen?.((topic, net) => { if (topic === 'mine' && !net) load(); }); v.on(off);
      const edit = async (x) => {
        let body = x.body; const t = await pickTime(stage, { title: x.state === 'fail' ? '重新排定' : '修改', ok: '儲存', value: Math.max(new Date(x.due).getTime(), Date.now() + 36e5 * (x.state === 'fail' ? 1 : 0)),
          body: () => h('div', { style: { marginBottom: '20px' } }, field('內容', area({ value: body, max: 2000, rows: 2, oninput: (s) => { body = s; } }))) });
        if (!t || !body.trim()) return; try { await rpc('later_set', { p_id: x.id, p_room: C.id, p_body: body.trim(), p_due: new Date(t).toISOString(), p_meta: x.meta }); await load(); X.reloadMine(C); } catch (e) { stage.fail(e); }
      };
      const drop = async (x) => { rows = rows.filter((y) => y !== x); v.redraw(); try { await rpc('later_drop', { p_id: x.id }); X.reloadMine(C); stage.toast('已取消', { action: { label: '復原', run: () => rpc('later_set', { p_id: x.id, p_room: C.id, p_body: x.body, p_due: x.due, p_meta: x.meta }).then(load, stage.fail.bind(stage)) } }); } catch (e) { stage.fail(e); load(); } };
      const now = async (x) => { try { await X.L.send(C.id, 'text', x.body, x.meta, 'later:' + x.id); await rpc('later_drop', { p_id: x.id }); await load(); X.reloadMine(C); C.watcher?.now(); stage.toast('已送出'); } catch (e) { stage.fail(e); } };
      v.draw(() => {
        if (!rows) return err ? broken(err, () => { err = null; v.redraw(); load(); }) : waiting();
        if (!rows.length) return empty({ icon: 'clock', title: '沒有定時訊息', text: '打好字，長按送出鈕就能排定。' });
        return h('div.lkc-sched', rows.map((x) => h('article', { key: x.id, class: x.state === 'fail' && 'bad' },
          h('header', h('b', time.clock(x.due)), h('span', time.day(x.due)), h('button.so-ib', { 'aria-label': '更多', onclick: (e) => stage.menu(e.currentTarget, [{ icon: 'pencil', label: x.state === 'fail' ? '重新排定' : '修改', run: () => edit(x) }, { icon: 'send', label: '現在送出', run: () => now(x) }, { icon: 'trash', label: '取消', bad: true, run: () => drop(x) }]) }, icon('more'))),
          h('p', { 'data-no-hans': '' }, gist(x.body)), x.meta?.silent && h('small', '靜音傳送'), x.state === 'fail' && h('small.why', '沒有送出：' + x.why))));
      });
      load();
    });
  }
  X.act('later-list', () => X.over.open((stage) => openLater(stage, S.chat)));
  X.tool?.({ id: 'later', label: '定時訊息', icon: 'clock', run: () => { X.setPanel(''); X.over.open((stage) => openLater(stage, S.chat)); } });
  X.tool?.({ id: 'quick', label: '常用回覆', icon: 'zap', run: () => { X.setPanel(''); quick(S.chat); } });

  // ---------- 常用回覆 ----------
  const DEFAULT = ['好，我晚點回你', '在路上了，等我一下', '{名字}，今天辛苦了'].map((t, i) => ({ id: 'd' + i, t }));
  const all = () => prefs.peek('templates', DEFAULT);
  const fill = (C, t) => t.replaceAll('{名字}', C.info?.kind === 'direct' ? X.chatTitle() : '大家').replaceAll('{日期}', time.date(Date.now())).replaceAll('{時間}', time.clock(Date.now()));
  async function quick(C) {
    if (!C?.dom) return; const stage = X.sheets(); let q = ''; prefs.get('templates').then(() => s.redraw());
    const use = (x) => { s.close(); const i = C.dom.inp; i.value = (i.value.trim() ? i.value.replace(/\s*$/, ' ') : '') + fill(C, x.t); X.draft(C, i.value); X.grow(); i.focus(); };
    const s = stage.sheet({ title: '常用回覆', body: () => {
      const a = all(), key = q.trim().toLowerCase(), hit = a.filter((x) => !key || x.t.toLowerCase().includes(key));
      return [a.length > 6 && finder({ value: q, placeholder: '搜尋常用回覆', oninput: (t) => { q = t; s.redraw(); } }),
        hit.length ? list(hit.map((x) => row({ key: x.id, title: fill(C, x.t), wrap: true, chevron: false, onclick: () => use(x) }))) : empty({ small: true, title: a.length ? '沒有符合的回覆' : '還沒有常用回覆' })];
    }, foot: btn('編輯常用回覆', () => { s.close(); X.over.open((st) => openQuick(st)); }, { icon: 'pencil', block: true }) });
  }
  function openQuick(stage) {
    stage.push((v) => {
      v.title('常用回覆'); const save = (a) => { prefs.set('templates', a); v.redraw(); }; v.on(prefs.on('templates', () => v.redraw()));
      const edit = async (x) => {
        let t = x?.t || ''; const s = stage.sheet({ title: x ? '編輯' : '新增回覆', focus: 'textarea', body: () => [area({ value: t, max: 500, rows: 3, label: '回覆內容', placeholder: '輸入內容', oninput: (n) => { t = n; } }),
          h('div.lkc-tokens', TOKENS.map(([k, label]) => h('button.so-chip', { onclick: () => { const a = s.body.querySelector('textarea'), i = a.selectionStart ?? t.length; a.setRangeText(k, i, a.selectionEnd ?? i, 'end'); a.dispatchEvent(new Event('input', { bubbles: true })); a.focus(); } }, icon('plus', 15), label)))], foot: btn('儲存', () => s.close(t.trim()), { kind: 'main', block: true }) });
        const r = await s.done; if (typeof r !== 'string' || !r) return; const a = [...all()]; if (x) save(a.map((y) => (y.id === x.id ? { ...y, t: r } : y))); else { if (a.length >= 60) return stage.toast('最多 60 則'); save([...a, { id: uuid().slice(0, 8), t: r }]); }
      };
      const move = (i, by) => { const a = [...all()], [x] = a.splice(i, 1); a.splice(i + by, 0, x); save(a); };
      const more = (e, x, i, n) => stage.menu(e.currentTarget, [{ icon: 'pencil', label: '編輯', run: () => edit(x) }, i > 0 && { icon: 'arrow-up', label: '往上移', run: () => move(i, -1) }, i < n - 1 && { icon: 'arrow-down', label: '往下移', run: () => move(i, 1) },
        { icon: 'trash', label: '刪除', bad: true, run: () => { const was = all(); save(was.filter((y) => y.id !== x.id)); stage.toast('已刪除', { action: { label: '復原', run: () => save(was) } }); } }]);
      v.right(iconBtn('plus', '新增回覆', () => edit()));
      v.draw(() => { const a = all(); return a.length ? list(a.map((x, i) => row({ key: x.id, title: h('span', x.t.split(/(\{名字\}|\{日期\}|\{時間\})/).filter(Boolean).map((p) => { const k = TOKENS.find((y) => y[0] === p); return k ? h('i.lkc-tok', k[1]) : p; })), wrap: true, tag2: true, chevron: false, onclick: () => edit(x), end: iconBtn('more', '更多', (e) => { e.stopPropagation(); more(e, x, i, a.length); }) }))) : empty({ icon: 'zap', title: '還沒有常用回覆', action: { label: '新增回覆', onclick: () => edit() } }); });
    });
  }

  // ---------- 草稿跟著帳號走 ----------
  // prefs 那一份永遠是最新的（這台打的字先記在那裡，再送出去）。別台改過、已經送出去了，這裡跟著換，不會再送一次。
  const mark = (C) => X.draftKey(C) + '.up', brief = (t) => (t || '').trim().slice(0, 2000);   // mark：這台的草稿已經記到帳號上
  const tab = (key, v) => { try { if (v === undefined) return sessionStorage.getItem(key); if (v) sessionStorage.setItem(key, v); else sessionStorage.removeItem(key); } catch { /* 這個分頁不能存 */ } return null; };
  X.on('draft', (C, t) => {
    const key = 'draft:' + C.id; C.typed = Date.now(); if (t.trim() || prefs.peek(key)) prefs.set(key, t.trim() ? { t: t.slice(0, 2000) } : null, 1500);
    tab(mark(C), t.trim() && prefs.peek(key) ? '1' : '');
  });
  function follow(C) {
    const i = C?.dom?.inp; if (!i || S.chat !== C || C.editing || C.toGuest || i.value !== (C.draft || '')) return;
    const v = prefs.peek('draft:' + C.id)?.t || ''; if (brief(i.value) === brief(v) || Date.now() - (C.typed || 0) < 4000) return;   // 剛剛還在這裡打字：不動
    if (brief(i.value) && !tab(mark(C))) return;   // 帳號上從來沒有過這一句：是這台自己的，留著
    i.value = C.draft = v; tab(X.draftKey(C), v); tab(mark(C), v && '1'); X.grow();
  }
  X.on('ready', () => prefs.on('draft:', () => follow(S.chat)));
  async function fromCloud(C) { follow(C); await prefs.get('draft:' + C.id); follow(C); }
}
