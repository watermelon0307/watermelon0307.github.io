// 坑單整理員：貼一段話、丟幾張截圖、給一個檔案 → 認出作品 → 一部一部由本人確認 → 才加進坑單。
//   openRecognise(stage, { text, images, file, list, other })
//     text 一開就讀；images＝[Blob…]；file＝File；list＝放進哪一份（不給就是動漫作品坑單）；other＝這段字是別人寫的（不當成我的狀態、不提供 AI、也不能放圖：別人的訊息不交給 AI）
// 一定要成立的事：
// · 按「加入坑單」之前，坑單一筆都不會動，連空的坑單都不會先建。
// · 收藏狀態只有本人按了才有。原文寫「看過」只是提示；「照原文套用」也是本人按的。沒選的進坑單還是「待確認」。
// · 文字在這台裝置上認。截圖要交給使用者自己的 AI 抄字：先看清楚哪幾張、交給誰、怎麼算，按了才送，不存；請 AI 再看一次也一樣，送出去的字先整段給人看。
import { h, svg, icon, iconBtn, textBtn, btn, row, list as rowsBox, section, field, input, area, finder, chips, empty, waiting, switchRow, css } from '../social/kit.mjs';
import { pick, shrink } from '../social/media.mjs';
import { go } from '../social/go.mjs';
import { den } from './store.mjs';
import { CATS, STATE_ROWS, catName, kindOf, statesOf, stateName, stateTone, lineOf, billOf } from './kinds.mjs';
import { loadWorks, find, norm, bare } from './works.mjs';
import { readText, resolve, fromRow, MAX } from './parse.mjs';
import { readFile, fromTable, columns, ownFields, FIELDS } from './formats.mjs';
import { make, join, settle, live, follow, hintOf, become, rename, siblings, same, commit } from './candidates.mjs';
import { eyes, slices, look, shotCost, aiInfo, aiText, askAI, AI_MAX } from './helpers.mjs';
import { face } from './covers.mjs';
import { itemRow } from './bits.mjs';
await Promise.all([css(import.meta.url, './den.css'), css(import.meta.url, './recognise.css')]);

const PAGE = 60, IMAGES = 12, PARTS = 24, oops = (m) => Object.assign(new Error(m), { code: 'LOCAL' });
const mini = (c) => h('span.dn-mini', face({ title: c.title, cat: c.cat }, { mini: true }));
/** 整理員的小記號：一張索引卡夾著一枝筆 */
const mark = () => svg('svg', { viewBox: '0 0 44 40', 'data-so': '', class: 'rc-mark', 'aria-hidden': 'true' }, ['M7.500 9.500c8-1.200 16.500-1.500 24.500-.7.900 6.700 1 14.500.5 22.200-8.300.9-16.800.9-25.200.2-.6-7.200-.6-14.600.2-21.700z', 'M12 16.500c5-.5 9.500-.6 14-.3M12 21.600c3.600-.3 6.600-.4 9.700-.2M12 26.600c2.500-.2 4.400-.2 6.500-.1', 'M38.200 5.300c1.500.8 2 1.900 1.300 3.400L29.800 26.500l-4.300 2.800.4-5.100z'].map((d) => svg('path', { d })));

