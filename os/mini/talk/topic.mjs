// 一本書的目次：我裁到哪裡、每一話有幾則、還沒裁開的有多厚。平板上右邊就是那一話。
import { h, btn, iconBtn, avatar, section, input } from '../../social/kit.mjs';
import { head, at, place, total, whole, say, names, VERDICT } from './words.mjs';
import { jacket, plan, ribs, extent, cloth, knife, clip } from './book.mjs';
import { editTopic, whoSheet, readers, countOf, facts, frozen } from './shelf.mjs';
import { Leaf, openLeaf } from './leaf.mjs';
import { openTheories, judged } from './theory.mjs';

const PANES = 760;   // 平板直著拿（邏輯寬 586）還是一頁，橫過來才分左右
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
const pause = (ms) => new Promise((r) => setTimeout(r, ms));

/** 把進度標到第 u 話。往前跳超過一話先說會打開什麼；都可以改回去 */
export async function advance(app, t, u) {
  const f = app.feed, was = f.mark(t), now = was ?? 0; if (u === was) return true;
  if (u > now + 1) {
    let n = 0; for (const [k, g] of f.view(t).units) if (k > now && k <= u) n += g.all;
    if (n && !(await app.stage.confirm({ title: whole(t) ? '看完了嗎' : `一次裁到${at(t, u)}？`, text: say`${at(t, now + 1)}到${at(t, u)}的 ${n} 則會一起打開。`, ok: '裁開' }))) return false;
  }
  await f.move(t, u);
  app.stage.toast(u >= now ? place(t, u) + (u === total(t) ? '，整本都裁開了' : '了') : u ? `回到${at(t, u)}，後面的先摺起來了` : '從頭開始，後面的先摺起來了', { action: { label: '改回去', run: () => f.move(t, now).catch((e) => app.stage.fail(e)) } });
  return true;
}
/** 自己填看到第幾話 */
export function askPlace(app, t) {
  let u = app.feed.pass(t); const hi = total(t) || 9999;
  const nudge = (d) => { u = Math.max(0, Math.min(hi, u + d)); const el = sh.body.querySelector('input'); el.value = u || ''; };
  const sh = app.stage.sheet({ title: '我看到哪裡', body: () => h('div.talk-ask', h('div.x', { key: 'x' }, iconBtn('minus', '少一' + t.data.unit, () => nudge(-1), { key: 'a' }), h('label', { key: 'l', style: { '--dg': String(hi).length } }, h('span', '第'), input({ id: 'talk-u', key: 'u', value: String(u || ''), mode: 'numeric', max: 4, placeholder: '0', label: '看到第幾' + t.data.unit, oninput: (v) => { u = Math.max(0, Math.min(hi, parseInt(v, 10) || 0)); } }), h('span', t.data.unit)), iconBtn('plus', '多一' + t.data.unit, () => nudge(1), { key: 'b' })), h('p', { key: 'p' }, total(t) ? `一共 ${total(t)} ${t.data.unit}，填 0 就是還沒開始看。` : '填 0 就是還沒開始看。')), foot: (l) => [btn('就是這裡', app.run(async () => { if (await advance(app, t, u)) l.close(); }), { kind: 'main' })] });
}

