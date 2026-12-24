// 專案管理：一櫃子的工程圖。每個專案是一個圖櫃抽屜，打開是封面（概要）、T 卡架（看板）、我手上的、尺寸線（時間）、方格紙（進度）。
//   project/model.mjs 資料怎麼放、怎麼算　rack.mjs 看板　card.mjs 一張卡片　line.mjs 時間　burn.mjs 進度　cover.mjs 概要　sheets.mjs 面板　due.mjs 期限進共同日程
import { h, icon, btn, iconBtn, avatars, empty, css, name } from '../social/kit.mjs';
import { cache } from '../social/net.mjs';
import { go } from '../social/go.mjs';
import { myMark } from './store.mjs';
import { Plan, PLANS, hours, sp, md, plus } from './project/model.mjs';
import { rack, wide } from './project/rack.mjs';
import { cardPage } from './project/card.mjs';
import { timeline } from './project/line.mjs';
import { progress } from './project/burn.mjs';
import { cover, left } from './project/cover.mjs';
import { ringer } from './project/due.mjs';
import { entered, writer } from './table/typing.mjs';
import { newProject, editProject, colsSheet, labelSheet, goalSheet, findCard, weekSheet } from './project/sheets.mjs';

const TABS = [['cover', '概要'], ['rack', '看板'], ['mine', '我的'], ['time', '時間'], ['burn', '進度']];
/** 一個專案的所有頁面共用的東西 */
function context(app, id) {
  const s = app.store, plan = new Plan(app, id), stage = app.stage, fail = (e) => stage.fail(e);
  const ctx = {
    app, plan, shut: () => plan.p?.state === 'shut', open: (cid, o) => cardPage(ctx, cid, o), goal: (m) => goalSheet(ctx, m), report: (x) => go(stage, 'report', { kind: 'mini', ref: x.id, user: x.author, name: app.room.nameOf(x.author) }),
    more: (fn) => iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, fn())),
    /** 改名稱和長文字：我看著舊的在寫，別人先改了 → 兩個都給我看。沒存到（例如沒有網路）回 false，叫的人把字留著 */
    async write(was, patch, force = false) {
      try { const now = s.get(was.id); if (!now) { app.toast('這個剛剛被刪掉了。'); return; } if (!force && Object.keys(patch).some((k) => now[k] !== was[k] && now[k] !== patch[k])) throw Object.assign(new Error(), { code: 'CONFLICT', item: now }); await s.save(was.id, patch, { force }); return true; } catch (e) {
        if (e.code !== 'CONFLICT' || !e.item) { fail(e); return false; } const k = Object.keys(patch).find((x) => e.item[x] !== was[x]) || Object.keys(patch)[0];
        const l = stage.sheet({ title: '這裡剛被改過', body: h('div.prj-clash', h('div', h('small', name(writer(app, e.item, was.ver)), ' 寫的'), h('p', { 'data-no-hans': '' }, e.item[k] || '空白')), h('div', h('small', '你寫的'), h('p', { 'data-no-hans': '' }, patch[k] || '空白'))), foot: [btn('留對方的', () => l.close()), btn('用我的', () => { l.close(); ctx.write(e.item, patch, true); }, { kind: 'main' })] });
      }
    },
    /** 換一欄、換順序。做完了會說哪一張可以開始 */
    async move(x, col, next) {
      const was = { state: x.state, pos: x.pos, data: { fin: x.data.fin ?? null } }, had = plan.done(x), holds = plan.holds(x).filter((y) => !plan.done(y)), patch = plan.moved(x, col, next);
      try { const op = s.save(x.id, patch, { force: true }), now = col.k === 'done', free = now && !had ? holds.filter((y) => !plan.blocks(y).length) : []; if (now !== had) app.toast(!now ? '放回「' + col.n + '」' : free.length ? '做完了，「' + free[0].title + '」可以開始了' : '做完了：' + x.title, { action: { label: '復原', run: () => s.save(x.id, was, { force: true }).then(() => ctx.ring.touch(x.id)).catch(fail) } }); await op; ctx.ring.touch(x.id); } catch (e) { fail(e); }
    },
    async add(title, col) { const t = title.replace(/\s+/g, ' ').trim(); if (!t) return null; const op = s.add('card', { parent: id, title: t.slice(0, 120), state: col.id, pos: s.after(plan.in(col)), ...(col.k === 'done' && { data: { fin: s.now() } }) }); await op; return op.id; },
    async quick(col) { const t = await stage.ask({ title: '加一張到「' + col.n + '」', placeholder: '要做什麼', max: 120, ok: '加進去', raw: true, allowEmpty: false }); if (t) ctx.add(t, col).catch(fail); },
    async copy(x) { try { const data = { ...x.data, fin: null, ev: null }; const op = s.add('card', { parent: id, title: (x.title + '（再一張）').slice(0, 120), body: x.body, state: plan.done(x) ? plan.cols[0].id : x.state, duty: x.duty || null, due: x.due || null, pos: x.pos + 1, data }); await op; ctx.ring.touch(op.id); app.toast('複製好了', { action: { label: '打開', run: () => ctx.open(op.id) } }); } catch (e) { fail(e); } },
    async drop(x, after) { ctx.ring.off(x); try { const op = s.drop(x.id); after?.(); await op; app.toast('刪掉「' + (x.title.length > 12 ? x.title.slice(0, 12) + '…' : x.title) + '」了', { action: { label: '復原', run: () => s.restore(x.id).then(() => ctx.ring.touch(x.id, true)).catch(fail) } }); } catch (e) { fail(e); } },
    logMenu: (g) => { const mine = g.author === app.me; return [{ icon: 'reply', label: '發到聊天', run: () => app.share(g, plan.p.title + '的進度').catch(fail) }, mine && { icon: 'pencil', label: '改', run: async () => { const t = await stage.ask({ title: '改這一則', value: g.body, max: 3000, multi: true, raw: true, allowEmpty: false }); if (t) s.save(g.id, { body: t }).catch(fail); } }, !mine && { icon: 'flag', label: '檢舉', run: () => ctx.report(g) }, (mine || app.lead) && '-', (mine || app.lead) && { icon: 'trash', label: '刪掉', bad: true, run: async () => { try { await s.drop(g.id); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(g.id).catch(fail) } }); } catch (e) { fail(e); } } }].filter(Boolean); }
  };
  ctx.ring = ringer(ctx); return ctx;
}

