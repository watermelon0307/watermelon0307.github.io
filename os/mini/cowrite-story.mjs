// 接力小說：讀的那一頁與寫的那一頁。讀起來是一本書；誰寫的只用左邊一條細色邊，可以關掉。
import { h, icon, iconBtn, btn, avatar, avatars, name, field, input, area, segmented, switchRow, list, row, time } from '../social/kit.mjs';
import { uid, cache } from '../social/net.mjs';
import { vault } from '../social/media.mjs';
import { path, next, chapters, paras, count, cn } from './cowrite-model.mjs';
import { parts, picks, words, mayLead } from './cowrite-kit.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { here } from './here.mjs';

const EDGE = ['#6f9cc4', '#c98a7c', '#82a878', '#a78fc0', '#c9a45e', '#64a5a5', '#b97f9f', '#8c96a3'];
export const edge = (app, who) => EDGE[Math.max(0, app.room.people.map((p) => p.id).sort().indexOf(who)) % EDGE.length];
const look = cache('cowrite.look'), SIZE = [['s', '小'], ['m', '中'], ['l', '大']], STEP = 60;
const me = (app, id) => (id === app.me ? '我' : app.room.nameOf(id));

export function openStory(app, id) {
  const seen = cache('cowrite.seen'), was = seen.get()?.[id], chose = {}, set = { size: 'm', edge: true, ...look.get() }; let sel = null, from = 0, to = Infinity, fresh = null, live = null, first = true, spot = was?.p;
  const W = () => app.store.get(id), line = () => path(parts(app, id), chose), folk = () => app.room.people.map((p) => p.id);
  const v = app.page((v) => {
    live = here(app, id, { every: 1200 }); v.on(live.stop); v.el.classList.add('cw-story'); const fail = oops(app, () => v.redraw());
    const bar = (w) => { const now = live.people().filter((x) => x.v.w).map((x) => app.room.nameOf(x.id)); v.title(w.title || '還沒有書名', { sub: now.length ? now.slice(0, 2).join('、') + (now.length > 2 ? '等' + now.length + '人' : '') + '正在寫' : words(line()).toLocaleString('en-US') + ' 字' + (w.state === 'done' ? '・已完結' : '') }); };
    v.right(app.more(() => menu(app, id, { line, chose, set, jump, redraw: () => v.redraw() }), { share: () => W() }));
    const jump = (pid) => { const i = line().findIndex((x) => x.p.id === pid); if (i < from || i >= to) { from = i < from ? i : from; to = Math.max(to, i + STEP); v.redraw.now(); } v.el.querySelector(`[data-part="${pid}"]`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }); };
    v.tail = () => { to = Infinity; v.redraw.now(); v.body.scrollTo({ top: v.body.scrollHeight, behavior: 'smooth' }); };
    // 讀到哪裡：離開時最上面的那一段；讀到底就記「end」，下次有新的才會停在新的那一段
    v.on(() => { const b = v.body, r = b.getBoundingClientRect(), l = line(); if (!l.length) return; const p = to >= l.length && b.scrollTop + b.clientHeight >= b.scrollHeight - 60 ? 'end' : [...v.el.querySelectorAll('.cw-part')].find((x) => x.getBoundingClientRect().bottom > r.top + 40)?.dataset.part || 'end'; seen.set({ ...seen.get(), [id]: { t: Math.max(...l.map((x) => x.p.made)), p } }); });
    const foot = (w, l) => {
      if (locked(app) || w.state === 'done') return v.foot(null); const last = l.at(-1)?.p, who = next(w, last, folk());
      if (who && who !== app.me) return v.foot(h('div.cw-turn', { key: 'turn' }, avatar(app.room.person(who), 32), h('span', '輪到', name(app.room.nameOf(who))), mayLead(app, w) && btn('換人寫', () => handOver(app, w, last, fail), { small: true })));
      v.foot(who && btn('讓給別人', () => handOver(app, w, last, fail), { class: 'fit' }), btn(last ? '接下去寫' : '寫第一段', () => write(app, id, { live, prev: last?.id }), { kind: 'main' }));
    };
    v.draw(() => {
      const w = W(); if (!w) { v.foot(null); return h('p.so-wait', '這本已經刪掉了'); } const l = line(); bar(w); foot(w, l);
      if (first) {
        first = false; const n = was?.p === 'end' ? l.findIndex((x) => x.p.made > was.t && x.p.author !== app.me) : -1, i = n >= 0 ? n : was?.p === 'end' ? l.length - 1 : l.findIndex((x) => x.p.id === was?.p);
        if (n >= 0) fresh = l[n].p.id; from = Math.max(0, Math.min(i - 5, l.length - STEP)); to = from + STEP >= l.length ? Infinity : from + STEP;
      }
      let no = l.slice(0, from).filter((x) => x.p.title).length;
      return [lockBar(app), h('article.cw-page', { key: 'page', class: ['z' + set.size, set.edge && 'edge'] },
        from === 0 && w.body.trim() && h('div.cw-intro', { key: 'intro', 'data-no-hans': '' }, paras(w.body).map((t) => h('p', t))),
        from > 0 && btn('看前面的', () => { from = Math.max(0, from - STEP); v.redraw(); }, { kind: 'text', block: true, key: 'up' }),
        !l.length && !w.body.trim() && h('p.cw-hush', { key: 'hush' }, '第一段寫什麼都可以'),
        l.slice(from, to).map((x) => [x.p.id === fresh && h('p.cw-new', { key: 'new' }, '上次讀到這裡'), one(x, x.p.title ? ++no : 0)]),
        to < l.length && btn('繼續讀', () => { to += STEP; if (to >= l.length) to = Infinity; v.redraw(); }, { kind: 'text', block: true, key: 'down' }),
        w.state === 'done' && l.length > 0 && to >= l.length && h('p.cw-end', { key: 'end' }, '完'))];
    });
    const one = ({ p, alts, i, at }, no) => {
      const on = sel === p.id, likes = p.marks.filter((m) => m.k === 'like'), mine = picks(p).some((m) => m.p === app.me), can = !locked(app);
      return h('section.cw-part', { key: p.id, 'data-part': p.id, class: on && 'on', style: { '--c': edge(app, p.author) } },
        no > 0 && h('h2', { 'data-no-hans': '' }, h('small', '第' + cn(no) + '章'), p.title),
        alts.length > 1 && h('div.cw-alts', { key: 'alts' }, iconBtn('chevron-left', '上一種寫法', () => turn(at, alts, i - 1), { disabled: !i, key: 'p' }), h('span', '寫法 ' + (i + 1) + '／' + alts.length), iconBtn('chevron-right', '下一種寫法', () => turn(at, alts, i + 1), { disabled: i === alts.length - 1, key: 'n' }),
          h('span.sp'), picks(p).length > 0 && avatars(picks(p).map((m) => app.room.person(m.p)), 20, 3), can && h('button.so-chip', { 'aria-pressed': mine, onclick: () => choose(p, alts, mine) }, mine ? '已選這段' : '選這段')),
        h('div.tx', { onclick: () => { if (getSelection()?.toString()) return; sel = on ? null : p.id; v.redraw(); }, 'data-no-hans': '' }, paras(p.body).map((t, k) => h('p', { key: k }, t))),
        on && h('div.cw-bar', { key: 'bar' }, avatar(app.room.person(p.author), 26), h('span', name(me(app, p.author)), h('small', time.ago(p.made) + (p.ver > 1 && p.changed - p.made > 60000 ? '・改過' : ''))), can && iconBtn('heart', '喜歡', app.run(() => app.store.mark(p.id, 'like', likes.some((m) => m.p === app.me) ? null : true)), { on: likes.some((m) => m.p === app.me), fill: likes.some((m) => m.p === app.me), key: 'like' }), likes.length > 0 && h('b', String(likes.length)), iconBtn('more', '這一段', (e) => app.stage.menu(e.currentTarget, tools(p, alts)), { key: 'more' })));
    };
    const turn = (at, alts, i) => { chose[at] = alts[i].id; sel = null; v.redraw(); };
    const choose = async (p, alts, mine) => { try { await Promise.all([...alts.filter((x) => x.id !== p.id && picks(x).some((m) => m.p === app.me)).map((x) => app.store.mark(x.id, 'pick', null)), app.store.mark(p.id, 'pick', mine ? null : true)]); } catch (e) { fail(e); } };
    const tools = (p) => { const w = W(), can = !locked(app), go = can && w.state !== 'done'; return [go && { icon: 'git-branch', label: '另一種寫法', run: () => write(app, id, { live, prev: p.data.prev, alt: p }) }, can && p.author === app.me && { icon: 'edit', label: '修改', run: () => write(app, id, { live, edit: p }) }, { icon: 'copy', label: '複製', run: app.run(async () => { await navigator.clipboard.writeText(p.body); app.toast('已複製'); }) },
      { icon: 'history', label: '以前的版本', run: () => past(app, p, { can: can && p.author === app.me, view: (x) => h('div.cw-old', { 'data-no-hans': '' }, x.title && h('h3', x.title), paras(x.body).map((t) => h('p', t))), back: (x) => app.store.save(p.id, { title: x.title || '', body: x.body }) }) },
      can && (p.author === app.me || app.lead) && { icon: 'trash', label: '刪除', bad: true, run: app.run(async () => { if (!(await app.stage.confirm({ title: '刪除這一段？', text: '後面的內容會接回上一段。', ok: '刪除', danger: true }))) return; sel = null; await app.store.drop(p.id); app.toast('已刪除', { action: { label: '復原', run: () => app.store.restore(p.id).catch(fail) } }); }) }]; };
  });
  requestAnimationFrame(() => { if (fresh) v.el.querySelector('.cw-new')?.scrollIntoView({ block: 'center' }); else if (spot === 'end') v.body.scrollTop = v.body.scrollHeight; else if (spot) v.el.querySelector(`[data-part="${spot}"]`)?.scrollIntoView({ block: 'start' }); });
  return v;
}
async function handOver(app, w, last, fail) {
  const rest = w.data.who.filter((p) => app.room.people.some((x) => x.id === p) && p !== next(w, last, app.room.people.map((x) => x.id))); let to = rest[0];
  if (rest.length > 1) to = await app.stage.choose({ title: '換誰寫', items: rest.map((p) => ({ id: p, title: me(app, p), person: app.room.person(p) })) }); else if (!(await app.stage.confirm({ title: to === app.me ? '這一段換你寫？' : '讓' + app.room.nameOf(to) + '寫這一段？', ok: '換人' }))) return;
  if (to) await app.store.save(w.id, { data: { turn: { at: last.id, p: to } } }).catch(fail);
}

