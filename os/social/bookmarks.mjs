// 書籤：在一個聊天室裡夾住的位置，排起來就是這段聊天的目錄。只有自己看得到，訊息還在原來的地方（要把內容留下來用「收藏」）。
//   openBookmarks(stage, { room })
//   editMark(stage, { id, label, mark })     改名字、換顏色、拿掉；聊天室裡剛夾好的那一張也用這個
import { h, icon, btn, input, pic, name, empty, waiting, broken, time } from './kit.mjs';
import { rpc } from './net.mjs';
import { style, INKS, gist, hold, messagePic, toMessage } from './chatkit.mjs';

const put = (id, m, on = true) => rpc('bookmark', { p_id: id, p_label: (m.label || '').trim(), p_mark: m.mark || 0, p_on: on });
/** 一條緞帶。m 是第幾種顏色 */
export const ribbon = (m, o = {}) => h('i.ch-rib', { class: ['m' + (m || 0), o.class], key: o.key, 'aria-hidden': 'true' });

/** 改一張書籤。回傳改好的 { on, label, mark }；沒動回 null */
export async function editMark(stage, m) {
  await style(); let label = m.label || '', mark = m.mark || 0;
  const s = stage.sheet({ title: '書籤', focus: true, body: () => h('div.ch-mark', { key: 'm' },
    h('div.t', ribbon(mark, { class: 'big' }), input({ id: 'ch-mark-name', value: label, max: 40, placeholder: '替這一頁取個名字', label: '書籤的名字', oninput: (x) => { label = x; }, onenter: () => save() })),
    h('div.inks', { role: 'radiogroup', 'aria-label': '顏色' }, INKS.map((x, i) => h('button', { key: i, role: 'radio', 'aria-checked': i === mark, 'aria-label': x, onclick: () => { mark = i; s.redraw(); } }, ribbon(i))))),
    foot: [btn('拿掉', stage.run(async () => { await put(m.id, m, false); s.close({ on: false, label, mark }); }), { class: 'fit', icon: 'trash' }), btn('夾好', stage.run(() => save()), { kind: 'main' })] });
  const save = async () => { try { s.close(await put(m.id, { label, mark })); } catch (e) { stage.fail(e); } };
  const r = await s.done; return r && typeof r === 'object' && 'on' in r ? r : null;
}

export async function openBookmarks(stage, { room } = {}) {
  await style();
  return stage.push((v) => {
    let d = null, error = null, only = null, who = '';
    const load = async () => { if (!room) return; error = null; try { const r = await rpc('bookmarks', { p_room: room }); if (!v.alive) return; d = r.marks; if (only != null && !d.some((m) => m.mark === only)) only = null; } catch (e) { error = d ? null : e; if (d) stage.fail(e); } v.redraw(); };
    if (room) rpc('room', { p_room: room }).then((r) => { if (!v.alive) return; who = r.kind === 'direct' ? r.peer?.remark || r.peer?.nickname || '' : r.name || '群聊'; v.redraw(); }, () => {});
    const changed = (m, r) => { if (!r) return; if (r.on) Object.assign(m, r); else drop(m, true); v.redraw(); };
    const drop = async (m, done) => {
      const i = d.indexOf(m); if (i < 0) return; d.splice(i, 1); v.redraw(); if (!done) try { await put(m.id, m, false); } catch (e) { d.splice(i, 0, m); v.redraw(); stage.fail(e); return; }
      stage.toast('拿掉了', { action: { label: '復原', run: async () => { try { await put(m.id, m); d.push(m); d.sort((a, b) => a.id - b.id); v.redraw(); } catch (e) { stage.fail(e); } } } });
    };
    const edit = async (m) => changed(m, await editMark(stage, m));

    const item = (m) => {
      const shot = m.kind === 'image' || /^\[(圖片|貼圖)\]/.test(m.text), by = name(m.by);
      return h('li', { key: m.id, ...hold((el) => stage.menu(el, [{ icon: 'edit', label: '改名字和顏色', run: () => edit(m) }, { icon: 'trash', label: '拿掉', bad: true, run: () => drop(m) }])) },
        h('button.rb', { 'aria-label': '改這張書籤：' + INKS[m.mark], onclick: () => edit(m) }, ribbon(m.mark)),
        h('button.go', { class: !m.label && !shot && 'raw', onclick: () => toMessage(room, m.id) }, shot && pic(() => messagePic({ id: m.id, kind: m.kind }), { key: 'p' + m.id, class: 'th', ratio: 1 }),
          h('span.x', h('span.l', h('b', { class: m.label || shot ? 'so-clip' : 'so-clip2', 'data-no-hans': '' }, m.label || gist(m.kind, m.text)), (m.label || shot) && h('i.dots', { 'aria-hidden': 'true' }), h('time', time.clock(m.said))),
            h('small.so-clip', { 'data-no-hans': '' }, by, m.label && h('span', gist(m.kind, m.text))))));
    };
    const days = (list) => { const out = []; for (const m of list) { const k = time.dayKey(m.said); if (out.at(-1)?.k !== k) out.push({ k, t: +new Date(m.said), all: [] }); out.at(-1).all.push(m); } return out; };

    v.title('書籤');
    v.draw(() => {
      if (!room) return empty({ icon: 'bookmark', title: '書籤夾在聊天室裡', text: '打開聊天室，從右上角的資訊頁進來。' });
      if (error) return broken(error, load); if (!d) return waiting();
      if (!d.length) return empty({ icon: 'bookmark', title: '還沒有書籤', text: '長按訊息選「書籤」，之後一按就跳回去。' });
      const used = [...new Set(d.map((m) => m.mark))].sort(), list = only == null ? d : d.filter((m) => m.mark === only); let year = new Date().getFullYear();
      return h('article.ch-toc', { key: 'toc' },
        h('header', h('h2', who ? name(who) : '目錄'), h('p', d.length + ' 張書籤'),
          used.length > 1 && h('div.by', { role: 'group', 'aria-label': '只看一種顏色' }, used.map((i) => h('button', { key: i, 'aria-pressed': only === i, 'aria-label': INKS[i], class: only != null && only !== i && 'dim', onclick: () => { only = only === i ? null : i; v.redraw.now(); } }, ribbon(i))))),
        days(list).map((g) => { const t = new Date(g.t), y = t.getFullYear(), fresh = y !== year; year = y; return h('section', { key: g.k }, h('h3', h('b', t.getDate()), h('span', (fresh ? y + ' 年 ' : '') + (t.getMonth() + 1) + ' 月'), h('span', time.weekday(t))), h('ol', g.all.map(item))); }));
    });
    v.onShow(load); load();
  });
}
