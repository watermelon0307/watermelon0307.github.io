// 打開一封信：拆封蠟、攤開、一起看、夾一片葉子、回一句話。還沒到日子的只看得到信封。
import { h, btn, iconBtn, pic, empty, waiting, broken, time } from '../../social/kit.mjs';
import { mediaURL, voice, save } from '../../social/media.mjs';
import { snap } from '../../social/snap.mjs';
import { called, join, say, frozen, calm, wait, wide, moreBelow } from '../keep.mjs';
import { envelope, edge, grass, pressed, LEAVES, leafName } from './art.mjs';
import { count } from './data.mjs';

const turn = (id, n = 7) => { let k = 0; for (const c of String(id)) k = (k * 31 + c.charCodeAt(0)) >>> 0; return (k % (n * 2 + 1)) - n; };
const paras = (t) => String(t || '').split('\n').map((s, i) => h('p', { key: i, 'data-no-hans': '' }, s || '\u200b'));
const dated = (t) => time.fullDate(t) + '　' + time.weekday(t);
async function drop(app, x) { await app.store.drop(x.id); app.toast('丟掉了', { action: { label: '復原', run: () => app.store.restore(x.id).catch((e) => app.stage.fail(e)) } }); }

/** 信紙。o.urls 給存圖片用（照片都先讀好） */
export function letter(app, g, x, { urls, unfold, leaf, class: cls } = {}) {
  const ps = x.data.photos || [], src = (p) => (urls ? urls.get(p.id) || '' : () => mediaURL(p.id)), look = (i) => app.stage.viewer(ps.map((p) => ({ src: () => mediaURL(p.id), text: g.title(x) })), i, { actions: [{ icon: 'download', label: '存這張照片', run: async (m) => { try { await save(await (await fetch(await m.src())).blob(), g.title(x) + '.jpg', 'image/jpeg'); } catch (e) { app.stage.fail(e); } } }] });
  const leaves = g.marks(x, 'like').sort((a, b) => a.at - b.at);
  return h('article.cap-letter', { key: 'letter', class: [unfold && 'unfold', ps.length && 'pics', cls] },
    h('header', h('h2', { 'data-no-hans': '' }, g.title(x)), h('p', dated(x.made))), x.body && h('div.text', { key: 'text' }, paras(x.body)),
    ps.length ? h('div.cap-prints', { key: 'pics', class: 'n' + Math.min(ps.length, 3) }, ps.map((p, i) => h('span', { key: p.id, style: { '--t': turn(p.id, 2) * .8 + 'deg' } }, pic(src(p), { key: p.id, ratio: (p.w || 4) / (p.h || 3), alt: '夾在信裡的第 ' + (i + 1) + ' 張照片', onclick: urls ? undefined : () => look(i) })))) : null,
    x.data.voice && !urls ? h('div.cap-voice', { key: 'voice' }, voice(() => mediaURL(x.data.voice.id), x.data.voice.secs, { wave: x.data.voice.wave, key: 'v' + x.data.voice.id })) : null,
    h('p.sign', { key: 'sign', 'data-no-hans': '' }, app.room.nameOf(x.author)),
    leaves.length ? h('div.leaves', { key: 'leaves' }, leaves.map((m) => h('span', { key: m.p, class: leaf === m.p && 'fresh', 'aria-label': say`${called(app, m.p)}夾了${leafName(m.v)}` }, pressed(m.v, 58, turn(m.p + x.id, 34)), h('small', { 'data-no-hans': '' }, called(app, m.p))))) : null);
}

