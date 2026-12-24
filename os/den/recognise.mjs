// 辨識成坑單：貼一段字、選檔案、選照片，讀成一張可以改的對照表。按下「加入 23 部」之前什麼都不會存；加完整批可以復原。
import { h, icon, btn, iconBtn, row, field, input, chips, segmented, css } from '../social/kit.mjs';
import { uid, uuid, prefs } from '../social/net.mjs';
import { pick, pickPhotos, putMedia, dropMedia, vault } from '../social/media.mjs';
import { runAction, price } from '../social/actions.mjs';
import { pickAudience, audienceText, audienceIcon } from '../social/audience.mjs';
import { go } from '../social/go.mjs';
import * as store from './lib/store.mjs';
import { KINDS, STATES, kindName, stateName, statusText, progressText, unitName, unitOf, countable, num } from './lib/base.mjs';
import { cover } from './lib/cover.mjs';
import { windowed } from './lib/win.mjs';
import { rate, score, stateBar } from './lib/bits.mjs';
import { words } from './lib/shelf.mjs';
import { parse } from './lib/parse.mjs';
import { intake, match, ready, facts } from './lib/intake.mjs';

const SITES = [['MyAnimeList', '電腦版的清單頁，左邊選 Export，會下載一個 XML'], ['Bangumi', '用瀏覽器的匯出腳本，存成 CSV 或 JSON'], ['AniList', '用匯出工具存成 JSON 或 XML'], ['豆瓣', '用匯出工具存成 CSV，或直接複製「看過」的頁面貼上'], ['Netflix', '網頁版的帳戶，觀看紀錄最下面的「下載全部」'], ['Trakt', '設定裡的 Data，選 Export'], ['Letterboxd', '設定裡的 Data，選 Export your data'], ['Goodreads', 'My Books 左邊的 Import and export']];
const ACCEPT = '.csv,.tsv,.json,.xml,.txt,.md,.gz,.zip,text/plain,text/csv,text/xml,application/json,application/xml,application/gzip,application/zip', LOW = 0.6;
let ocr = null; const reader = () => (window.WarmthOCR ? Promise.resolve(window.WarmthOCR) : (ocr ||= new Promise((ok, no) => { const s = document.createElement('script'); s.src = new URL('../ocr.js', import.meta.url).href; s.onload = () => ok(window.WarmthOCR); s.onerror = () => { ocr = null; no(new Error('讀字的程式沒有載入，連上網路再試')); }; document.head.append(s); })));