export function openRecognise(stage, { text = '', images = null, file = null, list: id = '', other = false } = {}) {
  return stage.push((v) => {
    let mode = 'start', draft = '', busy = null, to = id, made = null, done = null, shown = PAGE, q = '', only = '', sight = null, old = [], ai = null, stop = null;
    const turns = [], cands = [], loose = [], open = new Set(), urls = [];
    v.on(() => { stop?.(); urls.forEach((u) => URL.revokeObjectURL(u)); });
    const target = () => (to === 'new' ? null : den.list(to) || den.main()), kind = () => (to === 'new' ? made?.kind : target()?.kind) || 'anime', K = () => kindOf(kind()), have = () => { const l = target(); return l ? den.items(l.id) : []; };
    const toName = () => (to === 'new' ? made?.title || K().name + '坑單' : target()?.title || '我的二次元坑單'), say = (s, c) => stateName(s, { kind: kind(), cat: c?.cat });
    const smart = () => K().cats.length > 0;

    const hush = () => stage.toastEl.classList.remove('on');
    // ---------- 頂列、底列 ----------
    const bar = () => {
      v.title('辨識坑單', { sub: mode === 'result' ? '放進' + toName() : '' });
      v.right(mode === 'result' ? iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [{ icon: 'library', label: '放進哪一份', sub: toName(), run: choose }, { icon: 'rotate-ccw', label: '重新開始', run: restart }])) : null);
      if (busy) return v.foot(busy.stop ? btn('停止', busy.stop) : null);
      if (mode === 'start') return v.foot(turns.length ? btn('取消', () => { mode = 'result'; draft = ''; bar(); v.redraw(); }) : null, btn('開始辨識', () => { const t = draft; draft = ''; readWords(t); }, { kind: 'main', disabled: !draft.trim() }));
      if (mode === 'done') return v.foot(btn('再整理一段', restart), btn('打開坑單', openIt, { kind: 'main' }));
      const n = live(cands).length;
      v.foot(iconBtn('plus', '再加一段', (e) => hush() || stage.menu(e.currentTarget, [{ icon: 'pencil', label: '輸入文字', run: () => { mode = 'start'; bar(); v.redraw(); } }, { icon: 'image', label: '截圖', run: shots }, { icon: 'file-text', label: '檔案', run: files }]), { class: 'rc-plus' }),
        btn(n ? '加入坑單・' + n + ' ' + K().unit : '加入坑單', stage.run(add), { kind: 'main', disabled: !n }));
    };
    const restart = () => { stop?.(); turns.length = cands.length = loose.length = 0; open.clear(); mode = 'start'; draft = q = only = ''; shown = PAGE; done = ai = null; if (to === 'new') { to = id; made = null; } bar(); v.redraw(); };
    const choose = async () => {
      const l = target(), r = await stage.choose({ title: '放進哪一份', value: to === 'new' ? 'new' : l?.id || 'main', items: [made ? { id: 'new', title: made.title || kindOf(made.kind).name + '坑單', sub: '新的坑單' } : null, l || den.main() ? null : { id: 'main', title: '我的二次元坑單', sub: '新的坑單' }, ...den.lists().map((x) => ({ id: x.id, title: x.title, sub: x.n + ' ' + kindOf(x.kind).unit }))] });
      if (!r || !v.alive) return; to = r === 'main' ? '' : r; for (const c of cands) if (c.state && !statesOf(kind()).some(([s]) => s === c.state)) c.state = null; settle(cands, have()); bar(); v.redraw();
    };

    // ---------- 讀 ----------
    const tune = (c) => { const cs = K().cats; if (kind() !== 'anime' && cs.length && !cs.includes(c.cat)) c.cat = cs[0]; return c; };
    const take = (its) => { join(cands, its.map((i) => tune(i.id ? i : make(i))), have()); mode = 'result'; bar(); v.redraw(); };
    /** 周邊、聲優這種坑單沒有對照表：一行一筆照抄 */
    const plain = (t) => t.split(/\n|[、，,；;]/).map(bare).filter((x) => /[\p{L}\p{N}]/u.test(x)).slice(0, 2000).map((x) => ({ title: [...x].slice(0, 120).join('') }));
    const readWords = (t, o = {}) => {
      const x = String(t || '').trim(); if (!x) return; const r = smart() ? readText(x, { mode: o.mode }) : { items: plain(x), loose: [], cut: x.length > MAX };
      if (other) for (const i of r.items) i.said = null;   // 別人寫的「看過」是他看過，跟我無關
      if (!o.silent) turns.push({ id: turns.length, text: x, items: r.items, cut: r.cut }); for (const l of r.loose) if (!loose.includes(l)) loose.push(l); if (!cands.length && !r.items.length) open.add('lost'); take(r.items); return r;
    };
    const readRows = (rows, name, from) => {
      if (!rows.length) throw oops('這個檔案裡沒有作品。'); turns.push({ id: turns.length, file: name, from, n: rows.length }); const its = rows.map((r) => (smart() ? make(fromRow(r)) : make({ ...r, extra: { ...r, title: undefined, said: undefined, state: undefined } }, kind() === 'goods' ? { bill: billOf(r) } : {}))); for (const c of its) for (const k of ['title', 'said', 'state']) delete c.extra[k]; take(its);
    };
    const readOne = async (f) => {
      if (f.size > 8e6) throw oops('檔案超過 8 MB，先分成幾份再匯入。');
      if (/^image\//.test(f.type)) return readShots([f]); let name = f.name || '清單', t;
      if (/\.gz$/i.test(name)) { if (!window.DecompressionStream) throw oops('這個瀏覽器不能解壓縮，先把檔案解開再選一次。'); name = name.replace(/\.gz$/i, ''); try { const all = await new Response(f.stream().pipeThrough(new DecompressionStream('gzip'))).blob(); if (all.size > 3e7) throw 0; t = await all.text(); } catch { throw oops('這個壓縮檔打不開。'); } } else t = await f.text();
      if (/\u0000/.test(t.slice(0, 2000))) throw oops('這不是文字檔。Excel 請先另存成 CSV。');
      const r = readFile(name, t); if (r.text != null) { const got = readWords(r.text, { silent: true }); turns.push({ id: turns.length, file: name, from: '文字', n: got ? got.items.length : 0, cut: got?.cut }); v.redraw(); return; }
      if (r.list) { made = r.list; if (!id && !cands.length) to = ['goods', 'oshi'].includes(made.kind) && den.lists({ kind: made.kind })[0]?.id || 'new'; }   // 周邊、推角只有一間，放回原本那裡
      if (r.table) return fields(stage, { name, ...r, more: ownFields(kind(), target()?.fields) }, (rows) => { try { readRows(rows, name, r.from); } catch (e) { stage.fail(e); } });
      readRows(r.rows, name, r.from);
    };
    const files = stage.run(async () => { const [f] = await pick({ accept: '.json,.csv,.tsv,.txt,.md,.xml,.gz,application/json,text/*,application/xml,application/gzip' }); if (f) { await loadWorks().catch(() => {}); await readOne(f); } });
    /** 沒有眼睛就先說，不讓人白挑一輪。fresh＝重問一次：中途可能去設定換了 AI，寫給人看的「交給誰」一定要是現在這一個 */
    const seeing = async (fresh) => { if (fresh || sight?.can !== 'ready') sight = await eyes(); if (sight.can === 'ready') return true; if (v.alive) { v.redraw(); blind(); } return false; };
    const shots = stage.run(async () => { if (!(await seeing())) return; const fs = await pick({ multi: true }); if (fs.length) await readShots(fs); });
    const readShots = async (fs) => {
      if (other || !(await seeing(true))) return; const all = fs.slice(0, IMAGES), turn = { id: turns.length, pics: [], n: 0 }, bad = new Map(), seen = new Set(); let parts = []; if (fs.length > IMAGES) stage.toast('一次最多 ' + IMAGES + ' 張，先讀前 ' + IMAGES + ' 張。');
      for (const [i, f] of all.entries()) try { const got = await slices(f); parts.push(...got.map((data) => ({ i, data }))); turn.pics.push((await shrink(f, { side: 480, bytes: 80000 })).data); } catch (e) { bad.set(i, e.message); }
      if (!v.alive) return; if (!parts.length) return sorry(bad.values().next().value); parts = parts.slice(0, PARTS);
      if (!(await allow(stage, sight, turn.pics, parts.length)) || !v.alive) return;
      const back = mode, u = parts.length > all.length ? ' 段' : ' 張'; let off = false, n = 0, words = 0; stop = () => { off = true; };
      hush(); const step = () => { busy = { text: parts.length > 1 ? '讀第 ' + (n + 1) + u + '，共 ' + parts.length + u : '正在讀截圖', part: n / parts.length, stop: () => { off = true; stop = busy = null; mode = turns.length ? 'result' : 'start'; bar(); v.redraw(); } }; if (v.alive) { bar(); v.redraw(); } };
      turns.push(turn);
      for (const x of parts) {
        step(); try { const t = await look(x.data, sight); if (off || !v.alive) break; const r = t ? readText(t, { mode: 'ocr' }) : { items: [], loose: [] }; words += t.length; for (const i of r.items) seen.add(norm(i.title)); turn.n = seen.size; for (const l of r.loose) if (!loose.includes(l)) loose.push(l); join(cands, r.items.map((i) => tune(make(i))), have()); }
        catch (e) { if (off || !v.alive) break; if (e.code === 'BLIND') sight = { ...sight, can: 'blind' }; for (const y of e.stop ? parts.slice(n) : [x]) bad.set(y.i, e.message); if (e.stop) break; } n++;
      }
      if (!v.alive || off) { if (off && !turn.n) turns.splice(turns.indexOf(turn), 1); if (v.alive) { mode = turns.length ? 'result' : back; bar(); v.redraw(); } return; }
      stop = busy = null; if (!words && bad.size) { turns.splice(turns.indexOf(turn), 1); mode = turns.length ? 'result' : 'start'; bar(); v.redraw(); return sight.can === 'blind' ? blind() : sorry(bad.values().next().value); }
      turn.bad = bad.size; turn.none = !words; mode = 'result'; bar(); v.redraw();
    };
    const paste = () => { mode = 'start'; bar(); v.redraw.now(); v.el.querySelector('.rc-pad textarea')?.focus(); };
    /** 截圖讀不了：說原因，給另一條路 */
    const sorry = async (why) => { if (await stage.confirm({ title: '截圖沒有讀出來', text: why + '也可以在手機相簿裡長按截圖的字，複製後貼上。', ok: '改貼文字', cancel: '關閉' })) paste(); };
    /** 還沒接 AI，或現在的模型看不到圖 */
    const blind = () => { const l = stage.sheet({ title: '讀截圖', body: () => empty({ small: true, icon: 'image', title: sight.can === 'none' ? '還沒有接上 AI' : '現在的 AI 看不到圖', text: '接上看得懂圖的 AI 就能讀。也可以在相簿長按圖上的字，複製後貼上。', action: window.WOS?.go ? { label: '去設定', onclick: () => window.WOS.go('Settings.dc.html#ai') } : null }) }); l.foot(btn('改貼文字', () => { l.close(); paste(); })); };

    // ---------- 一部 ----------
    const set = (c, s) => { c.state = s; if (s) c.out = ''; bar(); v.redraw(); };
    const skip = (c) => { c.out = 'skip'; bar(); v.redraw(); stage.toast('略過' + c.title, { action: { label: '復原', run: () => { c.out = ''; settle(cands, have()); bar(); v.redraw(); } } }); };
    const edit = (c) => one(stage, c, { kind: kind(), have: have(), cands, set, skip, touch: () => { settle(cands, have()); bar(); v.redraw(); }, more: (ws) => { take(ws.map((w) => make(resolve(w.title, w.cat), { work: w, title: w.title, cat: w.cat }))); stage.toast('多了 ' + ws.length + ' ' + K().unit + '，狀態由你選'); } });
    const allTo = async () => {
      const left = shownList().filter((c) => !c.out && !c.state), on = left.length ? left : shownList().filter((c) => !c.out); if (!on.length) return;
      const s = await pickState(stage, { title: '全部設為', text: (left.length ? '還沒選狀態的 ' : '這 ') + on.length + ' ' + K().unit + '一起改。', kind: kind() }); if (!s) return; const was = on.map((c) => [c, c.state]); on.forEach((c) => { c.state = s; }); bar(); v.redraw(); undoStates(was, on.length + ' ' + K().unit + '設為' + say(s));
    };
    const byText = () => { const got = follow(shownList(), kind()); bar(); v.redraw(); undoStates(got.map((c) => [c, null]), '照原文設好 ' + got.length + ' ' + K().unit); };
    const undoStates = (was, msg) => stage.toast(msg, { action: { label: '復原', run: () => { was.forEach(([c, s]) => { c.state = s; }); bar(); v.redraw(); } } });
    const shownList = () => { const k = norm(q); return cands.filter((c) => (!k || norm(c.title).includes(k)) && (only === 'ask' ? !c.state : only === 'new' ? !c.work : true)); };

    // ---------- 加進坑單 ----------
    const add = async () => {
      let l = target(); if (!l) l = to === 'new' ? await den.putList({ ...made, title: made.title || kindOf(made.kind).name + '坑單' }) : await den.needMain(); to = l.id;
      const r = await commit(den, l.id, cands, l.kind); hush(); if (!v.alive) return; done = { ...r, list: l }; mode = 'done'; bar(); v.el.querySelector('.so-body').scrollTop = 0; v.redraw(); if (ai) { ai.close?.(); ai = null; }
    };
    const undo = stage.run(async () => { await done.undo(); done = null; mode = 'result'; for (const c of cands) if (c.mate && !c.mate.chosen) { c.mate = null; } settle(cands, have()); bar(); v.redraw(); stage.toast('已復原，坑單和原本一樣'); });
    const openIt = () => {
      const l = done.list, room = ['goods', 'oshi'].includes(l.kind) && l.kind, wait = done.added.some((i) => i.state === 'wait'), at = stage.views.findLast((x) => (room ? x.isRoom === room : x.isList === l.id) && x !== v);
      if (!at) return room ? go(stage, room) : go(stage, 'list', { id: l.id, state: wait ? 'wait' : '' }); for (const x of stage.views.slice(stage.views.indexOf(at) + 1, -1)) stage.pop(x); v.close(); at.show?.(wait ? 'wait' : '');
    };

    // ---------- AI ----------
    const words = () => turns.map((t) => t.text).filter(Boolean).join('\n');
    const again = () => { ai = askSheet(stage, words(), (its) => { const before = cands.length; take(its.map((i) => make(i, { mark: 'ai', from: i.from }))); const n = cands.length - before; stage.toast(n ? 'AI 多找到 ' + n + ' ' + K().unit + '，由你確認' : 'AI 沒有找到別的作品'); }); };

    // ---------- 畫 ----------
    const bubble = (t) => {
      if (t.pics) return h('div.rc-you.pics', { key: 't' + t.id }, h('div', t.pics.slice(0, 5).map((d) => h('img', { src: d, alt: '' })), t.pics.length > 5 ? h('i', '+' + (t.pics.length - 5)) : null), busy && !t.n && t === turns.at(-1) ? null : h('small', t.none ? '圖上沒有字' : t.bad ? t.bad + ' 張沒有讀出來' : '認出 ' + t.n + ' ' + K().unit));
      if (t.file) return h('div.rc-you.file', { key: 't' + t.id }, icon('file-text', 22), h('span', h('b', { 'data-no-hans': '' }, t.file), h('small', t.from + '・' + t.n + ' ' + K().unit)));
      const long = t.text.length > 220 || t.text.split('\n').length > 7, all = open.has('t' + t.id), cut = long && !all ? t.text.split('\n').slice(0, 6).join('\n').slice(0, 200) : t.text.slice(0, 6000), at = t.items.flatMap((i) => (i.at ? [[i.at, i], ...(i.also || []).map((a) => [a, i])] : [])).filter(([a]) => a[1] <= cut.length).sort((a, b) => a[0][0] - b[0][0]), out = []; let p = 0;
      for (const [[a, z], i] of at) { if (a < p) continue; out.push(cut.slice(p, a), h('u', { class: i.said?.off ? 'off' : '' }, cut.slice(a, z))); p = z; } out.push(cut.slice(p) + (cut.length < t.text.length ? '…' : ''));
      return h('div.rc-you', { key: 't' + t.id }, h('p', { 'data-no-hans': '' }, out), long ? h('button', { onclick: () => { all ? open.delete('t' + t.id) : open.add('t' + t.id); v.redraw(); } }, all ? '收起' : '看全部') : null, t.cut ? h('small', '文字太長，只讀了前 ' + MAX.toLocaleString() + ' 字') : null);
    };
    const speak = (main, sub) => h('div.rc-say', { key: 'say', role: 'status' }, mark(), h('div', h('p', main), sub ? h('small', sub) : null));
    const oneRow = (c) => {
      const s = c.state, bits = [c.mate?.chosen ? '併進' + (den.item(c.mate.id)?.title || '') : c.mark === 'ai' && !c.work ? 'AI 整理' : c.work || c.cat ? catName(c.cat) : c.maybe.length ? '' : '照你寫的', c.ver, c.score != null ? c.score / 10 + ' 分' : c.year || (c.work && !c.ver && c.cat === c.work.cat ? c.work.year : '')].filter(Boolean).join('・');
      const q1 = c.said?.text || (c.said?.state ? say(c.said.state, c) : c.from && c.from !== c.title ? c.from : '');
      return h('div.rc-row', { key: c.id, class: [c.out && 'out', s && 'set'] },
        h('button.go', { onclick: () => edit(c), 'aria-label': c.title + '，' + (s ? say(s, c) : c.out === 'had' ? '坑單裡已有' : '待確認') }, mini(c), h('span.x', h('b', { 'data-no-hans': '' }, c.title), bits || q1 ? h('small', bits ? h('span', bits) : null, q1 ? h('q', { 'data-no-hans': '' }, q1) : null) : null),
          c.out && c.out !== 'had' ? null : h('span.st', { class: s ? stateTone(s) : c.out ? 'had' : 'ask' }, s ? say(s, c) : c.out ? say(den.item(c.mate?.id)?.state || 'wait', c) : '待確認', c.out ? null : icon('chevron-down', 14))),
        c.out ? (c.out === 'had' ? null : iconBtn('undo', '加回' + c.title, () => { c.out = ''; settle(cands, have()); bar(); v.redraw(); })) : iconBtn('x', '略過' + c.title, () => skip(c)),
        !c.out && !c.work && c.maybe[0] ? h('button.may', { key: 'may', onclick: () => { become(c, c.maybe[0]); settle(cands, have()); bar(); v.redraw(); } }, h('span', '是', h('b', { 'data-no-hans': '' }, c.maybe[0].title), '嗎？'), h('i', '是')) : null);
    };
    const fold = (key, label, list) => (list.length ? h('section.rc-fold', { key }, h('button', { 'aria-expanded': String(open.has(key)), onclick: () => { open.has(key) ? open.delete(key) : open.add(key); v.redraw(); } }, h('span', label), h('i', String(list.length)), icon('chevron-down', 18)), open.has(key) ? list.slice(0, 300).map((x) => (typeof x === 'string' ? h('button.lost', { key: x, onclick: () => { loose.splice(loose.indexOf(x), 1); take([make(resolve(x))]); } }, h('span', { 'data-no-hans': '' }, x), icon('plus', 18)) : oneRow(x))) : null) : null);

    const start = () => [
      turns.length ? null : smart() ? speak('看過什麼，直接寫給我。', '寫成一句話或一行一部都可以。') : speak('有哪些' + K().one + '，寫給我。', '一行一' + K().unit + '。'),
      h('div.rc-pad', { key: 'pad' }, area({ rows: 6, value: draft, tall: 420, max: MAX, label: '作品', placeholder: smart() ? '我看過陽炎Project、MILGRAM，想看孤獨搖滾！' : '一行一' + K().unit, oninput: (t) => { const was = !!draft.trim(); draft = t; if (was !== !!t.trim()) bar(); } })),
      turns.length ? null : section('', { key: 'ways' }, rowsBox(row({ icon: 'image', title: '截圖', sub: sight?.can === 'none' ? '要先接上 AI' : sight?.can === 'blind' ? '現在的 AI 看不到圖' : '一次最多 ' + IMAGES + ' 張', onclick: shots }), row({ icon: 'file-text', title: '檔案', sub: 'CSV・JSON・MyAnimeList', onclick: files }), old.length ? row({ icon: 'package', title: '次元小窩的收藏', sub: '複製，不刪原本的', value: old.length + ' 件', onclick: () => import('./io.mjs').then((m) => m.bring(stage, old, v)) }) : null))
    ];
    const result = () => {
      const all = shownList(), on = all.filter((c) => !c.out), u = K().unit, n = cands.filter((c) => !c.out || c.out === 'had').length, hints = on.filter((c) => !c.state && hintOf(c, kind())).length, left = on.filter((c) => !c.state).length, text = words(), big = cands.length > 24, had = all.filter((c) => c.out === 'had');
      const got = cands.length - cands.filter((c) => c.out === 'skip').length;
      return [turns.map(bubble),
        speak(!cands.length ? '這段沒有認出作品。' : !live(cands).length && had.length ? '這 ' + had.length + ' ' + u + '坑單裡都有了。' : left ? '辨識到 ' + got + ' ' + u + K().one + '，請確認收藏狀態。' : live(cands).length ? '狀態都選好了，可以加入坑單。' : '辨識到 ' + got + ' ' + u + '，都先放在下面。', !cands.length ? '可以換個寫法，或點下面的字直接加入。' : ''),
        on.length && left ? h('div.rc-acts', { key: 'acts' }, hints ? h('button', { onclick: byText }, icon('text-quote', 17), '照原文套用 ' + hints) : null, left > 1 ? h('button', { onclick: allTo }, icon('list-checks', 17), '全部設為…') : null) : null,
        big ? finder({ value: q, placeholder: '在這 ' + cands.length + ' ' + u + '裡找', oninput: (x) => { q = x; shown = PAGE; v.redraw(); } }) : null,
        big ? h('div.rc-only', { key: 'only' }, chips([['', '全部'], ['ask', '待確認'], ['new', '對照表沒有']], only, (x) => { only = x; shown = PAGE; v.redraw(); }, { line: true, label: '只看' })) : null,
        on.length ? h('div.rc-list', { key: 'list' }, on.slice(0, shown).map(oneRow)) : big && (q || only) ? h('p.rc-none', { key: 'none' }, '沒有符合的' + K().one) : null,
        on.length > shown ? more(shown, () => { shown += PAGE * 2; v.redraw(); }) : null,
        fold('had', '坑單裡已有', had), fold('off', '寫著沒看過、不想看', all.filter((c) => c.out === 'off')), fold('skip', '略過', all.filter((c) => c.out === 'skip')), fold('lost', '沒認出的字', loose),
        text && smart() && !other ? section('', { key: 'ai', class: 'rc-ai' }, rowsBox(row({ icon: 'sparkles', title: '請 AI 再看一次', sub: '用你的 AI 額度', onclick: again }))) : null];
    };
    const ended = () => { const w = done.added.filter((i) => i.state === 'wait').length, u = kindOf(done.list.kind).unit, all = [...done.added, ...done.changed], n = done.added.length;
      return [speak(n ? '加好了，' + n + ' ' + u + '放進' + done.list.title + '。' : done.changed.length ? '更新了坑單裡的 ' + done.changed.length + ' ' + u + '。' : '這幾' + u + '坑單裡都有了。', w ? w + ' ' + u + '還沒選狀態，在坑單裡標成待確認。' : n && done.changed.length ? '另外更新了 ' + done.changed.length + ' ' + u + '。' : ''),
        all.length ? section('這次加入', { key: 'new', more: { label: '復原', onclick: undo } }, h('div.dn-items.rc-new', all.slice(0, shown).map((i) => itemRow(den.item(i.id) || i, done.list, { onclick: () => den.item(i.id) && go(stage, 'work', { id: i.id }) })))) : null, all.length > shown ? more(shown, () => { shown += PAGE * 2; v.redraw(); }) : null]; };
    v.draw(() => (busy ? [turns.map(bubble), h('div.rc-busy', { key: 'busy', role: 'status' }, mark(), h('p', busy.text), h('i', { style: { '--p': Math.round((busy.part || 0) * 100) + '%' } }))] : mode === 'start' ? start() : mode === 'done' ? ended() : result()));
    bar();

    (async () => {
      await den.ready().catch(() => {}); await loadWorks().catch(() => stage.toast('作品對照表沒有載到，先照你寫的整理。')); if (!v.alive) return;
      if (text.trim()) readWords(text); if (images?.length) await readShots(images); if (file) await readOne(file).catch((e) => stage.fail(e)); if (!v.alive) return; bar(); v.redraw();
      import('./io.mjs').then((m) => m.oldGoods()).then((x) => { old = x; if (v.alive && old.length) v.redraw(); }).catch(() => {});
      if (!sight) eyes().then((e) => { sight ||= e; if (v.alive && mode === 'start') v.redraw(); }).catch(() => {});
    })();
  });
}
const more = (key, run) => h('div.dn-more', { key: 'more' + key, ref: (el) => { const io = new IntersectionObserver((es) => { if (es.some((x) => x.isIntersecting)) { io.disconnect(); run(); } }, { rootMargin: '600px' }); requestAnimationFrame(() => io.observe(el)); } });