// ---------- 圖櫃 ----------
function home(app) {
  const s = app.store; return app.page((v) => {
    v.title('專案管理', { sub: app.room.title }); v.right(app.more([])); v.el.classList.add('prj-home');
    v.draw(() => {
      const all = s.list('project').map((p) => ({ p, plan: new Plan(app, p.id) })).sort((a, b) => (a.p.state === 'shut') - (b.p.state === 'shut') || !!myMark(b.p, 'star') - !!myMark(a.p, 'star') || a.p.pos - b.p.pos); v.foot(all.length ? btn('新的專案', () => begin(app), { kind: 'main', icon: 'plus', block: true }) : null);
      const pull = h('i.pull', { 'aria-hidden': 'true' }), blank = Math.max(1, 5 - all.length);
      return [h('div.prj-chest', { key: 'chest' }, all.map(({ p, plan }) => { const t = plan.sum, crew = [...new Set(plan.cards.filter((x) => x.duty && !plan.done(x)).map((x) => x.duty))].map((k) => app.room.person(k)), shut = p.state === 'shut'; return h('button.dr', { key: p.id, class: shut && 'shut', onclick: () => project(app, p.id) }, h('span.lb', h('b', { 'data-no-hans': '' }, p.title, myMark(p, 'star') && icon('star', { class: 'fill', style: { '--i': '13px' } })), h('small', [shut ? '結案了' : t.all ? '還有 ' + t.left + ' 張' : '還沒有卡片', !shut && left(plan) && left(plan).replace(/^還有/, '剩')].filter(Boolean).join('，'), t.late && !shut ? h('em', t.late + ' 張過期') : null)), crew.length ? avatars(crew, 28, crew.length > 3 ? 2 : 3) : null, h('i.pull', { 'aria-hidden': 'true' }), t.all ? h('i.go', { 'aria-hidden': 'true', style: { transform: `scaleX(${t.done / t.all})` } }) : null); }), Array.from({ length: blank }, (_, i) => h('span.dr.blank', { key: 'b' + i, 'aria-hidden': 'true' }, h('span.lb'), i === 0 && !all.length ? pull : h('i.pull')))),
        !all.length ? empty({ key: 'none', title: '圖櫃還是空的', text: '搬家、畢業展、一起做的小書。把要做的事拆成卡片，誰做、什麼時候、卡在哪裡，兩個人都看得到。', action: { label: '開一個專案', icon: 'plus', onclick: () => begin(app) } }) : null];
    });
  });
}
/** 從哪裡開始：空白，或拿一份現成的 */
function begin(app) {
  app.page((v) => { v.title('新的專案'); v.el.classList.add('prj-home'); v.draw(() => h('div.prj-kits', h('button.none', { key: 'none', onclick: () => newProject(app, null, open) }, h('b', '從一張空白的圖開始'), h('small', '自己加卡片')), PLANS.map((k) => h('button', { key: k.k, onclick: () => newProject(app, k, open) }, h('b', k.name), h('span', k.body), h('ol', { 'aria-hidden': 'true' }, k.cards.slice(0, 4).map(([t]) => h('li', { key: t }, t))), h('small', k.cards.length + ' 張卡片，' + k.goals.length + ' 個里程碑'))))); const open = (id) => { v.close(); project(app, id, { tab: 'rack' }); }; });
}