/** 拖自己的書籤 */
function slider(app, t, n, pass, me) {
  const go = app.run((u) => advance(app, t, u)), hi = total(t) || 9999;
  const val = (el, e) => { const r = el.parentNode.getBoundingClientRect(); return Math.max(0, Math.min(n, Math.round((e.clientX - r.left) / r.width * n))); };
  const show = (el, u) => { el.style.setProperty('--x', Math.min(1, u / n) * 100 + '%'); el.lastChild.firstChild.nodeValue = u ? at(t, u) : '還沒開始'; };   // 只改字，不換節點：重畫的時候才對得回來
  let u = pass, id = null;
  return h('div.talk-me', { key: 'me', class: pass / n > .62 && 'left' }, h('button', { key: 'k', role: 'slider', 'aria-label': '我看到哪裡', 'aria-valuemin': 0, 'aria-valuemax': n, 'aria-valuenow': pass, 'aria-valuetext': place(t, pass), 'data-no-press': '', style: { '--x': Math.min(1, pass / n) * 100 + '%' },
    onpointerdown: (e) => { if (e.button) return; id = e.pointerId; u = pass; e.currentTarget.setPointerCapture(id); e.currentTarget.classList.add('hold'); },
    onpointermove: (e) => { if (e.pointerId !== id) return; const x = val(e.currentTarget, e); if (x !== u) { u = x; show(e.currentTarget, u); } },
    onpointerup: (e) => { if (e.pointerId !== id) return; const el = e.currentTarget; id = null; el.classList.remove('hold'); if (u === pass) { show(el, pass); askPlace(app, t); } else Promise.resolve(go(u)).finally(() => { if (app.feed.pass(t) === pass) show(el, pass); }); },
    onpointercancel: (e) => { id = null; e.currentTarget.classList.remove('hold'); show(e.currentTarget, pass); },
    onkeydown: (e) => { const d = { ArrowRight: 1, ArrowUp: 1, ArrowLeft: -1, ArrowDown: -1 }[e.key]; if (d) { e.preventDefault(); go(Math.max(0, Math.min(hi, pass + d))); } else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); askPlace(app, t); } } },
  h('i'), avatar(me, 34), h('b', { key: 'b' }, pass ? at(t, pass) : '還沒開始')));
}

/** 還連在一起的那幾頁：最上面是下一話，後面疊著更後面的 */
export function uncut(app, t, view, pass) {
  const N = total(t); if (N && pass >= N && !view.sealed) return null;
  const next = pass + 1, g = view.units.get(next), after = view.sealed - (g?.all || 0), who = g ? names([...g.who].map((id) => app.room.nameOf(id))) : '';
  if (N && next > N) return null;
  return h('button.talk-fold', { key: 'fold', class: after && 'more', onclick: () => sealedSheet(app, t), 'aria-label': `${at(t, next)}還沒裁開，看看後面有幾則` }, knife(), h('span.pg', h('b', head(t, next)), h('small', g ? say`${g.all} 則，${who}寫的` : '還沒有人寫')), after > 0 && h('span.bk', whole(t) ? '' : `${at(t, next)}之後還有 ${after} 則`));
}
function sealedSheet(app, t) {
  const f = app.feed;
  app.stage.sheet({ title: '還沒裁開的', body: () => {
    const pass = f.pass(t), all = [...f.view(t).units].filter(([u]) => u > pass).sort((a, b) => a[0] - b[0]);
    return [h('p.so-lead', all.length ? '只看得到有幾則、誰寫的。你看到那裡之前，內容不會送到這支手機。' : '後面還沒有人寫。'), h('ul.talk-shut', all.slice(0, 60).map(([u, g]) => h('li', { key: u }, h('b', at(t, u)), h('i'), h('span', names([...g.who].map((id) => app.room.nameOf(id)))), h('em', g.all + ' 則'))))];
  }, foot: (l) => !frozen(app) && [btn('我看到別的地方了', () => { l.close(); askPlace(app, t); })] });
}

