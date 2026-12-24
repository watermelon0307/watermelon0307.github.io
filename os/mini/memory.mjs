// 共同記憶：一面展覽牆。兩個人都記得的事才掛上去，照年份排，像美術館牆上的字。
//   還沒點頭的先用四個角框起來（佈展時貼在牆上的記號），大家都蓋了章才掛上牆。
//   資料見 memory/data.mjs；單件的那一頁 memory/plate.mjs；寫和改 memory/edit.mjs。
import { h, css, icon, btn, iconBtn, pic, time, finder } from '../social/kit.mjs';
import { blobURL } from '../social/media.mjs';
import { chop, zh, frozen, called, awaits, say, moreBelow, wide, onWide } from './keep.mjs';
import { Wall, when, parts, month, dayOf, rank } from './memory/data.mjs';
import { openPlate, agree } from './memory/plate.mjs';
import { openEdit, fromChat } from './memory/edit.mjs';

const BATCH = 18;
const look = (p) => { const r = p?.w && p?.h ? p.w / p.h : 1.33; return { r: Math.max(.7, Math.min(1.9, r)), kind: r > 1.15 ? 'wide' : r < .88 ? 'tall' : 'even' }; };
/** 一排章。人多就先放蓋過的，後面用字說還有幾個 */
function chops(app, w, x, size = 24) {
  const y = w.yes(x), ids = w.need(x), show = ids.length > 8 ? [...ids].sort((a, b) => y.has(b) - y.has(a)).slice(0, 7) : ids;
  return h('span.mem-chops', show.map((id) => chop({ id, name: app.room.nameOf(id) }, { size, on: y.has(id) })), ids.length > show.length && h('small', '共 ' + ids.length + ' 個人'));
}

/** 掛在牆上的一件。照片決定它多大、說明牌放哪一邊；沒有照片的，就是一張比較大的說明牌 */
function work(app, w, x, i, { year = false } = {}) {
  const p = x.data.photos?.[0], { r, kind } = look(p), side = i % 2 ? 'right' : 'left', meta = [when(x.data, !year), x.data.place].filter(Boolean);
  const label = h('span.mem-label', h('b.so-clip3', { 'data-no-hans': '' }, x.title), meta.length ? h('small', { 'data-no-hans': '' }, meta.map((t) => h('span', t))) : null, p ? null : x.body && h('span.txt', { 'data-no-hans': '' }, x.body), chops(app, w, x, p ? 22 : 26));
  return h('button.mem-work', { key: x.id, class: [p ? kind : 'plain', side], onclick: () => openPlate(app, x.id) },
    p && h('span.mem-mat', pic(() => blobURL(p.id), { key: p.id, ratio: r }), x.data.photos.length > 1 && h('i.n', zh(x.data.photos.length, '張'))), label);
}

/** 等人點頭的：牆上先貼好四個角 */
function ask(app, w, x) {
  const mine = w.state(x) === 'mine', p = x.data.photos?.[0], from = x.editor && x.editor !== x.author ? x.editor : x.author, late = w.missing(x);
  return h('article.mem-ask', { key: x.id },
    h('button.go', { onclick: () => openPlate(app, x.id), 'aria-label': '看「' + x.title + '」' },
      h('span.x', h('small', say`${called(app, from)}${from === x.author ? '寫的' : '改過的'}`), h('b.so-clip2', { 'data-no-hans': '' }, x.title), h('small.at', { 'data-no-hans': '' }, [when(x.data), x.data.place].filter(Boolean).map((t) => h('span', t)))),
      p && pic(() => blobURL(p.id), { key: p.id, ratio: 1 })),
    h('div.f', chops(app, w, x, 28), mine && !frozen(app) ? [btn('不太一樣', () => openPlate(app, x.id, { differ: true }), { small: true, kind: 'text' }), btn('我也記得', app.run(() => agree(app, x)), { small: true, kind: 'soft' })] : h('span.w', late.length ? awaits(late.map((id) => called(app, id))) : '')));
}

/** 牆上的說明：三件事／從二月到十二月 */
function yearText(xs) {
  const ms = xs.map(month).filter(Boolean), a = Math.min(...ms), b = Math.max(...ms);
  return [zh(xs.length, '件事').trim(), !ms.length ? '' : a === b ? (xs.length > 1 ? '都在' : '在') + zh(a) + '月' : '從' + zh(a) + '月到' + zh(b) + '月'].filter(Boolean).map((t) => h('span', t));
}

