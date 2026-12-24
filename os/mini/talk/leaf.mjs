// 一話的那一頁：左邊是頁邊（誰寫的、劇情的幾分幾秒），中間一條線，右邊是寫的字。
import { h, icon, btn, iconBtn, avatar, pic, copy, time } from '../../social/kit.mjs';
import { blobURL } from '../../social/media.mjs';
import { MARKS, VERDICT, at, head, mmss, names, say, spot, total, whole } from './words.mjs';
import { ring, clip, stamp } from './book.mjs';
import { frozen, readers } from './shelf.mjs';
import { advance, uncut } from './topic.mjs';
import { judge, judged } from './theory.mjs';
import { Pen } from './pen.mjs';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
const cut = (x, n) => { const c = [...x.replace(/\s+/g, ' ').trim()]; return c.length > n ? c.slice(0, n).join('') + '…' : c.join(''); };

export class Leaf {
  constructor(app, v, id, u, o) {
    Object.assign(this, { app, v, id, u, redraw: o.redraw, go: o.go, to: o.to || null, inside: !!o.inside }); this.since = app.seen.at(this.t, u); this.lift = new Set(); this.wide = new Set(); this.by = 'time'; this.room = 40; this.marking = null; this.inked = new Map();
    this.pen = new Pen(app, id, u, () => (this.inside ? this.redraw() : this.feet()), (x) => { this.to = x; this.by = 'time'; this.redraw(); }); this.pen.inside = this.inside;
    const t = this.t; if (t) app.feed.look(t, u); if (o.write) this.wantPen = true;
  }
  get t() { return this.app.store.get(this.id); }
  stop() { clearTimeout(this.st); this.see(); }
  see() { const t = this.t, g = t && this.app.feed.view(t).units.get(this.u); if (g && this.app.seen.fresh(t, this.u, g) && !document.hidden) this.app.seen.put(t, this.u, this.app.store.now()); }
  aim(x) { if (!x) return; this.to = x; this.redraw(); }
  feet() { if (this.v.alive && !this.inside) this.v.foot(this.foot()); }
  foot() { return !this.t || frozen(this.app) || (this.u > this.app.feed.pass(this.t)) ? null : this.pen.draw(); }
  // 要捲到的那一則：畫好之後捲過去，底色亮一下
  spotOn = (x) => (el) => { if (this.to !== x.id) return; this.to = null; requestAnimationFrame(() => { if (el.isConnected) { el.scrollIntoView({ block: 'center', behavior: still() ? 'auto' : 'smooth' }); el.classList.add('aim'); setTimeout(() => el.classList.remove('aim'), 1800); } }); };

