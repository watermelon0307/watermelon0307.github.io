// 卡帶架：上面是這個聊天室做好的，下面是現成的。做一個、改、舊版本、停用、放到別的聊天，都從這裡走。
// 還沒放上架的程式碼不會存到伺服器；寫到一半的話和程式碼留在這台裝置（草稿）。
import { h, icon, btn, iconBtn, input, area, field, list, row, section, waiting, broken, time } from '../../social/kit.mjs';
import { rpc, uuid, prefs } from '../../social/net.mjs';
import { runAction } from '../../social/actions.mjs';
import { pickRooms } from '../../social/share.mjs';
import { cart, label, PATTERNS } from './art.mjs';
import { TPL, load } from './tpl.mjs';
import { MAX_CODE, review } from './box.mjs';
import { launch, bench, mine } from './run.mjs';

const TONES = ['t0', 't6', 't2', 't1', 't5', 't3', 't4', 't7'], ASK = 600, MOST = 40;
const IDEAS = ['輪流選晚餐，選過的先跳過，看得到上次是誰選的', '記誰欠誰一頓飯，還了就劃掉', '每天各給今天打一個分數，排成一個月', '兩個人的願望清單，做到的蓋章'];
const kb = (code) => Math.max(1, Math.round(new Blob([code]).size / 1000)) + ' KB', still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
const face = (x) => ({ tone: x.data.tone, art: x.data.art, title: x.title, off: x.state === 'off' });
/** 按下去先看到卡帶往下插，再開 */
const press = (e, go) => { const c = e.currentTarget.querySelector('.forge-cart'); if (!c || still()) return go(); c.classList.add('in'); setTimeout(() => { go(); setTimeout(() => c.classList.remove('in'), 320); }, 150); };

export function shelf(app) {
  app.page((v) => {
    v.el.classList.add('forge-home'); v.title('自訂小程式', { sub: app.room.title }); v.right(app.more());
    v.draw(() => {
      const all = app.store.list('app', { sort: (a, b) => (a.state === 'off') - (b.state === 'off') || b.changed - a.changed }), from = new Set(all.map((x) => x.data.from));
      return [
        h('div.forge-shelf', { key: 'mine' },
          h('button.forge-cell', { key: 'new', 'aria-label': '做一個，空白的一張', onclick: (e) => press(e, () => make(app)) }, cart({ blank: true, title: '做一個' }), h('small', '空白的一張')),
          !all.length && h('div.forge-first', { key: 'say' }, h('h2', '缺什麼，自己做'), h('p', '說出想要的，就做成一張卡帶。也可以拿現成的去改。')),
          all.map((x) => h('button.forge-cell', { key: x.id, onclick: (e) => press(e, () => launch(app, x.id)), 'aria-label': x.title + (x.state === 'off' ? '，停用中' : '') }, cart(face(x)), h('small.so-clip', { 'data-no-hans': '' }, (x.author === app.me ? '我' : app.room.nameOf(x.author)) + '放的')))),
        section('現成的', { key: 'tpl', note: '拿一個就能用，拿了之後可以改。' }, h('div.forge-shelf', TPL.map((t) => h('button.forge-cell', { key: t.key, onclick: (e) => press(e, () => take(app, t)), 'aria-label': t.name + '，' + t.about + (from.has('tpl:' + t.key) ? '，架上已經有了' : '') }, cart({ ...t, title: t.name }), h('small', from.has('tpl:' + t.key) ? '架上有了' : t.about)))))
      ];
    });
  });
}
const full = (app) => { if (app.store.list('app').length < MOST) return false; app.toast('架上最多放 ' + MOST + ' 張，先收掉用不到的'); return true; };

