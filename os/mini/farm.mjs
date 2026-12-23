// 像素農場：一塊田，大家一起種。不在的時候也會長；別人來澆過水，收成會多一個。
//
// 資料（伺服器寫，這裡只叫函式）：farm/farm 一塊田（倉庫、會種什麼、擺設）、farm/plot 一格一筆、farm/log 做過的事。
//   warmth_link_farm_start／farm_work／farm_trade／farm_place。時間與公式在 farm-data.mjs，一律用 store.now()。
// 操作：點一格就做那一格該做的事；左右滑一次做很多格；底下那顆按鈕做「現在最該做的」整批。
import { h, btn, chips, css, empty, icon, iconBtn, list, row, section, time } from '../social/kit.mjs';
import { cache, pid } from '../social/net.mjs';
import { lockBar, locked, oops } from './parts.mjs';
import { CROPS, FOOD_NAMES, SEASONS, SIZES, TRADES, look, monthAt, seasonOf, span } from './farm-data.mjs';
import { decoPix } from './farm-draw.mjs';
import { farmScene } from './farm-scene.mjs';
import { petBust } from './pet-draw.mjs';
import { petMood, petSpec } from './pet-state.mjs';
import { toneAt } from './pet-scene.mjs';
import { act, beside, farmOf, pixel, seasonNow, thingPix, zone } from './pet-kit.mjs';
import { thing } from './things.mjs';

await css(import.meta.url, './pet.css'); await css(import.meta.url, './farm.css');
const DOES = { till: '翻土', plant: '播種', water: '澆水', pick: '收成', clear: '鏟掉' }, DID = { till: '翻了', plant: '種了', water: '澆了', pick: '收了', clear: '清了' };
const TOOL = { till: 'potato', plant: 'seed', water: 'dew', pick: 'carrot', clear: 'spinach' };
const NEW = { data: { size: 12, barn: {}, know: {}, own: {}, place: {}, got: 0 } };