function menu(app, id, { line, set, jump, redraw }) {
  const w = app.store.get(id), l = line(), ch = chapters(l), lead = mayLead(app, w);
  return [ch.length > 1 && { icon: 'list', label: '目錄', run: async () => { const k = await app.stage.choose({ title: '目錄', items: ch.map((c) => ({ id: c.id, title: '第' + cn(c.no) + '章　' + c.title })) }); if (k) jump(k); } },
    { icon: 'book-open', label: '閱讀設定', run: () => { const s = app.stage.sheet({ title: '閱讀設定', body: () => [h('div.so-fld', { key: 's' }, h('div.lb', h('span', '字的大小')), segmented(SIZE, set.size, (x) => { set.size = x; look.set({ ...set }); s.redraw(); redraw(); }, { label: '字的大小' })), list(switchRow({ title: '標出誰寫的', on: set.edge, onchange: (x) => { set.edge = x; look.set({ ...set }); redraw(); } }))] }); } },
    { icon: 'download', label: '匯出', disabled: !l.length, run: () => import('./cowrite-out.mjs').then((m) => m.exportStory(app, w, l)) },
    lead && { icon: 'settings', label: '書名與約定', run: () => agree(app, id) }, lead && l.length > 0 && (w.state === 'done' ? { icon: 'edit', label: '繼續寫', run: app.run(() => app.store.save(id, { state: '' })) } : { icon: 'check', label: '標為完結', run: app.run(() => app.store.save(id, { state: 'done' })) }),
    ...linkItems(app, w), lead && dropItem(app, w, l.length ? '裡面的 ' + parts(app, id).length + ' 段會一起刪掉。' : '')];
}
/** 每種作品都有的兩個選單項目 */
export const linkItems = (app, w) => [{ icon: 'link', label: w.data.project ? '打開專案' : '連到專案', disabled: !w.data.project && locked(app), run: () => import('./cowrite-studio.mjs').then((m) => m.toProject(app, w)) }];
export const dropItem = (app, w, text) => ({ icon: 'trash', label: '刪除', bad: true, run: app.run(async () => { if (!(await app.stage.confirm({ title: '刪除「' + (w.title || '未命名') + '」？', text: text || '會從這個聊天室移除。', ok: '刪除', danger: true }))) return; await app.store.drop(w.id); app.stage.pop(); app.toast('已刪除', { action: { label: '復原', run: () => app.store.restore(w.id).catch((e) => app.stage.fail(e)) } }); }) });