/** 拿現成的：先試玩，喜歡就放上架 */
const take = async (app, t) => {
  try { const x = await load(t.key); bench(app, { title: t.name, tone: t.tone, code: x.code, seed: x.seed, from: 'tpl:' + t.key }, (v) => [btn('放上架', app.run(async () => { if (full(app)) return; await put(app, { title: t.name, about: t.about, tone: t.tone, art: t.art, from: 'tpl:' + t.key, code: x.code }, v); }), { kind: 'main' })]); } catch (e) { app.stage.fail(e); }
};
/** 真的放上架，然後打開 */
async function put(app, o, ...views) {
  const p = app.store.add('app', { title: o.title, body: o.code, data: { about: o.about || '', tone: o.tone, art: o.art, from: o.from, n: 1 } }); await p;
  views.forEach((v) => v.alive && v.close()); launch(app, p.id); app.toast('放上架了，大家都能用');
}

/** 做一個：說給 AI 聽，或自己貼程式碼。old＝要改的那一張 */
export function make(app, old) {
  const key = 'draft:forge:' + app.room.id + (old ? ':' + old.id : ''); let ask = prefs.peek(key) || '';
  app.push((v) => {
    v.el.classList.add('forge-make'); v.title(old ? '再改一次' : '做一個小工具', { sub: app.room.title });
    const keep = () => prefs.set(key, ask.trim() ? ask.slice(0, ASK) : null); v.on(keep);
    const go = app.run(async () => {
      if (ask.trim().length < 4) return app.toast(old ? '說一下要改什麼' : '多說一點，想要它做什麼');
      if (!old && full(app)) return; keep();
      const r = await runAction(app.stage, 'forge', { scope: app.room.id, title: old ? '改「' + old.title + '」' : '做一個小工具', about: ask.trim().slice(0, 60), payload: { room: app.room.id, ask: ask.trim().slice(0, ASK), item: old?.id || null } });
      if (!r || !v.alive) return; const d = r.data; if (!d?.code) return app.toast('這次沒有做成，換個說法再試一次');
      trial(app, { title: String(d.title || old?.title || '小工具').slice(0, 30), about: String(d.about || '').slice(0, 120), code: String(d.code), from: old ? old.data.from : 'ask', tone: old?.data.tone || TONES[app.store.list('app').length % 8], art: old?.data.art || PATTERNS[Math.random() * 8 | 0] }, old, v, () => prefs.set(key, null));
    });
    v.draw(() => [
      h('div.forge-top', { key: 'top' }, old ? cart(face(old)) : cart({ blank: true, title: '還是空的' }), h('p', old ? '說要改哪裡，其他的會照舊。改好先試玩，喜歡再換上去；舊的隨時可以換回來。' : '說你們想要什麼樣的小工具：要記什麼、按了會怎樣、誰看得到什麼。它會自己存東西，兩邊同時看到。')),
      h('div.forge-ask', { key: 'ask' }, field(null, area({ id: 'forge-ask', value: ask, rows: 5, tall: 340, max: ASK, label: old ? '要改什麼' : '想要什麼樣的小工具', placeholder: old ? '例如：把字放大，加一個可以排順序的按鈕' : '例如：每天輪流選晚餐的人，選過的要記下來', oninput: (t) => { ask = t; v.redraw(); } }), { count: ask.length > ASK - 200 ? ask.length + '/' + ASK : null }),
        !old && !ask && h('div.forge-ideas', h('p', '還沒想好的話，從一個例子改'), IDEAS.map((t) => h('button', { key: t, onclick: () => { ask = t; v.redraw(); v.el.querySelector('textarea').value = t; } }, h('span', t), icon('plus'))))),
      h('div.forge-alt', { key: 'alt' }, btn(old ? '自己改程式碼' : '自己貼程式碼', () => write(app, old), { kind: 'text', icon: 'code' }))
    ]);
    v.foot(btn(old ? '改改看' : '幫我做', go, { kind: 'main' }));
  });
}

