// 農場的其他頁：種子袋、一格田的牌子、倉庫的架子、食譜卡、一道菜、日誌、清單、我的樣子。
import { h, icon, btn, iconBtn, avatar, avatars, row, list, section, chips, empty, segmented, name, time } from '../../social/kit.mjs';
import { CROPS, DISHES, GOODS, IDS, COMING, nameOf, unitOf, isBunch } from './crops.mjs';
import { SEASONS, SKY, canCook, lack, startOf } from './sim.mjs';
import { when, lasts } from './field.mjs';
import { good, dish as plateOf } from './goods.mjs';
import { chart } from './chart.mjs';
import { person, LOOKS, swatch } from './folk.mjs';
import { pix } from './pix.mjs';
import { marks, myMark } from '../store.mjs';

const hex = (c) => '#' + [c & 255, (c >> 8) & 255, (c >> 16) & 255].map((x) => x.toString(16).padStart(2, '0')).join('');
const who = (app, pid) => (pid === app.me ? '我' : name(app.room.nameOf(pid)));
/** 作物名稱：數量 → 「番茄 8 顆、菠菜 3 把」；太多種就收尾 */
const things = (o, max = 3) => { const l = Object.entries(o || {}).filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]); return l.slice(0, max).map(([k, n]) => nameOf(k) + ' ' + n + ' ' + unitOf(k)).join('、') + (l.length > max ? `，還有 ${l.length - max} 種` : ''); };
const names = (o, get) => { const l = Object.keys(o || {}); return l.slice(0, 3).map(get).join('、') + (l.length > 3 ? ` 等 ${l.length} 種` : ''); };
/** 一個人一天做的事，寫成一句話 */
export function said(d) {
  return [d.s && '開墾了這塊地', d.p && '種了' + names(d.p, (k) => CROPS[k]?.name || ''), d.w && `澆了 ${d.w} 格水`, d.f && `施了 ${d.f} 次肥`, d.h && '收了' + things(d.h), d.g && '撿了' + things(d.g), d.c && '做了' + names(d.c, (k) => DISHES[k]?.name || ''), d.x && `清掉 ${d.x} 格`].filter(Boolean).join('，');
}

// ---------- 種子 ----------
const packet = (id, onclick) => { const c = CROPS[id]; return h('button.farm-seed', { key: id, style: { '--hue': c.hue }, onclick, 'aria-label': `${c.name}，${lasts(c.hours)}，${c.again ? '收了還會長' : '收一次'}` }, h('span.flap', c.seasons.map((s) => SEASONS[s][0]).join(' ')), h('span.face', pix('g' + id, () => good(id), 2.5), h('b', c.name)), h('span.time', lasts(c.hours), c.again ? h('i', '可再收') : null)); };
/** 選種子。回傳選到的代號，或 null */
export async function seeds(app, f) {
  const now = f.season, can = IDS.filter((id) => CROPS[id].seasons.includes(now)).sort((a, b) => CROPS[a].hours - CROPS[b].hours), later = [1, 2, 3].map((n) => (now + n) % 4);
  const l = app.stage.sheet({ title: SEASONS[now] + '種得了的', full: true, body: () => [
    h('div.farm-seeds', can.map((id) => packet(id, () => l.close(id)))),
    h('h3.farm-later', '等季節到了再種'),
    later.map((s) => { const ids = IDS.filter((id) => CROPS[id].seasons.includes(s) && !can.includes(id) && !later.slice(0, later.indexOf(s)).some((q) => CROPS[id].seasons.includes(q))); return ids.length ? h('div.farm-wait', { key: 's' + s }, h('b', SEASONS[s]), h('span', ids.map((id) => h('span', { key: id }, pix('g' + id, () => good(id), 1), CROPS[id].name)))) : null; })
  ] });
  return (await l.done) || null;
}

