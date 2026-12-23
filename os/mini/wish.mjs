// 願望牆：一條一條掛著的短籤，直書。每個人都想的那一條換成有顏色的紙；做到了就蓋章，放進足跡。
//
// wish：title 想做的事 · body 補充 · state 'done'＝做到了
//       做到之後：data.done 哪一天 · data.pics 照片 · data.note 一句話 · data.mem 收成共同記憶的那一頁
// 標記 want＝我也想（許願的人不用按）
import { h, css, icon, btn, area, input, segmented, time, name } from '../social/kit.mjs';
import { marks, myMark } from './store.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { Shots, shotRow, photo, look, who, away, dots, tall } from './memory-kit.mjs';
await css(import.meta.url, './wish.css');

const done = (x) => x.state === 'done';
const wants = (x) => [...new Set([x.author, ...marks(x, 'want').map((m) => m.p)])].filter(Boolean);
const PER = 9, COL = 31;   // 一行幾個字、一行多寬（跟 wish.css 的字級同一組數字）
const cols = (t) => Math.min(5, Math.max(1, Math.ceil([...t].length / PER)));
const per = (t) => Math.ceil([...t].length / cols(t)) || 1;   // 每行字數平均，不會最後一行只剩一個字
const wide = (t) => cols(t) * COL + 24;
/** 每一條的線長一點短一點，像人掛上去的；同一條永遠一樣 */
const sway = (id) => { let n = 0; for (const c of String(id)) n = (n * 31 + c.charCodeAt(0)) % 997; return 14 + n % 26; };
const everyone = (app, x) => { const w = wants(x); return app.room.direct ? app.room.info.members.every((m) => w.includes(m.id)) : w.length > 1 && w.length >= app.room.people.length; };

export default { open(app, item) { wall(app, app.store.get(item?.id || item)); const x = app.store.get(item?.id || item); if (x) setTimeout(() => one(app, x.id), 40); } };

function wall(app, first) {
  const s = app.store; let tab = first && done(first) ? 'done' : 'want', count = 40;
  app.page((v) => {
    v.right(app.more()); const W = () => app.stage.root.offsetWidth - 32, again = () => v.redraw(); addEventListener('resize', again); v.on(() => removeEventListener('resize', again));
    const strip = (x) => { const w = wants(x), all = everyone(app, x); return h('button.wi-tag', { key: x.id, class: all && 'all', style: { '--w': wide(x.title) + 'px', '--s': sway(x.id) + 'px', '--n': per(x.title) }, onclick: () => one(app, x.id), 'aria-label': x.title }, h('b', { 'data-no-hans': '' }, tall(x.title)), h('small', all && app.room.direct ? '都想' : name(who(app, x.author)), w.length > 1 && !(all && app.room.direct) && h('i', '＋' + (w.length - 1)))); };
    // 一排掛滿就換下一排
    const rows = (list) => { const out = [[]]; let room = W(); for (const x of list) { const w = wide(x.title) + 14; if (w > room && out[out.length - 1].length) { out.push([]); room = W(); } out[out.length - 1].push(x); room -= w; } return out; };
    v.draw(() => {
      v.title('願望牆', { sub: away(app) ? '離線' : app.room.title });
      const all = s.list('wish'), todo = all.filter((x) => !done(x)).sort((a, b) => b.made - a.made), ok = all.filter(done).sort((a, b) => String(b.data.done || '').localeCompare(a.data.done || '') || b.changed - a.changed), list = tab === 'done' ? ok : todo, off = locked(app);
      v.foot(!off && tab === 'want' && btn(all.length ? '許一個願望' : '許第一個願望', () => edit(app), { kind: 'main', icon: 'plus' }));
      if (!all.length) return [lockBar(app), h('div.wi-first', { key: 'first' }, h('div.wi-row', { 'aria-hidden': 'true' }, ['一起看海', '', '去遠一點的地方'].map((t, i) => h('span.wi-tag', { class: !i && 'all', style: { '--w': '55px', '--s': [20, 34, 14][i] + 'px', '--n': 9 } }, h('b', t)))), h('h2', '想一起做什麼'))];
      return [lockBar(app), segmented([['want', '想做的' + (todo.length ? ' ' + todo.length : '')], ['done', '做到了' + (ok.length ? ' ' + ok.length : '')]], tab, (t) => { tab = t; count = 40; v.redraw(); }, { label: '願望', key: 'tab' }),
        !list.length ? h('p.wi-none', { key: 'none' }, tab === 'done' ? '還沒有蓋過章' : '牆上的都做到了')
          : tab === 'want' ? h('div.wi-wall', { key: 'wall' }, rows(list.slice(0, count)).map((r, i) => h('div.wi-row', { key: 'r' + i }, r.map(strip))))
            : h('div.wi-kept', { key: 'kept' }, list.slice(0, count).map((x) => h('button.wi-done', { key: x.id, class: x.data.pics?.[0] ? 'pic' : 'txt', onclick: () => one(app, x.id) }, x.data.pics?.[0] ? photo(x.data.pics[0]) : h('span.v', { 'data-no-hans': '' }, tall(x.title)), stamp(x), x.data.pics?.[0] && h('b', { 'data-no-hans': '' }, x.title)))),
        list.length > count && btn('更多', () => { count += 40; v.redraw(); }, { key: 'more', class: 'wi-more' })];
    });
  });
}
/** 印章：日期在中間 */
const stamp = (x, fresh) => { const [y, m, d] = String(x.data.done || time.dayKey(x.changed)).split('-'); return h('span.wi-stamp', { key: 'stamp', class: fresh && 'fresh', role: 'img', 'aria-label': '做到了 ' + dots(x.data.done || x.changed) }, h('small', '做到了'), h('b.mk-num', m + '.' + d), h('small.mk-num', y)); };