/** 新的程式碼先試玩：換上去或放上架。src 是叫它來的那一頁，成功之後一起收掉 */
function trial(app, o, old, src, done) {
  bench(app, { title: o.title, tone: o.tone, code: o.code, from: o.from, like: old?.id, fix: (bad, v) => write(app, old, o, v) }, (v) => [
    btn('看程式碼', () => write(app, old, o, v), { class: 'fit' }),
    btn(old ? '換上去' : '放上架', old ? app.run(async () => { await app.store.save(old.id, { body: o.code, data: { n: (app.store.get(old.id)?.data.n || 1) + 1 } }, { force: true }); done?.(); [v, src].forEach((x) => x?.alive && x.close()); app.toast('換上去了，舊的留在版本紀錄'); }) : () => dress(app, o, (x) => { done?.(); return put(app, x, v, ...(src ? [src] : [])); }), { kind: 'main' })
  ]);
}

/** 名字、說明、卡帶的顏色和標籤 */
function dress(app, o, save) {
  const x = { ...o }, own = PATTERNS.includes(x.art) ? PATTERNS : [x.art, ...PATTERNS].slice(0, 8);
  const l = app.stage.sheet({ title: '貼上標籤', body: () => [
    h('div.forge-dress', cart(x), h('div.forge-dyes', { role: 'radiogroup', 'aria-label': '卡帶的顏色' }, TONES.map((t, i) => h('button', { key: t, class: t, role: 'radio', 'aria-checked': x.tone === t, 'aria-label': '第 ' + (i + 1) + ' 種顏色', onclick: () => { x.tone = t; l.redraw(); } })))),
    h('div.forge-arts', { role: 'radiogroup', 'aria-label': '標籤的圖', class: x.tone }, own.map((a, i) => h('button', { key: a, role: 'radio', 'aria-checked': x.art === a, 'aria-label': '第 ' + (i + 1) + ' 種圖', onclick: () => { x.art = a; l.redraw(); } }, label(a)))),
    field('名字', input({ value: x.title, max: 30, label: '名字', placeholder: '例如：誰選晚餐', oninput: (t) => { x.title = t; l.redraw(); } })),
    field('一句說明', input({ value: x.about, max: 60, label: '一句說明', placeholder: '選填', oninput: (t) => { x.about = t; } }))
  ], foot: () => btn('好了', app.run(async () => { const t = x.title.trim(); if (!t) return app.toast('幫它取個名字'); await save({ ...x, title: t }); l.close(); }), { kind: 'main' }) });
}

/** 自己寫或改程式碼。from＝試玩那一頁給的版本；back＝從試玩來的，改完回去換掉它 */
function write(app, old, from, trying) {
  const key = 'draft:code:' + app.room.id + (old ? ':' + old.id : ''), first = from?.code ?? old?.body ?? ''; let code = from ? first : prefs.peek(key) || first;
  app.push((v) => {
    let bad = []; v.el.classList.add('forge-write'); v.title(old ? old.title : '自己貼程式碼', { sub: '一份 HTML，最多 ' + MAX_CODE / 1000 + ' KB' });
    const box = () => v.el.querySelector('textarea'), grab = () => { code = box()?.value ?? code; };
    // 草稿一個最多 32 KB：太長的就不留，離開前問一下
    v.guard(async () => { grab(); if (code === first || !code.trim()) { prefs.set(key, null); return true; } if (code.length < 24000) { prefs.set(key, code); return true; } return app.stage.confirm({ title: '不試就離開？', text: '這份太長了，草稿留不住。', ok: '離開', cancel: '繼續寫', danger: true }); });
    const test = () => { grab(); bad = review(code); v.redraw(); if (bad.some((x) => x.bad)) return; const t = /<title>([^<]{1,30})/i.exec(code)?.[1]?.trim(); trying?.alive && trying.close(); v.ask = null; prefs.set(key, code.length < 24000 ? code : null); trial(app, { title: from?.title || old?.title || t || '小工具', about: from?.about || '', from: old?.data.from || from?.from || 'hand', tone: from?.tone || old?.data.tone || 't7', art: from?.art || old?.data.art || PATTERNS[Math.random() * 8 | 0], code }, old, v, () => prefs.set(key, null)); };
    v.right(iconBtn('clipboard', '貼上', app.run(async () => { let t = ''; try { t = await navigator.clipboard.readText(); } catch { return app.toast('這裡不能直接貼，長按輸入框再選貼上'); } if (t) { box().value = code = t; bad = review(code); v.redraw(); } })));
    v.draw(() => [
      h('textarea.forge-code', { key: 'code', value: code, spellcheck: 'false', autocapitalize: 'off', autocorrect: 'off', wrap: 'off', 'aria-label': '程式碼', 'data-no-hans': '', placeholder: '<!doctype html>\n<style>…</style>\n<button id="go">按</button>\n<script>\n  mini.on(items => { … })\n</script>', oninput: (e) => { code = e.currentTarget.value; if (bad.length) { bad = []; v.redraw(); } } }),
      bad.length > 0 && h('ul.forge-notes', { key: 'bad', role: 'status' }, bad.map((x) => h('li', { key: x.text, class: x.bad && 'bad' }, x.text))),
      section('可以用的', { key: 'help' }, h('dl.forge-help', [['mini.me', '現在用的人：id 和 name'], ['mini.people', '這個聊天室的人，含自己'], ['mini.on(fn)', '內容變了就叫 fn(items)，別人改的也會'], ['mini.save(data, id)', '存一筆；有 id 就是改那一筆'], ['mini.drop(id)', '刪掉一筆'], ['mini.toast(字)', '在下面說一句話'], ['mini.theme', '顏色，也是 CSS 變數 --ink、--accent …']].map(([k, t]) => [h('dt', { key: k, 'data-no-hans': '' }, k), h('dd', { key: k + 't' }, t)])), h('p.so-note', '沒有網路、localStorage、跳出來的視窗。要存東西用 mini.save，每筆最多 6000 字。'))
    ]);
    v.foot(btn('試試看', test, { kind: 'main' }));
  });
}

