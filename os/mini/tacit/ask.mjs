// 作答：一頁一題。自己的答案用自己的墨，猜對方的時候整頁換成對方的墨；選到的字後面會印上一個圓。
import { h, btn, iconBtn, avatar, name } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { question, target, status } from './play.mjs';
import { SETS } from './sets.mjs';

const keyOf = (id) => 'draft:tacit:' + id.slice(0, 13);
/** 寫到一半的回合有幾題了（首頁用） */
export const drafted = (id) => { const d = prefs.peek(keyOf(id), null); return d ? d.a.filter((x) => x != null && x !== '').length : 0; };

export function askPage(app, rid, then) {
  return app.push((v) => {
    const s = app.store, r = s.get(rid), n = r.data.qs.length, both = r.data.mode === 'guess', steps = []; for (let i = 0; i < n; i++) { steps.push([i, 'a']); if (both) steps.push([i, 'g']); }
    const old = prefs.peek(keyOf(rid), null), d = { a: Array(n).fill(null), g: Array(n).fill(null), at: 0, ...(old ? structuredClone(old) : {}) }; d.at = Math.min(d.at, steps.length - 1); let wait = 0, leaving = false;
    const them = target(app, r), foe = them ? app.room.nameOf(them) : '', star = r.data.mode === 'star' && them !== app.me && !SETS[r.data.set]?.about, keep = () => prefs.set(keyOf(rid), { a: d.a, g: d.g, at: d.at }); v.el.classList.add('tacit-v');
    const filled = (x) => x != null && x !== '', cur = () => steps[d.at], val = () => { const [i, k] = cur(); return d[k][i]; };
    const go = (to) => { clearTimeout(wait); wait = 0; document.activeElement?.blur?.(); d.at = Math.max(0, Math.min(steps.length - 1, to)); keep(); v.body.scrollTop = 0; v.redraw(); };
    const set = (x, jump) => { const [i, k] = cur(); d[k][i] = x; keep(); v.redraw(); if (jump && d.at < steps.length - 1) { clearTimeout(wait); wait = setTimeout(() => v.alive && go(d.at + 1), 420); } };
    v.on(() => clearTimeout(wait));

    const send = app.run(async () => {
      const words = r.data.qs.flatMap((_, i) => [d.a[i], both ? d.g[i] : null]).filter((x) => typeof x === 'string' && x.length < 200 && !app.room.map?.has(x)); leaving = true;
      try { await s.add('answer', { parent: rid, body: words.join('\n').slice(0, 1900), data: { a: d.a, ...(both ? { g: d.g } : {}) } }); } catch (e) { leaving = false; if (e.code !== 'LINK_ALREADY') throw e; } prefs.set(keyOf(rid), null); then?.(rid); v.close();
    });
    const option = (x, label, on, extra) => h('button.tacit-opt', { key: String(x), role: 'radio', 'aria-checked': on, onclick: () => set(x, true) }, h('i', { 'aria-hidden': 'true' }), extra, h('b', label));
    const control = (q) => {
      const x = val(); if (q.t === 'pick') return h('div.tacit-opts', { key: 'o' + d.at, role: 'radiogroup', 'aria-label': q.q, class: q.o.length === 2 && 'two' }, q.o.map((o, i) => option(i, o, x === i)));
      if (q.t === 'who') return h('div.tacit-opts.who', { key: 'w' + d.at, role: 'radiogroup', 'aria-label': q.q, class: app.room.people.length === 2 && 'two' }, app.room.people.map((p) => option(p.id, p.id === app.me ? '我' : name(app.room.nameOf(p.id)), x === p.id, avatar(app.room.person(p.id), 40))));
      if (q.t === 'scale') return h('div.tacit-scale', { key: 's' + d.at }, h('div', { role: 'radiogroup', 'aria-label': q.q }, [1, 2, 3, 4, 5].map((i) => h('button', { key: i, role: 'radio', 'aria-checked': x === i, 'aria-label': i === 1 ? q.o[0] : i === 5 ? q.o[1] : i + '，共 5 格', onclick: () => set(i, true) }, h('i', { style: { '--s': 18 + i * 7 + 'px' } })))), h('p', h('span', q.o[0]), h('span', q.o[1])));
      return h('div.tacit-write', { key: 't' + d.at }, h('textarea', { value: x || '', rows: 3, maxlength: 60, placeholder: '寫在這裡', 'aria-label': q.q, enterkeyhint: 'done', oninput: (e) => { const [i, k] = cur(); d[k][i] = e.currentTarget.value; keep(); foot(); }, onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing && !e.shiftKey) { e.preventDefault(); if (e.currentTarget.value.trim() && d.at < steps.length - 1) go(d.at + 1); else e.currentTarget.blur(); } } }));
    };
    const foot = () => { const last = d.at === steps.length - 1, some = d.a.some(filled); v.foot(d.at > 0 && iconBtn('arrow-left', '上一題', () => go(d.at - 1), { class: 'fit tacit-back' }), last ? btn(some ? '寫好了，交出去' : '至少寫一題', send, { kind: 'main', disabled: !some, key: 'send' }) : btn(filled(val()) ? '下一題' : '跳過這題', () => go(d.at + 1), { kind: filled(val()) ? 'main' : 'ghost', key: 'next' })); };
    v.title(r.title, { sub: '' });
    v.draw(() => {
      const [i, k] = cur(), q = question(app, r, i, k), guessing = k === 'g' || star; v.title(r.title, { sub: n > 1 ? i + 1 + '／' + n : '' }); v.el.classList.toggle('ink-b', guessing); foot();
      return h('div.tacit-ask', n > 1 && h('div.tacit-ticks', { key: 'ticks', 'aria-hidden': 'true' }, Array.from({ length: n }, (_, j) => h('i', { key: j, class: [j < i || filled(d.a[j]) ? 'on' : '', j === i && 'now'] }))),
        h('p.tacit-step', { key: 'step' }, guessing ? ['猜', name(foe), '會怎麼答'] : both ? '先寫你自己的' : SETS[r.data.set]?.about ? ['寫', name(foe)] : '你的答案'), h('h2', { key: 'q' + i + k, 'data-no-hans': r.data.set in SETS ? undefined : '' }, q.q), control(q));
    });
    v.guard(async () => { if (leaving || status(app, s.get(rid) || r).mine) return true; keep(); if (d.a.some(filled)) app.toast('寫到一半的有留著'); return true; });
  });
}