async function agree(app, id) {
  const { rules } = await import('./cowrite.mjs'), w = app.store.get(id), f = { title: w.title, body: w.body, max: String(w.data.max || ''), order: w.data.order || '', who: w.data.who?.length ? w.data.who.filter((p) => app.room.people.some((x) => x.id === p)) : app.room.people.map((p) => p.id) };
  const l = app.stage.sheet({ title: '書名與約定', body: () => [field('書名', input({ value: f.title, max: 40, placeholder: '輸入書名', oninput: (t) => { f.title = t; } }), { key: 't' }), field('開場設定', area({ value: f.body, max: 2000, rows: 2, placeholder: '時間、地點、人物', oninput: (t) => { f.body = t; } }), { key: 'b' }), rules(app, f, () => l.redraw())],
    foot: () => btn('儲存', app.run(async () => { if (f.order && f.who.length < 2) { app.toast('輪流至少要兩個人'); return; } await app.store.save(id, { title: f.title.trim(), body: f.body.trim(), data: { max: f.max ? +f.max : null, order: f.order || null, who: f.order ? f.who : null, turn: null } }); l.close(); }), { kind: 'main', block: true }) });
}

/** 以前的版本：小說的一段、設定稿共用。view(版本) 畫出來，back(版本) 換回去 */
export function past(app, x, { can, view, back }) {
  app.push((v) => {
    let all = null, error = null, on = null; v.title('以前的版本');
    const load = () => app.store.past(x.id).then((r) => { all = r; error = null; v.redraw(); }, (e) => { error = e; v.redraw(); }); load();
    v.draw(() => {
      if (error) return h('p.so-wait', '讀不到以前的版本'); if (!all) return h('p.so-wait', '讀取中…'); if (!all.length) return h('p.so-wait', '還沒有改過');
      return h('div.cw-past', all.map((p) => h('section', { key: p.ver, class: on === p.ver && 'on' }, row({ person: p.editor ? app.room.person(p.editor) : null, size: 32, title: time.at(p.at), sub: p.editor ? me(app, p.editor) + '改掉的' : '', chevron: false, onclick: () => { on = on === p.ver ? null : p.ver; v.redraw(); } }),
        on === p.ver && h('div.b', view(p), can && btn('換回這一版', app.run(async () => { await back(p); app.toast('已換回'); v.close(); }), { small: true })))));
    });
  });
}

