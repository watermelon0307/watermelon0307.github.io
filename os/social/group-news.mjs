// 公告：最新的、以前的，都在同一頁；重要的排最前面。
//   openNotices(stage, { room, id })      id＝直接打開那一則（從聊天室頂端的公告條進來）
// 一定要成立的事：打開看過才算已讀；已讀人數只有能發公告的人看得到，不列名單。
import { h, icon, btn, iconBtn, field, input, area, switchRow, waiting, broken, empty, name, time } from './kit.mjs';
import { rpc, watch, uuid } from './net.mjs';
import './group-kit.mjs';

export function openNotices(stage, { room, id } = {}) {
  let d = null, error = null, want = id;
  return stage.push((v) => {
    v.title('公告');
    const load = async () => { try { const r = await rpc('notices', { p_room: room }); if (!v.alive) return; const old = d?.items?.slice(20) || []; d = { ...r, more: old.length ? d.more : r.more, items: [...r.items, ...old.filter((x) => !r.items.some((y) => y.id === x.id) && x.at < r.items.at(-1)?.at)] }; error = null; } catch (e) { if (!v.alive) return; error = e; if (d) stage.fail(e); }
      v.redraw(); if (want && d) { const x = d.items.find((y) => y.id === want); want = null; if (x) one(stage, room, x, d, load); } };
    const more = stage.run(async () => { const r = await rpc('notices', { p_room: room, p_before: d.items.reduce((a, x) => (x.at < a ? x.at : a), d.items[0].at) }); d.items.push(...r.items.filter((x) => !d.items.some((y) => y.id === x.id))); d.more = r.more; v.redraw(); });
    v.draw(() => {
      if (!d) return error ? broken(error, load) : waiting();
      v.right(d.can && iconBtn('plus', '發布公告', () => write(stage, room, null, load)));
      if (!d.items.length) return empty({ icon: 'megaphone', title: '還沒有公告', action: d.can ? { label: '發布公告', onclick: () => write(stage, room, null, load) } : null });
      const top = d.items.filter((x) => x.top), rest = d.items.filter((x) => !x.top);
      return [top.map((x) => card(x, true)), rest.map((x) => card(x)), d.more && h('div.so-btns', { key: 'more' }, btn('更早的公告', more))];
      function card(x, big) {
        return h('button.gn-one', { key: x.id, class: big && 'top', onclick: () => one(stage, room, x, d, load) }, h('span.gn-day', h('b', String(new Date(x.at).getDate())), h('i', new Date(x.at).getMonth() + 1 + ' 月')),
          h('span.gn-x', h('b', { 'data-no-hans': '' }, x.title), x.body && h('p', { 'data-no-hans': '' }, x.body.replace(/\s+/g, ' ')), h('small', big && h('span.pin', icon('pin'), '重要'), h('span', name(x.name || '已離開的成員')), !x.seen && h('span.new', '未讀'))));
      }
    });
    v.on(watch(['room', 'list'], load, { first: true }).stop);
  });
}
function one(stage, room, x, d, done) {
  const seen = () => { if (!x.seen) { x.seen = true; rpc('notice_seen', { p_id: x.id }).then(done, () => {}); } }; seen();
  stage.push((v) => {
    v.draw(() => {
      v.right(d.can && iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [{ icon: 'pencil', label: '編輯', run: () => write(stage, room, x, () => { done(); v.redraw(); }) }, { icon: 'pin', label: x.top ? '取消重要' : '設為重要', run: async () => { try { await rpc('notice_save', { p_room: room, p_id: x.id, p_item: { title: x.title, body: x.body, top: !x.top } }); x.top = !x.top; done(); v.redraw(); stage.toast(x.top ? '已設為重要' : '已取消'); } catch (e2) { stage.fail(e2); } } }, '-',
        { icon: 'trash', label: '刪除', bad: true, run: async () => { if (!(await stage.confirm({ title: '刪除公告', text: '刪除後所有成員都看不到這則公告，無法復原。', ok: '刪除', danger: true }))) return; try { await rpc('notice_drop', { p_id: x.id }); done(); v.close(); stage.toast('公告已刪除'); } catch (e2) { stage.fail(e2); } } }])));
      return h('article.gn-page', { key: 'page' }, h('h2', { 'data-no-hans': '' }, x.title), h('p.by', name(x.name || '已離開的成員'), h('i'), time.at(x.at), x.edited && h('i'), x.edited && '已編輯'), x.body && h('div.gn-body', { 'data-no-hans': '' }, x.body), d.can && h('p.gn-n', icon('eye'), (x.n || 1) + ' / ' + d.of + ' 人已讀'));
    });
  });
}
function write(stage, room, x, done) {
  const f = { id: x?.id || uuid(), title: x?.title || '', body: x?.body || '', top: !!x?.top, loud: false };
  stage.push((v) => {
    v.title(x ? '編輯公告' : '發布公告');
    v.draw(() => {
      const dirty = f.title !== (x?.title || '') || f.body !== (x?.body || ''); v.ask = dirty ? () => stage.confirm({ title: '放棄編輯', text: '寫到一半的公告不會保留。', ok: '放棄', danger: true }) : null;
      v.foot(btn(x ? '儲存' : '發布', stage.run(async () => { await rpc('notice_save', { p_room: room, p_id: f.id, p_item: { title: f.title.trim(), body: f.body.trim(), top: f.top, loud: f.loud } }); if (x) Object.assign(x, { title: f.title.trim(), body: f.body.trim(), top: f.top, edited: new Date().toISOString() }); v.ask = null; done(); v.close(); stage.toast(x ? '已儲存' : '公告已發布'); }), { kind: 'main', block: true, disabled: !f.title.trim() }));
      return [field('標題', input({ value: f.title, max: 60, raw: true, oninput: (t) => { f.title = t; v.redraw(); } }), { key: 't' }), field('內容', area({ value: f.body, max: 4000, rows: 7, tall: 420, raw: true, placeholder: '選填', oninput: (t) => { f.body = t; v.redraw(); } }), { key: 'b' }),
        h('div.so-list', { key: 'opt' }, switchRow({ key: 'top', title: '重要公告', sub: '固定在最前面', on: f.top, onchange: (on) => { f.top = on; } }), !x && switchRow({ key: 'loud', title: '通知所有成員', sub: '免打擾的成員除外', on: f.loud, onchange: (on) => { f.loud = on; } }))];
    });
  });
}