export default {
  open(app) {
    const s = app.store, me = pid(), mem = cache('farm.seed.' + app.room.id), near = beside(app, 'pet', () => v?.redraw?.()); let v = null, placing = null, busy = false, last = null;
    const farm = () => farmOf(s), data = () => farm()?.data || NEW.data, month = () => monthAt(data().tz, s.now()), plots = () => new Map(s.list('plot').map((p) => [+p.slot, p]));
    const seeds = () => Object.keys(CROPS).filter((k) => CROPS[k].months.includes(month()) && (CROPS[k].free || data().know?.[k]));
    const seed = () => { const l = seeds(), k = mem.get(); return l.includes(k) ? k : l[0]; };
    const kind = (i, m = plots()) => { const p = m.get(i); if (!p?.state) return 'till'; if (p.state === 'till') return 'plant'; const g = look(p.data, s.now()); return g.ripe ? 'pick' : g.dry ? 'water' : null; };
    const jobs = () => { const m = plots(), o = { pick: [], water: [], plant: [], till: [] }; for (let i = 0; i < data().size; i++) { const k = kind(i, m); if (k) o[k].push(i); } return o; };
    const fail = oops(app, () => v.redraw());

    async function work(k, cells, crop = k === 'plant' ? seed() : null) {
      if (locked(app)) { app.toast('你們現在不是好友，只能看'); return; } if (busy) return; busy = true;
      const m = plots(), crops = Object.fromEntries(cells.map((i) => [i, m.get(i)?.data.crop]));
      try {
        if (!farm()) await act('farm_start', { p_room: app.room.id, p_zone: zone() }, s);
        const r = await act('farm_work', { p_room: app.room.id, p_act: k, p_cells: cells, p_crop: crop }, s); last = newest()?.id + '|' + newest()?.data.n; scene.play(k, r.did, crops); scene.draw();
        if (!r.did.length) { app.toast('剛剛已經有人做好了'); return; }
        if (k === 'pick') { const l = Object.entries(r.got), n = l.reduce((x, [, y]) => x + y, 0); app.toast('收成' + (l.length === 1 ? CROPS[l[0][0]].name : '') + ' ' + n + ' 個' + (r.wider ? '，田變大了' : r.extra ? '，互相澆水多了 ' + r.extra + ' 個' : '')); }
      } catch (e) { fail(e); } finally { busy = false; }
    }
    const tell = (i) => { const p = plots().get(i); if (p?.state !== 'grow') return; const g = look(p.data, s.now()), mine = p.data.by === me; app.toast(CROPS[p.data.crop].name + '，再 ' + span(g.left), { action: (mine || app.lead) && !locked(app) ? { label: '鏟掉', run: async () => { if (await app.stage.confirm({ title: '鏟掉' + CROPS[p.data.crop].name + '？', text: '還沒收成的會不見。', ok: '鏟掉', danger: true })) work('clear', [i]); } } : null, ms: 3200 }); };
    const place = async (spot, key) => { try { await act('farm_place', { p_room: app.room.id, p_spot: spot, p_key: key }, s); scene.draw(); } catch (e) { fail(e); } };
    const onspot = (i, anchor) => {
      if (placing) { const k = placing; placing = null; place(i, k); v.redraw(); return; }
      const k = data().place?.[i]; if (!k || locked(app)) return; const t = TRADES.find((x) => x.k === k);
      app.stage.menu(anchor, [{ icon: 'move', label: '換位置', run: () => { placing = k; v.redraw(); } }, { icon: 'archive', label: '收起' + t.name, run: () => place(i, null) }]);
    };
    const scene = farmScene({
      now: () => s.now(), label: '農場', kind: (i) => (locked(app) ? null : kind(i)), onwork: (k, c) => work(k, c), ontell: tell, onspot, onpet: () => app.open('pet'),
      get: () => { const p = near.store.list('pet')[0], m = p && petMood(p.data, s.now()); return { size: data().size, plots: plots(), place: data().place, season: farm() ? seasonOf(month()) : seasonNow(s.now()), placing, pet: p && { spec: petSpec(p), mood: m.face, asleep: m.face === 'sleep' } }; }
    });
    const newest = () => s.list('log', { sort: (a, b) => b.changed - a.changed })[0];

    app.page((view) => {
      v = view; v.el.classList.add('mpt', 'mfm'); v.on(() => scene.stop());
      const bar = () => v.el.classList.toggle('lit', toneAt(s.now()) !== 'night'); bar();
      v.body.addEventListener('scroll', () => v.el.classList.toggle('stuck', v.body.scrollTop > 130), { passive: true });
      const beat = setInterval(() => { if (!document.hidden) { bar(); v.redraw(); } }, 60000); v.on(() => clearInterval(beat));
      last = newest() && newest().id + '|' + newest().data.n;
      v.on(s.on(() => { const l = newest(), k = l && l.id + '|' + l.data.n; if (l && last !== null && k !== last && l.author !== me) app.toast(app.room.nameOf(l.author) + '剛剛' + DID[l.slot] + (l.slot === 'pick' ? '一批' : '田')); last = k || ''; }));
      v.draw(() => {
        const f = farm(), d = data(), j = jobs(), n = s.now(), lk = locked(app);
        setTimeout(() => scene.draw()); v.title(f?.title || '像素農場', { sub: SEASONS[f ? seasonOf(month()) : seasonNow(n)] + '天・' + month() + ' 月' });
        v.right(app.more(() => [f && { icon: 'pencil', label: '幫田取名', run: rename }, f && { icon: 'history', label: '田誌', run: () => journal(app) }], { share: () => f }));
        const k = ['pick', 'water', 'plant', 'till'].find((x) => j[x].length), sd = seed(), growing = s.list('plot', { state: 'grow' }).map((p) => ({ p, g: look(p.data, n) })).filter((x) => !x.g.ripe).sort((a, b) => a.g.left - b.g.left)[0];
        if (placing) v.foot(btn('取消', () => { placing = null; v.redraw(); }, { block: true }));
        else v.foot(!lk && h('div.mfm-foot', { class: !f && 'one' },
          f && h('button.mfm-side', { 'aria-label': '種子：' + (CROPS[sd]?.name || '沒有'), onclick: pickSeed }, sd ? thingPix(sd, 36, { max: 2 }) : icon('sprout'), h('span', '種子')),
          btn(!f ? '開始種田' : k ? DOES[k] + ' ' + j[k].length + ' 格' : growing ? '都照顧好了' : '休息一下', () => (k ? work(k, j[k]) : null), { kind: 'main', disabled: !!f && !k }),
          f && h('button.mfm-side', { 'aria-label': '倉庫', onclick: () => store() }, thingPix('box', 36, { max: 2 }), h('span', '倉庫'))));
        const head = placing ? '放在哪裡' : j.pick.length ? j.pick.length + ' 格可以收成了' : j.water.length ? j.water.length + ' 格想喝水' : growing ? '再 ' + span(growing.g.left) + '，' + CROPS[growing.p.data.crop].name + '就好了' : f ? '田空著，種點什麼吧' : '一塊還沒翻過的田';
        const l = newest(), next = SIZES.find(([at]) => at > d.got), stock = Object.entries(d.barn || {}).filter(([, c]) => c > 0);
        return [scene.el, h('div.mpt-panel', { key: 'panel' }, lockBar(app),
          h('div.mpt-now', { key: 'now' }, h('h2', head), h('p', l ? [h('span', { 'data-no-hans': '' }, l.author === me ? '你' : app.room.nameOf(l.author)), (/^\d/.test(time.ago(l.changed)) ? ' ' : '') + time.ago(l.changed) + DID[l.slot] + ' ' + l.data.n + ' 格'] : '不在的時候也會長')),
          f && h('div.so-list', { key: 'rows', style: { marginTop: '18px' } },
            row({ key: 'barn', lead: thingPix('box', 34), title: '倉庫', value: stock.length ? stock.reduce((a, [, c]) => a + c, 0) + ' 個' : '空的', onclick: () => store() }),
            row({ key: 'wide', lead: thingPix('potato', 34), title: '田地', value: next ? '再收 ' + (next[0] - d.got) + ' 個變大' : '已經最大', end: null }),
            row({ key: 'log', lead: thingPix('book', 34), title: '田誌', onclick: () => journal(app) })))];
      });
      const rename = async () => { const f = farm(), t = await app.stage.ask({ title: '幫田取名', value: f.title, placeholder: '像素農場', max: 12 }); if (t != null) s.save(f.id, { title: t }).catch(fail); };
      const store = (tab) => barn(app, { farm, tab, pets: () => near.store.list('pet'), place: (k) => { placing = k; v.redraw(); v.body.scrollTop = 0; } });
      function pickSeed() {
        const m = month(), all = Object.keys(CROPS).filter((k) => CROPS[k].months.includes(m)), have = seeds(), miss = all.filter((k) => !have.includes(k));
        const l = app.stage.sheet({ title: '種什麼', body: () => [
          h('div.mpt-foods', have.map((k) => h('button.mpt-food', { key: k, class: k === seed() && 'on', 'aria-pressed': k === seed(), onclick: () => { mem.set(k); l.close(); v.redraw(); } }, thingPix(k, 52), h('b', CROPS[k].name), h('small', CROPS[k].hours + ' 小時')))),
          miss.length > 0 && h('p.so-note', { style: { margin: '4px 0 10px' } }, '用收成換種子'),
          miss.length > 0 && h('div.mpt-foods', miss.map((k) => h('button.mpt-food.no', { key: k, onclick: () => { l.close(); store('seed'); } }, thingPix(k, 52), h('b', CROPS[k].name), h('small', CROPS[k].hours + ' 小時'))))
        ] });
      }
    });
  },
  brief(app) { const now = app.store.now(), n = app.store.list('plot', { state: 'grow' }).filter((p) => look(p.data, now).ripe).length; return n ? n + ' 格可以收成了' : ''; }
};