export async function openRecognise(stage, params = {}) {
  await css(import.meta.url, './library.css'); const slot = 'library:' + uid() + ':import';
  return stage.push((v) => {
    let step = 'in', text = params.text || '', source = '', list = [], left = [], show = '', def = { kind: prefs.peek('library.kind', ''), state: '' }, count = 0, photos = [], at = -1, error = null, batch = uuid(), busy = false, timer = 0, gone = false, cost = null; if (def.kind === 'other') def.kind = '';
    const win = windowed(v.body, { height: { row: 76, sec: 44 } }); v.on(win.stop); v.on(() => clearTimeout(timer)); v.el.classList.add('dl-wide');
    price('recognise').then((n) => { cost = n; if (v.alive) { bar(); v.redraw(); } }, () => {});

    /* ---------- 存在這台的草稿：關掉再開還在 ---------- */
    const keep = () => { clearTimeout(timer); timer = setTimeout(() => { if (!gone) vault.set('kv', slot, step === 'in' ? (text.trim() ? { text } : null) : { text, source, list, left, def, batch }).catch(() => {}); }, 600); };
    const forget = () => { gone = true; clearTimeout(timer); return vault.set('kv', slot, null).catch(() => {}); };
    const restart = () => {
      const was = { text, source, list, left, photos, def, batch }; step = 'in'; list = []; left = []; text = ''; source = ''; show = ''; photos = []; live = []; error = null; batch = uuid(); keep(); all();
      if (was.list.length) stage.toast('拿掉了', { action: { label: '復原', run: () => { if (!v.alive) return; ({ text, source, list, left, photos, def, batch } = was); step = 'check'; keep(); all(); } } });
    };
    const all = () => { bar(); foot(); v.redraw(); };

    /* ---------- 讀進來 ---------- */
    const take = async (rows, from, rest = []) => {
      await store.boot().catch(() => {}); if (!v.alive) return; list = intake(rows, store.find, uuid, store.all()); left = rest; source = from; step = 'check'; show = ''; at = -1; error = null; v.body.scrollTop = 0; keep(); all();
    };
    const fromText = stage.run(async () => { const rows = parse(text); if (!rows.length) { stage.toast('沒有讀到作品名字'); return; } await take(rows, '', rows.left || []); });
    const fromFiles = stage.run(async () => {
      const files = await pick({ accept: ACCEPT, multi: true }); if (!files.length) return; const [{ unpack }, { readFile }] = await Promise.all([import('./lib/unpack.mjs'), import('./lib/files.mjs')]), rows = [], rest = [], from = new Set();
      for (const f of files.slice(0, 20)) for (const x of await unpack(f)) { const r = readFile(x.name, x.text); if (r.rows.length) from.add(r.source); rows.push(...r.rows); rest.push(...(r.rows.left || [])); }
      if (!rows.length) { stage.toast('這個檔案裡沒有讀到作品'); return; } await take(rows, [...from].filter((x) => x !== '文字').join('、') || files[0].name.replace(/\.\w+$/, ''), rest);
    });
    const fromPhotos = stage.run(async () => { const got = await pickPhotos({ multi: true, max: 8, side: 2000, bytes: 1500000 }); if (!got.length) return; photos = got; await scan(); });
    const scan = async () => {
      error = null; step = 'scan'; at = 0; all(); let words2 = ''; try { const R = await reader(); for (const [i, p] of photos.entries()) { if (!v.alive || step !== 'scan') return; at = i; v.redraw(); const r = await R.read(p.data, { kind: 'doc' }); words2 += r.text + '\n\n'; } } catch (e) { if (v.alive && step === 'scan') { error = e; at = -1; v.redraw(); } return; }
      if (!v.alive || step !== 'scan') return; text = words2.trim(); const rows = parse(text); if (!rows.length) { error = Object.assign(new Error(text ? '讀到了字，可是看不出是哪些作品' : '照片上沒有讀到字'), { empty: true }); at = -1; v.redraw(); return; } await take(rows, photos.length + ' 張照片', rows.left || []);
    };
    /** 比較準的讀法（要花虹幣，會先看到價格） */
    const byAI = stage.run(async () => {
      const ids = []; try { if (photos.length) for (const p of photos.slice(0, 4)) ids.push(await putMedia(p.data, { name: 'list.jpg' })); const r = await runAction(stage, 'recognise', { title: '辨識成坑單', about: photos.length ? photos.slice(0, 4).length + ' 張照片' : '貼上的文字', payload: ids.length ? { images: ids } : { text: text.slice(0, 8000) } }); if (!r) return; const got = (r.data?.works || []).filter((w) => w?.title).map((w) => fix(w)); if (!got.length) { stage.toast('沒有讀到作品'); return; } await take(got, photos.length ? photos.length + ' 張照片' : '', []); } finally { if (ids.length) dropMedia(ids).catch(() => {}); }
    });

    /* ---------- 對照表 ---------- */
    const low = (x) => x.sure < LOW && !x.near || x.guess, isNew = (x) => !x.near || x.own, picks = () => list.filter((x) => x.on && (x.own || !x.same));
    const flip = (x) => { x.on = !x.on; keep(); foot(); v.redraw(); };
    const say = (x) => { const w = x.w, k = w.kind || def.kind, s = w.state || def.state || 'want', p = progressText({ ...w, kind: k, unit: w.unit || unitOf(k || 'other'), state: s }); return [k ? kindName(k) : null, stateName(s, k) + (p && s !== 'want' ? '，' + p : ''), ...facts(w)].filter(Boolean).slice(0, 4).join('　'); };
    const line = (x) => { const near = x.near && !x.own ? store.get(x.near) : null; return h('div.dl-rc', { key: x.id, class: !x.on && 'off' }, h('button.m', { onclick: () => editRow(x) }, cover(near || { ...x.w, kind: x.w.kind || def.kind || 'other' }, { size: 40 }), h('span', h('b.so-clip2', near ? near.title : x.w.title), near ? h('small', { class: !x.same && 'hot' }, x.same ? '坑單裡有了，一樣的' : x.diff.join('，')) : h('small', say(x), score(x.w.rating)), low(x) ? h('small.low', { 'data-no-hans': '' }, near ? '寫的是「' + x.w.title + '」' : '不太確定，原本寫「' + x.raw.split('\n')[0].slice(0, 40) + '」') : null)),
      near && x.same ? h('span.r', '已經有') : h('button.c', { role: 'checkbox', 'aria-checked': x.on, 'aria-label': (near ? '更新' : '加入') + '《' + (near || x.w).title + '》', onclick: () => flip(x) }, h('i.so-check', { class: x.on && 'on' }, icon('check')))); };
    const SHOW = [['', '全部', () => true], ['new', '新的', isNew], ['had', '已經有', (x) => !isNew(x)], ['low', '不確定', low]], filtered = () => list.filter(SHOW.find(([k]) => k === show)?.[2] || (() => true));
    /** 沒寫分類、沒寫狀態的一次問完 */
    const ask = (key, n, title, items, name) => h('button', { key, onclick: stage.run(async () => { const k = await stage.choose({ title, value: def[key], items: items.map(([id, t]) => ({ id, title: t })) }); if (k) { def = { ...def, [key]: k }; keep(); all(); } }) }, h('span', n + ' 部沒寫' + name + '，當作'), h('b', key === 'kind' ? (def.kind ? kindName(def.kind) : '還沒選') : stateName(def.state || 'want', def.kind)), icon('chevron-down', 16));
    const head = () => { const n = list.length, noKind = list.filter((x) => isNew(x) && !x.w.kind).length, noState = list.filter((x) => isNew(x) && !x.w.state).length, tabs = SHOW.map(([k, t, ok]) => [k, t, list.filter(ok).length]).filter(([k, , c]) => !k || (c && c < n)); if (left.length) tabs.push(['left', '沒讀懂', left.length]);
      return h('header.dl-rh', { key: 'head' }, h('h2', '認出 ', h('b', n), ' 部'), source && h('p', '來自 ' + source), noKind || noState ? h('div.dl-ask', noKind ? ask('kind', noKind, '沒寫分類的都當作', KINDS, '分類') : null, noState ? ask('state', noState, '沒寫狀態的都當作', STATES.map(([k]) => [k, stateName(k, def.kind)]), '狀態') : null) : null, tabs.length > 1 && words(tabs, show, (k) => { show = k; v.redraw(); }, '看哪些')); };
    /** 沒讀懂的那幾行：點一下當成作品名字 */
    const lost = (t, i) => h('button.dl-rl', { key: 'left' + i, onclick: () => { left = left.filter((_, j) => j !== i); const w = parse('《' + t.slice(0, 100) + '》')[0] || { title: t.slice(0, 100) }; list = [...list, ...intake([{ ...w, raw: t, sure: 1 }], store.find, uuid)]; if (!left.length) show = ''; keep(); all(); stage.toast('加到最後面了'); } }, h('span', t), icon('plus', 18));

    /* ---------- 改一列 ---------- */
    const editRow = async (x) => {
      const w = x.w, near0 = () => (x.near ? store.get(x.near) : null), touch = (k, val) => { if (val == null || val === '') delete w[k]; else w[k] = val; if (x.near && !x.own) match(x, near0(), false); if (k === 'title' && x.guess) x.guess = false; keep(); };
      const n1 = (t) => { const n = Math.round((parseFloat(t) || 0) * 10) / 10; return n > 0 ? Math.min(99999, n) : null; }, kind = () => w.kind || def.kind || 'other', view = () => ({ ...w, kind: kind(), unit: w.unit || unitOf(kind()) });
      const s = stage.sheet({ title: x.near && !x.own ? '更新這一部' : '改這一部', body: () => { const near = near0(); return [near && h('div', { key: 'near', style: { marginBottom: '18px' } }, h('div.dl-near', cover(near, { size: 40 }), h('span', h('b.so-clip', near.title), h('small', statusText(near)))), h('div.dl-seg', segmented([[false, '就是這部'], [true, '另一部']], x.own, (o) => { x.own = o; match(x, near, false); x.on = o || !x.same; keep(); s.redraw(); }, { name: 'dl-own', label: '是不是同一部' }))),
        (!near || x.own) && [field('名字', input({ value: w.title, max: 120, oninput: (t) => { if (t.trim()) touch('title', t.trim()); } }), { key: 'title' }), h('div', { key: 'kind', style: { margin: '16px 0' } }, chips(KINDS, w.kind || '', (k) => { touch('kind', k); s.redraw(); }, { label: '分類' }))],
        h('div.dl-seg', { key: 'state' }, stateBar(w.state || (near && !x.own ? near.state : def.state || 'want'), kind(), (k) => { touch('state', k); s.redraw(); })),
        countable(view()) && h('div.dl-say.pair', { key: 'p' }, h('label', input({ type: 'text', mode: 'decimal', max: 7, value: w.progress ? num(w.progress) : '', placeholder: near && !x.own ? num(near.progress || 0) : '0', label: '進度', oninput: (t) => touch('progress', n1(t)) }), h('span', '／')), h('label', input({ type: 'text', mode: 'decimal', max: 7, value: w.total ? num(w.total) : '', placeholder: near && !x.own && near.total ? num(near.total) : '總數', label: '總數', oninput: (t) => touch('total', n1(t)) }), h('span', unitName(view())))),
        h('div', { key: 'rate', style: { marginTop: '16px' } }, rate(w.rating, (r) => { touch('rating', r || null); s.redraw(); })), x.raw && h('p.dl-raw', { key: 'raw', 'data-no-hans': '' }, x.raw.split('\n').slice(0, 4).join('\n'))]; },
      foot: () => [btn('不加這部', () => { x.on = false; s.close(); }, { class: 'fit' }), btn('好了', () => { x.sure = 1; x.guess = false; x.on = x.own || !x.same; s.close(); }, { kind: 'main' })] });
      await s.done; keep(); foot(); v.redraw();
    };

    /* ---------- 加進坑單 ---------- */
    const save = stage.run(async () => {
      if (busy) return; if (list.some((x) => x.on && isNew(x) && !x.w.kind) && !def.kind) { const k = await stage.choose({ title: '沒寫分類的都當作', items: KINDS.map(([id, t]) => ({ id, title: t })) }); if (!k) return; def = { ...def, kind: k }; all(); }
      const rows = ready(list, { kind: def.kind || 'other', state: def.state || 'want' }); if (!rows.length) return; busy = true; foot();
      try { const r = await store.addMany(rows, { batch, source: source || '貼上的文字', onpart: (n, of) => { if (of > 200) { count = n; foot(); } } }); await forget(); const same = r.same.length, root = stage.views.length < 2; if (root) await go(stage, 'library'); stage.pop(v, { n: r.n });
        stage.toast('加入 ' + r.n + ' 部了' + (same ? '，' + same + ' 部本來就有' : ''), { ms: 9000, action: { label: '復原', run: stage.run(async () => { const u = await store.undoMany(r.batch); stage.toast('拿掉 ' + u.gone + ' 部' + (u.back ? '，改回 ' + u.back + ' 部' : '')); }) } }); } finally { busy = false; count = 0; if (v.alive) foot(); }
    });
    const audience = stage.run(async () => { const r = await pickAudience(stage, { title: '誰看得到我的坑單', value: store.state().shelf }); if (r) { await store.setShelf(r); v.redraw(); } });

    /* ---------- 頂列和底下的按鈕 ---------- */
    const bar = () => { v.title(step === 'check' ? '看一遍再加' : '辨識成坑單'); v.right(step === 'check' && iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [{ icon: 'square-check', label: '全部勾起來', run: () => { for (const x of list) if (x.own || !x.same) x.on = true; keep(); all(); } }, { icon: 'square', label: '全部不勾', run: () => { for (const x of list) x.on = false; keep(); all(); } }, text && { icon: 'file-text', label: '回去改文字', run: () => { step = 'in'; list = []; photos = []; keep(); recount(); all(); } }, cost != null && (text || photos.length) && { icon: 'sparkles', label: '用 AI 再讀一次', run: byAI }, '-', { icon: 'trash', label: '不要這一份', bad: true, run: restart }]))); };
    let live = [], peek = 0; const recount = () => { clearTimeout(peek); peek = setTimeout(() => { live = text.trim() ? parse(text) : []; foot(); if (step === 'in') v.redraw(); }, text.length > 20000 ? 500 : 140); }; v.on(() => clearTimeout(peek));   // 邊打邊認：底下站出認得的那幾本
    const foot = () => { if (step === 'scan') { v.foot(error ? [btn('貼文字', () => { step = 'in'; photos = []; all(); }), btn('換照片', fromPhotos, { kind: 'main' })] : btn('取消', () => { step = 'in'; photos = []; all(); }, { kind: 'ghost' })); return; }
      if (step === 'in') { v.foot(btn(live.length ? '看認出的 ' + live.length + ' 部' : '先貼上或寫幾部', fromText, { kind: 'main', disabled: !live.length })); return; } const p = picks(), add = p.filter(isNew).length, edit = p.length - add; v.foot(btn(busy ? (count ? '加入中，' + count + ' 部' : '加入中…') : add && edit ? '加入 ' + add + ' 部，更新 ' + edit + ' 部' : add ? '加入 ' + add + ' 部' : edit ? '更新 ' + edit + ' 部' : '沒有要加的', save, { kind: 'main', disabled: busy || !p.length })); };

    /* ---------- 畫面 ---------- */
    const paper = () => h('div.dl-in', { key: 'in' }, h('div.dl-slip', { key: 'slip' }, h('textarea', { value: text, 'aria-label': '貼上清單', maxlength: 200000, spellcheck: 'false', autocapitalize: 'off', placeholder: '進擊的巨人 ✅ 9/10\n芙莉蓮 12/28\n想看：天官賜福、鏈鋸人\n2024 看完：沙丘、寄生上流', oninput: (e) => { text = e.currentTarget.value; keep(); recount(); } }), !text && navigator.clipboard?.readText ? h('button.p', { key: 'paste', onclick: async () => { try { const t = await navigator.clipboard.readText(); if (t.trim()) { text = t; keep(); recount(); v.redraw(); } else stage.toast('剪貼簿是空的'); } catch { v.inner.querySelector('.dl-slip textarea')?.focus(); stage.toast('按住框框，選「貼上」'); } } }, icon('clipboard', 17), '貼上') : text ? h('button.p', { key: 'clear', onclick: () => { const was = text; text = ''; live = []; keep(); all(); stage.toast('清掉了', { action: { label: '復原', run: () => { text = was; keep(); recount(); v.redraw(); } } }); } }, '清掉') : null),
      live.length ? h('div.dl-live', { key: 'live', 'aria-hidden': 'true' }, live.slice(0, 9).map((w) => cover({ ...w, kind: w.kind || def.kind || 'other' }, { mini: true }))) : null, h('div.so-list', { key: 'ways' }, row({ icon: 'image', tone: 't0', title: '照片或截圖', sub: '書單、追番表、別的 App 的畫面', onclick: fromPhotos }), row({ icon: 'file-text', tone: 't2', title: '檔案', sub: 'MyAnimeList、豆瓣、Netflix、試算表', onclick: fromFiles })), !text && h('button.dl-how', { key: 'how', onclick: how }, '別的網站怎麼匯出'));
    const how = () => stage.sheet({ title: '怎麼匯出', body: () => h('dl.dl-sites', SITES.map(([n, t]) => h('div', { key: n }, h('dt', n), h('dd', t)))), foot: (l) => [btn('選檔案', () => { l.close(); fromFiles(); }, { kind: 'main', icon: 'file-text' })] });
    const scanning = () => h('div.dl-scan', { key: 'scan' }, h('div', photos.map((p, i) => h('span', { key: i, class: i === at ? 'on' : i < at ? 'did' : null }, h('img', { src: p.data, alt: '第 ' + (i + 1) + ' 張照片' })))), error ? h('div.x', { role: 'alert' }, h('h2', error.empty ? error.message : '這次沒有讀成'), !error.empty && h('p', error.message), h('div', btn('再讀一次', () => scan(), { small: true }), cost != null && btn('用 AI 讀', byAI, { small: true, icon: 'sparkles' }), text && btn('看讀到的字', () => { step = 'in'; photos = []; recount(); all(); }, { small: true }))) : h('p', { role: 'status' }, photos.length > 1 ? '讀第 ' + (at + 1) + ' 張，共 ' + photos.length + ' 張' : '讀照片上的字'));
    v.draw(() => {
      if (step === 'in') return paper(); if (step === 'scan') return scanning(); const rows = show === 'left' ? [] : filtered();
      return [head(), show === 'left' ? h('div.dl-rls', { key: 'left' }, left.map(lost)) : win.set(rows.map((x) => ({ key: x.id, type: 'row', draw: () => line(x) }))), h('button.dl-who', { key: 'who', onclick: audience }, icon(audienceIcon(store.state().shelf), 17), '加進去之後，' + (store.state().shelf.who === 'me' ? '只有你看得到' : audienceText(store.state().shelf) + '看得到'), icon('chevron-right', 15))];
    });
    v.on(store.on(() => v.alive && step === 'check' && v.redraw())); bar(); foot(); store.boot().catch(() => {});
    if (params.rows) take(params.rows.map((x) => ({ ...x })), params.source || ''); else if (params.file) (async () => { const [{ unpack }, { readFile }] = await Promise.all([import('./lib/unpack.mjs'), import('./lib/files.mjs')]); const rows = [], rest = [], from = new Set(); for (const x of await unpack(params.file)) { const r = readFile(x.name, x.text); rows.push(...r.rows); rest.push(...(r.rows.left || [])); from.add(r.source); } if (rows.length) await take(rows, [...from].join('、'), rest); else stage.toast('這個檔案裡沒有讀到作品'); })().catch((e) => stage.fail(e));
    else if (params.images?.length) { photos = params.images.slice(0, 8).map((data) => ({ data })); scan(); } else if (text) { live = parse(text); foot(); if (live.length) take(live, '', live.left || []); }
    else { if (params.from === 'file') setTimeout(() => v.alive && how(), 380); vault.get('kv', slot).then((d) => { if (!v.alive || !d || text || step !== 'in') return; if (d.list?.length) { ({ source, list, left, batch } = d); def = d.def || def; text = d.text || ''; step = 'check'; store.boot().then(() => { for (const x of list) if (x.near && !x.own) match(x, store.get(x.near), false); if (v.alive) all(); }, () => {}); all(); stage.toast('接著上次還沒加的', { action: { label: '重新開始', run: restart } }); } else if (d.text) { text = d.text; recount(); v.redraw(); } }, () => {}); }
  });
}
/** AI 給的一部：分類、狀態只收認得的，星星換成半顆一格 */
const fix = (w) => { const o = { title: String(w.title).slice(0, 120), sure: 0.9, raw: String(w.note || '') }, s = parse(String(w.status || ''))[0]; if (w.alt) o.alt = String(w.alt).slice(0, 240); if (KINDS.some(([k]) => k === w.kind)) o.kind = w.kind; if (STATES.some(([k]) => k === w.status)) o.state = w.status; else if (s?.state) o.state = s.state; if (+w.progress > 0) o.progress = +w.progress; if (+w.total > 0) o.total = +w.total; const r = +w.rating; if (r > 0) o.rating = Math.min(10, Math.max(1, Math.round(r <= 5 ? r * 2 : r))); return o; };
