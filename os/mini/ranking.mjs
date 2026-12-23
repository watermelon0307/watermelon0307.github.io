// 年度榜單：提名 → 投票 → 一起揭曉。截止之前誰都看不到票數，誰投給誰永遠不公開（伺服器不送）。
// year 一份榜單（data：awards＝[{ id, n 獎名, k:'c'＝角色或場面（要寫出處）}]、until 截止；state：''提名 vote 投票 done 揭曉）
// pick 提名（slot＝獎項，data：key cat from 出處）· ballot 選票（slot＝獎項，data.v＝提名編號）· 結果走 warmth_link_club_result
import { h, svg, css, icon, btn, iconBtn, empty, waiting, broken, field, input, section, segmented, chips } from '../social/kit.mjs';
import { rpc, cache } from '../social/net.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { actor, cover, mini, pickWork, who } from './club-kit.mjs';
await css(import.meta.url, './ranking.css');

const SET = [['年度動畫', ''], ['年度漫畫', ''], ['年度小說', ''], ['年度遊戲', ''], ['年度角色', 'c'], ['年度名場面', 'c'], ['最意外', ''], ['最好哭', ''], ['最想推給別人', ''], ['年度片頭曲', 'c'], ['年度配角', 'c'], ['最可惜', '']];
const rid = () => Math.random().toString(36).slice(2, 10) || 'a1';
const ended = (app, y) => y.state === 'done' || (y.state === 'vote' && y.data.until && Date.parse(y.data.until) <= app.store.now());
const yearOf = (y) => /(\d{4})/.exec(y.title)?.[1] || String(new Date(y.made).getFullYear());
const nameOf = (y) => y.title.replace(yearOf(y), '').replace(/^\s*年(?!度)/, '').trim() || y.title;   // 旁邊已經有大大的年份，不再寫一次
const left = (app, y) => { const m = Math.max(1, Math.ceil((Date.parse(y.data.until) - app.store.now()) / 6e4)); return m < 60 ? '剩 ' + m + ' 分鐘' : m < 2880 ? '剩 ' + Math.floor(m / 60) + ' 小時' : '剩 ' + Math.floor(m / 1440) + ' 天'; };
const about = (app, y) => { const s = app.store; if (ended(app, y)) return '已揭曉'; if (y.state === 'vote') return y.data.until ? '投票中・' + left(app, y) : '投票中'; return '提名中・' + s.list('pick', { parent: y.id }).length + ' 個'; };
/** 階梯上空著的位置：還沒揭曉的樣子 */
const plinth = () => svg('svg.rk-plinth', { viewBox: '0 0 220 120', 'aria-hidden': 'true', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.2, 'stroke-linejoin': 'round' }, svg('path', { d: 'M78 116V52h64v64M14 116V76h64M142 88h64v28M4 116h212' }), svg('path', { d: 'M96 40h28M100 40c0-14 4-22 10-28 6 6 10 14 10 28', 'stroke-dasharray': '3 4' }), svg('path', { d: 'M178 60v10M173 65h10M42 46v8M38 50h8', opacity: .6 }));

export default {
  async open(app, item) { home(app); const s = app.store, x = item && s.get(item?.id || item), y = x?.kind === 'year' ? x : x && s.get(x.parent); if (y) openYear(app, y.id); else if (item) app.toast('這份榜單已經不在了'); },
  brief(app) { const y = app.store.list('year').filter((x) => !ended(app, x)).at(-1); return y ? about(app, y) : ''; }
};

function home(app) {
  const s = app.store;
  app.page((v) => {
    v.title('年度榜單', { sub: app.room.title }); v.right(app.more());
    v.draw(() => {
      const lock = locked(app), all = s.list('year').sort((a, b) => b.made - a.made), live = all.filter((y) => !ended(app, y)), old = all.filter((y) => ended(app, y));
      v.foot(lock || !all.length ? null : btn('新榜單', () => make(app), { icon: 'plus', kind: live.length ? '' : 'main', block: true }));
      if (!all.length) return [lockBar(app), h('div.rk-none', { key: 'none' }, plinth(), h('h2', '今年的第一名是誰'), h('p', '截止前看不到票數'), !lock && btn('開一份榜單', () => make(app), { kind: 'main' }))];
      const card = (y) => h('button.rk-card', { key: y.id, onclick: () => openYear(app, y.id) }, h('i', { 'aria-hidden': 'true' }, yearOf(y)), h('b', { 'data-no-hans': '' }, nameOf(y)), h('span', about(app, y)), h('small.so-clip', { 'data-no-hans': '' }, y.data.awards.map((a) => a.n).join('　')));
      return [lockBar(app), live.length > 0 && h('div.rk-cards', { key: 'live' }, live.map(card)), old.length > 0 && section('揭曉過的', { key: 'old' }, h('div.rk-old', old.map((y) => h('button', { key: y.id, onclick: () => openYear(app, y.id) }, h('i', yearOf(y)), h('b.so-clip', { 'data-no-hans': '' }, nameOf(y)), h('small', y.data.awards.length + ' 個獎'), icon('chevron-right', 16)))))];
    });
  });
}

