// 回憶冊：選一段時間、挑材料 → 排成一本可以翻的書。書裡的每個人都同意，才算完成、才能帶走。
//
// 資料（app.store）：book 一本。格式見 yearbook-page.mjs。
//   state：'' 編輯中 → 'ask' 請大家看過 → 'done' 完成。完成由伺服器判定（最後一個人同意的那一刻）；內容一改，同意全部清掉、退回編輯中
//   標記 agree：我同意
// 免費版是規則排版（yearbook-make.mjs）。AI 好友回憶冊走 runAction('memoir')：先確認價格，大家都同意讓 AI 讀，才會產生草稿。
import { h, svg, css, btn, iconBtn, empty, list, row, field, input, chips, waiting, broken, time } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { askConsent, price, runAction } from '../social/actions.mjs';
import { go } from '../social/go.mjs';
import { locked, lockBar } from './parts.mjs';
import { marks, myMark } from './store.mjs';
import { albumStore, brief, pickPhotos, see, thumb, whenOf } from './album-photos.mjs';
import { face, span } from './yearbook-page.mjs';
import { KINDS, fromDraft, guess, label, layBook } from './yearbook-make.mjs';
import { flip } from './yearbook-flip.mjs';
import { NAME, contents, editCover, editPage, free } from './yearbook-edit.mjs';
await Promise.all([css(import.meta.url, './album.css'), css(import.meta.url, './yearbook.css')]);

const DAY = 864e5, midnight = (t) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
const isUUID = (s) => /^[0-9a-f]{8}-[0-9a-f]{4}-/.test(s);
const people = (app) => app.room.people;
/** 要同意的人。兩個人的聊天就是兩個人；群組問伺服器（做書的人、寫到的人、放照片的人） */
async function whoOf(app, x) { if (app.room.direct) return people(app).map((p) => p.id); try { return (await rpc('book_who', { p_id: x.id })).who; } catch { return people(app).map((p) => p.id); } }
const nameOf = (app, id) => (id === app.me ? '我' : app.room.nameOf(id));
const signed = (app, x) => (x.state === 'done' ? marks(x, 'agree').map((m) => ({ name: app.room.nameOf(m.p), at: m.at })) : []);

