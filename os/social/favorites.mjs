// 我的收藏：所有聊天室的放在一起。原訊息收回或清掉之後只留一列「原訊息已收回」，內容不會留在這裡。
import { h, css, live, empty, waiting, broken, finder, chips, iconBtn, time } from './kit.mjs';
import { rpc, uuid } from './net.mjs';
import { label, facts, lead, mark, more, goTo, wait } from './found.mjs';
import { pickRooms } from './share.mjs';

const KINDS = [['all', '全部'], ['text', '文字'], ['photo', '圖片影片'], ['link', '連結'], ['file', '檔案'], ['music', '音樂'], ['voice', '語音'], ['card', '聊天記錄']];

export async function openFavorites(stage, { jump } = {}) {
  await css(import.meta.url, './found.css');
  return stage.push((v) => {
    v.title('我的收藏'); let q = '', kind = 'all', rows = null, next = false, err = null, turn = 0;
    const load = async (on) => { const my = ++turn; if (!on) { rows = null; v.redraw(); } try { const r = await rpc('favorites', { p_kind: kind, p_query: q.trim(), p_before: on ? rows.at(-1).seq : null }); if (my !== turn) return; rows = on ? rows.concat(r.rows) : r.rows; next = r.more; err = null; } catch (e) { if (my !== turn) return; err = e; } v.redraw(); };
    const note = async (r) => { const t = await stage.ask({ title: '備註', value: r.note || '', multi: true, max: 200 }); if (t == null) return; try { await rpc('favorite', { p_ids: [r.id], p_on: true, p_note: t }); r.note = t; v.redraw(); } catch (e) { stage.fail(e); } };
    const send = async (r) => { const to = await pickRooms(stage, { title: '轉發', note: true }); if (!to) return; try { const x = await rpc('forward', { p_ids: [r.id], p_rooms: to.map((y) => y.id), p_merge: false, p_note: to.note || '', p_client: uuid() }), bad = x.rooms.find((y) => !y.ok); stage.toast(bad ? '「' + (to.find((y) => y.id === bad.room)?.name || '聊天') + '」沒有送出：' + bad.why : '已轉發'); } catch (e) { stage.fail(e); } };
    const drop = async (r) => { const at = rows.indexOf(r); rows.splice(at, 1); v.redraw(); try { await rpc('favorite', { p_ids: [r.id], p_on: false }); stage.toast('已取消收藏', r.gone ? {} : { action: { label: '復原', run: () => rpc('favorite', { p_ids: [r.id], p_on: true, p_note: r.note || '' }).then(() => load(), (e) => stage.fail(e)) } }); } catch (e) { rows.splice(at, 0, r); v.redraw(); stage.fail(e); } };
    const menu = (e, r) => stage.menu(e.currentTarget, [{ icon: 'message-square', label: '在聊天中查看', run: () => goTo(r, jump) }, { icon: 'pencil', label: r.note ? '修改備註' : '加備註', run: () => note(r) }, { icon: 'forward', label: '轉發', run: () => send(r) }, { icon: 'star', label: '取消收藏', bad: true, run: () => drop(r) }]);
    const item = (r) => (r.gone ? h('article.fd-clip.gone', { key: r.seq }, h('div.go', h('div.body', h('b', r.gone === 'recalled' ? '原訊息已收回' : '看不到原訊息了')), r.note && h('p.nt', r.note)), h('footer', h('span', time.stamp(r.saved) + ' 收藏'), iconBtn('x', '移除', () => drop(r))))
      : h('article.fd-clip', { key: r.seq }, h('button.go', { onclick: () => goTo(r, jump) }, h('div.body', lead(r), h('span', { style: { minWidth: 0 } }, h('b', { 'data-no-hans': '' }, mark(label(r), q)), facts(r) && h('small', facts(r)))), r.note && h('p.nt', mark(r.note, q))),
        h('footer', h('span', { 'data-no-hans': '' }, [r.mine ? '我' : r.who, r.place && r.place !== r.who ? r.place : '', time.stamp(r.at)].filter(Boolean).join('・')), iconBtn('more', '更多', (e) => menu(e, r)))));
    const go = wait(() => load(), 320);
    const top = h('div.fd-top'), bar = live(top, () => [finder({ value: q, placeholder: '搜尋收藏', oninput: (t) => { q = t.slice(0, 80); go(); } }), chips(KINDS, kind, (k) => { kind = k; bar(); load(); }, { line: true, label: '種類' })]); v.head.after(top); v.on(() => bar.stop());
    v.draw(() => [err ? broken(err, () => { err = null; load(); }) : !rows ? waiting() : !rows.length ? empty(q || kind !== 'all' ? { icon: 'search', title: '沒有找到' } : { icon: 'star', title: '還沒有收藏', text: '長按訊息就能收藏。' }) : [h('div', { key: 'l', style: { paddingTop: '6px' } }, rows.map(item)), next && more(() => load(true))]]);
    load();
  });
}
