// 單字卡：一組一組的卡，正面、讀音、背面、例句；聽發音、間隔複習、看誰熟、貼上或 CSV 匯入匯出。複習的規則在 study-model.mjs。
//   deck  title · data { lang 發音的語言, rev 先看背面 }　　word  parent＝deck · title 正面 · body 背面 · data { read, eg } · 標記 know（自己的熟練度）
import { h, icon, btn, iconBtn, avatar, field, input, area, select, finder, segmented, toggle, empty } from '../social/kit.mjs';
import { pick as pickFile, readText, save as saveFile } from '../social/media.mjs';
import { locked, lockBar, oops } from './parts.mjs';
import { myMark } from './store.mjs';
import { GRADES, ask, bornToday, due, gapOf, level, parse, queue, review, spread, toCards, toCSV } from './study-model.mjs';
import { nameFor } from './study.mjs';

const LANGS = [['', '自動'], ['en-US', '英文'], ['ja-JP', '日文'], ['ko-KR', '韓文'], ['zh-TW', '中文'], ['zh-HK', '粵語'], ['fr-FR', '法文'], ['de-DE', '德文'], ['es-ES', '西班牙文'], ['it-IT', '義大利文']], LV = ['沒學過', '在學', '熟了', '記住了'], PAGE = 100, DAILY = 10;
const guessLang = (t) => (/[\u3040-\u30ff]/.test(t) ? 'ja-JP' : /[\uac00-\ud7af]/.test(t) ? 'ko-KR' : /[\u4e00-\u9fff]/.test(t) ? 'zh-TW' : 'en-US');
const canSpeak = 'speechSynthesis' in window;
/** 唸出來。日文有讀音就唸讀音，不會把漢字唸成中文 */
export function speak(deck, w) {
  if (!canSpeak) return; const lang = deck.data.lang || (/[\u3040-\u30ff]/.test(w.data.read || '') ? 'ja-JP' : guessLang(w.title)), u = new SpeechSynthesisUtterance(lang === 'ja-JP' && /^[\u3040-\u30ffー\s]+$/.test(w.data.read || '') ? w.data.read : w.title); u.lang = lang; u.rate = .9;
  const v = speechSynthesis.getVoices().filter((x) => x.lang.replace('_', '-').toLowerCase().startsWith(lang.slice(0, 2))); const best = v.find((x) => x.lang.replace('_', '-') === lang) || v[0]; if (best) u.voice = best; speechSynthesis.cancel(); speechSynthesis.speak(u);
}
const know = (w) => myMark(w, 'know'), knowBy = (p) => (w) => w.marks.find((m) => m.k === 'know' && m.p === p)?.v || null;
const words = (s, id) => s.list('word', { parent: id }), plan = (s, list) => queue(list, know, s.now(), Math.max(0, DAILY - bornToday(s.list('word'), know, s.now())));
const bar = (n) => { const all = n.reduce((a, b) => a + b, 0) || 1; return h('span.st-lv', { 'aria-hidden': 'true' }, [3, 2, 1].map((i) => h('i', { key: i, class: 'v' + i, style: { width: (n[i] / all) * 100 + '%' } }))); };