// ---------- 一格田 ----------
/** 插在土裡的牌子：長到哪裡、什麼時候可以收、誰種的 */
export function tag(app, f, i, work) {
  const now = f.now, l = app.stage.sheet({ title: CROPS[f.plot(i)?.data.c]?.name || '這格田', body: () => {
    const x = f.plot(i), p = x?.data, k = f.looks().get(i), c = CROPS[p?.c]; if (!c || !k) { queueMicrotask(() => l.close()); return null; }
    return h('div.farm-tag',
      h('div.steps', { role: 'img', 'aria-label': ['', '剛發芽', '長葉子', '快好了', '可以收了'][k.stage] }, pix(['ch', p.c, k.stage, k.wet, k.fed, f.season].join('.'), () => chart(p.c, k.stage, { wet: k.wet, fed: k.fed, snow: f.season === 3 }), 2), h('div', ['發芽', '長葉', '快好了', '可以收'].map((t, j) => h('span', { key: t, class: j + 1 === k.stage && 'on' }, t)))),
      h('p.big', k.ripe ? '可以收了' : '大約' + when(now + k.left, now) + '可以收'),
      h('ul', h('li', k.wet ? '土還濕著，可以撐到' + when(k.wetTo, now) : '土乾了，長得比較慢'), k.fed ? h('li', '施過肥，會多收一份') : null, h('li', who(app, p.b), time.day(p.p) + '種的', p.k ? `，收過 ${p.k} 次` : '')),
      h('p.note', c.note));
  }, foot: () => { const k = f.looks().get(i), n = f.feed; return k?.crop ? [btn('拔掉', async () => { l.close(); work(i, 'clear'); }, { kind: 'bad', class: 'fit' }), !k.ripe && !k.fed ? btn(n ? '施肥' : '堆肥用完了', () => { l.close(); work(i, 'feed'); }, { disabled: !n, kind: k.wet ? 'main' : '' }) : null, k.ripe ? btn('收成', () => { l.close(); work(i, 'harvest'); }, { kind: 'main' }) : !k.wet ? btn('澆水', () => { l.close(); work(i, 'water'); }, { kind: 'main' }) : null].filter(Boolean) : []; } });
  return l;
}

// ---------- 倉庫 ----------
export function shelf(app, f) {
  app.page((v) => {
    v.el.classList.add('farm-view'); v.title('倉庫');
    v.draw(() => {
      const stock = f.stock, ids = [...IDS, ...Object.keys(GOODS)].filter((k) => stock[k]), rows = []; for (let i = 0; i < ids.length; i += 4) rows.push(ids.slice(i, i + 4)); while (rows.length < 3) rows.push([]);
      const total = ids.reduce((n, k) => n + stock[k], 0), wait = f.waiting, more = Object.keys(wait).length > 0;
      return [
        h('div.farm-shelves', { role: 'list', 'aria-label': '倉庫裡的東西' }, rows.map((r, j) => h('div.plank', { key: 'r' + j }, r.map((k) => h('button', { key: k, role: 'listitem', onclick: () => use(k), 'aria-label': `${nameOf(k)}，${stock[k]} ${unitOf(k)}` }, pix('g' + k, () => good(k), 2), h('span', nameOf(k), h('b', String(stock[k])))))))),
        !total ? h('p.farm-line', '收成會放到這裡來。') : null,
        more ? h('div.farm-basket', h('p', '院子裡有', h('b', things(wait, 9))), btn('拿進來', app.run(async () => { const got = await f.collect(); if (got) app.toast('拿進來了：' + things(got, 9)); }), { kind: 'main', small: true })) : null,
        h('p.farm-line', f.feed ? `堆肥還有 ${f.feed} 份。收得越多，堆肥越多。` : '堆肥用完了，再收幾次就會有。')
      ];
    });
  });
  const use = (k) => { const l = app.stage.sheet({ title: nameOf(k), body: () => { const ids = Object.keys(DISHES).filter((d) => DISHES[d].need[k]); return ids.length ? [h('p.so-lead', '可以做'), h('div.farm-uses', ids.map((d) => h('button', { key: d, onclick: () => { l.close(); recipe(app, f, d); } }, pix('d' + d, () => plateOf(d), 2), h('span', DISHES[d].name))))] : h('p.so-lead', '還沒有用得到它的食譜。'); } }); };
}