/** 開一份或改獎項（開始投票之後伺服器不讓改） */
function make(app, old) {
  const s = app.store, d = new Date(s.now()), y0 = d.getMonth() < 2 ? d.getFullYear() - 1 : d.getFullYear(); let own = '', kind = '';
  const f = old ? { title: old.title, awards: old.data.awards.map((a) => ({ ...a })) } : { title: y0 + ' 年度榜單', awards: SET.slice(0, 7).filter(([n]) => !['年度小說', '年度遊戲'].includes(n)).map(([n, k]) => ({ id: rid(), n, k })) };
  const used = old ? new Set(s.list('pick', { parent: old.id }).map((p) => p.slot)) : new Set();
  const flip = (n, k) => { const i = f.awards.findIndex((a) => a.n === n); if (i >= 0) { if (used.has(f.awards[i].id)) { app.toast('這個獎已經有提名了'); return; } f.awards.splice(i, 1); } else if (f.awards.length < 20) f.awards.push({ id: rid(), n, k }); else { app.toast('最多 20 個獎'); return; } l.redraw(); foot(); };
  const add = () => { const n = own.trim().slice(0, 20); if (!n) return; if (!f.awards.some((a) => a.n === n)) flip(n, kind); own = ''; l.redraw(); const el = document.getElementById('rk-own'); if (el) el.value = ''; };
  const l = app.stage.sheet({ title: old ? '編輯榜單' : '新榜單', body: () => { const extra = f.awards.filter((a) => !SET.some(([n]) => n === a.n)); return [field('名稱', input({ id: 'rk-t', value: f.title, max: 40, oninput: (t) => { f.title = t; foot(); } }), { key: 't' }),
    h('div.so-fld.rk-set', { key: 'set' }, h('div.lb', h('span', '獎項'), h('i', f.awards.length + ' 個')), chips([...SET.map(([n]) => [n, n]), ...extra.map((a) => [a.n, a.n])], f.awards.map((a) => a.n), (v) => { const now = new Set(f.awards.map((a) => a.n)), next = new Set(v), n = [...next].find((x) => !now.has(x)) ?? [...now].find((x) => !next.has(x)); if (n) flip(n, SET.find(([x]) => x === n)?.[1] ?? ''); }, { multi: true, label: '獎項' })),
    h('div.so-fld', { key: 'own' }, h('div.lb', h('span', '自己取一個')), h('div.rk-own', input({ id: 'rk-own', value: own, max: 20, placeholder: '最想住進去的世界', label: '獎項名稱', oninput: (t) => { own = t; }, onenter: add }), btn('加上', add, { class: 'fit' })), segmented([['', '頒給作品'], ['c', '頒給角色或場面']], kind, (k) => { kind = k; l.redraw(); }, { name: 'rk-kind', label: '頒給什麼' }))]; } });
  const foot = () => l.foot(btn(old ? '存好' : '開始提名', app.run(async () => {
    const title = f.title.trim(), awards = f.awards.map((a) => ({ id: a.id, n: a.n, ...(a.k && { k: a.k }) }));
    if (old) { await s.save(old.id, { title, data: { awards } }); l.close(); return; }
    const p = s.add('year', { title, data: { awards } }); await p; l.close(); openYear(app, p.id); app.share(s.get(p.id), title).catch(oops(app));
  }), { kind: 'main', block: true, disabled: !f.title.trim() || !f.awards.length })); foot();
}