export function openLetter(app, g, id) {
  const first = g.get(id); if (!first) { app.toast('這封信已經不在了'); return null; }
  if (!g.ripe(first)) return openSealed(app, g, id);
  if (!g.mine(first)) { app.toast(say`這封信是寫給${g.whom(first)}的`); return null; }
  let step = g.seen(first) ? 'open' : 'shut', error = null, unfold = false, leaf = '', soon = 0;
  return app.page((v) => {
    v.el.classList.add('cap', 'cap-read'); const free = !frozen(app);
    const load = () => g.read(g.get(id) || first).then(() => { error = null; if (v.alive) v.redraw(); }, (e) => { error = e; if (v.alive) v.redraw(); });
    if (step === 'open' && !g.content(first)) load(); v.on(() => clearTimeout(soon));
    v.on(app.store.on(() => { const x = g.get(id); if (step === 'open' && x && g.private(x) && x.rev > (g.got.get(id)?.rev || 0)) load(); }));   // 只給一個人的信：對方夾了葉子要自己再拿一次
    const cut = app.run(async () => {
      if (v.el.classList.contains('cutting')) return; const x = g.get(id); if (!x) return; v.el.classList.add('cutting'); const slow = wait(calm() ? 0 : 860);
      try {
        if (g.private(x)) await Promise.all([g.read(x, free ? { seen: true } : null), slow]);
        else { if (free) app.store.mark(id, 'seen', true).catch(() => {}); await slow; }   // 記不起來也不要擋著看信
      } catch (e) { v.el.classList.remove('cutting'); throw e; }
      if (!v.alive) return; g.saw(id); step = 'open'; unfold = true; v.el.classList.remove('cutting'); v.redraw(); v.body.scrollTop = 0;
    });
    const pick = () => { const mine = g.marks(g.get(id), 'like').find((m) => m.p === app.me)?.v, l = app.stage.sheet({ title: '夾一片葉子', body: h('div.cap.cap-leaves', LEAVES.map(([k, label]) => h('button', { key: k, 'aria-pressed': mine === k, onclick: () => { l.close(); leaf = app.me; Promise.resolve(g.act(g.get(id), 'like', mine === k ? null : k)).then(() => { if (v.alive) { v.redraw(); requestAnimationFrame(() => v.el.querySelector('.leaves')?.scrollIntoView({ block: 'center', behavior: calm() ? 'auto' : 'smooth' })); } }).catch((e) => app.stage.fail(e)); } }, pressed(k, 64), h('span', label)))) }); };
    const reply = async () => { const mine = g.marks(g.get(id), 'say').find((m) => m.p === app.me)?.v || '', t = await app.stage.ask({ title: '回一句話', value: mine, placeholder: '寫給當時的那個人', max: 200, multi: true, ok: '留下' }); if (t == null || t.trim() === mine) return; try { await g.act(g.get(id), 'say', t.trim() || null); if (v.alive) v.redraw(); } catch (e) { app.stage.fail(e); } };
    const more = iconBtn('more', '更多', (e) => { const x = g.get(id), c = x && g.content(x); if (x) app.stage.menu(e.currentTarget, [
      step === 'open' && c && { icon: 'download', label: '存成圖片', run: () => openPicture(app, g, c) }, { icon: 'send', label: '發到聊天', run: () => app.share(x, g.title(x)).catch((er) => app.stage.fail(er)) },
      free && x.author === app.me && { icon: 'trash', label: '丟掉這封信', bad: true, run: async () => { v.close(); try { await drop(app, x); } catch (er) { app.stage.fail(er); } } }]); });
    v.draw(() => {
      const x = g.get(id); v.right(x ? more : null);
      if (!x) { v.foot(); return empty({ icon: 'mail', title: '這封信已經丟掉了', action: { label: '回去', onclick: () => v.close(), kind: 'ghost' } }); }
      v.el.setAttribute('aria-label', g.title(x)); v.el.classList.toggle('shut', step === 'shut');
      if (step === 'shut') {
        v.foot(grass(wide() ? 700 : 400), edge(6), btn('拆開', cut, { kind: 'main', block: true }));
        return h('div.cap-dug', { key: 'dug' }, h('div.say', h('h2', { 'data-no-hans': '' }, g.title(x)), h('p', { 'data-no-hans': '' }, g.line(x))), h('button.env', { 'aria-label': '拆開這封信', onclick: cut }, envelope(x.data.wax, { name: app.room.nameOf(x.author), letter: true, class: 'cut' })),
          h('p.when', g.ago(x) > 0 && h('b', g.ago(x)), h('span', g.ago(x) ? '天前封起來的' : '今天封起來的', h('small', dated(x.made)))));
      }
      const c = g.content(x); if (!c) { v.foot(); return error ? broken(error, load) : waiting(); }
      const open = g.marks(x, 'seen').filter((m) => m.p !== app.me).sort((a, b) => a.at - b.at), age = (m) => app.store.now() - m.at, now = open.filter((m) => age(m) < 18e4), says = g.marks(x, 'say').sort((a, b) => a.at - b.at), my = says.some((m) => m.p === app.me);
      clearTimeout(soon); if (now.length) soon = setTimeout(() => { if (v.alive) v.redraw(); }, 18e4 - Math.min(...now.map(age)) + 800);   // 三分鐘後「也在看」換成「也看過了」
      v.foot(free ? [btn('夾一片葉子', pick, { icon: 'leaf' }), btn(my ? '改我那句話' : '回一句話', reply, { kind: 'main' })] : null);
      return h('div.cap-table', { key: 'table' }, letter(app, g, c, { unfold, leaf }),
        h('div.cap-after', { key: 'after' }, envelope(x.data.wax, { name: app.room.nameOf(x.author), open: true, letter: false }), h('p', h('b', g.kept(x) ? say`放了 ${g.kept(x)} 天` : '同一天就打開了'), h('span', time.fullDate(x.opens) + '打開'), open.length ? h('span', { 'data-no-hans': '' }, now.length ? say`${join(now.map((m) => called(app, m.p)), 3)}也在看` : say`${join(open.map((m) => called(app, m.p)), 3)}也看過了`) : null)),
        says.length ? h('ol.cap-says', { key: 'says' }, says.map((m) => h('li', { key: m.p }, h('p', { 'data-no-hans': '' }, String(m.v)), h('small', { 'data-no-hans': '' }, called(app, m.p) + '　' + time.stamp(m.at))))) : null);
    });
  });
}