// ---------- 食譜 ----------
const needs = (id, stock) => h('span.need', Object.entries(DISHES[id].need).map(([k, n]) => h('span', { key: k, class: (stock[k] || 0) < n && 'no' }, pix('g' + k, () => good(k), 1), nameOf(k), h('i', String(n)))));
export function recipes(app, f) {
  app.page((v) => {
    v.el.classList.add('farm-view'); v.title('食譜');
    v.draw(() => {
      const stock = f.stock, made = f.farm?.data.made || {}, score = (d) => (canCook(d, stock) ? 0 : 1 + lack(d, stock).length / Object.keys(DISHES[d].need).length), ids = Object.keys(DISHES).sort((a, b) => score(a) - score(b));
      return h('div.farm-cards', ids.map((d) => h('button.farm-card', { key: d, onclick: () => recipe(app, f, d), 'aria-label': DISHES[d].name + (canCook(d, stock) ? '，材料夠了' : '，還差' + lack(d, stock).map(([k, n]) => nameOf(k) + ' ' + n).join('、')) },
        h('span.pic', pix('d' + d, () => plateOf(d), 2)), h('span.txt', h('b', DISHES[d].name), needs(d, stock), h('small', canCook(d, stock) ? '材料夠了' : made[d] ? `做過 ${made[d]} 次` : '')))));
    });
  });
}
function recipe(app, f, d) {
  const l = app.stage.sheet({ title: DISHES[d].name, body: () => { const stock = f.stock, no = lack(d, stock); return h('div.farm-recipe', h('div.pic', pix('d' + d, () => plateOf(d), 4)), h('ul', Object.entries(DISHES[d].need).map(([k, n]) => h('li', { key: k }, pix('g' + k, () => good(k), 1), h('span', nameOf(k)), h('i'), h('b', { class: (stock[k] || 0) < n && 'no' }, `${n} ${unitOf(k)}`)))), h('p.note', DISHES[d].line), no.length ? h('p.lack', '還差' + no.map(([k, n]) => `${nameOf(k)} ${n} ${unitOf(k)}`).join('、')) : null); },
    foot: () => [btn(isBunch(d) ? '插成一束' : '做一份', app.run(async () => { const x = await f.cook(d); if (!x) { app.toast('材料剛剛被用掉了'); l.redraw(); return; } l.close(); serve(app, f, x.id, true); }), { kind: 'main', disabled: !canCook(d, f.stock) })] });
}

// ---------- 一道菜（也是從聊天卡片打開的那一頁） ----------
export function serve(app, f, id, fresh = false) {
  app.page((v) => {
    const x0 = app.store.get(id), d = x0?.data.dish, D = DISHES[d]; let line = x0?.body || ''; v.el.classList.add('farm-view', 'farm-table'); v.title(D?.name || '這道菜');
    const eat = app.run(async () => { await app.store.mark(id, 'ate', 1); });
    const send = app.run(async () => { const x = app.store.get(id); if (line.trim() !== x.body) await app.store.save(id, { body: line.trim() }); await app.share(x, D.name); if (!x.data.sent) await app.store.save(id, { data: { sent: 1 } }).catch(() => {}); });
    const write = async () => { const t = await app.stage.ask({ title: '放一張小卡片', value: line, placeholder: '寫一句話', max: 60, ok: '放上去' }); if (t == null) return; line = t; try { await app.store.save(id, { body: t }); } catch (e) { app.stage.fail(e); } };
    v.draw(() => {
      const x = app.store.get(id); if (!x || !D) return empty({ icon: 'utensils', title: '這道菜已經收走了', text: '回田裡看看還有什麼可以做。', action: { label: '回農場', onclick: () => v.close(), kind: 'ghost' } });
      const mine = x.author === app.me, ate = marks(x, 'ate'), had = !!myMark(x, 'ate'), bunch = isBunch(d);
      v.foot(!had ? btn(bunch ? '收下' : '吃一口', eat, { kind: 'main', key: 'eat' }) : mine ? btn(x.data.sent ? '再發一次到聊天' : '端到聊天裡', send, { kind: x.data.sent ? '' : 'main', key: 'send' }) : null, !had && mine ? btn('端到聊天裡', send, { key: 'send' }) : null);
      return h('div.farm-dish',
        h('div.cloth', h('div.pic', pix('d' + d, () => plateOf(d), 6)), x.body ? h('button.note', { onclick: mine ? write : null, disabled: !mine, key: 'note', 'data-no-hans': '' }, x.body) : mine ? h('button.note.blank', { onclick: write, key: 'note' }, '放一張小卡片') : null),
        h('h2', D.name), h('p.by', who(app, x.author), time.day(x.made) + (bunch ? '剪的' : '做的')),
        h('ul', Object.entries(D.need).map(([k, n]) => { const p = f.picker(k); return h('li', { key: k }, pix('g' + k, () => good(k), 1), h('span', `${nameOf(k)} ${n} ${unitOf(k)}`), p ? h('i', who(app, p), GOODS[k] ? '撿的' : '收的') : null); })),
        ate.length ? h('p.ate', avatars(ate.map((m) => app.room.person(m.p)), 26), h('span', ate.length === app.room.people.length ? (bunch ? '大家都看過了' : '大家都吃了') : (ate.length === 1 ? who(app, ate[0].p) : ate.length + ' 個人'), ate.length === app.room.people.length ? '' : bunch ? '收下了' : '吃過了')) : null);
    });
    if (fresh) app.toast(isBunch(d) ? '插好了' : '做好了，放在院子的桌上');
  });
}