export function openYear(app, id) {
  const s = app.store, shown = cache('rank.' + app.room.id); let res = null, err = null, busy = false, tick = 0;
  return app.page((v) => {
    const Y = () => s.get(id), fail = oops(app, () => v.redraw()), act = actor(app, fail);
    const boss = (y) => y.author === app.me || app.lead;
    const load = async () => { if (busy || res) return; busy = true; err = null; try { res = await rpc('club_result', { p_id: id }); } catch (e) { err = e; } busy = false; v.redraw(); };
    v.on(() => clearTimeout(tick));
    v.right(app.more(() => { const y = Y(); if (!y || locked(app)) return []; const end = ended(app, y); return [end && res && { icon: 'image', label: '存成圖片', run: keep }, end && res && { icon: 'play', label: '再揭曉一次', run: () => reveal(app, y, res) }, boss(y) && !y.state && { icon: 'pencil', label: '編輯榜單', run: () => make(app, y) }, boss(y) && y.state === 'vote' && !end && { icon: 'clock', label: '改截止時間', run: () => deadline(y) }, boss(y) && y.state === 'vote' && !end && !s.list('ballot', { parent: id }).length && { icon: 'undo', label: '回到提名', run: act(() => s.save(id, { state: '' })) }, boss(y) && { icon: 'trash', label: '刪除榜單', bad: true, run: remove }]; }, { share: Y }));
    const remove = async () => { if (!await app.stage.confirm({ title: '刪除這份榜單？', text: '所有人的提名和選票會一起刪除。', ok: '刪除', danger: true })) return; v.close(); s.drop(id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch(fail) } }), fail); };
    const keep = app.run(async () => { const [{ snap }, { save }] = await Promise.all([import('../social/snap.mjs'), import('../social/media.mjs')]); await save(await snap(v.body.querySelector('.rk-poster'), { scale: 3, bg: true, pad: 20 }), Y().title + '.png', 'image/png'); });
    const deadline = (y) => {
      const at = (d, hh = 22) => { const t = new Date(s.now() + d * 864e5); t.setHours(hh, 0, 0, 0); return t; }, two = (n) => String(n).padStart(2, '0'), loc = (t) => t.getFullYear() + '-' + two(t.getMonth() + 1) + '-' + two(t.getDate()) + 'T' + two(t.getHours()) + ':' + two(t.getMinutes());
      const now = y.data.until ? new Date(y.data.until) : null; let k = now ? 'own' : '3', t = loc(now || at(3));
      const l = app.stage.sheet({ title: y.state ? '截止時間' : '開始投票', body: () => [chips([['1', '明天晚上'], ['3', '3 天後'], ['7', '一週後'], ['own', '自己選'], ['no', '不設時間']], k, (x) => { k = x; if (/\d/.test(x)) t = loc(at(+x)); l.redraw(); }, { key: 'k', label: '截止時間' }),
        k === 'no' ? h('p.so-note', { key: 'no' }, '由你按下截止') : h('div.rk-when', { key: 'w' }, input({ type: 'datetime-local', value: t, label: '截止時間', onchange: (x) => { if (x) { t = x; k = 'own'; l.redraw(); } } })), !y.state && h('p.so-note', { key: 'n' }, '開始後不能再提名，也不能改獎項')],
        foot: btn(y.state ? '存好' : '開始投票', act(async () => { const until = k === 'no' ? null : new Date(t).toISOString(); if (until && Date.parse(until) <= s.now()) { app.toast('截止時間要在未來'); return; } await s.save(id, { state: 'vote', data: { until } }); l.close(); }), { kind: 'main', block: true }) });
    };
    const close = async () => { const n = new Set(s.list('ballot', { parent: id }).map((b) => b.author)).size; if (await app.stage.confirm({ title: '現在截止？', text: n + '／' + app.room.people.length + ' 人投過。截止後不能再投，也不能重開。', ok: '截止' })) act(async () => { await s.save(id, { state: 'done' }); })(); };
    const nominate = async (a, from) => {
      const y = Y(), mine = s.list('pick', { parent: id, where: (p) => p.slot === a.id && p.author === app.me }); if (mine.length >= 5) { app.toast('一個獎最多提 5 個'); return; } let patch;
      if (a.k !== 'c') { const x = await pickWork(app, { title: a.n, skip: s.list('pick', { parent: id, where: (p) => p.slot === a.id }).map((p) => p.data.key) }); if (!x) return; patch = { title: x.title, data: { key: x.key, cat: x.cat || null } }; }
      else { patch = await named(app, a, from); if (!patch) return; }
      act(() => s.add('pick', { parent: y.id, slot: a.id, ...patch }))();
    };
    v.draw(() => {
      const y = Y(); if (!y) { v.foot(null); return empty({ title: '這份榜單不在了' }); } const lock = locked(app), end = ended(app, y), picks = s.list('pick', { parent: id }), of = (a) => picks.filter((p) => p.slot === a.id);
      clearTimeout(tick); if (y.state === 'vote' && !end && y.data.until) tick = setTimeout(() => v.redraw(), Math.min(6e4, Date.parse(y.data.until) - s.now() + 400));
      v.title(end ? '' : y.title, end ? {} : { sub: about(app, y) });
      if (end) {
        if (!res) { v.foot(null); if (y.busy) return waiting(4); if (!err) { load(); return waiting(4); } return broken(err, () => { err = null; v.redraw(); }); }
        const seen = (shown.get() || {})[id]; if (!seen) { v.foot(btn('開始揭曉', () => reveal(app, y, res, () => { shown.set({ ...(shown.get() || {}), [id]: 1 }); v.redraw(); }), { kind: 'main', block: true, key: 'go' })); return h('div.rk-gate', { key: 'gate' }, h('i', { 'aria-hidden': 'true' }, yearOf(y)), h('h2', { 'data-no-hans': '' }, nameOf(y)), h('p', res.voters + ' 人投票・' + y.data.awards.length + ' 個獎'), h('button', { onclick: () => { shown.set({ ...(shown.get() || {}), [id]: 1 }); v.redraw(); } }, '直接看結果')); }
        v.foot(btn('存成圖片', keep, { icon: 'image', block: true, key: 'k' })); return [lockBar(app), poster(app, y, res, of)];
      }
      if (!y.state) {
        v.foot(lock ? null : boss(y) ? btn('開始投票', () => deadline(y), { kind: 'main', block: true, disabled: !picks.length, key: 'v' }) : null);
        return [lockBar(app), y.data.awards.map((a) => h('section.rk-aw', { key: a.id }, h('header', h('h3', { 'data-no-hans': '' }, a.n), !lock && iconBtn('plus', '提名' + a.n, () => nominate(a))),
          of(a).length ? h('div.rk-noms', of(a).map((p) => h('div', { key: p.id }, p.data.key ? mini(p) : null, h('span.x', h('b', { 'data-no-hans': '' }, p.title), p.data.from && h('small', { 'data-no-hans': '' }, p.data.from)), who(app, p.author, 26), !lock && (p.author === app.me || app.lead) && h('button.so-ib', { 'aria-label': '收回' + p.title, onclick: act(() => s.drop(p.id)) }, icon('x', 17))))) : h('button.rk-blank', { disabled: lock, onclick: () => nominate(a) }, lock ? '沒有提名' : '提第一個')))];
      }
      const ballots = s.list('ballot', { parent: id }), my = new Map(ballots.filter((b) => b.author === app.me).map((b) => [b.slot, b])), can = y.data.awards.filter((a) => of(a).length), done = can.filter((a) => my.has(a.id)).length, voters = [...new Set(ballots.map((b) => b.author))];
      const vote = (a, p) => act(async () => { const old = my.get(a.id); if (old?.data.v === p.id) await s.drop(old.id); else if (old) await s.save(old.id, { data: { v: p.id } }, { force: true }); else await s.add('ballot', { parent: id, slot: a.id, data: { v: p.id } }); });
      v.foot(lock ? null : boss(y) ? btn('截止並揭曉', close, { kind: done === can.length ? 'main' : '', block: true, key: 'c' }) : null);
      return [lockBar(app), h('div.rk-prog', { key: 'prog' }, h('b', String(done)), h('span', '／' + can.length + ' 個獎投好了'), h('span.p', { 'aria-label': voters.length + ' 人投過' }, voters.slice(0, 5).map((p) => who(app, p, 26)), voters.length > 5 && h('small', '+' + (voters.length - 5)))),
        can.map((a) => h('section.rk-aw', { key: a.id }, h('header', h('h3', { 'data-no-hans': '' }, a.n)), h('div.rk-vote', { role: 'radiogroup', 'aria-label': a.n }, of(a).map((p) => { const on = my.get(a.id)?.data.v === p.id; return h('button', { key: p.id, role: 'radio', 'aria-checked': on, disabled: lock, onclick: vote(a, p) }, p.data.key ? mini(p) : null, h('span.x', h('b', { 'data-no-hans': '' }, p.title), p.data.from && h('small', { 'data-no-hans': '' }, p.data.from)), h('span.o', { 'aria-hidden': 'true' }, on && icon('check', 16))); })))), h('p.rk-hush', { key: 'hush' }, '誰投給誰不會公開')];
    });
  });
}
/** 角色、場面：名字加出處 */
async function named(app, a, from = '') {
  const f = { t: '', from }; const l = app.stage.sheet({ title: a.n, body: () => [field('提名', input({ id: 'rk-n', value: f.t, max: 80, placeholder: '名字或場面', oninput: (t) => { f.t = t; foot(); } }), { key: 't' }), h('div.so-fld', { key: 'f' }, h('div.lb', h('span', '出自')), h('button.cb-work', { class: !f.from && 'none', onclick: async () => { const x = await pickWork(app, { title: '出自哪一部' }); if (x) { f.from = x.title; l.redraw(); } } }, h('b', { 'data-no-hans': f.from ? '' : undefined }, f.from || '選作品'), icon(f.from ? 'chevron-right' : 'plus', 18)))] });
  const foot = () => l.foot(btn('提名', () => l.close({ title: f.t.trim(), data: { from: f.from || null } }), { kind: 'main', block: true, disabled: !f.t.trim() })); foot(); return (await l.done) || null;
}
/** 這個獎的名次：[{ p, n, first }]，同票並列 */
const tally = (a, res, of) => { const t = res.awards?.[a.id] || {}, l = of(a).map((p) => ({ p, n: t[p.id] || 0 })).sort((x, y) => y.n - x.n), top = l[0]?.n || 0; return l.map((x) => ({ ...x, first: top > 0 && x.n === top })); };

