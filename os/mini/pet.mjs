// 共同寵物：大家一起養的一隻（最多六隻）。畫面像一本觀察手冊：上面是牠現在的樣子，中間是量出來的狀態，
// 下面一塊架子，放著照顧牠的五樣東西。餓了、長大了、學會什麼都是從時間和紀錄算出來的（pet/care.mjs），放著不管也不會出事。
//   pet 一隻 · care 誰在什麼時候做了什麼
import { h, icon, avatar, btn, css, time } from '../social/kit.mjs';
import { View } from './pet/view.mjs';
import { Den, MOST } from './pet/den.mjs';
import { object, toy as toyShot } from './pet/shelf.mjs';
import { TOYS } from './pet/motion.mjs';
import { plate, adopt, naming, diary, growth, things, plain, postcard, curve } from './pet/pages.mjs';
import { nudge } from './farm/nudge.mjs';
import * as C from './pet/care.mjs';

const GLYPH = { eat: 'utensils', wash: 'bath', play: 'sparkles', walk: 'footprints', sleep: 'moon', pet: 'hand' };

export default {
  async open(app, item) {
    await css(import.meta.url, './pet.css');
    const d = new Den(app), hello = d.now; let cur = null, view = null, busy = null, tray = false, word = '', wordT = 0, shown = '', played = '', v0 = null, rub = { t: 0, sent: 0, last: 0 };
    const gone = item && !d.pet(item); if (item && !gone) cur = item;
    const now = () => d.pet(cur) || d.pets[0] || null, name = (p) => d.name(p);
    /** 說一句話，過幾秒換回原來那句 */
    const tell = (text) => { word = text; clearTimeout(wordT); wordT = setTimeout(() => { word = ''; v0?.redraw(); }, 4200); v0?.redraw(); };

    /** 演出來。who 是誰做的；自己正在做事的時候不打斷，只說一聲 */
    const perform = async (pet, a, t, who) => {
      if (busy?.who === app.me && who !== app.me) { tell(d.who(who) + '也' + C.doing(pet.data.k, a, name(pet), t)); return; }
      const mine = (busy = { a, toy: t, who, pet: pet.id }); word = ''; v0?.redraw(); if (view) await view.play(a, t); else await new Promise((r) => setTimeout(r, 2400)); if (busy === mine) { busy = null; v0?.redraw(); }
    };
    /** 照顧牠。回傳一句話（清單那一頁拿來唸），牠不想要的時候不記 */
    const care = (pet, a, t) => {
      const k = pet.data.k, list = d.log(pet.id), s = d.feel(pet), again = busy?.a === a && busy.who === app.me && busy.toy === t; if (again) return '';
      if (!C.counts(a, s, list, d.now)) {
        if (a === 'eat' || a === 'wash') { const x = [...list].reverse().find((q) => q.data.a === a), other = x && x.author !== app.me && d.now - x.made < 6 * C.HOUR; const text = (other ? `${d.who(x.author)}${time.ago(x.made)}才${C.verb(k, a)}過。` : '') + C.nah(k, a); tell(text); return text; }
        if (a === 'sleep') { const text = '已經睡了，小聲一點。'; tell(text); return text; } perform(pet, a, t, app.me); return C.doing(k, a, name(pet), t);
      }
      d.care(pet, a, t).catch((e) => app.stage.fail(e)); perform(pet, a, t, app.me); return '你' + C.doing(k, a, name(pet), t);
    };
    /** 手指在牠身上：對方那邊看得到；摸得夠久才算一次 */
    const stroke = (part, t) => {
      const pet = now(); if (!pet) return; const at = performance.now(); rub.t += Math.min(300, at - rub.last); rub.last = at; if (at - rub.sent > 3600 && rub.t > 260) { rub.sent = at; d.feelHand(pet, part, t).catch(() => {}); }
      if (rub.t > 1500) { rub.t = 0; if (C.counts('pet', d.feel(pet), d.log(pet.id), d.now)) d.care(pet, 'pet').catch(() => {}); }
    };

    app.page((v) => {
      v0 = v; v.el.classList.add('pet-home'); const box = h('div.pet-scene', { key: 'scene', keep: true }); let timer = 0, seenHand = hello;
      try { view = new View({ pet: stroke, off: () => { rub.t = 0; } }); box.append(view.el); } catch { view = null; }
      // 高度照這一頁有多高分：上面給牠，下面看得到狀態
      const fit = () => { const H = v.body.clientHeight; if (H) box.style.height = Math.round(Math.max(236, Math.min(H * .47, 420))) + 'px'; }, ro = new ResizeObserver(fit); ro.observe(v.body);
      const tick = () => { timer = setTimeout(() => { if (!document.hidden) v.redraw(); tick(); }, 60000 - (d.now % 60000) + 60); }; tick();
      v.on(() => { clearTimeout(timer); clearTimeout(wordT); ro.disconnect(); view?.end(); view = null; }); v.onHide(() => { tray = false; view?.visible(false); }); v.onShow(() => { view?.visible(true); v.redraw(); });
      const pick = (id) => { cur = id; tray = false; busy = null; word = ''; v.redraw(); };
      const home = (kind) => adopt(app, d, kind, (id) => { pick(id); });

      v.right(app.more(() => { const p = now(); return [
        p && { icon: 'list-checks', label: '用清單照顧', run: () => plain(app, d, () => now(), care) }, p && { icon: 'pencil', label: p.title ? '換名字' : '取名字', run: () => naming(app, d, p) },
        p && d.pets.length < MOST && { icon: 'plus', label: '再帶一隻回家', run: () => home() }, p && view && { icon: 'image', label: '存成圖片', run: app.run(() => postcard(app, d, p, view)) },
        p && { icon: 'bell', label: '每天提醒一次', run: () => nudge(app) }, p && app.lead && { icon: 'house', label: '幫牠找新家', bad: true, run: () => leave(p) }]; }));
      const leave = async (p) => {
        const n = name(p); if (!await app.stage.confirm({ title: `幫${p.title || '牠'}找新家？`, text: `${n}會離開這裡，日記也會一起收走。三十天內可以接回來。`, ok: '送牠去', danger: true })) return;
        try { await d.s.drop(p.id); cur = null; app.toast(n + '去新家了', { action: { label: '接回來', run: () => d.s.restore(p.id).then(() => pick(p.id), (e) => app.stage.fail(e)) }, ms: 9000 }); } catch (e) { app.stage.fail(e); }
      };

      v.draw(() => {
        const pet = now(); v.title('共同寵物', { sub: app.room.title }); v.el.classList.toggle('first', !pet);
        if (!pet) { view?.visible(false); v.foot(); return plate(home, { gone }); }
        const k = pet.data.k, list = d.log(pet.id), s = C.feel(pet, list, d.now), day = C.days(pet, d.now), key = [pet.id, pet.data.c, pet.data.room, pet.data.bed, pet.data.toy].join(), g = Math.round(C.grown(k, day) * 40) / 40;
        if (view) { view.visible(!document.hidden && v.el.isConnected); if (key + g !== shown) { shown = key + g; view.show({ kind: k, coat: pet.data.c, seed: pet.data.s, g, room: pet.data.room, bed: pet.data.bed, toy: pet.data.toy, hour: () => C.hourOf(d.now, pet.data.tz) }).catch(() => {}); } view.state({ asleep: s.asleep && busy?.a !== 'pet' && (!busy || busy.a === 'sleep'), sulk: s.sulk && !busy, rest: s.rest, happy: s.happy, full: s.full, clean: s.clean, wait: C.waiting(pet, s, d.now) }); }
        d.settle(pet); d.keep(pet);
        // 別人剛剛做的事、別人的手
        const x = d.fresh(pet, hello - 60000); if (x && x.id !== played) { played = x.id; if (x.data.a !== 'pet') queueMicrotask(() => perform(pet, x.data.a, x.data.v, x.author)); }
        const m = d.hand(pet, seenHand); if (m) { seenHand = m.at; const [part, t] = String(m.v).split(':').map(Number); if (view && Number.isFinite(part)) view.other(part, t || .5, avatar(app.room.person(m.p), 28, { plain: true })); tell(d.who(m.p) + (rub.last && performance.now() - rub.last < 4000 ? '也' : '') + C.doing(k, 'pet', name(pet))); }
        const say = busy ? d.who(busy.who) + C.doing(k, busy.a, name(pet), busy.toy) + '。' : word || C.say(pet, s, d.now), want = busy ? null : C.wants(s);
        v.foot(shelf(pet, s, want, day));
        return [box, view ? null : h('p.pet-flat', '這台裝置畫不出牠的樣子，下面照樣可以照顧牠。'), tabs(pet, home), head(pet, day), h('p.pet-say', { key: 'say', role: 'status' }, say), slips(pet), scales(k, s), today(pet, list, day), cards(pet, list, day)];
      });

      /** 書邊的索引標籤：一隻一張 */
      const tabs = (pet, add) => { const all = d.pets; return all.length < 2 ? null : h('nav.pet-tabs', { key: 'tabs', 'aria-label': '換一隻看' }, all.map((p) => h('button', { key: p.id, class: p.id === pet.id && 'on', 'aria-current': p.id === pet.id ? 'true' : undefined, 'aria-label': name(p), onclick: () => pick(p.id) }, h('span', (p.title || C.KINDS[p.data.k].name).slice(0, 3)))), all.length < MOST ? h('button.add', { key: 'add', 'aria-label': '再帶一隻回家', onclick: () => add() }, h('span', icon('plus'))) : null); };
      const head = (pet, day) => h('header.pet-head', { key: 'head' }, h('h2', { class: !pet.title && !d.ideas(pet).length && 'none' }, name(pet)), h('span', `第 ${day} 天`), h('p', [C.breed(pet), C.ageText(pet, d.now), C.measure(pet.data.k, C.weigh(pet, day))].join('，')));
      /** 名字還沒定：誰想叫牠什麼 */
      const slips = (pet) => {
        const me = app.me, all = d.ideas(pet).filter((q) => q.who.includes(me) || d.mine(pet) !== pet.title || !pet.title), late = (q) => d.now - q.at > C.DAY, say = app.run((text) => d.call(pet, text)); if (!all.length) return pet.title ? null : h('p.pet-slip.bare', { key: 'slips' }, h('span', `${C.KINDS[pet.data.k].it}還沒有名字。`), btn('取名字', () => naming(app, d, pet), { small: true }));
        return h('div.pet-slips', { key: 'slips' }, all.map((q) => { const own = q.who.includes(me); return h('p.pet-slip', { key: q.text }, h('span', own ? (all.length > 1 ? '你想叫' : '你想叫牠') : d.who(q.who[0]) + (pet.title ? '想改叫' : '想叫牠'), h('b', q.text), own && app.room.people.length > 1 ? '，等別人也說好' : ''), own ? (late(q) ? btn('就這樣叫', app.run(() => d.decide(pet, q.text)), { small: true }) : null) : btn('就叫這個', () => say(q.text), { small: true }), own ? btn('換一個', () => naming(app, d, pet), { small: true, kind: 'text' }) : pet.title ? btn('不用', () => say(pet.title), { small: true, kind: 'text' }) : btn('我有別的', () => naming(app, d, pet), { small: true, kind: 'text' })); }));
      };
      /** 四把尺 */
      const scales = (k, s) => h('div.pet-scales', { key: 'scales' }, C.scales(k, s).map((q, i) => h('div.pet-scale', { key: i, class: q.v < .3 && 'low', role: 'meter', 'aria-label': q.say, 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(q.v * 100) }, h('span', q.lo), h('i', h('b', { style: { transform: `translateX(${(q.v * 100).toFixed(1)}%)` } })), h('span', q.hi))));
      /** 今天的二十四小時：線上面是我，線下面是別人，灰的是牠睡覺的時候 */
      const today = (pet, list, day) => {
        const tz = pet.data.tz, from = C.startOf(C.dayOf(d.now, tz), tz), ev = list.filter((x) => x.made >= from), at = (t) => Math.max(0, Math.min(1, (t - from) / C.DAY)), lane = (mine) => { let last = -1; return ev.filter((x) => (x.author === app.me) === mine).map((x) => { const p = Math.max(at(x.made), last + .062); last = p; return h('i', { key: x.id, style: { left: Math.min(p, .99) * 100 + '%' }, class: mine ? 'me' : 'you', title: `${time.clock(x.made)} ${d.who(x.author)}` }, icon(GLYPH[x.data.a] || 'heart')); }); }, others = [...new Set(ev.filter((x) => x.author !== app.me).map((x) => x.author))], page = C.page(pet, list, C.dayOf(d.now, tz), d.now, d.who.bind(d));
        return h('section.pet-today', { key: 'today' }, h('h3', '今天'),
          h('div.pet-day', { 'aria-hidden': 'true' }, h('small.me', '你'), h('small.you', others.length === 1 ? app.room.nameOf(others[0]) : app.room.direct ? app.room.nameOf(app.room.others[0]?.id) : '大家'), h('div.line', C.naps(pet).map(([a, b], i) => h('u', { key: 'n' + i, style: { left: a / 24 * 100 + '%', width: (b - a) / 24 * 100 + '%' } })), h('em', { style: { left: at(d.now) * 100 + '%' } }), lane(true), lane(false)), h('div.hours', [0, 6, 12, 18, 24].map((n) => h('span', { style: { left: n / 24 * 100 + '%' } }, String(n))))),
          h('div.pet-lines', page.length ? page.map((q, i) => h('p', { key: i }, q)) : h('p.none', day === 1 ? '第一天，慢慢來。' : '今天還沒有人來過。')));
      };
      const cards = (pet, list, day) => h('nav.pet-cards', { key: 'cards' },
        h('button', { onclick: () => diary(app, d, () => d.pet(pet.id)) }, h('span.leaf', h('b', String(day)), h('i'), h('i'), h('i')), h('span', '日記')),
        h('button', { onclick: () => growth(app, d, () => d.pet(pet.id)) }, h('span.graph', curve(pet, day)), h('span', '成長')),
        h('button', { onclick: () => things(app, d, () => d.pet(pet.id)) }, h('span.stuff', toyShot(pet.data.toy, 72, 56)), h('span', '佈置')));
      /** 架子：五樣東西。最想要的那一樣會往前站一點 */
      const shelf = (pet, s, want, day) => {
        const k = pet.data.k, toys = C.owned(TOYS[k], day), take = (a) => { if (a === 'play' && toys.length > 1) { tray = !tray; v.redraw(); return; } tray = false; care(pet, a, a === 'play' ? toys[0][0] : undefined); v.redraw(); };
        return h('div.pet-shelf', { key: 'shelf', role: 'group', 'aria-label': '照顧牠', onkeydown: (e) => { if (e.key === 'Escape' && tray) { e.stopPropagation(); tray = false; v.redraw(); } } },
          tray ? h('div.pet-tray', { key: 'tray', role: 'group', 'aria-label': '玩哪一個' }, toys.map(([id, n]) => h('button', { key: id, onclick: () => { tray = false; care(pet, 'play', id); v.redraw(); } }, toyShot(id, 84, 66), h('span', n)))) : null,
          h('div.pet-rack', C.ACTS.map((a) => h('button', { key: a, class: [want === a && 'want', busy?.who === app.me && busy.a === a && 'out'], 'aria-expanded': a === 'play' && toys.length > 1 ? String(tray) : undefined, 'aria-label': C.verb(k, a) + (want === a ? '，牠現在想要' : ''), onclick: () => take(a) }, object(k, a, { toy: toys.some((q) => q[0] === pet.data.toy) ? pet.data.toy : toys[0][0], bed: pet.data.bed }, 70, 55), h('span', C.verb(k, a))))));
      };
    });
    if (d.pets.length) nudge.keep(app);
  },
  brief(app) { const d = new Den(app), p = d.pets[0]; if (!p) return '還沒有動物'; const s = d.feel(p), w = C.wants(s); return `${d.name(p)}，第 ${C.days(p, d.now)} 天` + (s.asleep ? '，睡著了' : w ? `，想${C.verb(p.data.k, w)}` : ''); },
};