export function decks(app) {
  const s = app.store;
  app.page((v) => {
    v.title('單字卡'); const add = () => editDeck(app).then((id) => id && openDeck(app, id));
    v.draw(() => {
      const list = s.list('deck').sort((a, b) => b.made - a.made), lock = locked(app), all = s.list('word'), q = plan(s, all.filter((w) => s.get(w.parent))), n = q.due.length + q.fresh.length;
      v.foot(lock ? null : list.length ? [btn('新卡組', add, { icon: 'plus', key: 'a' }), n > 0 && btn('複習 ' + n + ' 張', () => study(app, null), { kind: 'main', key: 'r' })] : null);
      if (!list.length) return [lockBar(app), h('div.st-blank', { key: 'blank' }, h('div.cards', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), h('h2', '第一組要背什麼'), !lock && btn('新卡組', add, { kind: 'main', icon: 'plus' }))];
      return [lockBar(app), h('div.st-decks', { key: 'decks' }, list.map((x) => { const w = words(s, x.id), d = w.filter((y) => due(know(y), s.now())).length; return h('button', { key: x.id, onclick: () => openDeck(app, x.id) }, h('b.so-clip2', { 'data-no-hans': '' }, x.title), h('span.b', h('small', w.length + ' 張'), d > 0 && h('em', d + ' 張到期')), bar(spread(w, know))); }))];
    });
  });
}
async function editDeck(app, x) {
  let title = x?.title || '', lang = x?.data.lang || '', rev = !!x?.data.rev, err = ''; const s = app.store;
  const l = app.stage.sheet({ title: x ? '卡組設定' : '新卡組', focus: !x, body: () => [field('名字', input({ value: title, max: 60, placeholder: 'N3 動詞', oninput: (t) => { title = t; err = ''; } }), { key: 't', error: err }), field('發音', select(LANGS, lang, (k) => { lang = k; }, { label: '發音' }), { key: 'l' }), h('div.st-line', { key: 'r' }, h('span', '先看背面'), toggle(rev, (k) => { rev = k; }, '先看背面'))],
    foot: btn(x ? '儲存' : '建立', app.run(async () => { const t = title.trim(); if (!t) { err = '還沒取名字'; l.redraw(); return; } const p = { title: t, data: { lang: lang || null, rev: rev || null } }; if (x) { await s.save(x.id, p); l.close(x.id); } else { const a = s.add('deck', p); a.catch(oops(app)); l.close(a.id); } }), { kind: 'main', block: true }) });
  const r = await l.done; return typeof r === 'string' ? r : null;
}
export function openDeck(app, id) {
  const s = app.store, name = nameFor(app); let find = '', lv = 'all', shown = PAGE;
  app.page((v) => {
    const fail = oops(app, () => v.redraw()), X = () => s.get(id);
    v.right(app.more(() => { const x = X(), lock = locked(app); if (!x) return []; return [!lock && { icon: 'settings', label: '卡組設定', run: () => editDeck(app, x) }, !lock && { icon: 'file-up', label: '匯入', run: () => bring(app, id) }, words(s, id).length > 0 && { icon: 'download', label: '匯出 CSV', run: () => saveFile(toCSV(words(s, id).map((w) => ({ front: w.title, back: w.body, read: w.data.read, eg: w.data.eg }))), x.title.replace(/[\\/:*?"<>|]/g, ' ') + '.csv', 'text/csv') }, !lock && words(s, id).length > 3 && { icon: 'list-checks', label: '出成題目', run: () => toQuiz(app, x) }, !lock && (app.lead || x.author === app.me) && { icon: 'trash', label: '刪除', bad: true, run: async () => { if (!await app.stage.confirm({ title: '刪除「' + x.title + '」？', text: '裡面 ' + words(s, id).length + ' 張卡和大家的熟練度會一起刪除。', ok: '刪除', danger: true })) return; v.close(); s.drop(id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(id).catch(fail) } }), fail); } }]; }, { share: X }));
    v.draw(() => {
      const x = X(); if (!x) { v.foot(null); return empty({ icon: 'layers', title: '這組卡已經刪除了' }); }
      const all = words(s, id), lock = locked(app), q = plan(s, all), n = q.due.length + q.fresh.length, key = find.trim().toLowerCase(), hit = all.filter((w) => (lv === 'all' || level(know(w)) === +lv) && (!key || (w.title + ' ' + w.body + ' ' + (w.data.read || '')).toLowerCase().includes(key))); v.title(x.title);
      v.foot(lock ? null : all.length ? [btn('加單字', () => word(), { icon: 'plus', key: 'a' }), btn(n ? '背 ' + n + ' 張' : '再背一遍', () => study(app, id, !n), { kind: 'main', key: 'r' })] : null);
      if (!all.length) return [lockBar(app), h('div.st-blank', { key: 'blank' }, h('div.cards', { 'aria-hidden': 'true' }, h('i'), h('i'), h('i')), h('h2', '這組還是空的'), !lock && h('div.two', btn('匯入', () => bring(app, id), { icon: 'file-up' }), btn('加單字', () => word(), { kind: 'main', icon: 'plus' })))];
      const who = app.room.people.filter((p) => p.me || app.room.direct || all.some((w) => knowBy(p.id)(w))).sort((a, b) => !!b.me - !!a.me).slice(0, 8);
      return [lockBar(app), h('section.st-know', { key: 'know' }, who.map((p) => { const n = spread(all, knowBy(p.id)); return h('div', { key: p.id }, avatar(p, 28), h('b.so-clip', { 'data-no-hans': '' }, name(p.id)), bar(n), h('em', Math.round(((n[2] + n[3]) / all.length) * 100) + '%')); }), h('footer', { 'aria-hidden': 'true' }, [1, 2, 3].map((i) => h('span', { key: i }, h('i', { class: 'v' + i }), LV[i])))),
        all.length > 8 && h('div.st-find', { key: 'find' }, finder({ value: find, placeholder: '找單字', oninput: (t) => { find = t; shown = PAGE; v.redraw(); } }), select([['all', '全部'], ...LV.map((t, i) => [String(i), t])], lv, (k) => { lv = k; v.redraw(); }, { label: '熟練度' })),
        hit.length ? h('div.st-words', { key: 'words' }, hit.slice(0, shown).map((w) => h('div', { key: w.id }, h('button.m', { onclick: () => (lock ? null : word(w)) }, h('b', { 'data-no-hans': '' }, w.title, w.data.read && h('small', w.data.read)), h('span', { 'data-no-hans': '' }, w.body)), h('i', { class: 'v' + level(know(w)), title: LV[level(know(w))] }), canSpeak && iconBtn('volume', '唸 ' + w.title, () => speak(x, w))))) : h('p.st-none', { key: 'none' }, '找不到'),
        hit.length > shown && h('div.st-next', { key: 'next' }, btn('看更多', () => { shown += PAGE; v.redraw(); }))];
    });
    function word(w) {
      const f = { t: w?.title || '', r: w?.data.read || '', b: w?.body || '', e: w?.data.eg || '' }; let err = '';
      const l = app.stage.sheet({ title: w ? '改單字' : '加單字', focus: true, body: () => [field('正面', input({ value: f.t, max: 120, placeholder: '要背的字', oninput: (t) => { f.t = t; err = ''; } }), { key: 't', error: err }), field('讀音', input({ value: f.r, max: 120, placeholder: '選填', oninput: (t) => { f.r = t; } }), { key: 'r' }), field('背面', area({ value: f.b, max: 900, rows: 2, placeholder: '意思', oninput: (t) => { f.b = t; err = ''; } }), { key: 'b' }), field('例句', input({ value: f.e, max: 300, placeholder: '選填', oninput: (t) => { f.e = t; } }), { key: 'e' })],
        foot: w ? [btn(null, () => { l.close(); s.drop(w.id).then(() => app.toast('刪掉了', { action: { label: '復原', run: () => s.restore(w.id).catch(fail) } }), fail); }, { icon: 'trash', kind: 'bad', label: '刪除', class: 'fit' }), btn('儲存', app.run(() => put(false)), { kind: 'main' })] : [btn('好了', () => put(false)), btn('下一個', () => put(true), { kind: 'main' })] });
      async function put(again) {
        const t = f.t.trim(), b = f.b.trim(); if (!w && !again && !t && !b) { l.close(); return; } if (!t || !b) { err = '正面和背面都要寫'; l.redraw(); return; } if (!w && words(s, id).some((q) => q.title === t)) { err = '這組已經有了'; l.redraw(); return; }
        const p = { title: t, body: b, data: { read: f.r.trim() || null, eg: f.e.trim() || null } }; if (w) await s.save(w.id, p); else s.add('word', { ...p, parent: id, pos: s.after(words(s, id)) }).catch(fail); if (!again) { l.close(); return; } f.t = f.r = f.b = f.e = ''; l.redraw.now(); l.body.querySelector('input')?.focus();
      }
    }
  });
}
/** 貼上或 CSV 匯入：先看切得對不對，再放進來 */
function bring(app, id) {
  const s = app.store; let text = '', got = null, part = null; const COLS = [['', '不用'], ['front', '正面'], ['read', '讀音'], ['back', '背面'], ['eg', '例句']], have = new Set(words(s, id).map((w) => w.title)), look = () => { got = text.trim() ? parse(text) : null; };
  const l = app.stage.sheet({ title: '匯入單字', body: () => { const out = got && toCards(got, have); return [field(null, area({ value: text, max: 400000, rows: 5, label: '單字', placeholder: '一行一個：\napple, 蘋果\n食べる, たべる, 吃', oninput: (t) => { text = t; look(); l.redraw(); foot(); } }), { key: 't', hint: '用逗號、Tab 或冒號分開' }), h('button.st-file', { key: 'f', onclick: app.run(async () => { const [f] = await pickFile({ accept: '.csv,.tsv,.txt,text/csv,text/plain' }); if (!f) return; if (f.size > 2e6) { app.toast('檔案太大了，分成幾份'); return; } text = await readText(f); look(); l.redraw(); foot(); }) }, icon('file-up', 18), '選 CSV 檔'),
    got && got.cols.length > 1 && h('div.st-map', { key: 'map', class: 'c' + Math.min(4, got.cols.length) }, got.cols.map((c, i) => h('div', { key: i }, select(COLS, c, (k) => { got.cols = got.cols.map((q, j) => (j === i ? k : k && q === k ? '' : q)); l.redraw(); foot(); }, { label: '第 ' + (i + 1) + ' 欄' }), got.rows.slice(0, 4).map((r, j) => h('span.so-clip', { key: j, 'data-no-hans': '' }, r[i] || '　'))))),
    out && h('p.so-note', { key: 'n' }, [out.skipped && '缺正面或背面 ' + out.skipped + ' 行', out.twice && '重複 ' + out.twice + ' 個'].filter(Boolean).join('・') || '　')]; } });
  const foot = () => { const n = got ? toCards(got, have).cards.length : 0, over = words(s, id).length + n > 2000; l.foot(btn(part != null ? '放進來 ' + Math.round(part * 100) + '%' : over ? '一組最多 2000 張' : n ? '放進 ' + n + ' 張' : '放進來', app.run(async () => { const { cards } = toCards(got, have), base = s.after(words(s, id)); part = 0; foot(); try { await s.many(cards.map((c, i) => ({ kind: 'word', patch: { parent: id, title: c.front, body: c.back, pos: base + i * 1024, data: { ...(c.read && { read: c.read }), ...(c.eg && { eg: c.eg }) } } })), (p) => { part = p; if (l.open !== false) foot(); }); l.close(); app.toast('放進 ' + cards.length + ' 張'); } catch (e) { part = null; foot(); app.stage.fail(e); } }), { kind: 'main', block: true, disabled: !n || over || part != null })); }; foot();
}
async function toQuiz(app, x) {
  const list = words(app.store, x.id).map((w) => ({ front: w.title, back: w.body, read: w.data.read || '' })); let mode = 'back', n = Math.min(10, list.length);
  const l = app.stage.sheet({ title: '出成題目', body: () => [segmented([['back', '選意思'], ['front', '選單字'], ['fill', '寫單字']], mode, (k) => { mode = k; l.redraw(); }, { name: 'st-mode', label: '題型' }), field('幾題', select([5, 10, 20, 30, 50].filter((k) => k <= list.length || k === 5).map((k) => [k, k + ' 題']), n, (k) => { n = +k; }, { label: '幾題' }), { key: 'n' })], foot: btn('出題', app.run(async () => { const q = ask(list, n, mode); if (!q.length) { app.toast('卡片太少，至少要兩張不一樣的'); return; } const y = await app.store.add('quiz', { title: x.title, data: { q } }); l.close(); (await import('./study-quiz.mjs')).openQuiz(app, y.id); }), { kind: 'main', block: true }) });
}

/** 複習。id＝哪一組（null＝全部），extra＝今天的背完了還要再背一遍（不改排程） */
export function study(app, id, extra = false) {
  const s = app.store, src = () => (id ? words(s, id) : s.list('word').filter((w) => s.get(w.parent))), first = src(), q = plan(s, first), line = (extra ? [...first].sort(() => Math.random() - .5).slice(0, 30) : [...q.due, ...q.fresh]).map((w) => w.id), total = line.length; let open = false, right = 0, shots = 0, last = null, ended = false;
  app.push((v) => {
    const fail = oops(app); v.el.classList.add('st-play'); v.title(''); const cur = () => { while (line.length && !s.get(line[0])) line.shift(); return s.get(line[0]); };
    const grade = (g) => { const w = cur(); if (!w) return; const k = know(w); last = { id: w.id, k, line: [...line], shots, right }; shots++; if (g > 0) right++; line.shift(); if (g === 0) line.splice(Math.min(line.length, 4), 0, w.id); if (!extra) s.mark(w.id, 'know', review(k, g, s.now())).catch(fail); open = false; v.redraw(); };
    v.right(iconBtn('undo', '上一張', () => { if (!last) return; line.splice(0, line.length, ...last.line); shots = last.shots; right = last.right; if (!extra) s.mark(last.id, 'know', last.k).catch(fail); last = null; open = false; ended = false; v.redraw(); }));
    v.draw(() => {
      const w = cur(); if (!w) { ended = true; v.foot(btn('好了', () => v.close(), { kind: 'main', block: true })); return h('div.st-end', { key: 'end' }, h('b', String(total)), h('small', '張背完了'), shots > 0 && h('p', '一次就記得 ' + Math.round((right / shots) * 100) + '%')); }
      const deck = s.get(w.parent), rev = !!deck?.data.rev, k = know(w), done = total - new Set(line).size; const A = h('div.f', { key: 'a' }, h('b', { 'data-no-hans': '', class: [...w.title].length > 12 && 'sm' }, w.title), (open || !rev) && w.data.read && (open || rev) && h('small', { 'data-no-hans': '' }, w.data.read)), B = h('div.bk', { key: 'b' }, h('p', { 'data-no-hans': '' }, w.body), open && w.data.eg && h('small', { 'data-no-hans': '' }, w.data.eg));
      v.foot(open ? h('div.st-grade', GRADES.map(([t, c], i) => h('button', { key: i, class: c, onclick: () => grade(i) }, h('b', t), !extra && h('small', gapOf(k, i, s.now()))))) : btn('翻面', () => { open = true; v.redraw(); }, { kind: 'main', block: true, key: 'flip' }));
      return [h('div.st-bar', { key: 'bar' }, h('span', h('i', { style: { width: (done / total) * 100 + '%' } })), h('small', done + 1 + '/' + total)), h('div.st-card', { key: w.id + shots, class: open && 'open', onclick: () => { if (!open) { open = true; v.redraw(); } } }, rev ? [B, open && A] : [A, open && B], canSpeak && (open || !rev) && iconBtn('volume', '唸出來', (e) => { e.stopPropagation(); speak(deck, w); }))];
    });
    const keys = (e) => { if (e.target.closest?.('input,textarea') || ended) return; if (!open && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); open = true; v.redraw(); } else if (open && /^[1-4]$/.test(e.key)) grade(+e.key - 1); }; document.addEventListener('keydown', keys); v.on(() => { document.removeEventListener('keydown', keys); if (canSpeak) speechSynthesis.cancel(); });
  });
}