// ---------- 日誌 ----------
const SKYICON = { sun: 'sun', cloud: 'cloud', rain: 'rain', snow: 'snowflake', wind: 'wind', fog: 'cloud' };
export function diary(app, f) {
  let tab = 'log';
  app.page((v) => {
    v.el.classList.add('farm-view'); v.title('日誌'); let shown = 20;
    v.draw(() => {
      const days = f.days, farm = f.farm, first = f.today - days + 1;
      const top = h('div.farm-tabs', segmented([['log', '一天一天'], ['soon', '以後會有']], tab, (t) => { tab = t; v.redraw(); }, { label: '日誌', name: 'farm-log' }));
      if (tab === 'soon') return [top, h('ol.farm-soon', COMING.map((c) => { const got = days >= c.day, d = new Date(startOf(first + c.day - 1, f.base.tz)); return h('li', { key: c.key, class: got && 'got' }, h('b', String(c.day)), h('span', h('strong', c.name), h('small', got ? c.note : `${d.getMonth() + 1} 月 ${d.getDate()} 日，${c.note}`)), got ? icon('check', 16) : null); }))];
      const book = f.diary(), map = new Map(book.map((d) => [d.day, d])); for (const c of COMING) if (c.day <= days && c.day > 1 && !map.has(first + c.day - 1)) map.set(first + c.day - 1, { day: first + c.day - 1, who: [], dishes: [], sky: null });
      const all = [...map.values()].sort((a, b) => b.day - a.day);
      return [top, !all.length ? empty({ small: true, title: '今天還沒開始', text: '種了什麼、誰澆了水，都會記在這裡。' }) : null, h('div.farm-log', all.slice(0, shown).map((d) => { const t = new Date(d.day * 864e5), news = COMING.find((c) => c.day > 1 && first + c.day - 1 === d.day), nth = d.day - first + 1;
        return h('article', { key: d.day }, h('header', h('b', String(t.getUTCDate())), h('span', `${t.getUTCMonth() + 1} 月，星期${'日一二三四五六'[t.getUTCDay()]}`), h('small', `第 ${nth} 天`), d.sky ? h('i', { title: SKY[d.sky] }, icon(SKYICON[d.sky], { 'aria-label': SKY[d.sky] })) : h('i')),
          d.who.map((w) => h('p', { key: w.pid }, avatar(app.room.person(w.pid), 24), h('span', h('strong', who(app, w.pid)), said(w.data)))),
          d.dishes.map((x) => h('button', { key: x.id, onclick: () => serve(app, f, x.id) }, pix('d' + x.data.dish, () => plateOf(x.data.dish), 1), h('span', x.title, x.body && h('small.so-clip', { 'data-no-hans': '' }, x.body)))),
          news ? h('p.news', { key: 'news' }, news.news || '院子裡多了' + news.name) : null); })), all.length > shown ? h('div.farm-more', btn('再往前翻', () => { shown += 30; v.redraw(); }, { kind: 'text' })) : null];
    });
  });
}

