// 公告：一張一張的紙。貼在最上面的有圖釘，其他照日期往下排；打開一張就算讀過，紙的最下面是傳閱欄，誰看了一格一格。
import { h, icon, btn, iconBtn, avatar, area, switchRow, empty, waiting, broken, name, time } from '../kit.mjs';
import { rpc, uuid, watch, prefs } from '../net.mjs';
import { style, group } from './core.mjs';

const pinned = () => h('i.gr-pinned', { key: 'pinned', 'aria-hidden': 'true' });
/** 一張公告紙（摘要）。more＝後面還疊著別張 */
export const slip = (n, onclick, { more } = {}) => h('button.gr-slip', { key: 'n' + n.id, class: ['t1', more && 'more'], onclick, 'aria-label': '公告：' + n.title + (n.read ? '' : '，還沒看') }, n.pin && pinned(), h('b', { 'data-no-hans': '' }, n.title), n.body && h('p', { 'data-no-hans': '' }, n.body),
  h('span.ft', h('span.so-clip', n.by && [name(n.by), '，'], time.stamp(n.at)), n.read ? n.of > 0 && h('span', '已讀 ' + n.reads + '/' + n.of) : h('span.new', '還沒看')));

const day = (t) => { const d = new Date(t); return [d.getMonth() + 1 + ' 月', d.getDate()]; };

export async function openNews(stage, room) {
  await style();
  return stage.push((v) => {
    const g = group(room); let list = null, more = false, can = false, error = null, n = 0; v.title('公告');
    const load = async () => {
      const t = ++n;
      try { const r = await rpc('news', { p_room: room }); if (t !== n || !v.alive) return; const keep = r.more && list ? list.filter((x) => !x.pin && x.at < r.items.at(-1).at) : []; list = [...r.items, ...keep]; more = r.more && !keep.length ? true : r.more && more; can = r.can; error = null; } catch (e) { error = e; if (!list) { v.redraw(); return; } throw e; }
      v.redraw();
    };
    v.on(watch(['group'], load, { first: true }).stop); g.join(v);
    const older = stage.run(async () => { const r = await rpc('news', { p_room: room, p_before: list.at(-1).at }); list = [...list, ...r.items.filter((x) => !list.some((y) => y.id === x.id))]; more = r.more; v.redraw(); });
    const open = (x) => () => openNotice(stage, room, x.id, x);
    v.draw(() => {
      v.foot(can && list?.length ? btn('寫公告', () => editNotice(stage, room), { kind: 'main', block: true, icon: 'pencil' }) : null);
      if (!list) return error ? broken(error, load) : waiting();
      if (!list.length) return empty({ icon: 'megaphone', title: '還沒有公告', text: '重要的事貼在這裡，晚到的人也找得到。', action: can && { label: '寫公告', onclick: () => editNotice(stage, room) } });
      const top = list.filter((x) => x.pin), rest = list.filter((x) => !x.pin); let year = new Date().getFullYear();
      return [top.length > 0 && h('div.gr-board', { key: 'top' }, top.map((x) => slip(x, open(x)))),
        rest.length > 0 && h('div.gr-notes', { key: 'rest' }, rest.map((x) => {
          const [m, d] = day(x.at), y = new Date(x.at).getFullYear(), turn = y !== year; year = y;
          return [turn && h('h3', { key: 'y' + y }, String(y)), h('button', { key: x.id, onclick: open(x) }, h('time', h('b', String(d)), m), h('span.x', h('b.so-clip2', { 'data-no-hans': '' }, x.title), x.body && h('small.so-clip', { 'data-no-hans': '' }, x.body)), !x.read && h('i.dot', { role: 'img', 'aria-label': '還沒看' }))];
        })), more && h('button.gr-more', { key: 'more', onclick: older }, '更早的')];
    });
  });
}

