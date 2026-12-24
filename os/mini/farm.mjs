// 像素農場：一塊大家一起種的田。畫面是一張像素圖（farm/scene.mjs），格子上蓋著看不見的按鈕，所以手指、鍵盤和讀屏都點得到。
//   farm 一座農場（data 見 farm/sim.mjs）· plot 一格田 · log 每人每天做了什麼，和做好的菜
import { h, btn, avatar, icon, name, paint, css } from '../social/kit.mjs';
import { Scene } from './farm/scene.mjs';
import { Field, change, when } from './farm/field.mjs';
import { CROPS, DISHES, nameOf, unitOf } from './farm/crops.mjs';
import { SEASONS, SKY, skyAt, canCook } from './farm/sim.mjs';
import { good, dish, tool } from './farm/goods.mjs';
import { pix } from './farm/pix.mjs';
import { seeds, tag, shelf, recipes, serve, diary, plain, dress, said } from './farm/pages.mjs';
import { nudge } from './farm/nudge.mjs';

const WHY = { taken: (n) => n + '剛剛在這裡種了東西', wet: (n) => n + '剛澆過了', empty: (n) => n + '先收走了，在倉庫裡', young: (n) => n + '先收走了，在倉庫裡', fed: (n) => n + '剛施過肥', ripe: () => '已經熟了，直接收就好', season: () => '過了季節，這個現在種不了', busy: () => '這格正有人在忙，等一下再試', none: () => '這種種子已經沒有了' };