// ---------- 用清單照顧（看不到圖、或不想點格子的時候） ----------
export function plain(app, f, act, plantAt) {
  app.page((v) => {
    v.el.classList.add('farm-view'); v.title('田裡的清單');
    v.draw(() => {
      const now = f.now, L = [...f.looks()].map(([i, k]) => ({ i, ...k })), at = (i) => `第 ${Math.floor(i / 6) + 1} 排第 ${f.open.filter((j) => Math.floor(j / 6) === Math.floor(i / 6)).indexOf(i) + 1} 格`, groups = [['可以收', L.filter((x) => x.ripe)], ['土乾了', L.filter((x) => x.crop && !x.ripe && !x.wet)], ['長著的', L.filter((x) => x.crop && !x.ripe && x.wet)], ['空的', L.filter((x) => !x.crop)]];
      if (!L.length) return empty({ title: '還沒有田', text: '回上一頁翻土之後就會出現在這裡。' });
      return groups.filter(([, l]) => l.length).map(([t, l]) => section(t, { key: t }, list(l.map((x) => row({ key: x.i, lead: h('span.farm-lead', x.crop ? pix('g' + x.crop, () => good(x.crop), 1.5) : icon('square')), title: x.crop ? CROPS[x.crop].name : '空的', sub: x.crop && !x.ripe ? `${at(x.i)}，大約${when(now + x.left, now)}` : at(x.i), tag2: true, end: x.crop ? x.ripe ? btn('收成', () => act([x.i], 'harvest'), { small: true, label: '收成，' + at(x.i) }) : !x.wet ? btn('澆水', () => act([x.i], 'water'), { small: true, label: '澆水，' + at(x.i) }) : iconBtn('more', '看這一格，' + at(x.i), () => tag(app, f, x.i, (j, k) => act([j], k))) : btn('種', () => plantAt(x.i), { small: true, label: '種東西，' + at(x.i) }) })))));
    });
  });
}

// ---------- 我的樣子 ----------
export function dress(app, f) {
  let l0 = { ...f.lookOf(app.me) }; const set = (k, v) => { l0 = { ...l0, [k]: v }; l.redraw(); }, key = () => Object.values(l0).join('.');
  const dots = (k, colors, label) => h('div.farm-dots', { role: 'radiogroup', 'aria-label': label }, colors.map((c, i) => h('button', { key: i, role: 'radio', 'aria-checked': l0[k] === i, 'aria-label': label + ' ' + (i + 1), style: { '--c': hex(c) }, onclick: () => set(k, i) })));
  const l = app.stage.sheet({ title: '我在田裡的樣子', body: () => h('div.farm-dress',
    h('div.show', pix('me' + key(), () => person(l0, 'idle', 'd'), 4), pix('ms' + key(), () => person(l0, 'idle', 'r'), 4), pix('mu' + key(), () => person(l0, 'idle', 'u'), 4)),
    h('h3', '頭髮'), chips(LOOKS.hair.map((t, i) => [i, t]), l0.hair, (i) => set('hair', i), { line: true, label: '頭髮' }), dots('hue', swatch.hue, '髮色'),
    h('h3', '衣服'), chips(LOOKS.cut.map((t, i) => [i, t]), l0.cut, (i) => set('cut', i), { line: true, label: '衣服' }), dots('top', swatch.top, '衣服的顏色'),
    h('h3', '帽子'), chips(LOOKS.hat.map((t, i) => [i, t]), l0.hat, (i) => set('hat', i), { line: true, label: '帽子' }),
    h('h3', '膚色'), dots('skin', swatch.skin, '膚色')), foot: [btn('就這樣', app.run(async () => { await f.saveLook(l0); l.close(); }), { kind: 'main' })] });
}
