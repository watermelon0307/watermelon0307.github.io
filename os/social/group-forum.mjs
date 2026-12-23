// 論壇頻道：一個主題一篇，回覆收在主題底下，不跟聊天混在一起。
//   openForum(stage, { room, id })     room 是論壇頻道；id＝直接打開那個主題
// 一定要成立的事：
// · 我封鎖的人寫的主題與回覆都看不到（伺服器過濾）。寫到一半的字離開前會問。
// · 圖片先上傳才送出；送出失敗時字和圖都還在，再按一次就好（同一個編號，不會重複）。
import { h, icon, btn, iconBtn, avatar, pic, chips, finder, section, field, input, area, waiting, broken, empty, name, nameOf, time } from './kit.mjs';
import { rpc, watch, uuid, pid } from './net.mjs';
import { md, plain } from './markdown.mjs';
import { mediaURL, putMedia, pickPhotos } from './media.mjs';
import { group, last, person } from './group-kit.mjs';

const of = (G, id, label) => G?.members.find((m) => m.id === id) || { id, nickname: label || '已離開的成員' };
const shots = (stage, ids, cls) => h('div.gf-pics', { class: [cls, 'n' + Math.min(ids.length, 3)], key: 'pics' + ids.join() }, ids.map((id, i) => pic(() => mediaURL(id), { key: id, alt: '圖片 ' + (i + 1), onclick: () => stage.viewer(ids.map((x) => ({ src: () => mediaURL(x) })), i) })));

export function openForum(stage, { room, id } = {}) {
  let G = last(room), d = null, error = null, tag = '', q = '', find = false, want = id, seq = 0;
  return stage.push((v) => {
    const c = () => G?.chans.find((x) => x.id === room);
    const load = async () => { const n = ++seq; try { const [g, r] = await Promise.all([group(room).catch((e) => { if (!G) throw e; return G; }), rpc('forum', { p_room: room, p_tag: tag, p_query: q.trim() })]); if (!v.alive || n !== seq) return; G = g; d = r; error = null; } catch (e) { if (!v.alive || n !== seq) return; error = e; if (['LINK_FORBIDDEN', 'LINK_NOT_FOUND'].includes(e.code)) d = null; else if (d) stage.fail(e); }
      v.redraw(); if (want) { const x = want; want = null; openTopic(stage, { G, room, id: x, done: load }); } };
    const more = stage.run(async () => { const tail = d.items.filter((x) => !x.top).at(-1), r = await rpc('forum', { p_room: room, p_before: tail.last_at, p_tag: tag, p_query: q.trim() }); d = { ...d, more: r.more, items: [...d.items, ...r.items.filter((x) => !d.items.some((y) => y.id === x.id))] }; v.redraw(); });
    let t = 0; const later = () => { clearTimeout(t); t = setTimeout(load, 320); };
    v.draw(() => {
      v.title(name(c()?.name || '論壇'));
      if (!d) { v.foot(); return error ? broken(error, load) : waiting(); }
      v.right(iconBtn(find ? 'x' : 'search', find ? '關閉搜尋' : '搜尋主題', () => { find = !find; if (!find && q) { q = ''; load(); } v.redraw(); if (find) v.el.querySelector('.so-find input')?.focus(); }));
      v.foot(c()?.talk !== false && btn('發起主題', () => write(stage, { room, tags: d.tags, tag, done: (x) => { load(); if (x) openTopic(stage, { G, room, id: x.id, done: load }); } }), { kind: 'main', block: true, icon: 'pencil' }));
      return [find && h('div.gr-pad', { key: 'find' }, finder({ value: q, placeholder: '搜尋主題', oninput: (x) => { q = x; later(); } })),
        d.tags.length > 0 && h('div.gr-pad.gf-tags', { key: 'tags' }, chips([['', '全部'], ...d.tags.map((x) => [x, x])], tag, (x) => { tag = x || ''; load(); v.redraw(); }, { line: true, label: '分類' })),
        d.items.length ? h('div.gf-list', { key: 'list' }, d.items.map((x) => topic(x))) : empty({ icon: 'messages', small: !!(q || tag), title: q ? '找不到相關主題' : tag ? '這個分類還沒有主題' : '還沒有主題' }),
        d.more && h('div.so-btns', { key: 'more' }, btn('更早的主題', more))];
    });
    const topic = (x) => h('button.gf-one', { key: x.id, onclick: () => openTopic(stage, { G, room, id: x.id, head: x, done: load }) },
      h('span.x', h('b', { 'data-no-hans': '' }, x.top && icon('pin', 15), x.title), x.body && h('p', { 'data-no-hans': '' }, plain(x.body.replace(/(^| )[-*+] (?=\S)/g, "$1"), 90)), h('small', x.tag && !tag && h('span', x.tag), x.done && h('span.ok', icon('check', 13), '已解決'), x.shut && h('span', icon('lock', 12), '已關閉'), h('span', name(nameOf(of(G, x.author, x.name)))), h('span', time.ago(x.last_at)))),
      h('span.y', x.photos ? pic(() => mediaURL(x.photos[0]), { key: x.photos[0], alt: '' }) : null, h('span.n', { class: x.new && 'new' }, icon('message', 15), String(x.n))));
    v.on(watch(['forum', 'room'], load, { first: true }).stop); v.on(() => clearTimeout(t));
  });
}