// ---------- 狀態 ----------
const pills = (kind, cat, on, tap) => { const K = kindOf(kind), ok = new Set(statesOf(kind).map(([s]) => s)); return h('div.dn-states.rc-states', { role: 'radiogroup', 'aria-label': '狀態', key: 'st' }, (K.only ? [K.only] : STATE_ROWS.map(([, s]) => s.filter((x) => ok.has(x)))).map((g, i) => h('div.g', { key: i }, g.map((s) => h('button', { key: s, role: 'radio', 'aria-checked': String(on === s), class: on === s && 'on', onclick: () => tap(s) }, stateName(s, { kind, cat })))))); };
async function pickState(stage, { title, text, kind }) { const l = stage.sheet({ title, body: () => [text && h('p.so-lead', text), pills(kind, '', null, (s) => l.close(s))] }); const r = await l.done; return typeof r === 'string' ? r : null; }

/** 一部的細節：狀態、名字、版本、同系列、併進已有的、略過 */
function one(stage, c, o) {
  const l = stage.sheet({ title: c.title, body: (l) => {
    l.title(c.title); const K = kindOf(o.kind), known = K.cats.length > 0, sib = known ? siblings(c).filter((w) => !o.cands.some((x) => !x.out && x.work === w)) : [], mate = c.mate && o.have.find((i) => i.id === c.mate.id), quote = c.said?.text || c.from;
    return h('div.rc-one', { key: 'one' },
      quote || c.said?.off ? h('p.said', { key: 'said' }, '你寫的是', h('q', { 'data-no-hans': '' }, quote || '沒看過')) : null,
      !c.work && c.maybe.length ? section('是不是這部', { key: 'may' }, rowsBox(c.maybe.map((w) => row({ key: w.id, lead: mini(w), title: w.title, sub: lineOf(w), chevron: false, onclick: () => { become(c, w); o.touch(); l.redraw(); } })))) : null,
      pills(o.kind, c.cat, c.state, (s) => { o.set(c, c.state === s ? null : s); l.redraw(); if (c.state) setTimeout(() => l.close(), 170); }),
      rowsBox(row({ title: '名稱', value: c.title, onclick: async () => { const t = await stage.ask({ title: '改名稱', value: c.title, max: 120, allowEmpty: false }); if (!t || t === c.title) return; rename(c, t); o.touch(); l.redraw(); } }),
        known ? row({ title: '版本', value: [catName(c.cat) || '未分類', c.ver].filter(Boolean).join('・'), onclick: () => version(stage, c, () => { o.touch(); l.redraw(); }) }) : null,
        sib.length ? row({ title: '同系列', value: sib.length + ' ' + K.unit, onclick: () => series(stage, c, sib, o) }) : null,
        o.have.length ? row({ title: '併進坑單裡的', value: mate ? mate.title : '不合併', onclick: () => merge(stage, c, o, () => l.redraw()) }) : null)); } });
  l.foot(c.out && c.out !== 'had' ? btn('加回來', () => { c.out = ''; o.touch(); l.close(); }) : c.out ? null : btn('略過這' + kindOf(o.kind).unit, () => { l.close(); o.skip(c); }));
  return l;
}
/** 版本：動畫、劇場版、漫畫、遊戲…，第幾季、哪一篇；同名或同系列的可以直接換過去 */
function version(stage, c, done) {
  const base = c.work, near = base ? [base, ...siblings(c)] : [], nm = find(c.title); for (const w of nm ? [nm.work, ...nm.many] : []) if (!near.includes(w)) near.push(w);
  const l = stage.sheet({ title: '版本', onClose: done, body: () => h('div.rc-one', { key: 'v' },
    h('div', { key: 'cat' }, chips(CATS.map((x) => [x[0], x[1]]), c.cat, (x) => { c.cat = x; if (c.mate && !c.mate.chosen) c.mate = null; l.redraw(); }, { label: '分類' })),
    field('第幾季或哪一篇', input({ value: c.ver, max: 40, placeholder: '第二季、最終章', oninput: (t) => { c.ver = t.trim(); } }), { key: 'ver' }),
    near.length > 1 ? section('換成這個系列的', { key: 'kin' }, rowsBox(near.slice(0, 30).map((w) => row({ key: w.id, lead: mini(w), title: w.title, sub: [lineOf(w), w.year || ''].filter(Boolean).join('・'), chevron: false, end: c.work === w ? icon('check', 'mark') : null, onclick: () => { become(c, w); l.redraw(); } })))) : null) });
  l.foot(btn('完成', () => l.close(), { kind: 'main' })); return l;
}
/** 同系列的一次挑好：放進候選，狀態還是一部一部由本人選 */
function series(stage, c, all, o) {
  const on = new Set(), had = (w) => o.have.some((i) => same({ title: w.title, cat: w.cat }, i)), free = all.filter((w) => !had(w)), u = kindOf(o.kind).unit;
  const l = stage.sheet({ title: '同系列', right: free.length > 1 ? textBtn('全選', () => { const full = on.size === free.length; on.clear(); if (!full) free.forEach((w) => on.add(w)); foot(); l.redraw(); }) : null, body: () => h('div.rc-pick', { key: 's' }, all.map((w) => h('button', { key: w.id, role: 'checkbox', disabled: had(w), 'aria-checked': String(on.has(w)), onclick: () => { on.has(w) ? on.delete(w) : on.add(w); foot(); l.redraw(); } }, h('span.so-check', icon('check')), mini(w), h('span.x', h('b', { 'data-no-hans': '' }, w.title), h('small', [lineOf(w), w.year || ''].filter(Boolean).join('・'))), had(w) ? h('em', '已有') : null))) });
  const foot = () => l.foot(btn(on.size ? '一起確認 ' + on.size + ' ' + u : '選幾' + u, () => { l.close(); o.more([...on]); }, { kind: 'main', disabled: !on.size })); foot(); return l;
}
/** 併進坑單裡已經有的：名字記成別名，狀態照剛選的改 */
function merge(stage, c, o, done) {
  let q = ''; const kinIds = new Set(siblings(c).map((w) => norm(w.title))), first = o.have.filter((i) => c.mate?.id === i.id || same(c, i) || kinIds.has(norm(i.title)));
  const l = stage.sheet({ title: '併進坑單裡的', focus: false, body: () => { const k = norm(q), hit = k ? o.have.filter((i) => norm(i.title).includes(k) || i.alt.some((a) => norm(a).includes(k))) : [...new Set([...first, ...o.have])];
    return [finder({ value: q, placeholder: '找坑單裡的' + kindOf(o.kind).one, oninput: (x) => { q = x; l.redraw(); } }), c.mate?.chosen ? rowsBox(row({ key: 'no', title: '不合併，另外加一筆', onclick: () => { c.mate = null; o.touch(); l.close(); done(); }, chevron: false })) : null,
      hit.length ? rowsBox(hit.slice(0, 40).map((i) => row({ key: i.id, lead: mini(i), title: i.title, sub: [lineOf(i), stateName(i.state, { kind: o.kind, cat: i.cat })].filter(Boolean).join('・'), chevron: false, end: c.mate?.id === i.id ? icon('check', 'mark') : null, onclick: () => { c.mate = { id: i.id, chosen: true }; c.out = ''; o.touch(); l.close(); done(); stage.toast('加入時會併進' + i.title); } }))) : h('p.rc-none', '沒有這個名字')]; } });
  return l;
}