export function openTopic(app, id, to = null) {
  const { store: s, feed: f, seen } = app; let all = false, sel = to?.u ?? null, leaf = null, cutting = false; const spread = new Set();
  return app.page((v) => {
    const top = () => s.get(id), redraw = () => { v.redraw(); };
    v.on(f.on(redraw)).on(() => leaf?.stop()); f.look(top());
    let width = v.el.clientWidth || parseFloat(document.documentElement.style.getPropertyValue('--wos-dw')) || 390; const wide = () => width >= PANES;
    const ro = new ResizeObserver(() => { const w = v.el.clientWidth, turned = (w >= PANES) !== wide(); if (!w || w === width) return; width = w; if (turned) shape(); redraw(); }); ro.observe(v.el); v.on(() => ro.disconnect());
    const shape = () => { v.el.classList.toggle('talk-wide', wide()); if (!wide()) { leaf?.stop(); leaf = null; } }; shape();
    const pick = (u, o) => { if (wide()) { sel = u; leaf?.stop(); leaf = new Leaf(app, v, id, u, { ...o, redraw, inside: true, go: pick }); redraw(); } else openLeaf(app, id, u, o); };
    const cut = app.run(async () => {
      if (cutting) return; cutting = true; const t = top(), u = f.pass(t) + 1, el = v.el.querySelector('.talk-fold');
      try { if (el && !still()) { el.scrollIntoView({ block: 'nearest' }); el.classList.add('cut'); await pause(380); } await advance(app, t, u); if (wide()) pick(u); } finally { el?.classList.remove('cut'); cutting = false; }
    });
    (app.beside ||= new Map()).set(id, (u, o) => (wide() ? pick(u, o) : openLeaf(app, id, u, o))); v.on(() => app.beside.delete(id));
    v.right(app.more(() => { const t = top(); return [
      { icon: 'users', label: '大家看到哪裡', run: () => whoSheet(app, t) }, { icon: 'lightbulb', label: '所有的猜測', run: () => openTheories(app, id) }, { icon: 'share', label: '把這本發到聊天', run: () => app.share(t, t.title).catch((e) => app.stage.fail(e)) },
      ...((app.lead || t.author === app.me) && !frozen(app) ? ['-', { icon: 'pencil', label: '改書名和封面', run: () => editTopic(app, t) }, { icon: 'trash', label: '收掉這一本', bad: true, run: app.run(async () => { if (!(await app.stage.confirm({ title: '收掉《' + t.title + '》？', text: '裡面大家寫的留言會一起收起來。', ok: '收掉', danger: true }))) return; await s.drop(id); v.close(); app.toast('收掉了', { action: { label: '放回來', run: () => s.restore(id).catch((e) => app.stage.fail(e)) } }); }) }] : []), '-']; }));

    v.draw(() => {
      const t = top(); if (!t) { v.title('這一本已經收掉了'); v.foot(); return h('div.so-empty', h('h2', '這一本已經收掉了'), h('p', '發起的人或管理者把它收起來了。')); }
      v.title(t.title); const view = f.view(t), pass = f.pass(t), mark = f.mark(t), who = readers(app, t), { n, open } = extent(t, view, who), N = total(t), stop = frozen(app);
      const line = (u) => {
        const g = view.units.get(u), fresh = seen.fresh(t, u, g), last = g?.last, c = last && f.text(last), name = last && (last.author === app.me ? '我' : app.room.nameOf(last.author));
        if (!g && u !== pass) return h('button.talk-gap', { key: 'u' + u, onclick: () => pick(u) }, h('span', head(t, u)), h('i'), h('span', '還沒有人寫'));
        return h('button.talk-ch', { key: 'u' + u, class: [u === pass && u > 0 && 'now', wide() && u === sel && 'sel', !g && 'bare'], 'aria-current': u === pass || undefined, onclick: () => pick(u) },
          h('span', h('b', head(t, u)), h('i'), fresh ? h('em', { role: 'img', 'aria-label': fresh + ' 則新的' }) : null, h('u', g ? String(g.open.length) : '寫第一則')),
          last && h('small', { 'data-no-hans': '' }, c ? name + '：' + gist(c) : say`${name}寫了一則`));
      };
      // 有人寫過的、正在看的各一行；中間沒有人寫的併成一行，點了才攤開
      const rows = []; let run = null; const flush = () => { if (!run) return; const [a, b] = run; run = null; if (b - a < 1) rows.push([a, () => line(a)]); else rows.push([b, () => h('button.talk-gap', { key: 'g' + a, onclick: () => { for (let u = a; u <= Math.min(b, a + 60); u++) spread.add(u); redraw(); } }, h('span', `${at(t, a)}到${at(t, b)}`), h('i'), h('span', '還沒有人寫'))]); };
      for (let u = 1; u <= pass; u++) if (view.units.has(u) || u === pass || spread.has(u)) { flush(); rows.push([u, () => line(u)]); } else run = run ? [run[0], u] : [u, u];
      const KEEP = 9, hide = all || rows.length <= KEEP + 2 ? 0 : rows.length - KEEP;
      const slips = view.posts.filter((x) => x.parent === id && f.can(x, t)).map((x) => ({ x, c: f.text(x) })).filter(({ c }) => c?.data.th).map((o) => ({ ...o, j: judged(app, o.x) })).sort((a, b) => b.x.made - a.x.made);
      const wait = slips.filter((o) => !o.j), left = [
        h('div.talk-title', { key: 'title' }, jacket(t, wide() ? 92 : width > 500 ? 124 : 96), h('div', h('h1', { 'data-no-hans': '', class: [...t.title].length > 12 && 'long' }, t.title), facts(t).map((x, i) => h('p', { key: i }, x)))),
        h('div.talk-view', { key: 'view' },
          h('button.up', { key: 'up', onclick: () => whoSheet(app, t), 'aria-label': '大家看到哪裡' }, who.some((x) => !x.p.me) ? ribs(who.filter((x) => !x.p.me), n, { w: (wide() ? 360 : Math.min(width, 720)) - 66, size: 28 }) : h('small', app.room.direct ? say`${app.room.title}還沒標看到哪裡` : '其他人還沒標看到哪裡')),
          plan({ n, open, pass, count: countOf(view), cl: cloth(t), most: 70 }), stop ? h('p.talk-only', { key: 'only' }, place(t, pass)) : slider(app, t, n, pass, app.room.me)),
        wait.length ? section(null, { key: 'slips', class: 'talk-slips' }, h('header.so-h', h('h2', '還沒揭曉的猜測'), h('button', { onclick: () => openTheories(app, id) }, slips.length > 1 ? `全部 ${slips.length} 則` : '翻開')), h('div.rail', wait.slice(0, 8).map(({ x, c }) => h('button.talk-slip', { key: x.id, onclick: () => pick(f.unit(x), { to: x.id }) }, clip(), h('p', { 'data-no-hans': '' }, gist(c)), h('small', (x.author === app.me ? '我' : app.room.nameOf(x.author)) + '，' + at(t, f.unit(x))))))) : null,
        h('div.talk-toc', { key: 'toc' }, slips.length && !wait.length ? h('button.talk-gap', { key: 'th', onclick: () => openTheories(app, id) }, h('span', '猜測'), h('i'), h('span', `${slips.length} 則都對過答案了`)) : null, line(0), hide ? h('button.talk-gap', { key: 'old', onclick: () => { all = true; redraw(); } }, h('span', `前面到${at(t, rows[hide - 1][0])}`), h('i'), h('span', '攤開')) : null, rows.slice(hide).map(([, make]) => make())),
        uncut(app, t, view, pass)
      ];
      const done = N && pass >= N, main = stop ? null : done ? btn('寫一則', () => pick(pass, { write: true }), { kind: 'main', key: 'w' }) : btn(whole(t) ? '我看完了' : `看完${at(t, pass + 1)}`, cut, { kind: 'main', key: 'cut' }), pen = !stop && !done && btn('寫一則', () => pick(pass, { write: true }), { key: 'w2', class: 'fit' });
      if (!wide()) { v.foot(...(stop ? [] : [pen, main])); return left; }
      v.foot(); if (!leaf) { sel ??= pass; leaf = new Leaf(app, v, id, sel, { redraw, inside: true, go: pick, to: to?.id }); }
      return h('div.talk-two', { key: 'two' }, h('div.l', { key: 'l' }, left, main && h('div.so-btns', { key: 'btns' }, main)), h('div.r', { key: 'r' + sel }, h('div.scroll', { key: 's' }, leaf.draw()), h('div.pen', { key: 'p' }, leaf.foot())));
    });
    if (to && !wide()) queueMicrotask(() => { if (v.alive) openLeaf(app, id, to.u, { to: to.id }); });
  });
}
/** 一則發言縮成一行 */
export const gist = (c) => { const x = (c.body || (c.data.line ? '「' + c.data.line + '」' : '') || (c.data.v ? '對了答案：' + VERDICT[c.data.v] : '') || (c.data.img ? c.data.img.length + ' 張圖' : '')).replace(/\s+/g, ' ').trim(); return [...x].length > 90 ? [...x].slice(0, 90).join('') + '…' : x; };
