// 投票：進行中與結束的清單、一個投票的頁面。單選、多選、排序；記名、匿名（伺服器只給票數）；限時；大家可以加選項。
// 算法 poll-core · 長條與投票的動作 poll-parts · 表單與每週觀影會 poll-edit · 聊天卡片 poll-card
import { h, icon, btn, row, list, section, empty, avatars, time } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { closed, options, mine, people, counts, voters, about, until } from './poll-core.mjs';
import { bars, settle, atEnd, canEdit } from './poll-parts.mjs';
import { form, fresh, edit, again } from './poll-edit.mjs';
import { clock, dateLine } from './calendar-core.mjs';
import { changed, person } from './calendar-parts.mjs';

/** 記名的投票：誰投了什麼、誰還沒投。排序的一個人一列，照他排的順序 */
function roster(app, id) {
  const get = () => app.store.get(id), group = (label, ids) => ids.length > 0 && h('div.mcal-roll', { key: label }, h('small', label + ' ' + ids.length), h('div', ids.slice(0, 200).map((p) => person(app, p))));
  const l = app.stage.sheet({ title: '投票名單', onClose: () => off(), body: () => {
    const x = get(); if (!x) return empty({ small: true, title: '這個投票已經刪除' });
    const all = options(x), votes = (x.marks || []).filter((m) => m.k === 'vote'), word = (i) => all.find((o) => o.i === i)?.t, rest = closed(x) ? [] : app.room.people.map((p) => p.id).filter((p) => !votes.some((m) => m.p === p));
    return h('div.mpoll-roster', x.data.rank ? votes.map((m) => h('div.mcal-roll', { key: m.p }, person(app, m.p), h('p', { 'data-no-hans': '' }, (m.v?.o || []).map(word).filter(Boolean).map((t, i) => i + 1 + ' ' + t).join('・')))) : all.map((o) => group(o.t, voters(x, o.i))), group('還沒投', rest));
  } }), off = app.store.on(() => l.redraw());
}

function openPoll(app, id) {
  const s = app.store; let draft = null, stop = () => {};
  return app.page((v) => {
    v.title('投票', { sub: app.room.title }); v.on(() => stop());
    const get = () => s.get(id), fail = oops(app, () => v.redraw());
    const end = async (pick = null) => { try { await rpc('poll_close', { p_id: id, p_pick: pick }); await s.sync(); if (get()?.data.club) changed(); } catch (e) { fail(e); } };
    const finish = async () => { const x = get(); if (await app.stage.confirm({ title: '現在結束投票？', text: '結束後就不能再投，也不能重新打開。', ok: '結束投票', cancel: '先不要' })) return end(x && null); };
    const more = async () => { const t = await app.stage.ask({ title: '加選項', placeholder: '寫一個選項', max: 60, ok: '加入', allowEmpty: false }); if (!t) return; try { const r = await rpc('poll_add', { p_id: id, p_text: t }); await s.sync(); if (r.again) app.toast('已經有「' + t + '」了'); } catch (e) { fail(e); } };
    const remove = async (x) => { if (!await app.stage.confirm({ title: '刪掉這個投票？', text: '大家投的票也會一起不見。', ok: '刪掉', danger: true })) return; v.close(); try { await s.drop(x.id); app.toast('已刪除', { action: { label: '復原', run: () => s.restore(x.id).catch((e) => app.stage.fail(e)) } }); } catch (e) { app.stage.fail(e); } };
    v.right(app.more(() => { const x = get(); if (!x) return []; const can = canEdit(app, x), over = closed(x); return [
      can && !over && { icon: 'pencil', label: '修改', run: () => form(app, edit(x)) }, can && !over && { icon: 'check', label: '結束投票', run: finish }, can && { icon: 'trash', label: '刪除', bad: true, run: () => remove(x) }]; }, { share: get }));
    v.draw(() => {
      const x = get(); if (!x) { v.foot(); return empty({ icon: 'vote', title: '這個投票已經刪除', action: { label: '返回', onclick: () => v.close(), kind: 'ghost' } }); }
      settle(app, x); stop(); stop = atEnd(x, () => v.redraw());
      const over = closed(x), can = canEdit(app, x), now = mine(x, app.me), rank = x.data.rank && !over, order = draft ?? now, club = x.data.club, win = x.data.win || [], tie = over && club && !x.data.event && x.state === 'closed', dirty = rank && draft && JSON.stringify(draft) !== JSON.stringify(now), n = people(x);
      const rest = x.hush?.vote ? [] : app.room.people.filter((p) => !(x.marks || []).some((m) => m.k === 'vote' && m.p === p.id));
      v.foot(dirty ? btn('送出排序', app.stage.run(async () => { try { await s.mark(id, 'vote', draft.length ? { o: draft } : null); draft = null; v.redraw(); } catch (e) { fail(e); } }), { kind: 'main' }) : over && club && x.data.event && !locked(app) ? btn('開下一週', () => form(app, again(x)), { kind: 'main', icon: 'repeat' }) : []);
      return [
        lockBar(app),
        h('div.mpoll-head', { key: 'head' }, h('h2', x.title), h('p', about(x) + (rank ? '，照喜好點' : '')), x.body && h('p', { 'data-no-hans': '', style: { fontSize: '15px', whiteSpace: 'pre-line' } }, x.body), club && h('p', dateLine(Date.parse(club.at)) + clock(Date.parse(club.at)) + ' 一起看' + (club.place ? '，' + club.place : ''))),
        tie && h('p.mcal-state', { key: 'tie', style: { margin: '0 var(--pad) 14px' } }, icon('hourglass'), h('span', can ? (win.length ? '同票了，點一部決定' : '沒有人投，點一部決定') : '等發起的人決定')),
        h('div.mpoll-body', { key: 'body' }, bars(app, x, { faces: true, draft: rank ? order : null, pick: rank ? (i) => { draft = order.includes(i) ? order.filter((k) => k !== i) : [...order, i]; v.redraw(); } : tie && can ? (i) => (win.length && !win.includes(i) ? app.toast('從同票的裡面挑') : end(i)) : null }),
          !over && !locked(app) && (x.data.add || can) && options(x).length < 30 && h('button.mpoll-add', { onclick: more }, icon('plus'), club ? '加一部' : '加選項'),
          h(x.hush?.vote ? 'p.mpoll-who' : 'button.mpoll-who', { onclick: x.hush?.vote ? null : () => roster(app, id) }, h('span', { style: { flex: 1 } }, n + ' 人投了' + (rest.length && !over && rest.length <= 60 ? '，' + rest.length + ' 人還沒' : '')), !over && rest.length > 0 && rest.length < 60 && avatars(rest, 24, 4), !x.hush?.vote && icon('chevron-right', { style: { '--i': '16px' } }))),
        x.data.event && section('接下來', { key: 'next' }, list(row({ icon: 'calendar-check', title: '共同日程', value: time.day(Date.parse(club.at)) + ' ' + clock(Date.parse(club.at)), onclick: () => app.open('calendar', x.data.event) }), x.data.film && row({ icon: 'film', title: '觀影清單', onclick: () => app.open('watch', x.data.film) }))),
        h('p.so-note', { key: 'by', style: { margin: '14px calc(var(--pad) + 4px) 0' } }, (x.author === app.me ? '我發起' : app.room.nameOf(x.author) + ' 發起') + '，' + time.ago(x.made))
      ];
    });
  });
}