function openTopic(stage, { G, room, id, head, done }) {
  let d = head ? { topic: head, replies: null } : null, error = null, text = '', files = [], to = null, edit = null, sid = uuid();
  return stage.push((v) => {
    const load = async () => { try { const r = await rpc('forum_get', { p_id: id }); if (!v.alive) return; const extra = d?.replies?.items.filter((x) => r.replies.more && x.at > r.replies.items.at(-1).at) || []; r.replies.items.push(...extra); if (extra.length) r.replies.more = d.replies.more; d = r; error = null; } catch (e) { if (!v.alive) return; error = e; if (e.code === 'LINK_NOT_FOUND') d = null; else if (d) stage.fail(e); } v.redraw(); };
    const more = stage.run(async () => { const r = await rpc('forum_get', { p_id: id, p_after: d.replies.items.at(-1).at }); d.replies.items.push(...r.replies.items.filter((x) => !d.replies.items.some((y) => y.id === x.id))); d.replies.more = r.replies.more; v.redraw(); });
    const set = (patch, said) => async () => { try { await rpc('forum_set', { p_id: id, p_patch: patch }); await load(); done?.(); stage.toast(said); } catch (e) { stage.fail(e); } };
    const send = stage.run(async () => {
      const ids = []; for (const f of files) ids.push(f.id ||= await putMedia(f.data, { name: f.name, w: f.w, h: f.h }));
      await rpc('forum_say', { p_topic: id, p_id: sid, p_body: text.trim(), p_photos: ids, p_to: edit ? null : to?.id || null }); const at = edit; text = ''; files = []; to = edit = null; sid = uuid(); await load(); done?.(); if (!at) v.body.scrollTo({ top: v.body.scrollHeight, behavior: 'smooth' });
    });
    const line = (y, i) => { const who = of(G, y.author, y.name), src = y.to && d.replies.items.find((x) => x.id === y.to), my = y.author === pid();
      return h('article.gf-say', { key: y.id }, h('button', { 'aria-label': nameOf(who), onclick: () => person(stage, G, y.author) }, avatar(who, 36)), h('div', h('header', h('b', name(nameOf(who))), y.author === d.topic.author && h('span.host', '樓主'), h('time', time.ago(y.at)), (d.talk || my || d.clean) && h('button.so-ib', { 'aria-label': '更多', onclick: (e) => stage.menu(e.currentTarget, [
          d.talk && { icon: 'reply', label: '回覆', run: () => { to = y; edit = null; v.redraw(); v.el.querySelector('.gf-comp textarea')?.focus(); } },
          my && d.talk && { icon: 'pencil', label: '編輯', run: () => { edit = y; to = null; sid = y.id; text = y.body; files = (y.photos || []).map((p) => ({ id: p })); v.redraw(); } },
          !my && { icon: 'flag', label: '檢舉', run: async () => (await import('./go.mjs')).go(stage, 'report', { user: y.author, kind: 'other', ref: y.id, name: nameOf(who) }) },
          (my || d.clean) && { icon: 'trash', label: '刪除', bad: true, run: async () => { if (!(await stage.confirm({ title: '刪除回覆', text: '刪除後無法復原。', ok: '刪除', danger: true }))) return; try { await rpc('forum_unsay', { p_id: y.id }); await load(); done?.(); } catch (e2) { stage.fail(e2); } } }]) }, icon('more', 18))),
        src && h('p.to', { 'data-no-hans': '' }, nameOf(of(G, src.author, src.name)) + '：' + (plain(src.body, 60) || '圖片')), y.body && h('div.md.gf-md', { 'data-no-hans': '' }, md(y.body)), y.photos && shots(stage, y.photos, 'small'), y.edited && h('small', '已編輯'))); };
    v.draw(() => {
      if (!d) { v.foot(); return error ? (error.code === 'LINK_NOT_FOUND' ? empty({ icon: 'messages', title: '主題已刪除' }) : broken(error, load)) : waiting(); }
      const x = d.topic, who = of(G, x.author, x.name), my = x.author === pid();
      v.title(x.tag || '');
      v.right(d.replies && iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [
        my && { icon: 'pencil', label: '編輯', run: () => write(stage, { room, topic: x, tags: G.chans.find((c) => c.id === room)?.tags || [], done: () => { load(); done?.(); } }) },
        (my || d.clean) && { icon: 'circle-check', label: x.done ? '取消已解決' : '標為已解決', run: set({ done: !x.done }, x.done ? '已取消' : '已標為已解決') },
        d.pin && { icon: 'pin', label: x.top ? '取消置頂' : '置頂', run: set({ top: !x.top }, x.top ? '已取消置頂' : '已置頂') }, d.clean && { icon: 'lock', label: x.shut ? '重新開放' : '停止回覆', run: set({ shut: !x.shut }, x.shut ? '已重新開放' : '已停止回覆') },
        !my && { icon: 'flag', label: '檢舉', run: async () => (await import('./go.mjs')).go(stage, 'report', { user: x.author, kind: 'other', ref: x.id, name: nameOf(who) }) }, (my || d.clean) && '-',
        (my || d.clean) && { icon: 'trash', label: '刪除主題', bad: true, run: async () => { if (!(await stage.confirm({ title: '刪除主題', text: '底下的 ' + x.n + ' 則回覆會一起刪除，無法復原。', ok: '刪除', danger: true }))) return; try { await rpc('forum_drop', { p_id: id }); v.ask = null; done?.(); v.close(); stage.toast('主題已刪除'); } catch (e2) { stage.fail(e2); } } }])));
      v.ask = text.trim() || files.some((f) => f.data) ? () => stage.confirm({ title: '放棄回覆', text: '寫到一半的回覆不會保留。', ok: '放棄', danger: true }) : null;
      v.foot(d.talk ? h('div.gf-comp', { key: 'comp' }, (to || edit) && h('button.ref', { onclick: () => { if (edit) { text = ''; files = []; sid = uuid(); } to = edit = null; v.redraw(); } }, h('span', { 'data-no-hans': '' }, edit ? '編輯回覆' : '回覆 ' + nameOf(of(G, to.author, to.name))), icon('x', 16)),
        files.length > 0 && h('div.up', files.map((f, i) => h('span', { key: f.id || f.data.length + i }, f.data ? h('img', { src: f.data, alt: '' }) : pic(() => mediaURL(f.id)), h('button', { 'aria-label': '移除圖片', onclick: () => { files.splice(i, 1); v.redraw(); } }, icon('x', 14))))),
        h('div.ln', d.media && iconBtn('image', '加入圖片', stage.run(async () => { const got = await pickPhotos({ max: 6 - files.length }); if (got.length) { files.push(...got); v.redraw(); } }), { key: 'img', }), area({ key: 'say', value: text, max: 4000, rows: 1, tall: 140, raw: true, placeholder: '回覆', label: '回覆內容', oninput: (t) => { const had = !!text.trim(); text = t; if (had !== !!t.trim()) v.redraw(); } }), h('button.go', { 'aria-label': edit ? '儲存' : '送出', disabled: !text.trim() && !files.length, onclick: send }, icon('send', 19))))
        : d.replies ? h('p.gf-shut', { key: 'shut' }, x.shut ? '這個主題已停止回覆' : '你的身分只能查看') : null);
      return [h('article.gf-top', { key: 'top' }, h('h2', { 'data-no-hans': '' }, x.title), h('button.by', { onclick: () => person(stage, G, x.author) }, avatar(who, 34), h('b', name(nameOf(who))), h('span', time.at(x.at) + (x.edited ? '・已編輯' : ''))), d.replies ? [x.body && h('div.md.gf-md.big', { 'data-no-hans': '' }, md(x.body)), x.photos && shots(stage, x.photos)] : waiting()),
        d.replies && section(x.n ? x.n + ' 則回覆' : '還沒有回覆', { key: 'says' }, d.replies.items.map(line), d.replies.more && h('div.so-btns', { key: 'more' }, btn('更多回覆', more)))];
    });
    v.on(watch(['forum'], load, { first: true }).stop);
  }, { id });
}