// ---------- 一個專案 ----------
function project(app, id, o = {}) {
  const ctx = context(app, id), { plan } = ctx, s = app.store, stage = app.stage, mem = cache('project.tab.' + id); let tab = o.tab || mem.get() || 'cover', part = null, seen = null;
  return app.page((v) => {
    v.el.classList.add('prj-page'); const quick = h('input', { 'aria-label': '加一張卡片', maxlength: 120, enterkeyhint: 'done', autocomplete: 'off', 'data-no-hans': '', onkeydown: (e) => { if (entered(e)) { e.preventDefault(); add(); } } });
    const add = async () => { const t = quick.value, col = part?.col; if (!t.trim() || !col) { quick.focus(); return; } quick.value = ''; try { await ctx.add(t, col); } catch (e) { quick.value ||= t; stage.fail(e); } };
    const to = (k) => { if (k === tab) return; tab = mem.set(k); part?.stop?.(); part = null; seen = null; v.body.scrollTop = 0; v.redraw.now(); }; ctx.to = to;
    let mend = 0; v.on(() => { part?.stop?.(); clearTimeout(mend); }); v.right(ctx.more(menu));
    function menu() {
      const p = plan.p, shut = ctx.shut(); if (!p) return [];
      return [plan.cards.length > 5 && { icon: 'search', label: '找卡片', run: () => findCard(ctx) }, !shut && { icon: 'pencil', label: '名稱和期間', run: () => editProject(ctx) }, !shut && { icon: 'columns', label: '欄', sub: plan.cols.map((c) => c.n).join('、'), run: () => colsSheet(ctx) }, !shut && { icon: 'tags', label: '標籤', run: () => labelSheet(ctx) }, { icon: 'megaphone', label: '寫這週的進度', run: () => weekSheet(ctx) }, { icon: 'star', label: myMark(p, 'star') ? '不用放最前面' : '放最前面', run: () => s.mark(id, 'star', myMark(p, 'star') ? null : true).catch((e) => stage.fail(e)) }, { icon: 'reply', label: '發到聊天', run: () => app.share(p).catch((e) => stage.fail(e)) }, '-',
        { icon: shut ? 'folder-open' : 'archive', label: shut ? '重新打開' : '結案', sub: shut ? null : '收起來，只能看', run: async () => { try { await s.save(id, { state: shut ? '' : 'shut' }, { force: true }); app.toast(shut ? '又可以改了' : '結案了', { action: { label: '復原', run: () => s.save(id, { state: shut ? 'shut' : '' }, { force: true }).catch((e) => stage.fail(e)) } }); if (p.data.ring) ctx.ring.all().catch(() => {}); } catch (e) { stage.fail(e); } } },
        (app.lead || p.author === app.me) && { icon: 'trash', label: '刪掉這個專案', bad: true, run: async () => { const n = plan.cards.length; if (n && !await stage.confirm({ title: '刪掉「' + p.title + '」？', text: n + ' 張卡片和留言會一起不見，30 天內可以復原。', ok: '刪掉', danger: true })) return; const cards = plan.cards; try { await s.drop(id); v.close(); app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).then(() => ctx.ring.all(true)).catch((e) => stage.fail(e)) } }); for (const x of cards) ctx.ring.off(x); } catch (e) { stage.fail(e); } } }].filter(Boolean);
    }
    v.draw(() => {
      const p = plan.p; if (!p) { v.foot(); v.right(); return empty({ icon: 'archive', title: '這個專案已經不在了', text: '可能剛剛被刪掉。', action: { label: '回到圖櫃', kind: 'ghost', onclick: () => v.close() } }); }
      clearTimeout(mend); mend = setTimeout(() => v.alive && ctx.ring.mend(), 4000); const shut = ctx.shut(); v.title(p.title, { sub: shut ? '結案了' : null }); v.el.dataset.tab = tab; if (!part) part = tab === 'rack' ? rack(ctx, v) : tab === 'time' ? timeline(ctx) : tab === 'burn' ? progress(ctx) : null;
      const bar = tab !== 'rack' || shut || wide() ? null : 'quick', key = [tab, bar, part?.col?.id, shut, part?.col?.n, !plan.cards.length].join('|'); if (seen !== key) { seen = key; if (bar) { quick.placeholder = '加一張到「' + part.col.n + '」'; v.foot(h('div.mi-quick', { key: 'quick' }, quick, iconBtn('plus', '加進去', add))); } else if (tab === 'burn' && plan.cards.length) v.foot(btn('寫這週的進度', () => weekSheet(ctx), { icon: 'megaphone', kind: 'main', block: true })); else v.foot(); }
      const tabs = h('div.prj-tabs', { key: 'tabs', role: 'tablist', 'aria-label': '怎麼看' }, TABS.map(([k, n]) => h('button', { key: k, role: 'tab', 'aria-selected': tab === k, 'data-no-press': '', onclick: () => to(k) }, n)));
      if (part) { requestAnimationFrame(() => v.alive && part?.build()); return [tabs, shut && h('p.prj-shut', { key: 'shut' }, icon('archive', 16), h('span', '結案了，只能看'), btn('重新打開', () => s.save(id, { state: '' }, { force: true }).catch((e) => stage.fail(e)), { small: true })), part.rail?.(), part.el]; }
      return [tabs, ...(tab === 'mine' ? mine() : cover(ctx))];
    });
    /** 我手上的：像一疊工單，照日期排；沒有人接的在下面 */
    /** 打一個洞，票抽走，才真的換欄 */
    const punch = (li, x) => { if (li.classList.contains('punched')) return; li.classList.add('punched'); setTimeout(() => ctx.move(x, plan.cols.find((c) => c.k === 'done')), matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 380); };
    function mine() {
      const t = plan.today, open = plan.cards.filter((x) => !plan.done(x)), my = open.filter((x) => x.duty === app.me), free = open.filter((x) => !x.duty), G = [['過期了', (d) => d && d < t], ['今天', (d) => d === t], ['這七天', (d) => d && d > t && d <= plus(t, 7)], ['之後', (d) => d && d > plus(t, 7)], ['沒有期限', (d) => !d]], h_ = my.reduce((n, x) => n + (+x.data.est || 0), 0);
      const ticket = (x) => { const d = plan.end(x), wait = plan.blocks(x)[0], st = plan.steps(x), tag = plan.tags(x)[0]; return h('li.prj-tk', { key: x.id, class: [tag ? 't' + (tag.t ?? 0) : 'plain', plan.late(x) && 'late'] }, h('button.op', { onclick: () => ctx.open(x.id) }, h('span.dt', d ? [h('b', String(+d.slice(8))), h('small', +d.slice(5, 7) + ' 月')] : h('small', '不急')), h('span.tx', h('b', { 'data-no-hans': '' }, x.title), h('small', { 'data-no-hans': '' }, wait ? '等「' + wait.title + '」' : [plan.col(x.state).n, x.data.est && hours(+x.data.est), st.all && '步驟 ' + st.done + '/' + st.all].filter(Boolean).join('，')))), h('button.ok', { 'aria-label': '做完了：' + x.title, disabled: ctx.shut(), onclick: (e) => punch(e.currentTarget.parentNode, x) }, h('i', icon('check', 17)))); };
      const kids = G.map(([n, f]) => [n, my.filter((x) => f(plan.end(x))).sort((a, b) => (a.due || 0) - (b.due || 0) || a.pos - b.pos)]).filter(([, l]) => l.length);
      return [my.length ? h('p.prj-hand', { key: 'hand' }, h('b', String(my.length)), h('span', '張在你手上' + (h_ ? '，加起來要' + sp(hours(h_)) : ''))) : empty({ key: 'none', small: !!free.length, icon: 'hand', title: '你手上沒有卡片', text: free.length ? '下面這些還沒有人接。' : '有人把卡片交給你，就會出現在這裡。' }), kids.map(([n, l]) => h('section.prj-pile', { key: n }, h('h3', n), h('ul', l.map(ticket)))),
        free.length ? h('section.prj-pile', { key: 'free' }, h('h3', '沒有人接的', h('small', free.length + ' 張')), h('ul.free', free.slice(0, 60).map((x) => h('li', { key: x.id }, h('button', { onclick: () => ctx.open(x.id) }, h('b', { 'data-no-hans': '' }, x.title), h('small', plan.col(x.state).n + (x.due ? '，' + md(plan.end(x)) + ' 到期' : ''))), !ctx.shut() && btn('我來', app.run(async () => { await s.save(x.id, { duty: app.me }, { force: true }); ctx.ring.touch(x.id); }), { small: true }))))) : null];
    }
  });
}

export default {
  async open(app, item) {
    await css(import.meta.url, './project.css'); const s = app.store, x = item && s.get(item), up = x && (x.kind === 'project' ? x : s.get(x.parent)); home(app);
    if (x?.kind === 'project') project(app, x.id); else if (x?.kind === 'card' && up) { project(app, up.id, { tab: 'rack' }); context(app, up.id).open(x.id); } else if (x?.kind === 'log' && up) { if (up.kind === 'card') { project(app, up.parent, { tab: 'rack' }); context(app, up.parent).open(up.id, { talk: true }); } else project(app, up.id, { tab: 'cover' }); } else if (item) app.toast('這個已經被刪掉了。');
  },
  brief(app) { const l = app.store.list('project', { where: (p) => p.state !== 'shut' }); if (!l.length) return ''; const n = l.reduce((t, p) => { const q = new Plan(app, p.id); return t + q.cards.filter((x) => x.duty === app.me && !q.done(x)).length; }, 0); return n ? '你手上有 ' + n + ' 張' : l[0].title; }
};
