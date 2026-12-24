// 寫一則：一格字，要什麼再從「＋」加：圖、台詞、幾分幾秒、猜測、封到更後面。寫到一半離開，下次還在。
import { h, icon, area, iconBtn, stepper } from '../../social/kit.mjs';
import { prefs } from '../../social/net.mjs';
import { pickPhotos, putBlob, blobURL } from '../../social/media.mjs';
import { at, ahead, mmss, names, say, secs, spot, total, whole } from './words.mjs';

const blank = (u) => ({ body: '', line: '', at: null, pg: null, up: u, th: false, q: null, re: null, edit: null, shots: [], veil: true });
export class Pen {
  constructor(app, id, u, paint, sent) { Object.assign(this, { app, id, u, paint, sent }); this.key = 'draft:talk:' + id + ':' + u; this.st = { ...blank(u), ...prefs.peek(this.key, {}) }; if (this.st.re && !app.store.get(this.st.re)) this.st.re = null; }
  get t() { return this.app.store.get(this.id); }
  /** 至少要封到第幾話：這一話、回的那則、引用的那則，取最後面的 */
  floor() { const { app: { store: s, feed: f }, st } = this; return Math.max(st.edit ? 0 : this.u, ...[st.re, st.q].map((k) => k && s.get(k)).filter(Boolean).map((x) => f.unit(x))); }
  set(o) { Object.assign(this.st, o); this.st.up = Math.max(this.st.up, this.floor()); this.keep(); this.paint(); }
  keep() { const x = { ...this.st }; delete x.shots; if (x.edit) return; const some = x.body.trim() || x.line || x.th || x.at != null || x.pg || x.q; if (some || prefs.peek(this.key)) prefs.set(this.key, some ? x : null, 1500); }
  clear() { this.st = blank(this.u); if (prefs.peek(this.key)) prefs.set(this.key, null, 50); this.paint(); }
  focus() { const el = this.app.stage.top?.el.querySelector('#talk-w' + (this.inside ? 'r' : '')); if (el) { el.focus(); el.setSelectionRange(el.value.length, el.value.length); } }
  answer(x) { this.set({ re: x.id, edit: null }); this.focus(); }
  quote(x) { this.set({ q: x.id, edit: null }); this.focus(); }
  change(x) { this.st = { ...blank(this.u), edit: x.id, body: x.body, line: x.data.line || '', at: x.data.at ?? null, pg: x.data.pg ?? null, up: x.pos, th: !!x.data.th, q: x.data.q || null, shots: (x.data.img || []).map((m) => ({ ...m })), veil: !!x.data.veil }; this.paint(); this.focus(); }

  menu(e) {
    const { app, st, t } = this, where = spot(t), film = whole(t);
    app.stage.menu(e.currentTarget, [
      st.shots.length < 6 && { icon: 'image', label: '放圖片', run: app.run(async () => { const got = await pickPhotos({ max: 6 - st.shots.length, side: 1280 }); if (got.length) this.set({ shots: [...this.st.shots, ...got].slice(0, 6) }); }) },
      { icon: 'quote', label: st.line ? '改那句台詞' : '抄一句台詞', run: () => this.line() },
      where && { icon: where === 'time' ? 'clock' : 'bookmark', label: where === 'time' ? '標在幾分幾秒' : '標在第幾頁', run: () => this.spot() },
      !st.re && !st.edit && { icon: 'lightbulb', label: st.th ? '不寫成猜測了' : '寫成猜測', sub: st.th ? null : '釘在目次，之後可以對答案', run: () => this.set({ th: !st.th }) },
      !film && { icon: 'lock', label: '封到更後面', sub: '會講到後面的事就用這個', run: () => this.seal() }]);
  }
  async line() { const x = await this.app.stage.ask({ title: '抄一句台詞', value: this.st.line, multi: true, max: 200, placeholder: '不用自己加引號' }); if (x != null) { this.set({ line: x.replace(/^[「『"“]+|[」』"”]+$/g, '').trim() }); this.focus(); } }
  async spot() {
    const { st, t, app } = this, time = spot(t) === 'time';
    const x = await app.stage.ask(time ? { title: '在幾分幾秒', value: st.at == null ? '' : mmss(st.at), max: 8, placeholder: '12:34', hint: '空著就是不標。', check: (v) => (!v || secs(v) != null ? '' : '寫成 12:34 這樣。') } : { title: '在第幾頁', value: st.pg ? String(st.pg) : '', max: 5, mode: 'numeric', placeholder: '88', hint: '空著就是不標。', check: (v) => (!v || /^\d{1,5}$/.test(v) ? '' : '填數字就好。') });
    if (x != null) { this.set(time ? { at: x ? secs(x) : null } : { pg: x ? +x : null }); this.focus(); }
  }
  async seal() {
    const { app, t } = this, lo = this.floor(), hi = total(t) || 9999; let n = Math.max(lo, this.st.up);
    const sh = app.stage.sheet({ title: '看到哪裡才打開', body: () => [h('p.so-lead', '寫的內容會摺起來，看到這一話的人才打得開。'), h('div.talk-seal', { key: 'x' }, h('b', at(t, n)), stepper(n, (v) => { n = v; sh.redraw.now(); }, { min: lo, max: hi, label: '第幾話' }))], foot: (l) => [h('button.so-btn.main', { onclick: () => l.close(n) }, '就封到這裡')] });
    const got = await sh.done; if (typeof got === 'number') { this.st.up = got; this.set({}); this.focus(); }
  }