function write(stage, { room, topic, tags, tag, done }) {
  const f = { id: topic?.id || uuid(), title: topic?.title || '', body: topic?.body || '', tag: topic?.tag || tag || '', files: (topic?.photos || []).map((id) => ({ id })) }, start = JSON.stringify([f.title, f.body, f.tag, f.files.length]);
  stage.push((v) => {
    v.title(topic ? '編輯主題' : '發起主題');
    v.draw(() => {
      v.ask = JSON.stringify([f.title, f.body, f.tag, f.files.length]) !== start ? () => stage.confirm({ title: '放棄編輯', text: '寫到一半的主題不會保留。', ok: '放棄', danger: true }) : null;
      v.foot(btn(topic ? '儲存' : '發布', stage.run(async () => { const ids = []; for (const p of f.files) ids.push(p.id ||= await putMedia(p.data, { name: p.name, w: p.w, h: p.h })); const r = await rpc('forum_save', { p_room: room, p_id: f.id, p_item: { title: f.title.trim(), body: f.body.trim(), tag: f.tag, photos: ids } }); v.ask = null; v.close(); done(topic ? null : r); }), { kind: 'main', block: true, disabled: !f.title.trim() }));
      return [field('標題', input({ value: f.title, max: 80, raw: true, oninput: (t) => { f.title = t; v.redraw(); } }), { key: 't' }), field('內容', area({ value: f.body, max: 8000, rows: 8, tall: 460, raw: true, placeholder: '選填，支援 Markdown', oninput: (t) => { f.body = t; v.redraw(); } }), { key: 'b' }),
        h('div.gf-add', { key: 'pics' }, f.files.map((p, i) => h('span', { key: p.id || p.data.length + '-' + i }, p.data ? h('img', { src: p.data, alt: '' }) : pic(() => mediaURL(p.id)), h('button', { 'aria-label': '移除圖片', onclick: () => { f.files.splice(i, 1); v.redraw(); } }, icon('x', 14)))),
          f.files.length < 6 && h('button.new', { key: '+', 'aria-label': '加入圖片', onclick: stage.run(async () => { f.files.push(...(await pickPhotos({ max: 6 - f.files.length }))); v.redraw(); }) }, icon('image', 22))),
        tags.length > 0 && h('div.so-fld', { key: 'tag' }, h('div.lb', '分類'), chips(tags.map((x) => [x, x]), f.tag, (x) => { f.tag = x || ''; v.redraw(); }, { off: true, label: '分類' }))];
    });
  });
}
