// 共同寵物裡面的每一頁：圖鑑（挑一隻）、挑毛色、取名字、日記、成長、佈置、用清單照顧，和存成圖片。
import { h, svg, icon, btn, iconBtn, row, list, section, segmented, empty, time, avatar } from '../../social/kit.mjs';
import { View } from './view.mjs';
import { figure, toy, nook, room, object } from './shelf.mjs';
import { TOYS } from './motion.mjs';
import * as C from './care.mjs';

const KIN = Object.keys(C.KINDS);
const WD = '日一二三四五六', md = (day, tz) => { const t = new Date(C.startOf(day, tz) + tz * 6e4); return { m: t.getUTCMonth() + 1, d: t.getUTCDate(), y: t.getUTCFullYear(), w: '星期' + WD[t.getUTCDay()] }; };

// ---------- 帶一隻回家 ----------
/** 圖鑑：八種動物畫在同一頁上 */
export const plate = (pick, { gone, more } = {}) => h('div.pet-plate', { key: 'plate' },
  h('header', h('h2', more ? '再帶誰回家？' : '要帶誰回家？'), h('p', gone ? '那一隻已經去新家了。可以重新挑一隻一起養。' : more ? '牠們會住在各自的房間，不會吵架。' : '養在這個聊天室裡，誰有空誰照顧。')),
  h('div.figs', KIN.map((k) => h('button', { key: k, onclick: () => pick(k) }, figure({ kind: k, coat: C.COATS[k][0][0], g: 1, seed: 7 }, 158, 118), h('b', C.KINDS[k].name), h('small', C.ABOUT[k])))));

/** 挑一隻：先挑動物（kind 有給就跳過），再挑毛色，看著牠會動的樣子決定 */
export function adopt(app, d, kind, done) {
  if (!kind) return app.page((v) => { v.el.classList.add('pet-book'); v.title('圖鑑'); v.draw(() => plate((k) => adopt(app, d, k, (id) => { v.close(); done(id); }), { more: d.pets.length > 0 })); });
  const before = new Set(d.pets.map((x) => x.id));   // 打開這一頁的時候家裡有誰
  return app.page((v) => {
    let coat = C.COATS[kind][0][0], old = 'now', view = null, sending = false; v.el.classList.add('pet-pick'); v.title(C.KINDS[kind].name);
    const box = h('div.pet-scene', { key: 'scene', keep: true }), fit = () => { const H = v.body.clientHeight; if (H) box.style.height = Math.round(Math.max(230, Math.min(H * .5, 440))) + 'px'; }, ro = new ResizeObserver(fit); ro.observe(v.body);
    try { view = new View(); box.append(view.el); view.state({ asleep: false, sulk: false, rest: 1, happy: .8, full: .9, clean: 1 }); } catch { view = null; }
    v.on(() => { ro.disconnect(); view?.end(); }); v.onHide(() => view?.visible(false)); v.onShow(() => view?.visible(true));
    const show = () => view?.show({ kind, coat, seed: 7, g: old === 'now' ? 0 : 1, room: 'window', bed: C.NOOKS[kind][0][0], toy: '', hour: () => { const t = new Date(d.now); return t.getHours() + t.getMinutes() / 60; } }).catch(() => {}); show();
    const take = async () => {
      if (sending) return; const first = d.pets.find((x) => !before.has(x.id) && x.author !== app.me);
      if (first) { v.close(); done(first.id); app.toast(`${app.room.nameOf(first.author)}剛剛先帶了一隻回來`); return; }   // 還在挑的時候，別人已經帶回來了
      sending = true; v.redraw();
      try { const { pet, by } = await d.adopt(kind, coat); v.close(); done(pet.id); if (by && by !== app.me) app.toast(`${app.room.nameOf(by)}剛剛先帶了一隻回來`); else if (!pet.title) setTimeout(() => naming(app, d, pet), 900); } catch (e) { sending = false; v.redraw(); app.stage.fail(e); }
    };
    v.draw(() => {
      const c = C.COATS[kind].find((x) => x[0] === coat), [a, b] = C.sizeOf(kind, coat); v.foot(btn(kind === 'plant' ? '搬它回家' : '帶牠回家', take, { kind: 'main', block: true, busy: sending, disabled: sending }));
      return [box, view ? null : h('p.pet-flat', '這台裝置畫不出牠的樣子，但一樣可以養。'),
        h('header.pet-head', { key: 'head' }, h('h2', c[2]), h('p', c[3])),
        h('div.pet-age', { key: 'age' }, segmented([['now', '來的時候'], ['big', '長大以後']], old, (x) => { old = x; show(); v.redraw(); }, { label: '看哪個時候', key: 'old' }), h('span', `${C.sizeWord(kind)} ${C.measure(kind, old === 'now' ? a : b)}`)),
        h('div.pet-coats', { key: 'coats', role: 'radiogroup', 'aria-label': '哪一隻' }, C.COATS[kind].map(([id, n]) => h('button', { key: id, role: 'radio', 'aria-checked': String(id === coat), onclick: () => { coat = id; show(); v.redraw(); } }, figure({ kind, coat: id, g: 0, seed: 7, yaw: -40 }, 84, 68), h('span', n))))];
    });
  });
}