  draw() {
    const { app, u, t } = this, f = app.feed; if (!t) return h('div.so-empty', h('h2', '這一本已經收掉了'));
    const view = f.view(t), g = view.units.get(u), pass = f.pass(t), stop = frozen(app);
    if (u > pass) return h('div.talk-leaf', { key: 'shut' }, h('header', h('h1', head(t, u))), h('p.talk-lead', g ? `這裡有 ${g.all} 則。你標到${pass ? at(t, pass) : '還沒開始'}，看到這裡才打得開。` : '這一話還沒有人寫。'), btn(`我看到${at(t, u)}了`, app.run(() => advance(app, t, u)), { kind: 'main' }));
    clearTimeout(this.st); this.st = setTimeout(() => this.see(), 1200);
    const key = spot(t) === 'page' ? 'pg' : 'at', all = [...(g?.roots || [])].filter((x) => f.can(x, t)), when = (x) => f.text(x)?.data[key] ?? null, timed = all.filter((x) => when(x) != null).length;
    if (this.by === 'time') all.sort((a, b) => a.made - b.made); else all.sort((a, b) => (when(a) ?? 1e9) - (when(b) ?? 1e9) || a.made - b.made);
    const aimed = this.to && all.findIndex((x) => x.id === this.to || (view.kids.get(x.id) || []).some((y) => y.id === this.to)); if (aimed != null && aimed >= 0) { this.room = Math.max(this.room, this.by === 'time' ? all.length - aimed + 5 : aimed + 5); const hit = all[aimed]; if (hit.id !== this.to) this.wide.add(hit.id); }
    const cutoff = this.by === 'time' ? Math.max(0, all.length - this.room) : 0, shown = this.by === 'time' ? all.slice(cutoff) : all.slice(0, this.room), rest = all.length - shown.length, first = this.by === 'story' ? shown.findIndex((x) => when(x) == null) : -1;
    const here = readers(app, t).filter((x) => !x.p.me && x.u >= u).map((x) => app.room.nameOf(x.p.id)), far = u && !whole(t);
    return h('div.talk-leaf', { key: 'leaf' + u },
      h('header', { key: 'h' }, h('h1', head(t, u)), h('p', !u ? '跟劇情無關的放這裡，誰都看得到。' : here.length ? say`${names(here)}也看到這裡了。` : app.room.others.length ? '目前只有你看到這裡，寫下來的先摺著等他們。' : '')),
      timed > 1 ? h('div.sort', { key: 'sort', role: 'tablist', 'aria-label': '怎麼排' }, [['time', '照寫的先後'], ['story', key === 'pg' ? '照頁數' : '照劇情的先後']].map(([k, label]) => h('button', { key: k, role: 'tab', 'aria-selected': this.by === k, onclick: () => { this.by = k; this.room = 40; this.redraw(); } }, label))) : null,
      this.by === 'time' && rest ? btn(`看前面的 ${rest} 則`, () => { this.room += 60; this.redraw(); }, { kind: 'text', key: 'old', block: true }) : null,
      all.length ? h('div.talk-posts', { key: 'posts', class: this.by }, shown.map((x, i) => [i === first && first > 0 && h('p.talk-loose', { key: 'loose' }, '沒有標時間的'), this.post(x, view.kids.get(x.id) || [], t, stop)])) : h('div.talk-posts.none', { key: 'none' }, h('p', u ? '這一頁的邊邊還是空的。' : '還沒有人聊。'), h('p', stop ? '' : u ? '寫第一句，之後看到這裡的人都會看見。' : '想推坑、約時間、問問題都行。')),
      this.by === 'story' && rest ? btn(`再往下看 ${rest} 則`, () => { this.room += 60; this.redraw(); }, { kind: 'text', key: 'more', block: true }) : null,
      far && h('nav.talk-turn', { key: 'turn' }, u > 1 ? btn(at(t, u - 1), () => this.go(u - 1), { kind: 'text', icon: 'chevron-left', key: 'p' }) : h('span'), u < pass ? btn(at(t, u + 1), () => this.go(u + 1), { kind: 'text', icon: 'chevron-right', key: 'n', class: 'next' }) : null),
      u && u === pass && !stop && (!total(t) || u < total(t)) ? h('div.talk-next', { key: 'next' }, uncut(app, t, view, pass), btn(`看完${at(t, u + 1)}`, app.run(async () => { if (await advance(app, t, u + 1)) this.go(u + 1); }), { block: true })) : null);
  }