export default {
  async open(app, item) {
    await Promise.all([css(import.meta.url, './keep.css'), css(import.meta.url, './memory.css')]);
    const w = new Wall(app); let tab = 'wall', shown = BATCH, askAll = false, day = time.dayKey(app.store.now()).slice(5);
    app.page((v) => {
      v.el.classList.add('mem'); v.title('共同記憶', { sub: app.room.title });
      v.right(iconBtn('search', '找回憶', () => openFind(app, w)), app.more(() => frozen(app) ? [] : [{ icon: 'messages', label: '從聊天裡找回來', sub: '挑一段時間，列出可以記下的事', run: () => fromChat(app) }]));
      if (!frozen(app)) v.foot(btn('記下一件事', () => openEdit(app), { kind: 'main', block: true }));
      v.on(onWide(() => v.redraw()));
      v.draw(() => {
        const kept = w.kept(), asks = w.asks(), today = kept.filter((x) => dayOf(x.data) === time.dayKey(app.store.now()).slice(5) && parts(x.data).y < new Date(app.store.now()).getFullYear());
        return [
          frozen(app) && h('p.kp-only', '你們現在不是好友，這面牆只能看。'),
          kept.length ? h('div.kp-tabs', { key: 'tabs', role: 'tablist' }, [['wall', '年份'], ['day', '那年今天']].map(([k, t]) => h('button', { key: k, role: 'tab', 'aria-selected': tab === k, onclick: () => { tab = k; shown = BATCH; v.redraw(); v.body.scrollTop = 0; } }, t, k === 'day' && today.length && tab !== 'day' ? h('i.mem-dot', { 'aria-label': '今天有 ' + today.length + ' 件' }) : null))) : null,
          tab === 'day' && kept.length ? dayView(app, w, kept, day, (d) => { day = d; v.redraw(); }) : [
            asks.length ? h('section.mem-asks', { key: 'asks', 'aria-label': '等人點頭的' }, (askAll ? asks : asks.slice(0, 3)).map((x) => ask(app, w, x)), !askAll && asks.length > 3 && btn('還有 ' + (asks.length - 3) + ' 件', () => { askAll = true; v.redraw(); }, { kind: 'text' })) : null,
            kept.length ? wall(app, w, kept.slice(0, shown), kept) : !asks.length ? blank(app) : null,
            kept.length > shown ? moreBelow(() => { if (shown < kept.length) { shown += BATCH; v.redraw(); } }) : null]
        ];
      });
    });
    if (item) { const id = item.id || item, x = app.store.get(id); if (x) openPlate(app, id); else app.toast('這一件已經拿下來了'); }
  },
  brief(app) {
    const w = new Wall(app), asks = w.asks().filter((x) => w.state(x) === 'mine').length; if (asks) return asks + ' 件等你點頭';
    const kept = w.kept(), md = time.dayKey(app.store.now()).slice(5), y = new Date(app.store.now()).getFullYear(), old = kept.find((x) => dayOf(x.data) === md && parts(x.data).y < y);
    return old ? zh(y - parts(old.data).y, '年前的今天，') + old.title : kept.length ? '牆上有' + zh(kept.length, '件') : '';
  }
};

/** 一年一段：很大的年份，旁邊一句牆上的說明 */
function wall(app, w, list, all) {
  const years = new Map(); for (const x of list) { const y = parts(x.data).y || 0; if (!years.has(y)) years.set(y, []); years.get(y).push(x); }
  return [...years].map(([y, xs]) => { const whole = all.filter((x) => (parts(x.data).y || 0) === y), nodes = xs.map((x, i) => work(app, w, x, i));
    return h('section.mem-year', { key: 'y' + y }, h('header', y ? h('h2', String(y)) : h('h2.no', '不記得哪一年'), h('p', yearText(whole))), wide() && xs.length > 1 ? columns(xs, nodes) : h('div.mem-hang', { class: wide() && 'solo' }, nodes)); });
}
/** 平板：掛兩欄，往比較短的那一欄放 */
function columns(xs, nodes) {
  const cols = [[], []], tall = [0, .28]; xs.forEach((x, i) => { const p = x.data.photos?.[0], c = tall[0] <= tall[1] ? 0 : 1; cols[c].push(nodes[i]); tall[c] += (p ? 1 / look(p).r : .42) + .34; });
  return h('div.mem-cols', cols.map((c, i) => h('div.mem-hang', { key: i }, c)));
}