// ---------- 名字 ----------
export async function naming(app, d, pet) {
  const mine = d.ideas(pet).find((q) => q.who.includes(app.me))?.text || '', others = d.ideas(pet).filter((q) => !q.who.includes(app.me)), it = C.KINDS[pet.data.k].it, alone = app.room.people.length < 2;
  const t = await app.stage.ask({ title: pet.title ? '換一個名字' : `叫${it}什麼名字`, value: mine, placeholder: others[0]?.text || '想一個', max: 12, ok: '就這個', hint: alone ? '' : others.length ? `${d.who(others[0].who[0])}想叫${it}「${others[0].text}」。寫一樣的就定了。` : pet.title ? '有人也同意就會改過去。' : `大家說的一樣，名字就定了。還沒定之前先用你的。`, check: (x) => (x.trim() === pet.title ? '已經叫這個名字了' : '') });
  if (t?.trim()) d.call(d.pet(pet.id) || pet, t.trim()).catch((e) => app.stage.fail(e));
}

// ---------- 日記 ----------
export function diary(app, d, get) {
  return app.page((v) => {
    let far = 21; v.el.classList.add('pet-diary');
    v.draw(() => {
      const pet = get(); if (!pet) return away(v); const tz = pet.data.tz, today = C.dayOf(d.now, tz), first = C.dayOf(pet.made, tz), log = d.log(pet.id), who = d.who.bind(d), out = []; let last = ''; v.title('日記', { sub: d.name(pet) }); v.right(iconBtn('share', '發到聊天', app.run(() => send(app, d, pet, log, today))));
      for (let day = today; day >= first && today - day < far; day--) {
        const lines = C.page(pet, log, day, d.now, who); if (!lines.length && day !== today) continue; const t = md(day, tz), n = day - first + 1;
        if (last !== t.y + '/' + t.m) { last = t.y + '/' + t.m; out.push(h('header.month', { key: 'm' + last }, figure({ kind: pet.data.k, coat: pet.data.c, seed: pet.data.s, g: Math.round(C.grown(pet.data.k, n) * 10) / 10, pose: ['sit', 'loaf', 'stand', 'lie'][t.m % 4], yaw: -38 }, 96, 76), h('h3', `${t.m} 月`), h('small', String(t.y)))); }
        out.push(h('article', { key: day }, h('header', h('b', String(t.d)), h('small', day === today ? '今天' : t.w), h('i', `第 ${n} 天`)), h('div.lines', lines.length ? lines.map((x, i) => h('p', { key: i }, x)) : h('p.none', '今天還沒有寫。'))));
      }
      if (today - first >= far) out.push(btn('往前翻', () => { far += 28; v.redraw(); }, { key: 'more', kind: 'ghost', block: true })); return h('div.pet-pages', { key: 'pages' }, out);
    });
  });
}
const away = (v) => { v.right(); return empty({ icon: 'house', title: '牠去新家了', text: '日記也一起收走了。', action: { label: '回去', onclick: () => v.close() } }); };
/** 發今天的日記：名字寫出來，不寫「你」，每個人看都對 */
const send = (app, d, pet, log, today) => { const first = C.page(pet, log, today, d.now, (p) => app.room.nameOf(p)).join('') || C.say(pet, d.feel(pet), d.now), t = `${d.name(pet)}第 ${C.days(pet, d.now)} 天：${first}`; return app.share(pet, t.length > 58 ? t.slice(0, 57) + '…' : t); };