  /** 有哪些人還看不到 */
  behind() { const { app, st, t } = this; return st.up ? app.room.others.filter((p) => app.feed.pass(t, p.id) < st.up) : []; }
  draw() {
    const { app, st, t } = this, s = app.store, f = app.feed, slips = [], drop = (o) => () => { this.set(o); }, slip = (key, glyph, text, off, on) => slips.push(h('span.sl', { key }, h('button.a', { onclick: on, disabled: !on }, icon(glyph), h('span', { 'data-no-hans': '' }, text)), h('button.x', { 'aria-label': '拿掉：' + text, onclick: off }, icon('x'))));
    if (st.edit) slip('edit', 'pencil', '改原本那一則', () => this.clear());
    const re = st.re && s.get(st.re), q = st.q && s.get(st.q), qc = q && f.text(q);
    if (re) slip('re', 'reply', say`回${re.author === app.me ? '自己' : app.room.nameOf(re.author)}`, () => { this.st.up = this.u; this.set({ re: null }); });
    if (q) slip('q', 'text-quote', say`引用${q.author === app.me ? '自己' : app.room.nameOf(q.author)}：${[...(qc?.body || qc?.data.line || '一張圖')].slice(0, 16).join('')}`, () => { this.st.up = this.u; this.set({ q: null }); });
    if (st.th) slip('th', 'lightbulb', '猜測', drop({ th: false }));
    if (st.line) slip('line', 'quote', '「' + st.line + '」', drop({ line: '' }), () => this.line());
    if (st.at != null) slip('at', 'clock', mmss(st.at), drop({ at: null }), () => this.spot());
    if (st.pg) slip('pg', 'bookmark', `第 ${st.pg} 頁`, drop({ pg: null }), () => this.spot());
    if (st.up > this.floor()) slip('up', 'lock', `看到${at(t, st.up)}才打開`, () => { this.st.up = 0; this.set({}); }, () => this.seal());
    const far = ahead(t, st.body, st.up), who = this.behind(), some = st.body.trim() || st.line || st.shots.length;
    return h('div.talk-pen', { key: 'pen', class: some && 'some' },
      slips.length ? h('div.sls', { key: 'sls' }, slips) : null,
      st.shots.length ? h('div.shots', { key: 'shots' }, st.shots.map((x, i) => h('button', { key: x.id || x.data.slice(-24), 'aria-label': `拿掉第 ${i + 1} 張圖`, onclick: () => this.set({ shots: st.shots.filter((y) => y !== x) }) }, x.data ? h('img', { src: x.data }) : h('img', { ref: (el) => { if (!el.src) blobURL(x.id).then((u) => { el.src = u; }, () => {}); } }), h('i', icon('x')))), h('button.veil', { key: 'veil', role: 'switch', 'aria-checked': st.veil, onclick: () => this.set({ veil: !st.veil }) }, icon(st.veil ? 'eye-off' : 'eye'), st.veil ? '蓋著薄紙' : '直接看得到')) : null,
      far ? h('button.far', { key: 'far', onclick: () => { this.st.up = far; this.set({}); } }, icon('lock'), h('span', `你提到${at(t, far)}，要不要封到那裡`)) : null,
      h('div.in', { key: 'in' }, iconBtn('plus', '加圖片、台詞、時間', (e) => this.menu(e)), area({ key: 'w', id: 'talk-w' + (this.inside ? 'r' : ''), rows: 1, tall: 132, max: 4000, value: st.body, label: '寫一則', placeholder: re ? '回一句' : st.th ? '你猜後面會怎樣' : this.u ? (whole(t) ? '看完想說什麼' : `寫一點${at(t, this.u)}的`) : '聊什麼都可以，不要講到劇情', oninput: (x) => { st.body = x; this.keep(); this.paint(); } }), h('button.go', { key: 'go', 'aria-label': st.edit ? '存起來' : '送出', disabled: !some, onclick: (e) => this.go(e) }, icon(st.edit ? 'check' : 'arrow-up'))),
      some && who.length ? h('p.who', { key: 'who' }, say`${names(who.map((p) => app.room.nameOf(p.id)))}還沒看到${at(t, st.up)}，這則會先摺起來。`) : null);
  }
  go(e) { return this.app.run(() => this.send())(e); }
  async send() {
    const { app, st, t } = this, { store: s, feed: f, stage } = app, body = st.body.trim(); if (!body && !st.line && !st.shots.length) return;
    if (st.up > f.pass(t) && !st.edit) { const both = await stage.confirm({ title: f.pass(t) ? `你標到${at(t, f.pass(t))}` : '你還沒標看到哪裡', text: `這則寫的是${at(t, st.up)}。要一起把你的進度改到${at(t, st.up)}嗎？`, ok: '一起改', cancel: '只發這則' }); if (both) await f.move(t, st.up); }
    for (const x of st.shots) if (!x.id) x.id = await putBlob(app.room.id, x.data, x.name);
    const img = st.shots.map(({ id, w, h: hh }) => ({ id, w, h: hh })), data = { line: st.line || null, at: st.at, pg: st.pg, q: st.q, th: st.th || null, img: img.length ? img : null, veil: img.length && st.veil ? true : null };
    if (st.edit) { await s.save(st.edit, { body, pos: st.up, data }); this.clear(); return; }
    const p = s.add('post', { parent: st.re || this.id, body, pos: st.up, data: Object.fromEntries(Object.entries(data).filter(([, v]) => v != null)) }), old = st;
    this.clear(); this.sent(p.id, old);
    try { await p; } catch (e) { if (!this.st.body && !this.st.line) { this.st = { ...old, shots: old.shots.map((x) => ({ ...x })) }; this.keep(); this.paint(); } throw e; }
  }
}