function poster(app, y, res, of) {
  return h('article.rk-poster', { key: 'poster' }, h('header', h('i', { 'aria-hidden': 'true' }, yearOf(y)), h('h2', { 'data-no-hans': '' }, nameOf(y)), h('p', { 'data-no-hans': '' }, [app.room.direct ? '' : app.room.title, res.voters + ' 人投票'].filter(Boolean).join('・'))),
    y.data.awards.filter((a) => of(a).length).map((a) => { const l = tally(a, res, of), win = l.filter((x) => x.first), rest = l.filter((x) => !x.first && x.n > 0).slice(0, 3); return h('section', { key: a.id }, h('h3', { 'data-no-hans': '' }, a.n), win.length ? win.map(({ p, n }) => h('div.w', { key: p.id }, p.data.key ? h('span.cov', { 'aria-hidden': 'true' }, cover(p, { mini: true })) : null, h('span.x', h('b', { 'data-no-hans': '' }, p.title), p.data.from && h('small', { 'data-no-hans': '' }, p.data.from)), h('em', n + ' 票'))) : h('p', '沒有人投'), rest.length > 0 && h('p.r', { 'data-no-hans': '' }, rest.map(({ p, n }) => h('span', { key: p.id }, p.title + ' ' + n)))); }));
}

/** 揭曉：一次一個獎。先看到入圍的，按一下，沒得獎的退開，留下第一名。 */
function reveal(app, y, res, after) {
  const s = app.store, of = (a) => s.list('pick', { parent: y.id, where: (p) => p.slot === a.id }), list = y.data.awards.filter((a) => of(a).length); let i = 0, on = false;
  return app.push((v) => {
    v.title(''); v.el.classList.add('rk-show'); let ended_ = false; const end = () => { if (!ended_) { ended_ = true; after?.(); } }; v.on(end);
    v.draw(() => {
      const a = list[i], l = tally(a, res, of), win = l.filter((x) => x.first), rest = l.filter((x) => !x.first), last = i === list.length - 1, go = () => { if (!on) on = true; else if (last) { v.close(); return; } else { i++; on = false; } v.redraw(); };
      v.foot(btn(!on ? '揭曉' : last ? '看整份榜單' : '下一個獎', go, { kind: on ? '' : 'main', block: true, key: 'go' }));
      return h('div.rk-stage', { key: a.id, class: on && 'on' }, h('small', i + 1 + '／' + list.length), h('h2', { 'data-no-hans': '' }, a.n), h('span.ray', { 'aria-hidden': 'true' }),
        on ? h('div.win', { key: 'win', 'aria-live': 'polite' }, win.length ? [h('div.ws', win.slice(0, 3).map(({ p }) => h('div', { key: p.id }, p.data.key && h('span.cov', { 'aria-hidden': 'true' }, cover(p)), h('b', { 'data-no-hans': '' }, p.title), p.data.from && h('small', { 'data-no-hans': '' }, p.data.from)))), h('p', (win.length > 1 ? '並列・各 ' : '') + win[0].n + ' 票')] : h('b', '沒有人投'), rest.length > 0 && h('ul', rest.slice(0, 5).map(({ p, n }) => h('li', { key: p.id }, h('span.so-clip', { 'data-no-hans': '' }, p.title), h('i', n + ' 票')))))
          : h('ul.short', { key: 'short' }, l.map(({ p }) => p).sort((x, z) => x.made - z.made).slice(0, 8).map((p) => h('li', { key: p.id }, h('b', { 'data-no-hans': '' }, p.title), p.data.from && h('small', { 'data-no-hans': '' }, p.data.from)))));
    });
  });
}