// ---------- 成長 ----------
/** 小小一條線：卡片上用 */
export function curve(pet, day, w = 84, h0 = 46) {
  const n = Math.max(2, Math.min(20, Math.ceil(day / 7) + 1)), all = Array.from({ length: n }, (_, i) => C.weigh(pet, Math.max(1, Math.round(1 + (day - 1) * i / (n - 1))))), top = C.sizeOf(pet.data.k, pet.data.c)[1], P = all.map((x, i) => [4 + (w - 12) * Math.max(.12, Math.min(1, day / C.KINDS[pet.data.k].span)) ** .5 * i / (n - 1), h0 - 5 - (h0 - 14) * x / top]);
  return svgBox(w, h0, svg('path', { d: 'M' + P.map((p) => p.map((q) => q.toFixed(1)).join(' ')).join('L'), fill: 'none', stroke: 'var(--acc)', 'stroke-width': 2, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }), svg('circle', { cx: P.at(-1)[0].toFixed(1), cy: P.at(-1)[1].toFixed(1), r: 4, fill: 'var(--acc)', stroke: 'var(--pet-card)', 'stroke-width': 2 }));
}
const svgBox = (w, h0, ...inner) => svg('svg', { viewBox: `0 0 ${w} ${h0}`, width: w, height: h0, 'aria-hidden': 'true' }, ...inner), line = (cls, d) => svg('path', { class: cls, d });
/** 量身高體重的那張方格紙：一條線是牠，淺色的帶子是同樣大的通常多重。手指放上去看那一週 */
function chart(pet, day, at, onpick) {
  const k = pet.data.k, W = 350, H = 226, L = 6, R = 46, T = 14, B = 26, weeks = Math.max(8, Math.ceil((day - 1) / 7 * 1.25 / 4) * 4), X = (w) => L + (W - L - R) * w / weeks, last = (day - 1) / 7, top0 = C.usual(pet, weeks * 7 + 1)[1] * 1.04, step = nice(top0 / 4), top = Math.ceil(top0 / step) * step, Y = (x) => H - B - (H - T - B) * x / top;
  const band = Array.from({ length: 41 }, (_, i) => weeks * i / 40), up = band.map((w) => `${X(w).toFixed(1)} ${Y(C.usual(pet, w * 7 + 1)[1]).toFixed(1)}`), down = band.map((w) => `${X(w).toFixed(1)} ${Y(C.usual(pet, w * 7 + 1)[0]).toFixed(1)}`).reverse(), pts = []; for (let w = 0; w <= Math.floor(last); w++) pts.push([w, C.weigh(pet, w * 7 + 1)]); if (last % 1 || !pts.length) pts.push([last, C.weigh(pet, day)]);
  const on = pts[at ?? pts.length - 1] || pts.at(-1), unit = C.measure(k, step).split(' ')[1], label = (v) => C.measure(k, v).split(' ')[0], every = weeks > 60 ? 12 : weeks > 24 ? 8 : weeks > 12 ? 4 : 2, g = [];
  for (let v = step; v <= top + 1e-6; v += step) g.push(line('grid', `M${L} ${Y(v).toFixed(1)}H${W - R}`), svg('text', { x: W - R + 8, y: (Y(v) + 4).toFixed(1) }, C.measure(k, v).endsWith(unit) ? label(v) : C.measure(k, v)));
  for (let w = 0; w <= weeks; w += every) g.push(line('grid', `M${X(w).toFixed(1)} ${T}V${H - B}`), svg('text', { x: X(w).toFixed(1), y: H - 8, 'text-anchor': w ? 'middle' : 'start' }, w ? w + ' 週' : '剛來'));
  const el = h('div.chart', { key: 'chart' }, svgBox(W, H, line('band', `M${up.join('L')}L${down.join('L')}Z`), ...g, line('base', `M${L} ${H - B}H${W - R}`), line('line', 'M' + pts.map(([w, x]) => `${X(w).toFixed(1)} ${Y(x).toFixed(1)}`).join('L')), line('cross', `M${X(on[0]).toFixed(1)} ${T}V${H - B}`), svg('circle', { class: 'dot', cx: X(on[0]).toFixed(1), cy: Y(on[1]).toFixed(1), r: 5 })));
  const find = (e) => { const r = el.firstChild.getBoundingClientRect(), w = ((e.clientX - r.left) / r.width * W - L) / (W - L - R) * weeks; let best = 0; pts.forEach((p, i) => { if (Math.abs(p[0] - w) < Math.abs(pts[best][0] - w)) best = i; }); onpick(best); };
  Object.assign(el, { onpointerdown: (e) => { el.setPointerCapture?.(e.pointerId); find(e); }, onpointermove: (e) => { if (e.buttons || e.pointerType === 'mouse') find(e); } }); return { el, on, pts };
}
const nice = (x) => { const p = 10 ** Math.floor(Math.log10(x)), m = x / p; return (m > 5 ? 10 : m > 2 ? 5 : m > 1 ? 2 : 1) * p; };
export function growth(app, d, get) {
  return app.page((v) => {
    let at = null; v.el.classList.add('pet-growth');
    v.draw(() => {
      const pet = get(); if (!pet) return away(v); const k = pet.data.k, K = C.KINDS[k], day = C.days(pet, d.now), S = pet.data.sum || {}, tz = pet.data.tz, { el, on, pts } = chart(pet, day, at, (i) => { if (i !== at) { at = i; v.redraw(); } }), live = at == null || at === pts.length - 1, log = d.log(pet.id).filter((x) => C.dayOf(x.made, tz) > (S.d ?? -1)), n = (a) => (S.n?.[a] || 0) + log.filter((x) => x.data.a === a).length, hab = Object.entries(S.hab || {}).sort((a, b) => a[1] - b[1]); v.title('成長', { sub: d.name(pet) });
      const came = md(C.dayOf(pet.made, tz), tz);
      return [
        h('header.pet-big', { key: 'big' }, h('small', live ? '現在' : on[0] ? `來的第 ${Math.round(on[0])} 週` : '剛來的時候'), h('b', C.measure(k, on[1])), h('span', C.sizeWord(k))),
        el, h('p.pet-key', { key: 'key' }, h('i'), `淺色是同樣大的${K.name}通常${k === 'fish' ? '多長' : k === 'plant' ? '多高' : '多重'}`),
        section('一路上', { key: 'facts' }, h('dl.pet-facts', [[k === 'plant' ? '種下的日子' : '來的那天', `${came.y} 年 ${came.m} 月 ${came.d} 日`], ['一起過了', `${day} 天`], [k === 'plant' ? '種了多久' : '現在', C.ageText(pet, d.now)], ...C.ACTS.map((a) => [C.verb(k, a), n(a) + ' 次'])].map(([a, b]) => h('div', { key: a }, h('dt', a), h('dd', b))))),
        section(k === 'plant' ? '它的樣子' : '學會的事', { key: 'hab' }, hab.length ? h('ul.pet-habits', hab.map(([id, dd]) => { const t = md(dd, tz); return h('li', { key: id }, h('p', C.habitText(pet, id)), h('small', `${t.m} 月 ${t.d} 日`)); })) : h('p.pet-none', k === 'plant' ? '照顧一陣子，它會慢慢長出自己的樣子。' : `你們怎麼照顧${K.it}，${K.it}就會學成什麼樣子。過幾天再來看。`))
      ];
    });
  });
}