/** 卡帶背面：誰做的、第幾版，以及所有能對它做的事 */
export function back(app, id) {
  app.page((v) => {
    v.el.classList.add('forge-back'); v.title('這張卡帶', { sub: app.room.title });
    v.draw(() => {
      const x = app.store.get(id); if (!x) return h('div.so-empty', h('h2', '這張卡帶被收掉了')); const may = mine(app, x), n = app.store.list('store', { parent: id }).length, off = x.state === 'off', by = (p) => (p === app.me ? '我' : app.room.nameOf(p));
      return [
        h('div.forge-top', { key: 'top' }, cart(face(x)), h('div', h('h2', { 'data-no-hans': '' }, x.title), x.data.about && h('p', { 'data-no-hans': '' }, x.data.about), h('dl', [['放上來的', by(x.author)], ['現在是', '第 ' + (x.data.n || 1) + ' 版，' + time.ago(x.changed)], ['存了', n + ' 筆']].map(([a, b]) => [h('dt', { key: a }, a), h('dd', { key: a + 'd', 'data-no-hans': '' }, b)])))),
        h('div.forge-acts', { key: 'acts' }, list(
          row({ key: 'send', icon: 'send', title: '發到聊天', sub: '大家點了就打開', chevron: false, onclick: app.run(() => app.share(x)) }),
          may && row({ key: 'edit', icon: 'wand', title: '再改一次', sub: '說要改哪裡，或自己改程式碼', onclick: () => make(app, x) }),
          may && row({ key: 'dress', icon: 'tag', title: '換名字和標籤', onclick: () => dress(app, { title: x.title, about: x.data.about || '', tone: x.data.tone, art: x.data.art }, (o) => app.store.save(id, { title: o.title, data: { about: o.about, tone: o.tone, art: o.art } })) }),
          row({ key: 'code', icon: 'code', title: '看程式碼', sub: kb(x.body), onclick: () => read(app, x) }),
          (x.data.n || 1) > 1 && row({ key: 'past', icon: 'history', title: '舊的版本', onclick: () => past(app, id) }),
          row({ key: 'copy', icon: 'copy', title: '放到別的聊天', sub: '只帶程式，不帶存的東西', onclick: app.run(() => lend(app, x)) }))),
        may && h('div.forge-acts', { key: 'more' }, list(
          row({ key: 'off', icon: off ? 'play' : 'pause', title: off ? '重新啟用' : '先停用', sub: off ? '' : '誰都打不開，內容會留著', chevron: false, onclick: app.run(async () => { await app.store.save(id, { state: off ? '' : 'off' }); app.toast(off ? '可以用了' : '停用了'); }) }),
          n > 0 && row({ key: 'wipe', icon: 'eraser', title: '清空存的東西', chevron: false, onclick: app.run(async () => { if (!await app.stage.confirm({ title: '清空「' + x.title + '」存的 ' + n + ' 筆？', text: '大家存的都會不見，程式還在。', ok: '清空', danger: true })) return; const all = app.store.list('store', { parent: id }); for (let i = 0; i < all.length; i += 6) await Promise.all(all.slice(i, i + 6).map((y) => app.store.drop(y.id))); app.toast('清空了'); }) }),
          row({ key: 'drop', icon: 'trash', title: '從架上收掉', bad: true, onclick: app.run(async () => { await app.store.drop(id); v.close(); app.toast('收掉了', { action: { label: '復原', run: () => app.store.restore(id).catch((e) => app.stage.fail(e)) } }); }) })))
      ];
    });
  });
}
function read(app, x) { app.push((v) => { v.el.classList.add('forge-write'); v.title('程式碼', { sub: x.title }); v.right(iconBtn('copy', '複製', app.run(async () => { try { await navigator.clipboard.writeText(x.body); app.toast('複製好了'); } catch { app.toast('這裡不能複製，長按選取再複製'); } }))); v.draw(() => h('pre.forge-code.see', { tabindex: '0', 'data-no-hans': '', 'aria-label': '程式碼' }, x.body)); }); }