// ---------- 一條 ----------
function one(app, id) {
  const s = app.store; let fresh = false;
  app.page((v) => {
    const failed = oops(app, () => v.redraw());
    const keep = async () => { const x = s.get(id), a = await app.open('memory'), mem = await a?.keep?.({ day: x.data.done, text: x.title, pics: x.data.pics || [], from: x.id }); if (mem) await s.save(id, { data: { mem } }).catch(() => {}); };
    const finish = async (again) => { const r = await finished(app, id, again); if (r && !again) { fresh = true; v.redraw.now(); setTimeout(() => { fresh = false; }, 700); app.toast('已放進足跡'); } };
    v.right(app.more(() => { const x = s.get(id); return !x || locked(app) ? [] : [{ icon: 'pencil', label: '修改', run: () => (done(x) ? finish(true) : edit(app, x)) }, done(x) && { icon: 'undo', label: '改回還沒做到', run: () => s.save(id, { state: '' }).catch(failed) },
      (x.author === app.me || app.lead) && { icon: 'trash', label: '刪除', bad: true, run: async () => { try { v.close(); await s.drop(id); app.toast('已刪除', { action: { label: '復原', run: () => s.restore(id).catch(failed) } }); } catch (e) { failed(e); } } }]; }, { share: () => s.get(id) }));
    v.draw(() => {
      const x = s.get(id); v.title('願望'); if (!x) { v.foot(); return h('p.so-wait', '這個願望不在了'); }
      const w = wants(x), mine = w.includes(app.me), off = locked(app), ok = done(x), pics = x.data.pics || [];
      v.foot(off ? null : ok ? !x.data.mem && btn('收進共同記憶', keep, { icon: 'heart-handshake' })
        : [!mine ? btn('我也想', app.run(() => s.mark(id, 'want')), { icon: 'heart', key: 'w' }) : x.author !== app.me && btn('取消想做', app.run(() => s.mark(id, 'want', null)), { key: 'w' }), btn('做到了', () => finish(), { kind: 'main', icon: 'stamp', key: 'd' })]);
      return [ok && pics.length > 0 && h('div.wi-pics', { key: 'pics', class: pics.length === 1 && 'one' }, pics.map((p, i) => photo(p, { onclick: () => look(app.stage, pics, i) }))),
        h('div.wi-one', { key: 'one', class: ok && 'ok' }, h('div.wi-tag.big', { class: everyone(app, x) && 'all', style: { '--w': cols(x.title) * 44 + 40 + 'px', '--s': '44px', '--n': per(x.title) } }, h('b', { 'data-no-hans': '' }, tall(x.title))), ok && stamp(x, fresh)),
        h('div.wi-info', { key: 'info' }, ok && x.data.note && h('p.note', { 'data-no-hans': '' }, x.data.note), x.body && h('p', { 'data-no-hans': '' }, x.body), h('p.who', w.length > 4 ? w.length + ' 個人想做' : w.map((p, i) => [i > 0 && '、', name(who(app, p))]), w.length <= 4 && (w.length > 1 ? '都想做' : '想做')))];
    });
  });
}