// ---------- 佈置 ----------
export function things(app, d, get) {
  return app.page((v) => {
    v.el.classList.add('pet-things');
    v.draw(() => {
      const pet = get(); if (!pet) return away(v); const k = pet.data.k, day = C.days(pet, d.now); v.title('佈置', { sub: d.name(pet) });
      const put = async (key, id, n) => { if (pet.data[key] === id) return; try { await d.put(pet, { [key]: id }); } catch (e) { if (e.code === 'CONFLICT') app.toast(`${d.who(e.item?.editor)}剛剛也換了，現在是${n(e.item?.data[key])}`); else app.stage.fail(e); } };
      const shelf = (title, key, all, draw) => { const name = (id) => all.find((x) => x[0] === id)?.[1] || ''; return section(title, { key }, h('div.pet-goods', { role: 'radiogroup', 'aria-label': title, class: key }, all.map(([id, n, need]) => { const left = need - day; return h('button', { key: id, role: 'radio', 'aria-checked': String(pet.data[key] === id), disabled: left > 0, 'aria-label': left > 0 ? `${n}，再 ${left} 天` : n, onclick: () => put(key, id, name) }, draw(id), h('span', n), h('small', left > 0 ? `再 ${left} 天` : pet.data[key] === id ? '用著' : '')); }))); };
      return [shelf('房間', 'room', C.ROOMS, (id) => room(id, 150, 104)), shelf(C.nookWord(k), 'bed', C.NOOKS[k], (id) => nook(k, id, 100, 74)), shelf('玩具', 'toy', TOYS[k], (id) => toy(id, 100, 74)), h('p.pet-none', { key: 'why' }, '一起過的日子到了，東西就會多出來。')];
    });
  });
}