// ---------- 書架 ----------
const zero = () => svg('svg', { viewBox: '0 0 210 150', 'aria-hidden': 'true', 'data-so': '', fill: 'none', stroke: 'currentColor', 'stroke-width': 1.3, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg('path', { d: 'M105 38C88 26 62 24 34 29v82c28-5 54-3 71 9 17-12 43-14 71-9V29c-28-5-54-3-71 9ZM105 38v82M50 48h34v26H50ZM50 86h38M50 95h28M122 58h38M122 68h38M122 78h26' }));
const status = (app, x) => (x.state === 'done' ? '完成' : x.state === 'ask' ? (myMark(x, 'agree') ? '等待同意' : '等你同意') : '編輯中');
function home(app) {
  app.page((v) => {
    v.title('回憶冊', { sub: app.room.title }); v.right(app.more()); const eye = see(v.body); v.on(eye.stop); if (!locked(app)) v.foot(btn('新的回憶冊', () => create(app), { kind: 'main', icon: 'plus' }));
    v.draw(() => {
      const all = app.store.list('book', { sort: (a, b) => b.made - a.made }); if (!all.length) return [lockBar(app), h('div.yb-zero', { key: 'zero' }, zero(), empty({ title: '還沒有回憶冊' }))];
      const w = (v.inner.clientWidth || 390) - 40, n = Math.max(2, Math.floor((w + 22) / 190)), k = Math.min(190, (w - 22 * (n - 1)) / n) / 900;
      return [lockBar(app), h('div.yb-shelf', { key: 'shelf', style: { gridTemplateColumns: `repeat(${n}, ${900 * k}px)` } }, all.map((x) => h('button.yb-one', { key: x.id, onclick: () => read(app, x.id), 'aria-label': x.title + '，' + status(app, x) }, h('span', face({ t: 'cover', k: 'cover' }, x, { k, eye })), h('b', x.title || '回憶冊'), h('small', { class: status(app, x) === '等你同意' && 'go' }, status(app, x)))))];
    });
  });
}

// ---------- 新的一本：期間、材料 ----------
const TERMS = [['m1', '一個月'], ['m3', '三個月'], ['m6', '半年'], ['y1', '一年'], ['own', '自訂']];
function create(app) {
  app.push((v) => {
    v.title('新的回憶冊'); const now = midnight(Date.now()) + DAY; let term = 'y1', from = now - 365 * DAY, to = now, title = '', photos = null, finds = null, error = null, off = new Set(), seq = 0, cost = null, album = null;
    const eye = see(v.body); v.on(eye.stop); price('memoir').then((n) => { cost = n; v.redraw(); }, () => {});
    const load = async () => {
      const my = ++seq; finds = null; error = null; v.redraw(); foot();
      try {
        album ||= await albumStore(app); const r = await rpc('weekly_finds', { p_room: app.room.id, p_from: new Date(from).toISOString(), p_to: new Date(to).toISOString() }); if (my !== seq || !v.alive) return;
        finds = r.items.filter((x) => x.k !== 'photo' && (x.t || x.s)).map((x) => ({ ...x, name: x.by && app.room.nameOf(x.by) })); off = new Set();
        const all = album.list('photo', { sort: (a, b) => whenOf(a) - whenOf(b), where: (x) => !x.data.shot && whenOf(x) >= from && whenOf(x) < to }), likes = (x) => marks(x, 'like').length;
        photos = (all.length > 60 ? pickEven(all, likes, 60) : all).map((x) => ({ ...brief(x), like: likes(x) }));
      } catch (e) { if (my === seq) error = e; }
      if (v.alive) { v.redraw(); foot(); }
    };
    const set = (t) => { term = t; const d = { m1: 30, m3: 91, m6: 182, y1: 365 }[t]; if (d) { to = now; from = now - d * DAY; load(); } else v.redraw(); };
    const using = () => finds.filter((x) => !off.has(x.id)), stuff = () => ({ photos, items: using(), from, to, names: people(app).map((p) => app.room.nameOf(p.id)).filter(Boolean) }), ready = () => !!finds && photos.length + using().length > 0;
    const title0 = () => title.trim() || { m1: '我們的這個月', m3: '我們的這三個月', m6: '我們的這半年', y1: '我們的這一年' }[term] || [...new Set([new Date(from).getFullYear(), new Date(to - 1).getFullYear()])].join(' – ');
    const done = async (data) => { const q = app.store.add('book', { title: title0().slice(0, 30), data }); v.close(); read(app, q.id); await q; };
    const foot = () => v.foot(btn('排成一本', app.run(() => done(layBook(stuff()))), { kind: 'main', block: true, disabled: !ready() }));
    const ai = async () => {
      if (!ready()) return; const ids = [...using().map((x) => x.id).filter(isUUID), ...photos.filter((p) => p.text).map((p) => p.id)].slice(0, 300); if (ids.length < 4) { app.toast('材料至少要四樣'); return; }
      const s = await askConsent(app.stage, { room: app.room.id, feature: 'memoir' }); if (!s) return; if (!s.ok) { app.toast('等大家都同意之後再生成'); return; }
      const r = await runAction(app.stage, 'memoir', { scope: app.room.id, title: 'AI 好友回憶冊', about: span({ data: { from, to: to - 1 } }), payload: { room: app.room.id, ids, from: new Date(from).toISOString(), to: new Date(to).toISOString() } }); if (!r?.data?.chapters) return;
      if (!title.trim()) title = r.data.title || ''; await done({ ...fromDraft(r.data, stuff()), ai: 1 });
    };
    const swap = async () => { const got = await pickPhotos(app, { title: '選照片', min: 0, max: 100, value: photos.map((p) => p.id), ok: '用這些', from, to }); if (got) { photos = got.sort((a, b) => a.at - b.at); v.redraw(); foot(); } };
    const pickKind = async (k, name) => { const mine = finds.filter((x) => x.k === k), l = app.stage.sheet({ title: name, body: () => list(mine.map((x) => row({ key: x.id, title: label(x), sub: time.date(Date.parse(x.at)), checked: !off.has(x.id), chevron: false, onclick: () => { off.has(x.id) ? off.delete(x.id) : off.add(x.id); l.redraw(); } }))), foot: [btn('完成', () => l.close(), { kind: 'main', block: true })] }); await l.done; v.redraw(); foot(); };
    v.draw(() => [
      h('div.so-gap', { key: 'term', style: { padding: '8px 20px 0' } }, chips(TERMS, term, set, { label: '期間', line: true })),
      term === 'own' && h('div.yb-span2', { key: 'own' }, field('開始', input({ type: 'date', value: time.dayKey(from), oninput: (s) => { const t = time.fromKey(s); if (t && t < to && to - t <= 800 * DAY) { from = +t; load(); } } })), field('結束', input({ type: 'date', value: time.dayKey(to - 1), oninput: (s) => { const t = time.fromKey(s); if (t && +t + DAY > from && +t + DAY - from <= 800 * DAY) { to = +t + DAY; load(); } } }))),
      h('div', { key: 'name', style: { padding: '14px 20px 6px' } }, field('書名', input({ value: title, max: 30, placeholder: title0(), oninput: (s) => { title = s; } }))),
      error ? broken(error, load) : !finds ? waiting('整理中…') : [
        list(row({ key: 'photo', icon: 'images', title: '照片', value: photos.length ? photos.length + ' 張' : '選照片', onclick: () => swap().catch((e) => app.stage.fail(e)) }),
          KINDS.map(([k, name, ic]) => { const all = finds.filter((x) => x.k === k), n = all.filter((x) => !off.has(x.id)).length; return all.length ? row({ key: k, icon: ic, title: name, value: n === all.length ? String(n) : n + '/' + all.length, onclick: () => pickKind(k, name) }) : null; })),
        photos.length ? h('div.yb-pics4', { key: 'peek', 'aria-hidden': 'true' }, photos.slice(0, 6).map((p) => h('span.al-c', { key: p.id, keep: true, ref: (el) => { const im = h('img', { alt: '' }); el.append(im); thumb(p.id).then((u) => { im.src = u; im.classList.add('ok'); }, () => {}); } }))) : null,
        ready() ? h('p.so-note', { key: 'n', style: { textAlign: 'center' } }, '大約 ' + guess(stuff()) + ' 頁') : h('p.so-note', { key: 'n', style: { textAlign: 'center' } }, '這段時間還沒有材料'),
        cost != null && ready() && h('div.yb-price', { key: 'ai' }, list(row({ icon: 'sparkles', title: 'AI 好友回憶冊', value: cost ? Number(cost).toLocaleString('en-US') + ' 虹幣／次' : '用自己的模型', onclick: app.run(ai) })))]
    ]);
    load();
  });
}
/** 太多張的時候：喜歡的先留，其他照時間平均挑 */
function pickEven(all, likes, n) { const top = all.filter((x) => likes(x) || x.body).sort((a, b) => likes(b) - likes(a)).slice(0, n / 2), rest = all.filter((x) => !top.includes(x)), need = n - top.length, out = [...top]; for (let i = 0; i < need && rest.length; i++) out.push(rest[Math.floor(i * rest.length / need)]); return [...new Set(out)].sort((a, b) => whenOf(a) - whenOf(b)); }

// ---------- 翻一本 ----------
function read(app, id) {
  app.push((v) => {
    const s = app.store, x = () => s.get(id), off = () => locked(app), can = () => !off() && !!x(), fail = (e) => app.stage.fail(e); let book = null, who = null, seen = '', busy = false;
    v.el.classList.add('yb-read'); const desk = h('div.yb-desk', { key: 'desk', keep: true, tabindex: 0, 'aria-label': '翻書' });
    const before = () => free(app, x()), here = () => book?.leaf, page = () => (here()?.half ? here().of || here().k : here()?.k);
    const edit = app.run(async () => { const l = here(); if (!l || !(await before())) return; if (l.t === 'cover' || l.t === 'back') await editCover(app, id); else { const cand = book.pair.filter((q) => !['cover', 'back'].includes(q.t)); let key = l.of || l.k; if (cand.length > 1 && (cand[0].of || cand[0].k) !== (cand[1].of || cand[1].k)) { key = await app.stage.choose({ title: '編輯哪一頁', items: cand.map((q, i) => ({ id: q.of || q.k, title: (i ? '右頁' : '左頁') + '，' + NAME[q.t] })) }); if (!key) return; } await editPage(app, id, key); } });
    const toc = async () => { const k = await contents(app, id, { at: page, can, before, eye: see }).done; if (typeof k === 'string') book?.go(k); };
    const agree = app.run(async () => { await s.mark(id, 'agree', true); if (x().state === 'done') app.toast('回憶冊完成了'); });
    const ask = app.run(async () => { if (!myMark(x(), 'agree')) await s.mark(id, 'agree', true); await s.save(id, { state: 'ask' }); await app.share(x(), (app.room.direct ? '請你看過同意：' : '請大家看過同意：') + (x().title || '回憶冊')).catch(() => {}); app.toast('已送出，等待同意'); });   // 聊天裡有卡片，對方才知道要去看
    const roll = async () => {   // 誰同意了
      who = await whoOf(app, x()); const l = app.stage.sheet({ title: '同意名單', body: () => h('div', who.map((p) => { const m = marks(x(), 'agree').find((z) => z.p === p); return h('div.yb-who', { key: p }, h('b.so-clip', { 'data-no-hans': '' }, nameOf(app, p)), h('span', { class: m && 'ok' }, m ? '已同意' : '還沒同意')); })), foot: myMark(x(), 'agree') && !off() && x().state !== '' ? [btn('收回我的同意', app.run(async () => { await s.mark(id, 'agree', null); l.close(); }), { kind: 'bad', block: true })] : null }); const un = s.on(() => l.redraw()); await l.done; un();
    };
    const out = async () => {
      if (x()?.state !== 'done') return; const kind = await app.stage.choose({ title: '匯出', items: [{ id: 'pdf', title: 'PDF', icon: 'file-text' }, { id: 'html', title: '網頁檔', icon: 'globe' }, { id: 'img', title: '這一頁的圖片', icon: 'image' }] }); if (!kind || busy) return;
      const O = await import('./yearbook-out.mjs'), b = x(), sig = signed(app, b), l = here(); if (kind === 'img') { await O.asImage(l.half ? { ...l, half: undefined, k: l.of || l.k } : l, b, sig); return; }
      busy = true; let stop = false, i = 0, n = 1, ready = null; const sh = app.stage.sheet({ title: '製作中', onClose: () => { stop = true; }, body: () => h('div.yb-make', { role: 'status' }, h('i', { style: { transform: `scaleX(${i / n})` } }), h('p.so-note', { style: { textAlign: 'center' } }, ready ? '完成' : i + ' / ' + n + ' 頁')) });
      try { ready = await (kind === 'pdf' ? O.asPDF : O.asHTML)(b, sig, (a, c) => { i = a; n = c; sh.redraw(); return !stop; }); if (!ready || stop) return; i = n; sh.title('做好了'); sh.redraw(); sh.foot(btn('儲存檔案', app.run(async () => { await ready(); sh.close(); }), { kind: 'main', block: true, icon: 'download' })); } catch (e) { sh.close(); fail(e); } finally { busy = false; }   // 等一次按：手機的分享面板要在手指按下的當下才開得起來
    };
    const post = async () => { const O = await import('./yearbook-out.mjs'), b = x(), im = await O.coverOf(b, signed(app, b)); go(app.stage, 'compose', { photos: [new File([im], '回憶冊.jpg', { type: 'image/jpeg' })], text: b.title }); };
    const drop = async () => { if (await app.stage.confirm({ title: '刪除這本回憶冊？', text: '所有人都看不到了。照片會留在相冊裡。', ok: '刪除', danger: true })) { v.close(); await s.drop(id); app.toast('已刪除', { action: { label: '復原', run: () => s.restore(id).catch(fail) } }); } };
    const bar = () => {
      const b = x(); if (!b) return; v.title(b.title || '回憶冊'); const mine = b.author === app.me || app.lead, done = b.state === 'done';
      v.right(iconBtn('layout-grid', '目錄', () => toc().catch(fail)), iconBtn('more', '更多', (e) => app.stage.menu(e.currentTarget, [can() && done && { icon: 'pencil', label: '編輯這一頁', run: () => edit(e) }, can() && { icon: 'palette', label: '封面', run: () => before().then((ok) => ok && editCover(app, id)).catch(fail) }, { icon: 'users', label: '同意名單', run: () => roll().catch(fail) }, done && !off() && { icon: 'send', label: '傳到聊天', run: () => app.share(b).catch(fail) }, done && { icon: 'aperture', label: '發朋友圈', run: () => post().catch(fail) }, can() && mine && { icon: 'trash', label: '刪除', bad: true, run: () => drop().catch(fail) }])));
      if (off()) { v.foot(done ? btn('匯出', () => out().catch(fail), { block: true, icon: 'download' }) : null); return; }
      v.foot(...(done ? [btn('匯出', () => out().catch(fail), { kind: 'main', block: true, icon: 'download' })] : b.state === 'ask' ? myMark(b, 'agree') ? [btn('等待同意', () => roll().catch(fail), { block: true, icon: 'clock' })] : [btn('編輯', edit, { icon: 'pencil' }), btn('同意', agree, { kind: 'main', icon: 'check' })] : [btn('編輯', edit, { icon: 'pencil' }), btn(app.room.direct ? '請對方同意' : '請大家同意', ask, { kind: 'main', icon: 'send' })]));
    };
    v.on(s.on(() => { const b = x(); if (!b) { if (v.alive) v.redraw(); return; } bar(); const n = b.ver + '|' + b.state + JSON.stringify(b.data).length; if (n !== seen) { seen = n; book?.fresh(); } v.redraw(); }));
    v.el.addEventListener('keydown', (e) => { if (e.target.closest('input,textarea,.so-foot,.so-bar')) return; if (e.key === 'ArrowRight') book?.next(); else if (e.key === 'ArrowLeft') book?.prev(); });
    const turned = () => v.redraw();
    v.draw(() => { if (!x()) return empty({ title: '這本回憶冊已刪除' }); return [desk, h('div.yb-at', { key: 'at' }, iconBtn('chevron-left', '上一頁', () => book?.prev(), { disabled: !book || book.first }), h('span', book ? book.no + ' / ' + book.n : ''), iconBtn('chevron-right', '下一頁', () => book?.next(), { disabled: !book || book.last }))]; });
    bar(); requestAnimationFrame(() => { if (!v.alive || !x()) return; book = flip(desk, { x, signed: () => signed(app, x()), onturn: turned }); v.on(() => book.stop()); v.redraw(); });
  });
}

export default {
  async open(app, item) { home(app); if (item) { if (app.store.get(item)) read(app, item); else app.toast('這本回憶冊已刪除'); } },
  brief(app) { const all = app.store.list('book'), n = all.filter((x) => x.state === 'ask' && !myMark(x, 'agree')).length; return n ? '等你同意' : all.length ? all.length + ' 本' : ''; }
};