/** 每週觀影會：還在投、選好了還沒看的那一場就直接打開；沒有就開新的，上次沒選上的留著。want＝大家都想看的 */
function club(app, want) {
  const last = app.store.list('poll', { where: (x) => x.data.club, sort: (a, b) => b.made - a.made })[0];
  if (last && (!closed(last) || Date.parse(last.data.club.at) > Date.now())) { openPoll(app, last.id); return; } if (locked(app)) return;
  const d = last ? again(last) : fresh(true), has = new Set(d.opts.map((o) => o.t.toLowerCase())), more = want.filter((t) => !has.has(t.toLowerCase())).map((t) => ({ t: t.slice(0, 60) }));
  if (more.length) d.opts = [...d.opts.filter((o) => o.t), ...more].slice(0, 12); while (d.opts.length < 2) d.opts.push({ t: '' });
  form(app, d).then((x) => x && openPoll(app, x.id));
}

export default {
  brief(app) { const n = app.store.list('poll', { where: (x) => !closed(x) && !mine(x, app.me).length }).length; return n ? n + ' 個還沒投' : ''; },
  open(app, item) {
    const s = app.store; let shown = 40;
    app.page((v) => {
      v.title('投票', { sub: app.room.title }); v.right(app.more([], { share: null, home: true }));
      const start = async () => { const x = await form(app, fresh()); if (x && v.alive) openPoll(app, x.id); };
      const one = (x) => { const n = counts(x), all = options(x), top = Math.max(1, ...all.map((o) => n[o.i])), over = closed(x), voted = mine(x, app.me).length, win = (x.data.win || []).map((i) => x.data.options[i]?.t); settle(app, x);
        return h('button.mpoll-row', { key: x.id, onclick: () => openPoll(app, x.id) }, h('span.mpoll-bars', { class: over && 'off', 'aria-hidden': 'true' }, [...all].sort((a, b) => n[b.i] - n[a.i]).slice(0, 3).map((o) => h('i', { style: { '--v': Math.round(n[o.i] / top * 100) + '%' } }))),
          h('span.x', h('b.so-clip', x.title), h('small.so-clip', over && win.length ? (win.length > 1 ? '同票：' : '選了') + win.join('、') : people(x) + ' 人投了' + (until(x) && !over ? '・' + time.left(until(x)) : ''))), !over && !voted && h('span.so-tag', '未投')); };
      if (!locked(app)) v.foot(btn('發起投票', start, { kind: 'main', icon: 'plus' }));
      v.draw(() => {
        const all = s.list('poll', { sort: (a, b) => b.made - a.made }), on = all.filter((x) => !closed(x)), off = all.filter((x) => closed(x));
        return [lockBar(app), !all.length ? empty({ icon: 'vote', title: '還沒有投票', text: '選餐廳、挑片子、定時間。' }) : null,
          on.length ? section('進行中', { key: 'on' }, h('div.so-list', on.map(one))) : null, off.length ? section('已結束', { key: 'off' }, h('div.so-list', off.slice(0, shown).map(one))) : null,
          off.length > shown ? h('div', { key: 'more', style: { padding: '16px 0', textAlign: 'center' } }, btn('再看 40 個', () => { shown += 40; v.redraw(); }, { small: true })) : null];
      });
    });
    if (item === 'club' || item?.club) return club(app, item.club || []);
    const x = item && s.get(item); if (x) openPoll(app, x.id); else if (item) app.toast('這個投票已經刪除');
  }
};