// ---------- 寫 ----------
function edit(app, x) {
  let title = x?.title || '', body = x?.body || '', busy = false; const v = app.push((v) => {
    v.title(x ? '修改願望' : '許一個願望');
    const save = app.run(async () => { const t = title.replace(/\s+/g, ' ').trim(); if (!t || busy) return; busy = true; try { if (x) await app.store.save(x.id, { title: t, body: body.trim() }); else await app.store.add('wish', { title: t, body: body.trim(), data: {} }); v.close(); } catch (e) { oops(app)(e); } finally { busy = false; } });
    const foot = () => v.foot(btn(x ? '儲存' : '掛上去', save, { kind: 'main', disabled: !title.trim() }));
    v.draw(() => { foot(); return [h('div.wi-one.write', { key: 'one' }, h('div.wi-tag.big', { style: { '--w': cols(title || ' ') * 44 + 40 + 'px', '--s': '30px', '--n': per(title || '一起……') } }, h('b', { 'data-no-hans': '' }, title ? tall(title) : h('i', '一起……')))),
      h('div.wi-fld', { key: 't' }, h('span', '想做的事'), input({ value: title, max: 36, placeholder: '一起去看海', label: '想做的事', oninput: (t) => { title = t; v.redraw(); }, onenter: save })),
      h('div.wi-fld', { key: 'b' }, h('span', '補充'), area({ value: body, max: 500, rows: 2, placeholder: '時間、地點、理由', label: '補充', oninput: (t) => { body = t; } }))]; });
  }); setTimeout(() => v.alive && v.body.querySelector('input')?.focus({ preventScroll: true }), 340);
}
/** 做到了：哪一天、照片、一句話。回傳有沒有存好 */
async function finished(app, id, again) {
  const x = app.store.get(id), shots = new Shots(x.data.pics, 6); let day = x.data.done || time.dayKey(), note = x.data.note || '';
  const v = app.push((v) => {
    v.title(again ? '修改' : '做到了');
    v.foot(btn(again ? '儲存' : '蓋章', app.run(async () => { try { const pics = await shots.up(app.room.id); await app.store.save(id, { state: 'done', data: { done: day || time.dayKey(), pics: pics.length ? pics : null, note: note.trim() || null } }); v.close(true); } catch (e) { oops(app)(e); } }), { kind: 'main', icon: again ? null : 'stamp' }));
    v.draw(() => [h('h2.wi-t', { key: 'h', 'data-no-hans': '' }, x.title), h('div.wi-fld', { key: 'd' }, h('span', '哪一天'), input({ type: 'date', value: day, max: time.dayKey(), label: '哪一天', onchange: (t) => { day = t; } })), h('div.wi-fld', { key: 'p' }, h('span', '照片'), shotRow(app, shots, () => v.redraw())), h('div.wi-fld', { key: 'n' }, h('span', '一句話'), area({ value: note, max: 160, rows: 2, placeholder: '記得什麼', label: '一句話', oninput: (t) => { note = t; } }))]);
  });
  return !!(await v.done);
}