/** 一張公告打開來看。seed＝列表上已經有的內容，先畫出來 */
export async function openNotice(stage, room, id, seed) {
  await style();
  return stage.push((v) => {
    const g = group(room); let n = seed || g.d?.news.find((x) => x.id === id) || null, who = null, gone = false, error = null, told = false; v.title('公告');
    const load = async () => {
      try {
        let hit = null, before = null;   // 從通知或聊天室點進來的不一定在第一頁
        for (let i = 0; i < 7 && !hit; i++) { const r = await rpc('news', { p_room: room, p_before: before }); hit = r.items.find((x) => x.id === id); if (hit) { hit.can = r.can; break; } if (!r.more) break; before = r.items.at(-1).at; }
        if (!v.alive) return; gone = !hit; if (hit) n = hit; error = null;
        if (n && !gone && (n.can || n.mine) && n.of) who = await rpc('news_readers', { p_id: id });
        if (n && !gone && !n.read && !told) { told = true; await rpc('news_read', { p_ids: [id] }); n.read = true; if (!n.mine) n.reads++; const x = g.d?.news.find((y) => y.id === id); if (x && !x.read) Object.assign(x, { read: true, reads: x.reads + 1 }); }
      } catch (e) { error = e; if (n) throw e; } finally { v.redraw(); }
    };
    v.on(watch(['group'], load, { first: true }).stop);
    const drop = stage.run(async () => { await rpc('news_drop', { p_id: id }); v.close(); stage.toast('公告撕掉了', { action: { label: '復原', run: () => rpc('news_drop', { p_id: id, p_back: true }).then(() => g.load()).catch((e) => stage.fail(e)) } }); });
    const pin = stage.run(async () => { n = { ...await rpc('news_pin', { p_id: id, p_on: !n.pin }), can: n.can }; v.redraw(); stage.toast(n.pin ? '釘在最上面了' : '拿下圖釘了'); });
    const more = (e) => stage.menu(e.currentTarget, [{ icon: 'pencil', label: '改', run: () => editNotice(stage, room, n) }, { icon: n.pin ? 'pin-off' : 'pin', label: n.pin ? '拿下圖釘' : '釘在最上面', run: pin }, '-', { icon: 'trash', label: '撕掉', bad: true, run: drop }]);
    v.draw(() => {
      v.right(n?.can && !gone && iconBtn('more', '更多', more));
      if (gone) return empty({ icon: 'megaphone', title: '這張公告已經撕掉了' });
      if (!n) return error ? broken(error, load) : waiting();
      return [h('article.gr-sheet.t1', { key: 'sheet' }, n.pin && pinned(), h('h2', { 'data-no-hans': '' }, n.title), h('p.by', n.by && [name(n.by), '，'], time.fullDate(n.at), n.edited && '，' + time.date(n.edited) + '改過'), h('i.gr-rule'), n.body && h('div.tx', { 'data-no-hans': '' }, n.body),
        !who && n.of > 0 && h('p.cnt', '已讀 ' + n.reads + '/' + n.of)), who && round(who)];
    });
  });
}
/** 傳閱欄：看過的人蓋章（照片），還沒看的那一格空著 */
const round = (w) => h('section.gr-round', { key: 'round' }, h('header', h('h3', '傳閱'), h('p', w.unread.length ? '還有 ' + w.unread.length + ' 個人沒看' : '每個人都看過了')),
  h('ul', [...w.read, ...w.unread].map((p) => h('li', { key: p.id, 'aria-label': p.name + (p.at ? '，' + time.at(p.at) + '看過' : '，還沒看') }, h('b.so-clip', name(p.name)), h('span', { class: !p.at && 'no' }, p.at && avatar({ ...p, remark: p.name }, 38))))));

/** 寫一張或改一張。沒送出的字會留著，下次打開還在。body＝從聊天室的一則訊息帶過來的內容 */
export async function editNotice(stage, room, old, body) {
  await style();
  const key = 'draft:group-news:' + room, kept = old || body ? null : await prefs.get(key, null).catch(() => null), f = { id: uuid(), title: '', body: body || '', pin: true, ...(old ? { id: old.id, title: old.title, body: old.body, pin: old.pin } : kept) }, was = JSON.stringify(f);
  return stage.push((v) => {
    const g = group(room); let err = '', sent = false; v.title(old ? '改公告' : '寫公告');
    const loose = !!(old || body), note = () => { if (!loose && !sent) prefs.set(key, f.title || f.body ? { ...f } : null); };
    v.guard(async () => (loose && !sent && (body || JSON.stringify(f) !== was) ? stage.confirm({ title: old ? '還沒存' : '還沒貼出去', text: '寫的內容不會留下來。', ok: '不要了', cancel: '繼續寫', danger: true }) : true));
    const send = stage.run(async () => {
      if (!f.title.trim()) { err = '公告要有標題。'; v.redraw.now(); v.inner.querySelector('.gr-write input')?.focus(); return; }
      await rpc('news_save', { p_room: room, p_id: f.id, p_title: f.title, p_body: f.body, p_pin: f.pin }); sent = true; if (!loose) prefs.set(key, null);
      g.load().catch(() => {}); v.close(true); stage.toast(old ? '改好了' : '貼出去了');
    });
    v.foot(btn(old ? '存起來' : '貼出去', send, { kind: 'main', block: true }));
    const count = () => { const c = v.inner.querySelector('.gr-write .n'); if (c) c.textContent = f.body.length > 1500 ? f.body.length + '/2000' : ''; };
    v.draw(() => [h('div.gr-sheet.gr-write.t1', { key: 'w' }, f.pin && pinned(),
      h('input', { value: f.title, maxlength: 40, placeholder: '標題', 'aria-label': '標題', autocomplete: 'off', enterkeyhint: 'next', oninput: (e) => { f.title = e.currentTarget.value; if (err) { err = ''; v.redraw(); } note(); } }), err && h('p.err', { role: 'alert' }, err), h('i.gr-rule'),
      area({ value: f.body, max: 2000, rows: 9, tall: 9999, placeholder: '內容', label: '內容', oninput: (t) => { f.body = t; count(); note(); } }), h('p.n', { 'aria-live': 'polite' }, '')),
    h('div.so-list', { key: 'pin' }, switchRow({ title: '釘在最上面', sub: '最多五張', on: f.pin, onchange: (x) => { f.pin = x; note(); v.redraw(); } }))]);
    requestAnimationFrame(count);
  });
}