  post(x, kids, t, stop) {
    const { app } = this, f = app.feed, s = app.store, c = f.text(x), p = app.room.person(x.author), mine = x.author === app.me, fresh = !mine && x.made > this.since, th = c?.data.th, j = th && judged(app, x), press = th && this.pressed(x.id, j);
    const open = kids.filter((k) => f.can(k, t)), shut = kids.length - open.length, over = open.length - 3, late = this.wide.has(x.id) || over < 2 ? open : open.slice(-3);
    return h('article.talk-post', { key: x.id, class: [th && 'th', fresh && 'fresh'], ref: this.spotOn(x) },
      h('div.mg', avatar(p, 32), c?.data.at != null && h('time', mmss(c.data.at)), c?.data.pg && h('time', 'p.' + c.data.pg)),
      h('div.bd', th && clip(),
        h('div.by', h('b', { 'data-no-hans': '' }, mine ? '我' : app.room.nameOf(x.author)), th && h('em', '猜測'), h('span', x.busy ? '送出中' : time.ago(x.made)), fresh && h('i.dot', { role: 'img', 'aria-label': '新的' }), iconBtn('more', '更多', (e) => this.menu(e, x, c, t), { key: 'more' })),
        c ? this.words(x, c, t) : h('div.talk-wait', { role: 'status', 'aria-label': '還在拿' }, f.error ? '連上網路就會出來' : [h('i'), h('i')]),
        c && !x.fresh && h('div.mk', { key: 'mk' }, this.marks(x, c, mine || stop), !stop && this.marking !== x.id && h('button.re', { key: 're', onclick: () => this.pen.answer(x) }, '回覆'), th && !stop && this.marking !== x.id && !kids.some((k) => k.author === app.me && f.text(k)?.data.v) && h('button.re', { key: 'jg', onclick: () => judge(app, t, x) }, '對答案'), th && j ? stamp(j, VERDICT[j], press) : null),
        kids.length ? h('div.res', { key: 'res' }, over >= 2 && !this.wide.has(x.id) ? h('button.old', { key: 'old', onclick: () => { this.wide.add(x.id); this.redraw(); } }, `前面還有 ${over} 則回覆`) : null, late.map((k) => this.reply(k, t)), shut ? h('p.shut', { key: 'shut' }, icon('lock'), `更後面的還有 ${shut} 則，看到那裡才打開`) : null) : null));
  }
  reply(x, t) {
    const { app } = this, f = app.feed, c = f.text(x), mine = x.author === app.me, fresh = !mine && x.made > this.since, up = f.unit(x);
    return h('div.re1', { key: x.id, ref: this.spotOn(x) }, avatar(app.room.person(x.author), 28), h('div.x', h('div.by', h('b', { 'data-no-hans': '' }, mine ? '我' : app.room.nameOf(x.author)), h('span', x.busy ? '送出中' : time.ago(x.made)), up > this.u && h('span', at(t, up)), fresh && h('i.dot', { role: 'img', 'aria-label': '新的' })),
      c?.data.v ? h('p.v', { class: c.data.v }, '對了答案：' + VERDICT[c.data.v]) : null, c ? this.words(x, c, t) : h('div.talk-wait', f.error ? '連上網路就會出來' : h('i')), c && !x.fresh && h('div.mk', { key: 'mk' }, this.marks(x, c, true))),
      iconBtn('more', '更多', (e) => this.menu(e, x, c, t), { key: 'more' }));
  }
  words(x, c, t) {
    const d = c.data, imgs = Array.isArray(d.img) ? d.img : [], veiled = d.veil && !this.lift.has(x.id), src = imgs.map((m) => ({ src: () => blobURL(m.id) }));
    return [d.q && this.quoted(d.q, t), d.line && h('blockquote', { key: 'line', 'data-no-hans': '' }, d.line), c.body && h('p.tx', { key: 'tx', 'data-no-hans': '' }, c.body),
      imgs.length ? h('div.talk-plate', { key: 'img', class: 'n' + Math.min(imgs.length, 3) }, imgs.map((m, i) => { const r = Math.max(.7, Math.min(1.9, (m.w || 4) / (m.h || 3))); return veiled ? h('span.so-pic', { key: 'v' + m.id, style: { aspectRatio: String(imgs.length > 1 ? 1 : r) } }) : pic(() => blobURL(m.id), { key: m.id, ratio: imgs.length > 1 ? 1 : r, alt: '第 ' + (i + 1) + ' 張圖', onclick: () => this.app.stage.viewer(src, i) }); }),
        d.veil && (veiled || this.up === x.id) ? h('button.tissue', { key: 'veil', class: !veiled && 'off', onclick: () => { this.lift.add(x.id); this.up = x.id; this.redraw(); setTimeout(() => { this.up = null; this.redraw(); }, still() ? 0 : 420); } }, h('span', x.author === this.app.me ? '你蓋了薄紙' : say`${this.app.room.nameOf(x.author)}蓋了薄紙`), h('b', imgs.length > 1 ? `掀開看 ${imgs.length} 張圖` : '掀開看圖')) : null) : null];
  }
  quoted(id, t) {
    const { app } = this, f = app.feed, o = app.store.get(id); if (!o) return h('p.talk-q', { key: 'q' }, h('small', '引用的那一則已經不在了'));
    const c = f.text(o), who = o.author === app.me ? '我' : app.room.nameOf(o.author); if (!c) return h('p.talk-q', { key: 'q' }, h('small', say`引用${who}在${at(t, f.unit(o))}寫的，看到那裡才打開`));
    return h('button.talk-q', { key: 'q', onclick: () => this.go(f.unit(o), { to: o.id }) }, h('span', { 'data-no-hans': '' }, '「' + cut(c.body || c.data.line || '一張圖', 70) + '」'), h('small', who + '，' + at(t, f.unit(o))));
  }
  /** 章是剛蓋的才有落下來的動作；翻回來看的時候已經在那裡了 */
  pressed(id, j) { const was = this.inked.get(id); if (!was) this.inked.set(id, { j, at: 0 }); else if (was.j !== j) this.inked.set(id, { j, at: Date.now() }); return Date.now() - this.inked.get(id).at < 500; }
  /** 頁邊記號：印好的幾個詞，圈哪一個就是哪一個 */
  marks(x, c, locked) {
    const { app } = this, me = app.me, count = {}, mine = c.marks.find((m) => m.p === me)?.v, picking = this.marking === x.id; for (const m of c.marks) (count[m.v] ||= []).push(m.p);
    const who = (k) => names((count[k] || []).map((p) => (p === me ? '我' : app.room.nameOf(p)))), tap = (k) => app.run(async () => { this.marking = null; this.fresh = x.id + k; this.redraw(); await app.feed.like(x, k); });
    return [MARKS.filter(([k]) => picking || count[k]).map(([k, label], i) => (locked ? h('span.talk-mk', { key: k, title: who(k) }, label, count[k].length > 1 && h('i', count[k].length), ring(i)) : h('button.talk-mk', { key: k, class: mine === k && 'on', 'aria-pressed': mine === k, 'aria-label': count[k] ? label + '，' + who(k) : label, onclick: tap(k) }, label, count[k]?.length > 1 && h('i', count[k].length), count[k] && ring(MARKS.findIndex((m) => m[0] === k), mine === k && this.fresh === x.id + k)))),
      !locked && !picking && h('button.add', { key: 'add', 'aria-label': '圈一個記號', onclick: () => { this.marking = x.id; this.redraw(); } }, icon('pencil'))];
  }
  menu(e, x, c, t) {
    const { app } = this, { store: s, feed: f, stage } = app, mine = x.author === app.me, stop = frozen(app), root = s.get(x.parent)?.kind === 'post' ? s.get(x.parent) : x, text = c && [c.data.line && '「' + c.data.line + '」', c.body].filter(Boolean).join('\n');
    const who = c?.marks.length ? c.marks.map((m) => (m.p === app.me ? '我' : app.room.nameOf(m.p)) + '：' + (MARKS.find(([k]) => k === m.v)?.[1] || '')).join('、') : '';
    stage.menu(e.currentTarget, [c && !stop && { icon: 'reply', label: '回覆', run: () => this.pen.answer(root) }, c && !stop && { icon: 'text-quote', label: '引用', run: () => this.pen.quote(x) },
      c && root !== x && !mine && !stop && { icon: 'pencil', label: '圈一個記號', run: async () => { const k = await stage.choose({ title: '圈一個記號', items: MARKS.map(([id, title]) => ({ id, title })), value: c.marks.find((m) => m.p === app.me)?.v }); if (k) app.run(() => f.like(x, k))(); } },
      text && { icon: 'copy', label: '複製文字', run: async () => { if (await copy(text)) app.toast('複製好了'); } }, who && { icon: 'users', label: '誰圈了記號', sub: who.length > 60 ? who.slice(0, 60) + '…' : who, run: () => stage.sheet({ title: '誰圈了記號', body: h('p.so-lead', who.replaceAll('、', '\n')) }) },
      mine && !stop && !c?.data.v && '-', mine && !stop && !c?.data.v && { icon: 'pencil', label: '改一下', run: () => this.pen.change(x) },
      (mine || app.lead) && !stop && { icon: 'trash', label: '刪掉', bad: true, run: app.run(async () => { await s.drop(x.id); app.toast('刪掉了', { action: { label: '放回來', run: () => s.restore(x.id).catch((er) => stage.fail(er)) } }); }) }]);
  }
}

/** 手機：一話自己一頁 */
export function openLeaf(app, id, u, o = {}, replace = false) {
  let leaf; const t0 = app.store.get(id);
  const v = app.push((v) => {
    leaf = new Leaf(app, v, id, u, { ...o, redraw: () => v.redraw(), go: (n, more) => (n === u ? leaf.aim(more?.to) : openLeaf(app, id, n, more, !more?.to)) });
    v.on(app.store.on(() => v.redraw())).on(app.feed.on(() => v.redraw())).on(() => leaf.stop()).onShow(() => app.feed.look(app.store.get(id) || t0, u));
    v.title(t0.title).draw(() => { leaf.feet(); if (leaf.foot() == null) v.foot(); return leaf.draw(); });
  }, null, { replace });
  if (o.write) leaf.pen.focus(); return v;
}