/** 寫：上一段的結尾在上面，下面就是紙。草稿留在這台裝置 */
export function write(app, id, { live, prev, edit, alt } = {}) {
  const w0 = app.store.get(id), key = 'cowrite:' + uid() + ':' + id + ':' + (edit ? 'e' + edit.id : alt ? 'a' + (prev || '') : 'next'), max = +w0.data.max || 0; let f = { title: edit?.title || '', body: edit?.body || '' }, busy = false, st = 0;
  const tail = prev && app.store.get(prev), said = tail ? paras(tail.body).join(' ') : '', dirty = () => (f.body !== (edit?.body || '') || f.title !== (edit?.title || ''));
  app.page((v) => {
    v.title(edit ? '修改' : alt ? '另一種寫法' : tail ? '接下去寫' : '第一段'); v.el.classList.add('cw-write');
    const keep = () => { clearTimeout(st); st = setTimeout(() => (dirty() ? vault.set('kv', key, { ...f, at: Date.now() }) : vault.del('kv', key)), 400); };
    const n = h('span.n'), box = h('textarea.cw-ink', { 'aria-label': '內容', placeholder: tail ? '接著寫…' : '從這裡開始…', maxlength: 11000, 'data-no-hans': '', oninput: (e) => { f.body = e.currentTarget.value; fit(); keep(); tell(); live.say({ w: 1 }); } }), chap = h('input.cw-chap', { 'aria-label': '章名', placeholder: '章名', maxlength: 40, hidden: !f.title, 'data-no-hans': '', oninput: (e) => { f.title = e.currentTarget.value; keep(); } });
    const fit = () => { box.style.height = 'auto'; box.style.height = Math.max(180, box.scrollHeight + 4) + 'px'; };
    const over = () => max > 0 && count(f.body) > max && f.body !== edit?.body, tell = () => { n.textContent = count(f.body) + (max ? '／' + max : '') + ' 字'; n.classList.toggle('over', over()); send.disabled = busy || !f.body.trim() || over() || (!!edit && !dirty()); };
    const send = btn(edit ? '儲存' : '放上去', async () => {
      if (busy) return; busy = true; tell(); let at = prev;
      try {
        if (edit) await app.store.save(edit.id, { title: f.title.trim(), body: f.body.trim() });
        else {
          if (!alt && at) { const now = path(parts(app, id)), i = now.findIndex((x) => x.p.id === at), since = i >= 0 && now[i + 1]?.p; if (since) { const k = await app.stage.choose({ title: me(app, since.author) + '剛接了一段', items: [{ id: 'after', icon: 'arrow-down', title: '接在後面' }, { id: 'alt', icon: 'git-branch', title: '當成另一種寫法' }] }); if (!k) { busy = false; tell(); return; } if (k === 'after') at = now.at(-1).p.id; } }
          else if (!alt && !at) { const now = path(parts(app, id)); if (now.length) at = now.at(-1).p.id; }
          await app.store.add('part', { parent: id, title: f.title.trim(), body: f.body.trim(), data: at ? { prev: at } : {} });
        }
        clearTimeout(st); vault.del('kv', key); v.ask = null; live.say(null); v.close(); requestAnimationFrame(() => { const t = app.stage.top; if (!edit && !alt) t?.tail?.(); });
      } catch (e) { busy = false; tell(); oops(app)(e); }
    }, { kind: 'main' });
    const mark = h('button.so-chip', { 'aria-pressed': !!f.title, onclick: () => { const on = chap.hidden; chap.hidden = !on; mark.setAttribute('aria-pressed', on); if (on) chap.focus(); else { f.title = chap.value = ''; keep(); box.focus(); } } }, '新的一章');
    v.right(mark); v.foot(n, h('span.sp'), send);
    const desk = h('div.cw-desk', { key: 'desk' }, said && h('p.cw-tail', { 'data-no-hans': '' }, (said.length > 160 ? '…' : '') + said.slice(-160)), chap, box);
    v.draw(() => { const since = !edit && !alt && prev ? path(parts(app, id)).find((x) => x.p.data.prev === prev && x.p.author !== app.me)?.p : null; return [desk, since && h('p.cw-since', { key: 'since' }, icon('info'), h('span', me(app, since.author) + '剛接了一段'))]; });
    chap.value = f.title; box.value = f.body; tell(); requestAnimationFrame(() => { fit(); setTimeout(() => { if (v.alive) box.focus({ preventScroll: true }); }, 340); });
    vault.get('kv', key).then((old) => { if (!old || !v.alive || dirty() || !old.body?.trim()) return; f = { title: old.title || '', body: old.body }; box.value = f.body; chap.value = f.title; chap.hidden = !f.title; mark.setAttribute('aria-pressed', !!f.title); fit(); tell(); app.toast('已接上上次的草稿', { action: { label: '不要了', run: () => { f = { title: edit?.title || '', body: edit?.body || '' }; box.value = f.body; chap.value = f.title; chap.hidden = !f.title; fit(); tell(); vault.del('kv', key); } } }); });
    v.on(() => { live.say(null); clearTimeout(st); if (!busy && dirty() && f.body.trim()) vault.set('kv', key, { ...f, at: Date.now() }); });
  });
}
