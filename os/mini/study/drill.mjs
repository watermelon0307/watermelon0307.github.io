// 背單字：一張一張來。翻面自己說記不記得，或打字、選答案由它對；結果馬上存，中途離開也不會白背。
import { h, icon, btn, iconBtn, input, empty, time } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { myMark } from '../store.mjs';
import { grade, gap, queue, match, options, say, canSay, GRADES } from './recall.mjs';
import { ring, fresh } from './cards.mjs';

export function drill(app, deck, { mode = 'flip', back = false, early = false } = {}) {
  const s = app.store, know = (w) => myMark(w, 'know'), all = () => s.list('word', { parent: deck });
  const first = () => { const w = all().map((x) => ({ id: x.id, k: know(x) })); return early ? w.filter((x) => x.k).sort((a, b) => a.k.d - b.k.d).slice(0, 20) : queue(w, s.now(), fresh()); };
  let line = first().map((w) => w.id), total = line.length, seen = 0, open = false, given = '', right = null, opts = null, past = [], forgot = new Set(), voice = !!prefs.peek('study.voice');
  const front = back ? 'body' : 'title', other = back ? 'title' : 'body';

  app.page((v) => {
    v.el.classList.add('study-drill'); v.title(s.get(deck)?.title || '單字卡');
    const lang = (side) => s.get(deck)?.data[side === 'title' ? 'a' : 'b'] || '';
    const card = () => { while (line.length && !s.get(line[0])) { line.shift(); total--; } return line.length ? s.get(line[0]) : null; };
    const speak = (w, side) => say(w[side], lang(side));
    const start = () => { open = false; given = ''; right = null; const w = card(); opts = w && mode === 'pick' ? options(w, all(), other) : null; if (w && voice) speak(w, front); };
    const reveal = (ok = null) => { if (open) return; open = true; right = ok; const w = card(); if (w && voice) speak(w, other); v.redraw(); };
    const mark = (g) => {
      const w = card(); if (!w || !open) return; const old = know(w); past = [...past, { id: w.id, old, line: [...line], seen, had: forgot.has(w.id) }].slice(-30);
      s.mark(w.id, 'know', grade(old, g, s.now(), w.id)).catch((e) => app.stage.fail(e));
      line.shift(); if (g === 0) { forgot.add(w.id); line.splice(Math.min(line.length, 4), 0, w.id); } else seen++;   // 忘了的過四張再來一次
      start(); v.redraw();
    };
    const undo = () => { const p = past.pop(); if (!p) return; line = p.line; seen = p.seen; if (!p.had) forgot.delete(p.id); s.mark(p.id, 'know', p.old).catch((e) => app.stage.fail(e)); start(); v.redraw(); };
    const check = () => { const w = card(); if (!w || open) return; reveal(match(w[other], given)); };
    const key = (e) => { if (app.stage.top !== v || app.stage.layers.length || e.isComposing || e.metaKey || e.ctrlKey) return; const typing = /INPUT|TEXTAREA/.test(e.target.tagName) && !open; if (typing) return;
      if (!open && mode === 'flip' && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); reveal(); } else if (open && /^[1-4]$/.test(e.key)) { e.preventDefault(); mark(+e.key - 1); } else if (!open && opts && /^[1-4]$/.test(e.key) && opts[+e.key - 1]) { e.preventDefault(); choose(opts[+e.key - 1]); } };
    const choose = (t) => { const w = card(); given = t; reveal(t === String(w[other]).trim()); };
    document.addEventListener('keydown', key); v.on(() => document.removeEventListener('keydown', key)); if (canSay()) v.on(() => window.speechSynthesis.cancel());
    start();
    v.draw(() => {
      const w = card(), now = s.now();
      v.right(past.length > 0 && iconBtn('undo', '回上一張', undo), canSay() && iconBtn(voice ? 'volume' : 'volume-off', voice ? '自動唸，按一下關掉' : '不自動唸，按一下打開', () => { voice = !voice; prefs.set('study.voice', voice ? 1 : null); if (voice && w) speak(w, open ? other : front); v.redraw(); }, { on: voice, key: 'v' }));
      if (!w) {
        const left = queue(all().map((x) => ({ id: x.id, k: know(x) })), now, fresh()).length;
        v.title(s.get(deck)?.title || '單字卡'); v.foot(btn('回到這一疊', () => v.close(), { kind: 'main' }), left > 0 && total > 0 && btn('再來 ' + left + ' 張', () => { early = false; line = first().map((x) => x.id); total = line.length; seen = 0; past = []; forgot = new Set(); start(); v.redraw(); }));
        return total ? h('div.study-done', { key: 'done' }, h('b', String(seen)), h('h2', '張看完了'), h('p', forgot.size ? '其中 ' + forgot.size + ' 張忘過，晚一點會再出現。' : '一張都沒忘。')) : empty({ icon: 'layers', title: '現在沒有要看的', text: '明天再來，或加幾張新的。' });
      }
      v.title(s.get(deck)?.title || '單字卡', { sub: '還有 ' + line.length + ' 張' });
      const q = w[front], a = w[other], k = know(w);
      if (open) { const next = GRADES.map((_, g) => gap(grade(k, g, now, w.id), now)); v.foot(h('div.study-grade', { key: 'g', role: 'group', 'aria-label': '記得多少' }, GRADES.map(([t], g) => h('button', { key: g, class: right != null && g === (right ? 2 : 0) && 'on', onclick: () => mark(g) }, h('b', t), h('small', next[g]))))); }
      else if (mode === 'flip') v.foot(btn('翻面', () => reveal(), { kind: 'main', key: 'flip' })); else if (mode === 'type') v.foot(btn('不知道', () => reveal(false), { key: 'no', class: 'fit' }), btn('對答案', check, { kind: 'main', key: 'check' })); else v.foot(btn('不知道', () => reveal(false), { key: 'no' }));
      return h('div.study-run', { key: 'run', class: mode }, h('span.study-track', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': total, 'aria-valuenow': seen, 'aria-label': '看完了 ' + seen + ' 張，共 ' + total + ' 張' }, h('i', { style: { transform: 'scaleX(' + (total ? seen / total : 0) + ')' } })),
        h('div.study-card', { key: w.id + (open ? 'b' : 'a') + past.length, class: [open && 'open', s.get(deck)?.data.tone || 't0'] }, ring(),
          h('div.f', { onclick: mode === 'flip' && !open ? () => reveal() : undefined },
            h('p.q', { 'data-no-hans': '', class: q.length > 40 ? 'long' : q.length > 14 && 'mid' }, q), open && h('hr'), open && h('p.a', { 'data-no-hans': '', class: a.length > 40 ? 'long' : a.length > 14 && 'mid' }, a), open && w.data.ex && h('p.ex', { 'data-no-hans': '' }, w.data.ex)),
          canSay() && h('button.say', { onclick: () => speak(w, open ? 'title' : front), 'aria-label': '唸一次' }, icon('volume', 18))),
        mode === 'flip' && h('p.study-seen', { key: 'seen' }, k ? '看過 ' + k.n + ' 次' + (k.l ? '，忘過 ' + k.l + ' 次' : '') + '，上次是' + time.ago(k.t * 6e4) : '這張是新的'),
        mode === 'type' && (open ? h('p.study-said', { key: 'said', class: right ? 'ok' : 'no', role: 'status' }, icon(right ? 'check' : 'x', 18), given ? h('span', '你寫的是', h('b', { 'data-no-hans': '' }, given)) : h('span', '沒有寫'), right === false && given && h('button', { onclick: () => { right = true; v.redraw(); } }, '算我對')) :
          h('div.study-type', { key: 'type' }, input({ key: w.id, value: given, placeholder: back ? '寫出這個字' : '寫出意思', label: back ? '寫出這個字' : '寫出意思', max: 200, raw: true, enter: 'done', oninput: (t) => { given = t; }, onenter: check }))),
        mode === 'pick' && h('div.study-opts', { key: 'opts', role: 'group', 'aria-label': '選答案' }, opts.map((t, i) => h('button', { key: i, disabled: open, class: open && (t === String(a).trim() ? 'ok' : t === given && 'no'), onclick: () => choose(t) }, h('i', String(i + 1)), h('span', { 'data-no-hans': '' }, t), open && t === String(a).trim() && icon('check', 18), open && t === given && t !== String(a).trim() && icon('x', 18)))));
    });
  });
}