export default {
  async open(app, item) {
    await css(import.meta.url, './farm.css');
    const f = new Field(app), s = app.store; let seed = null, pending = 0;

    /** 做事：先讓小人走過去，再寫進去；做不了的格子最後一起說一聲 */
    const act = async (list, kind, arg = {}) => {
      if (!list.length) return; const was = f.looks(); pending++;
      scene?.perform(app.me, list.map((i) => ({ i, kind, crop: arg.crop || was.get(i)?.crop, n: kind === 'harvest' ? guess(i) : 0 })));
      try {
        const r = await f.all(list, kind, arg), no = r.filter((x) => x.no); if (!no.length) return;
        const by = no.find((x) => x.by)?.by, why = no[0].no; app.toast(WHY[why]?.(by ? app.room.nameOf(by) : '有人') || '這格現在不能這樣做'); scene?.settle();
      } catch (e) { scene?.settle(); app.stage.fail(e); } finally { pending--; v0?.redraw(); }
    };
    const guess = (i) => { const p = f.plot(i)?.data; return p?.c ? CROPS[p.c].n + (p.f ? 1 : 0) : 0; };
    let scene = null, v0 = null;

    app.page((v) => {
      v0 = v; v.el.classList.add('farm-view', 'farm-home');
      const box = h('div.farm-scene', { key: 'scene', keep: true }), grid = h('div.farm-grid', { role: 'group', 'aria-label': '田' }); box.append(grid);
      scene = new Scene(box); scene.onfit = () => cells(); let looks = new Map(), seen = null, timer = 0;
      // 會自己長、天色會變：每分鐘重算一次；看不到的時候不算
      const tick = () => { timer = setTimeout(() => { if (!document.hidden) v.redraw(); tick(); }, 60000 - (f.now % 60000) + 40); }; tick();
      v.on(() => { clearTimeout(timer); scene.stop(); scene = null; }); v.onHide(() => scene?.show(false)); v.onShow(() => scene?.show(true));

      const cells = () => { if (!scene) return; paint(grid, f.open.map((i) => { const k = looks.get(i), r = scene.rect(i); return h('button.farm-cell', { key: i, style: { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' }, 'aria-label': speak(i, k), onclick: () => tap(i) }); })); };
      const speak = (i, k) => { const row = Math.floor(i / 6), col = f.open.filter((j) => Math.floor(j / 6) === row).indexOf(i) + 1, at = `第 ${row + 1} 排第 ${col} 格，`; if (!k?.crop) return at + (seed ? '空的，種' + CROPS[seed].name : '空的，種東西'); const n = CROPS[k.crop].name; return at + n + (k.ripe ? '，可以收了' : !k.wet ? '，土乾了，澆水' : '，大約' + when(f.now + k.left, f.now) + '可以收'); };
      /** 點一格：空的就種、熟的就收、乾的就澆；都不用的時候打開牌子看 */
      const tap = async (i) => { const k = looks.get(i); if (!k) return; if (!k.crop) { const c = seed || await seeds(app, f); if (!c) return; seed = c; act([i], 'plant', { crop: c }); v.redraw(); return; } if (k.ripe) act([i], 'harvest'); else if (!k.wet && !seed) act([i], 'water'); else tag(app, f, i, (j, kind) => act([j], kind)); };
      const choose = async () => { const c = await seeds(app, f); if (c) { seed = c; v.redraw(); } };

      v.right(app.more(() => [f.farm && { icon: 'list-checks', label: '用清單照顧', run: () => plain(app, f, act, async (i) => { const c = await seeds(app, f); if (c) act([i], 'plant', { crop: c }); }) }, f.farm && { icon: 'shirt', label: '我在田裡的樣子', run: () => dress(app, f) }, f.farm && { icon: 'pencil', label: '幫農場取名字', run: rename }, { icon: 'bell', label: '每天提醒一次', run: () => nudge(app) }, { icon: 'download', label: '存成圖片', run: picture }]));
      const rename = async () => { const t = await app.stage.ask({ title: '農場的名字', value: f.farm.title, placeholder: '像素農場', max: 16 }); if (t != null) f.rename(t).catch((e) => app.stage.fail(e)); };
      const picture = app.run(async () => { const { save } = await import('../social/media.mjs'), c = scene.picture(6), b = await new Promise((r) => c.toBlob(r, 'image/png')); await save(b, (f.farm?.title || '像素農場') + '.png', 'image/png'); });

      v.draw(() => {
        const farm = f.farm, now = f.now, base = f.base; looks = f.looks(); if (seed && !CROPS[seed].seasons.includes(f.season)) seed = null;
        // 別人剛剛動過的格子：讓他的小人走過去演一遍
        const next = new Map(); for (const x of f.plots) { next.set(x.id, { ver: x.ver, data: x.data }); const old = seen?.get(x.id); if (seen && x.ver > (old?.ver || 0) && x.editor && x.editor !== app.me && now - x.changed < 40000) { const c = change(old?.data, x.data); if (c) scene.perform(x.editor, [{ i: x.pos, ...c }]); } } seen = next;
        const wears = f.wears(), active = [...app.room.people].sort((a, b) => (b.id === app.me) - (a.id === app.me) || (farm ? f.seen(b.id) - f.seen(a.id) : 0)).slice(0, 8);
        scene.update({ field: base, now, open: f.open, days: f.days, plots: looks, table: f.table.map((x) => x.data.dish), marks: seed ? f.open.filter((i) => !looks.get(i)?.crop).map((i) => [i, '#FFF3CF']) : [], people: active.map((p) => ({ id: p.id, me: p.id === app.me, look: wears.get(p.id), seen: farm ? f.seen(p.id) : 0 })) });
        cells(); v.title(farm?.title || '像素農場', { sub: farm ? `第 ${f.days} 天，${SEASONS[f.season]}，${SKY[skyAt(base, now)]}` : SEASONS[f.season] }); v.foot(...dock());
        return [box, farm ? talk() : h('div.farm-first', h('h2', '一塊空地'), h('p', '翻一翻土，就能一起種東西。', h('br'), '沒有人在的時候，田也會自己長。'))];
      });

      /** 下面那一排：四樣東西和現在最該做的一件事 */
      const dock = () => {
        if (!f.farm) return [btn('翻土', app.run(async () => { await f.start(); scene?.perform(app.me, []); }), { kind: 'main', key: 'start' })];
        const L = [...looks], ripe = L.filter(([, k]) => k.ripe).map(([i]) => i), dry = L.filter(([, k]) => k.crop && !k.ripe && !k.wet).map(([i]) => i), bare = L.filter(([, k]) => !k.crop).map(([i]) => i), egg = Object.keys(f.waiting);
        if (seed) return [h('div.farm-dock.sow', { key: 'sow' }, h('button.pick', { onclick: choose, 'aria-label': '換一種種子，現在是' + CROPS[seed].name }, pix('g' + seed, () => good(seed), 1.5), h('span', h('b', CROPS[seed].name), h('small', '點空的格子'))), bare.length > 1 && btn(`種滿 ${bare.length} 格`, () => { const c = seed; seed = null; act(bare, 'plant', { crop: c }); }, { kind: 'main', class: 'go' }), btn('好了', () => { seed = null; v.redraw(); }, { kind: bare.length > 1 ? 'text' : 'main', class: 'end' }))];
        const main = ripe.length ? ['收成', ripe.length, () => act(ripe, 'harvest')] : dry.length ? ['澆水', dry.length, () => act(dry, 'water')] : bare.length ? ['種東西', 0, choose] : egg.length ? ['撿' + nameOf(egg[0]), 0, app.run(async () => { const g = await f.collect(); if (g) app.toast('拿進倉庫了：' + Object.entries(g).map(([k, n]) => `${nameOf(k)} ${n} ${unitOf(k)}`).join('、')); })] : null;
        const cook = Object.keys(DISHES).some((d) => canCook(d, f.stock)), T = (id, label, run, dot) => h('button.tool', { key: id, onclick: run, 'aria-label': label + (dot ? '，' + dot : '') }, pix('t' + id, () => tool(id), 1.5), h('span', label), dot && h('i'));
        return [h('div.farm-dock', { key: 'dock' }, T('seed', '種子', choose), T('crate', '倉庫', () => shelf(app, f), egg.length ? '有東西可以拿' : ''), T('book', '食譜', () => recipes(app, f), cook ? '有做得出來的菜' : ''), T('log', '日誌', () => diary(app, f)),
          main ? btn(main[0] + (main[1] ? ` ${main[1]} 格` : ''), main[2], { kind: 'main', class: 'go', key: 'go' }) : null)];
      };
      /** 今天誰做了什麼；沒有的話說說田的狀況 */
      const talk = () => {
        const L = [...looks.values()], d = f.diary().find((x) => x.day === f.today), planted = L.filter((k) => k.crop), next = planted.filter((k) => !k.ripe).sort((a, b) => a.left - b.left)[0], dishes = f.table.slice(0, 2);
        return h('div.farm-talk', { key: 'talk' }, dishes.map((x) => h('button', { key: x.id, onclick: () => serve(app, f, x.id) }, pix('d' + x.data.dish, () => dish(x.data.dish), 1), h('span', h('b', x.title), '在桌上'), icon('chevron-right', 16))),
          (d?.who || []).sort((a, b) => b.at - a.at).slice(0, 4).map((w) => h('p', { key: w.pid }, avatar(app.room.person(w.pid), 28), h('span', h('b', w.pid === app.me ? '我' : name(app.room.nameOf(w.pid))), said(w.data)))),
          !planted.length ? h('p.next', { key: 'next' }, '點一格空的田，挑一包種子。') : next ? h('p.next', { key: 'next' }, CROPS[next.crop].name + '大約' + when(f.now + next.left, f.now) + '可以收') : null);
      };
    });
    // 從聊天卡片點進來：直接打開那一道菜或那一格
    if (item) queueMicrotask(() => { const x = s.get(item); if (!x) app.toast('那個已經不在了，田還在這裡。'); else if (x.data.a === 'dish') serve(app, f, x.id); else if (x.kind === 'log') diary(app, f); else if (x.kind === 'plot' && x.data.c) tag(app, f, x.pos, (j, k) => act([j], k)); });
    if (f.farm) nudge.keep(app);
  },
  brief(app) {
    const f = new Field({ store: app.store, room: app.room, me: app.me, on() {} }); if (!f.farm) return '一塊空地，等著翻土'; const L = [...f.looks().values()], ripe = L.filter((k) => k.ripe).length, dry = L.filter((k) => k.crop && !k.ripe && !k.wet).length, n = L.filter((k) => k.crop).length;
    return ripe ? `${ripe} 格可以收了` : dry ? `${dry} 格土乾了` : n ? `田裡種著 ${n} 格` : `第 ${f.days} 天`;
  }
};