/** 還沒到日子的：信封、還有幾天。內容誰都拿不到，所以這裡什麼都沒有藏 */
export function openSealed(app, g, id) {
  const l = app.stage.sheet({ title: '', body: () => {
    const x = g.get(id); if (!x) return h('p.so-lead', '這封信已經丟掉了。'); const days = g.days(x), [n, u] = count(days, x.opens), mine = x.data.to && x.author !== app.me && x.data.to !== app.me;
    return h('div.cap.cap-shut', envelope(x.data.wax, { name: app.room.nameOf(x.author) }), h('h2', { 'data-no-hans': '' }, g.title(x)), h('p.who', { 'data-no-hans': '' }, g.line(x)),
      h('p.big', days > 0 && h('small', '還有'), h('b', n), h('small', u)), h('dl', h('div', h('dt', '打開'), h('dd', dated(x.opens) + ' ' + time.clock(x.opens))), h('div', h('dt', '封起來'), h('dd', dated(x.made)))), mine && h('p.note', '到了那天，只有收信的人打得開。'));
  }, onClose: () => off() }), off = app.store.on(() => { const x = g.get(id); if (x && g.ripe(x)) { l.close(); if (g.mine(x)) openLetter(app, g, id); return; } l.redraw(); foot(); });
  const foot = () => { const x = g.get(id); if (!x) { l.foot(btn('關閉', () => l.close())); return; } l.foot(!frozen(app) && x.author === app.me ? btn('丟掉', app.run(async () => { if (!await app.stage.confirm({ title: '丟掉這封信？', text: '還沒打開就丟掉，裡面寫的字誰都看不到了。', ok: '丟掉', danger: true })) return; await drop(app, x); l.close(); }), { kind: 'bad', class: 'fit' }) : null, btn('發到聊天', app.run(async () => { await app.share(x, g.title(x)); l.close(); }), { icon: 'send' })); };
  foot(); return l;
}

/** 存成圖片：先做好給人看一眼，再按儲存。手機要有剛剛的點擊才開得了分享 */
function openPicture(app, g, x) {
  let url = '', blob = null, bad = null; const l = app.stage.sheet({ title: '存成圖片', body: () => (url ? h('div.cap.cap-shot', h('img', { src: url, alt: g.title(x) })) : bad ? broken(bad, make) : waiting()), onClose: () => { if (url) URL.revokeObjectURL(url); } });
  const make = async () => {
    bad = null; const room = h('div.cap.cap-darkroom', { 'aria-hidden': 'true' }); room.inert = true;
    try {
      const urls = new Map(); for (const p of x.data.photos || []) urls.set(p.id, await mediaURL(p.id)); app.stage.root.append(room); const node = letter(app, g, x, { urls }); room.append(node); await Promise.all([...room.querySelectorAll('img')].map((im) => im.decode?.().catch(() => {})));
      blob = await snap(node, { scale: 2.6, type: 'image/jpeg', quality: .92 }); if (!l.open) return; url = URL.createObjectURL(blob); l.redraw(); l.foot(btn('儲存', app.run(async () => { await save(blob, g.title(x).replace(/[\\/:*?"<>|]/g, ' ') + '.jpg', 'image/jpeg'); l.close(); }), { kind: 'main', icon: 'download' }));
    } catch (e) { bad = e; l.redraw(); } finally { room.remove(); }
  };
  make();
}

/** 一封打開過的信，掛著的樣子 */
export const hung = (app, g, x, o = {}) => h('button.cap-hung', { key: x.id, style: { '--t': turn(x.id, 3) * .7 + 'deg', '--y': (o.y || 0) + 'px' }, 'aria-label': g.title(x) + '，' + g.line(x) + '，' + time.fullDate(x.opens) + '打開', onclick: () => openLetter(app, g, x.id) }, h('i.peg', { 'aria-hidden': 'true' }), h('b.so-clip3', { 'data-no-hans': '' }, g.title(x)), h('small.so-clip', { 'data-no-hans': '' }, called(app, x.author)), h('time', new Date(x.opens).getFullYear() + '.' + (new Date(x.opens).getMonth() + 1) + '.' + new Date(x.opens).getDate()));
/** 已經打開的，照年份收著 */
export function openShelf(app, g) {
  let limit = 60; return app.page((v) => {
    v.el.classList.add('cap', 'cap-shelf'); v.title('已經打開的');
    v.draw(() => {
      const all = g.opened().filter((x) => g.seen(x) || g.private(x)), years = new Map(); for (const x of all.slice(0, limit)) { const y = new Date(x.opens).getFullYear(); if (!years.has(y)) years.set(y, []); years.get(y).push(x); }
      return all.length ? [[...years].map(([y, l]) => h('section', { key: y }, h('h2', String(y)), h('div.lines', l.map((x) => hung(app, g, x))))), all.length > limit && moreBelow(() => { limit += 60; v.redraw(); })] : empty({ icon: 'mail', title: '還沒有打開過的信' });
    });
  });
}