/** 試算表：先對欄位。每一欄是什麼、前幾格長怎樣，都看得到 */
function fields(stage, t, done) {
  return stage.push((v) => {
    const got = columns(t.table, t.more), list = [...FIELDS.map((f) => t.more.find((m) => m[0] === f[0]) || f), ...t.more.filter((m) => !FIELDS.some((f) => f[0] === m[0]))]; let head = t.head || got.head; const kind = {}; for (const [k, i] of Object.entries(got.map)) kind[i] = k; const wide = Math.max(...t.table.slice(0, 200).map((r) => r.length)), body = () => t.table.slice(head ? 1 : 0), n = () => { const at = +Object.keys(kind).find((i) => kind[i] === 'title'); return Number.isNaN(at) ? 0 : body().filter((r) => r[at]).length; };
    v.title('對欄位', { sub: t.name });
    const foot = () => { const k = n(); v.foot(btn(k ? '下一步・' + k + ' 筆' : '先選哪一欄是名稱', () => { const map = {}; for (const [i, x] of Object.entries(kind)) if (x) map[x] = +i; v.close(); done(fromTable(t.table, map, head, t.more)); }, { kind: 'main', disabled: !k })); };
    const cell = (i) => body().map((r) => r[i]).filter(Boolean).slice(0, 3).join('、') || '空的';
    v.draw(() => [section('', { key: 'head' }, rowsBox(switchRow({ title: '第一列是欄名', on: head, onchange: (x) => { head = x; foot(); v.redraw(); } }))),
      h('div.rc-cols', { key: 'cols' }, Array.from({ length: Math.min(wide, 40) }, (_, i) => h('label', { key: i, class: kind[i] && 'on' }, h('span.x', h('b', { 'data-no-hans': '' }, (head && t.table[0][i]) || '第 ' + (i + 1) + ' 欄'), h('small', { 'data-no-hans': '' }, cell(i))), h('span.v', list.find((f) => f[0] === kind[i])?.[1] || '不帶入', icon('chevron-down', 14)),
        h('select', { 'aria-label': '這一欄是', value: kind[i] || '', onchange: (e) => { const x = e.currentTarget.value; for (const k in kind) if (x && kind[k] === x) delete kind[k]; if (x) kind[i] = x; else delete kind[i]; foot(); v.redraw(); } }, h('option', { value: '' }, '不帶入'), list.map((f) => h('option', { value: f[0] }, f[1]))))))]);
    foot();
  });
}