/** 還沒有任何一件：一個空的框，等第一件 */
const blank = (app) => h('div.mem-blank', { key: 'blank' }, h('span.mem-mat', h('span.void')), h('div.mem-label', h('b', '第一件，還空著'), h('small', '寫下一件你們都記得的事。' + (app.room.direct ? '對方點頭之後' : '在場的人都點頭之後') + '，就掛到這面牆上。')),
  !frozen(app) && btn('從聊天裡找回來', () => fromChat(app), { kind: 'text', icon: 'messages' }));

// ---------- 那年今天：一張撕下來的日曆 ----------
function dayView(app, w, kept, md, go) {
  const now = new Date(app.store.now()), [m, d] = md.split('-').map(Number), date = new Date(now.getFullYear(), m - 1, d), hits = kept.filter((x) => dayOf(x.data) === md), is = time.dayKey(now).slice(5) === md;
  const step = (n) => { const t = new Date(2024, m - 1, d + n); go(time.dayKey(t).slice(5)); };   // 2024 是閏年：2 月 29 日也翻得到
  const near = hits.length ? null : kept.filter((x) => dayOf(x.data)).map((x) => { const [a, b] = dayOf(x.data).split('-').map(Number); let gap = Math.round((new Date(2024, a - 1, b) - new Date(2024, m - 1, d)) / 864e5); if (gap > 183) gap -= 366; if (gap < -183) gap += 366; return [Math.abs(gap), x]; }).sort((a, b) => a[0] - b[0])[0]?.[1];
  return h('div.mem-day', { key: 'day' },
    h('div.leaf', h('button.so-ib', { 'aria-label': '前一天', onclick: () => step(-1) }, icon('chevron-left')),
      h('div.sheet', { key: md, 'aria-live': 'polite' }, h('span.top', h('b', zh(m) + '月'), h('span', is ? '今天' : time.weekday(date))), h('span.num', String(d))),
      h('button.so-ib', { 'aria-label': '後一天', onclick: () => step(1) }, icon('chevron-right'))),
    h('div.hits', hits.length ? hits.map((x, i) => { const gap = now.getFullYear() - parts(x.data).y; return h('section', { key: x.id }, h('h2', gap > 0 ? zh(gap, '年前') : '今年'), work(app, w, x, i, { year: true })); }) : h('div.none', h('p', '這一天還是空的。'), near && btn('去看 ' + parts(near.data).m + ' 月 ' + parts(near.data).d + ' 日', () => go(dayOf(near.data)), { kind: 'text' }), !is && btn('回到今天', () => go(time.dayKey(now).slice(5)), { kind: 'text' }))));
}

// ---------- 找 ----------
function openFind(app, w) {
  app.page((v) => {
    let q = ''; v.el.classList.add('mem', 'mem-narrow'); v.title('找回憶');
    v.draw(() => {
      const t = q.trim().toLowerCase(), words = t.split(/\s+/).filter(Boolean), all = w.all().sort((a, b) => rank(b) - rank(a));
      const text = (x) => [x.title, x.body, x.data.two?.body, x.data.place, x.data.mood, when(x.data), x.data.rough, ...(x.data.who || []).map((id) => app.room.nameOf(id))].filter(Boolean).join('\n').toLowerCase();
      const hits = words.length ? all.filter((x) => { const s = text(x); return words.every((k) => s.includes(k)); }) : all;
      return [finder({ value: q, placeholder: '事情、地點、心情、誰、哪一年', oninput: (x) => { q = x; v.redraw(); } }),
        hits.length ? h('ol.mem-index', { key: 'list' }, hits.slice(0, 80).map((x) => h('li', { key: x.id }, h('button', { onclick: () => openPlate(app, x.id) }, h('b.so-clip', { 'data-no-hans': '' }, x.title), h('i'), h('span.so-num', when(x.data) || '不記得哪一天'))))) : h('p.mem-miss', { key: 'none' }, all.length ? '沒有找到。換一個詞試試。' : '牆上還是空的。'),
        hits.length > 80 && h('p.mem-miss', { key: 'cut' }, '先列出前 80 件，多打幾個字會更準。')];
    });
    setTimeout(() => { if (v.alive) v.el.querySelector('input')?.focus({ preventScroll: true }); }, 340);
  });
}