// ---------- 用清單照顧 ----------
/** 不看畫面也能養：狀態寫成字，五件事一行一件 */
export function plain(app, d, get, care) {
  return app.page((v) => {
    v.el.classList.add('pet-plain'); const timer = setInterval(() => v.redraw(), 60000); v.on(() => clearInterval(timer));
    v.draw(() => {
      const pet = get(); if (!pet) return away(v); const k = pet.data.k, log = d.log(pet.id), s = d.feel(pet), day = C.days(pet, d.now), want = C.wants(s), it = C.KINDS[k].it, toys = C.owned(TOYS[k], day); v.title(d.name(pet), { sub: '用清單照顧' });
      const last = (a) => { const x = [...log].reverse().find((q) => q.data.a === a); return x ? `${d.who(x.author)}，${time.ago(x.made)}` : '還沒有人做過'; }, go = (a, t) => { const text = care(pet, a, t); if (text) app.toast(text.replace(/。$/, '')); };
      const play = async () => { const id = toys.length > 1 ? await app.stage.choose({ title: '玩哪一個', items: toys.map(([id, n]) => ({ id, title: n })), value: pet.data.toy }) : toys[0][0]; if (id) go('play', id); };
      return [h('p.pet-say', { key: 'say', role: 'status' }, C.say(pet, s, d.now)), section('現在', { key: 'now' }, list(C.scales(k, s).map((q, i) => row({ key: i, title: ['飽足', '乾淨', '心情', '精神'][i], value: q.say })))),
        section(`照顧${it}`, { key: 'do' }, list(C.ACTS.map((a) => row({ key: a, lead: h('span.pet-lead', object(k, a, { toy: toys[0][0], bed: pet.data.bed }, 52, 42)), title: C.verb(k, a), tag: want === a ? '現在想要' : null, sub: last(a), chevron: false, onclick: () => (a === 'play' ? play() : go(a)) })), row({ key: 'pet', lead: h('span.pet-lead', icon('hand')), title: k === 'fish' ? '打招呼' : `摸摸${it}`, sub: last('pet'), chevron: false, onclick: () => go('pet') }))),
        section('今天', { key: 'today' }, h('div.pet-lines', C.page(pet, log, C.dayOf(d.now, pet.data.tz), d.now, d.who.bind(d)).map((x, i) => h('p', { key: i }, x))))];
    });
  });
}

// ---------- 存成圖片 ----------
/** 一張明信片：現在的樣子、名字、第幾天、今天的日記 */
export async function postcard(app, d, pet, view) {
  const { save } = await import('../../social/media.mjs'), src = view.photo(), W = 1080, H = 1350, c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W; c.height = H; const serif = getComputedStyle(view.el).getPropertyValue('--serif') || 'serif', day = C.days(pet, d.now), t = md(C.dayOf(d.now, pet.data.tz), pet.data.tz);
  g.fillStyle = '#FBF7EE'; g.fillRect(0, 0, W, H); const k = Math.min(W / src.width, 860 / src.height), w = src.width * k, y = 70; g.drawImage(src, (W - w) / 2, y, w, src.height * k); const base = y + src.height * k + 96;
  g.fillStyle = '#33302B'; g.textAlign = 'left'; g.font = `700 76px ${serif}`; g.fillText(d.name(pet), 84, base, 660); g.textAlign = 'right'; g.font = `500 30px ${serif}`; g.fillStyle = '#6A6358'; g.fillText(`第 ${day} 天`, W - 84, base - 6); g.textAlign = 'left'; g.fillText(`${C.breed(pet)}，${C.ageText(pet, d.now)}，${C.measure(pet.data.k, C.weigh(pet, day))}`, 86, base + 54);
  g.strokeStyle = '#D9D0BD'; g.lineWidth = 2; g.fillStyle = '#46413A'; g.font = `500 32px ${serif}`; const text = C.page(pet, d.log(pet.id), C.dayOf(d.now, pet.data.tz), d.now, (p) => app.room.nameOf(p)).join('') || C.say(pet, d.feel(pet), d.now), lines = ['']; for (const ch of text) { if (g.measureText(lines.at(-1) + ch).width > W - 172 && !'，。、'.includes(ch)) lines.push(''); lines[lines.length - 1] += ch; }
  lines.slice(0, 4).forEach((s, i) => { const yy = base + 128 + i * 56; g.fillText(i === 3 && lines.length > 4 ? s.slice(0, -1) + '…' : s, 86, yy); g.beginPath(); g.moveTo(84, yy + 16); g.lineTo(W - 84, yy + 16); g.stroke(); }); g.textAlign = 'right'; g.font = `500 26px ${serif}`; g.fillStyle = '#7A7264'; g.fillText(`${t.y} 年 ${t.m} 月 ${t.d} 日`, W - 84, H - 54);
  const b = await new Promise((r) => c.toBlob(r, 'image/png')); await save(b, `${d.name(pet)}第${day}天.png`, 'image/png');
}