/** 截圖交給自己的 AI 抄字：先看清楚是哪幾張、交給誰、怎麼算，按了才送 */
function allow(stage, eye, pics, n) {
  const who = eye.info.official ? '餘溫官方 AI ' : ['「', h('b', { 'data-no-hans': '' }, eye.info.name || 'AI'), '」'], l = stage.sheet({ title: '請 AI 讀截圖', body: () => h('div.rc-send', { key: 's' }, h('div.pics', pics.map((d, i) => h('img', { key: i, src: d, alt: '第 ' + (i + 1) + ' 張' }))), h('p', { key: 'to' }, pics.length + ' 張截圖' + (n > pics.length ? '分成 ' + n + ' 段' : '') + '，會傳給', who, '讀字。餘溫不保存圖片。'), h('p', { key: 'cost' }, shotCost(eye, n))) });
  l.foot(btn('送出', () => l.close('ok'), { kind: 'main' })); return l.done.then((r) => r === 'ok');
}
/** 請自己的 AI 再看一次：先看清楚送出去的是哪一段、怎麼算，按了才送 */
function askSheet(stage, text, done) {
  let info = null, M = null, sent = aiText(text), err = '';
  const l = stage.sheet({ title: '請 AI 再看一次', body: () => {
    if (!info) return waiting('看看你的 AI…');
    if (!info.ready) return empty({ small: true, icon: 'sparkles', title: '還沒有接上 AI', text: '接上自己的 AI，這裡就能用。', action: window.WOS?.go ? { label: '去設定', onclick: () => window.WOS.go('Settings.dc.html#ai') } : null });
    return h('div.rc-send', { key: 's' }, h('h3', '會送出這段文字'), h('blockquote', { 'data-no-hans': '' }, sent), text.trim().length > AI_MAX ? h('p', '文字太長，只送前 ' + AI_MAX.toLocaleString() + ' 字。') : null, h('p', M.costText(Math.min(2000, 120 + sent.length), false, info)), err ? h('p.err', { role: 'alert' }, err) : null); } });
  const foot = () => l.foot(info?.ready ? btn('送出', stage.run(async () => { err = ''; try { const its = await askAI(text); if (!l.open) return; l.close(); done(its); } catch (e) { if (!l.open) return; err = e.message; l.redraw(); } }), { kind: 'main' }) : null);
  aiInfo().then((r) => { ({ M, info } = r); }, () => { info = { ready: false }; }).then(() => { if (l.open) { l.redraw(); foot(); } });
  return l;
}
