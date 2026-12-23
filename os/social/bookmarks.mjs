// 書籤目錄：把聊天裡重要的地方排成一頁目錄——主題、一句摘要、日期。只有自己看得到。
//   openBookmarks(stage, { room, jump })　不給 room 就是全部聊天的書籤
import { h, css, empty, waiting, broken, iconBtn, textBtn, time, icon, row, list } from './kit.mjs';
import { rpc, uuid } from './net.mjs';
import { label, goTo } from './found.mjs';

export async function openBookmarks(stage, { room, jump } = {}) {
  await css(import.meta.url, './found.css');
  return stage.push((v) => {
    v.title('書籤目錄'); let d = null, err = null, edit = false;
    const load = () => rpc('bookmarks', { p_room: room || null }).then((r) => { d = r; err = null; bar(); v.redraw(); }, (e) => { err = e; v.redraw(); });
    const bar = () => v.right(d && (d.rows.length || d.topics.length) ? textBtn(edit ? '完成' : '編輯', () => { edit = !edit; bar(); v.redraw(); }) : null);
    const doing = (p) => p.then(load, (e) => { stage.fail(e); load(); });
    const add = async () => { const n = await stage.ask({ title: '新的主題', placeholder: '例如 旅行', max: 20, allowEmpty: false, ok: '建立' }); if (n) return doing(rpc('topic', { p_name: n, p_id: uuid() })); };
    const swap = async (t, by) => { const a = [...d.topics], i = a.indexOf(t); a.splice(i, 1); a.splice(i + by, 0, t); d.topics = a; v.redraw(); try { for (let k = 0; k < a.length; k++) if (a[k].pos !== k) await rpc('topic', { p_id: a[k].id, p_name: a[k].name, p_pos: k }); } catch (e) { stage.fail(e); } load(); };
    const topicMenu = (e, t) => { const i = d.topics.indexOf(t); stage.menu(e.currentTarget, [{ icon: 'pencil', label: '改名', run: async () => { const n = await stage.ask({ title: '主題名稱', value: t.name, max: 20, allowEmpty: false }); if (n && n !== t.name) doing(rpc('topic', { p_id: t.id, p_name: n })); } }, i > 0 && { icon: 'arrow-up', label: '往上移', run: () => swap(t, -1) }, i < d.topics.length - 1 && { icon: 'arrow-down', label: '往下移', run: () => swap(t, 1) },
      { icon: 'trash', label: '刪除主題', bad: true, run: async () => { if (await stage.confirm({ title: '刪除「' + t.name + '」？', text: '裡面的書籤會留著，移到未分類。', ok: '刪除', danger: true })) doing(rpc('topic', { p_id: t.id, p_drop: true })); } }]); };
    const move = async (r) => { const id = await stage.choose({ title: '換主題', value: r.topic || '', items: [{ id: '', icon: 'bookmark', title: '未分類' }, ...d.topics.map((t) => ({ id: t.id, icon: 'folder', title: t.name }))] }); if (id != null) doing(rpc('bookmark', { p_msg: r.id, p_topic: id || null, p_note: r.note || '' })); };
    const lineMenu = (e, r) => stage.menu(e.currentTarget, [!r.gone && { icon: 'folder', label: '換主題', run: () => move(r) }, !r.gone && { icon: 'pencil', label: '備註', run: async () => { const t = await stage.ask({ title: '備註', value: r.note || '', max: 100 }); if (t != null) doing(rpc('bookmark', { p_msg: r.id, p_topic: r.topic || null, p_note: t })); } }, { icon: 'trash', label: '移除書籤', bad: true, run: () => doing(rpc('bookmark', { p_msg: r.id, p_on: false })) }]);
    const dt = (t) => { const x = new Date(t); return (x.getFullYear() === new Date().getFullYear() ? '' : x.getFullYear() + '/') + (x.getMonth() + 1) + '/' + x.getDate(); };
    const one = (r) => h('div', { key: r.id }, h('div.ln', { class: r.gone && 'gone' }, h('button', { disabled: !!r.gone, onclick: () => goTo(r, jump) }, h('b', { 'data-no-hans': '' }, r.gone ? '原訊息已收回' : r.note || label(r).replace(/\s+/g, ' ')), h('u'), h('time', dt(r.at || r.made))), edit && iconBtn('more', '更多', (e) => lineMenu(e, r))), !room && r.place && h('span.nt', r.place));
    const part = (t, rows) => (rows.length || (edit && t.id) ? h('section.fd-toc', { key: t.id || 'none' }, (t.id || d.topics.length > 0) && h('header', h('h2', t.name), edit && t.id && iconBtn('more', '主題選項', (e) => topicMenu(e, t))), [...rows].sort((a, b) => a.id - b.id).map(one)) : null);
    v.draw(() => { if (!d) return err ? broken(err, () => { err = null; v.redraw(); load(); }) : waiting(); const known = new Set(d.topics.map((t) => t.id));
      if (!d.rows.length && !edit) return empty({ icon: 'bookmark', title: '還沒有書籤', text: '長按訊息就能加書籤。' });
      return h('div', { style: { padding: '10px 0 24px' } }, d.topics.map((t) => part(t, d.rows.filter((r) => r.topic === t.id))), part({ name: '未分類' }, d.rows.filter((r) => !r.topic || !known.has(r.topic))), edit && h('div', { key: 'add', style: { padding: '26px 20px 0' } }, list(row({ icon: 'plus', title: '新增主題', chevron: false, onclick: add })))); });
    v.onShow(load); load();
  });
}