// ---------- 倉庫與交換 ----------
const TABS = [['barn', '收成'], ['seed', '種子'], ['food', '點心'], ['deco', '擺設'], ['home', '家具'], ['wear', '穿戴']];
let goodPix = null;   // 家具的圖在房間那一支，用到才載入
export const tradePix = (t, size) => (t.what === 'deco' ? pixel(decoPix(t.k), size, { max: 3 }) : t.what === 'wear' ? pixel(petBust({ sp: 'cat', coat: 1, stage: 1, wear: { head: t.k } }), size, { max: 2 }) : t.what === 'home' ? pixel(goodPix?.(t.k), size, { max: 3 }) : thingPix(t.k, size, { max: 3 }));
function barn(app, o) {
  const s = app.store; let tab = o.tab || 'barn';
  app.page((v) => {
    v.title('倉庫'); import('./nest-goods.mjs').then((m) => { goodPix = m.goodPix; if (v.alive) v.redraw(); }, () => {});
    v.draw(() => {
      const f = o.farm(), d = f?.data || NEW.data, stock = Object.entries(d.barn || {}).filter(([, n]) => n > 0);
      const rows = TRADES.filter((t) => t.what === tab), have = (t) => (t.what === 'seed' ? !!d.know?.[t.k] : t.what === 'food' ? d.barn?.[t.k] || 0 : d.own?.[t.k] || 0);
      const trade = (t) => app.run(async () => { await act('farm_trade', { p_room: app.room.id, p_key: t.key, p_n: 1 }, s); app.toast('換到' + t.name + (t.n > 1 ? ' ' + t.n + ' 份' : t.what === 'seed' ? '的種子' : ''), t.what === 'deco' ? { action: { label: '擺出來', run: () => { v.close(); o.place(t.k); } } } : t.what === 'home' ? { action: { label: '去佈置', run: () => app.open('nest') } } : {}); });
      const one = (t) => {
        const got = have(t), full = t.what === 'seed' ? got : got + t.n > t.most, can = Object.entries(t.need).every(([k, n]) => (d.barn?.[k] || 0) >= n), out = t.what === 'deco' && got && !Object.values(d.place || {}).includes(t.k);
        return h('div.mfm-trade', { key: t.key }, tradePix(t, 52), h('span.x', h('b', t.name, t.what === 'food' && got ? h('small', ' ' + got) : t.what === 'home' && got ? h('small', ' 有 ' + got) : null), !full && h('span.need', Object.entries(t.need).map(([k, n]) => h('i', { key: k, class: (d.barn?.[k] || 0) >= n && 'ok', 'aria-label': CROPS[k].name + ' ' + (d.barn?.[k] || 0) + '／' + n }, thingPix(k, 22, { max: 1 }), (d.barn?.[k] || 0) + '／' + n)))),
          full ? out ? btn('擺出來', () => { v.close(); o.place(t.k); }, { small: true }) : h('span.done', t.what === 'seed' ? '會種了' : t.what === 'deco' ? '擺著' : '有了') : btn('換', trade(t), { small: true, kind: can ? 'soft' : '', disabled: !can || locked(app) }));
      };
      return [h('div', { style: { padding: '2px var(--pad) 16px' } }, chips(TABS, tab, (k) => { tab = k; v.body.scrollTop = 0; v.redraw(); }, { line: true, label: '分類' })), lockBar(app),
        tab === 'barn' ? (stock.length ? h('div.mpt-shelf.mfm-stock', { key: 'stock' }, stock.map(([k, n]) => h('div', { key: k }, thingPix(k, 48, { max: 2 }), h('b', FOOD_NAMES[k]), h('small', String(n))))) : empty({ title: '還沒有收成', action: { label: '回田裡', onclick: () => v.close() } }))
          : h('div.so-list', { key: tab }, rows.map(one))];
    });
  });
}

// ---------- 田誌 ----------
function journal(app) {
  const s = app.store;
  app.page((v) => {
    v.title('田誌');
    v.draw(() => {
      const logs = s.list('log', { sort: (a, b) => b.changed - a.changed }).slice(0, 200), days = new Map(); for (const l of logs) { const k = time.dayKey(l.changed); if (!days.has(k)) days.set(k, []); days.get(k).push(l); }
      if (!logs.length) return empty({ title: '還沒有人下田', action: { label: '回田裡', onclick: () => v.close() } });
      return [...days].map(([k, l]) => section(time.day(time.fromKey(k)), { key: k }, list(l.map((x) => row({ key: x.id, lead: thingPix(x.slot === 'pick' || x.slot === 'plant' ? x.data.crop || TOOL[x.slot] : TOOL[x.slot], 30, { max: 2 }), title: [h('bdi', { 'data-no-hans': '' }, x.author === pid() ? '你' : app.room.nameOf(x.author)), DID[x.slot] + ' ' + x.data.n + ' 格'], value: time.clock(x.changed) })))));
    });
  });
}