function past(app, id) {
  let old = null, bad = null;
  app.page((v) => {
    v.title('舊的版本', { sub: app.store.get(id)?.title }); const load = async () => { try { old = await app.store.past(id); bad = null; } catch (e) { bad = e; } if (v.alive) v.redraw(); };
    v.draw(() => {
      const x = app.store.get(id); if (!x || (!old && !bad)) return waiting(); if (bad) return broken(bad, load);
      // 換名字、換標籤也會留一版：只列程式碼不一樣的
      const seen = new Set([x.body]), list_ = old.filter((p) => { if (!p.body || seen.has(p.body)) return false; seen.add(p.body); return true; });
      return list_.length ? h('div.forge-acts', list(list_.map((p) => row({ key: p.ver, title: '第 ' + (p.data?.n || 1) + ' 版', sub: (p.editor === app.me ? '我' : app.room.nameOf(p.editor)) + '，' + time.at(p.at) + '，' + kb(p.body), onclick: () => bench(app, { title: '第 ' + (p.data?.n || 1) + ' 版', tone: x.data.tone, code: p.body, from: x.data.from, like: id }, (w) => [mine(app, x) && btn('換回這一版', app.run(async () => { await app.store.save(id, { body: p.body, data: { n: (app.store.get(id).data.n || 1) + 1 } }, { force: true }); w.close(); if (v.alive) v.close(); app.toast('換回來了'); }), { kind: 'main' })]) })))) : h('div.so-empty', h('h2', '沒有別的版本'), h('p', '程式碼改過才會留舊的，最多 20 版。'));
    }); load();
  });
}

/** 放到別的聊天：那邊是全新的一張，存的東西不會跟過去 */
async function lend(app, x) {
  const to = await pickRooms(app.stage, { title: '放到哪個聊天', max: 5 }); if (!to?.length) return; const lost = [];
  for (const r of to) { try { await rpc('mini_put', { p_room: r.id, p_app: 'forge', p_kind: 'app', p_id: uuid(), p_item: { title: x.title, body: x.body, data: { about: x.data.about, tone: x.data.tone, art: x.data.art, from: x.data.from, n: 1 } }, p_ver: null }); } catch (e) { lost.push(r.name + '：' + e.message); } }
  app.toast(lost.length ? lost[0] : '放過去了' + (to.length > 1 ? '，' + to.length + ' 個聊天' : ''));
}

