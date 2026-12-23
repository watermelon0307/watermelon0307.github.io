// 共同寵物：一打開先看到牠在做什麼；照顧牠、看牠寫的日記、換衣服、收牠找到的小東西。
//
// 資料（伺服器寫，這裡只叫函式）：pet/pet 一隻一筆、pet/day 一天一頁、pet/care 最近的紀錄。數字的公式在 pet-state.mjs。
//   warmth_link_pet_adopt／pet_care／pet_wear；改名字用 store.save（標題誰都能改）。
// 一定要成立的事：手機時間不準也沒關係（一律 store.now()）；做不到的動作先看伺服器的回答，再告訴人為什麼。
import { h, avatar, btn, css, empty, field, icon, iconBtn, input, list, row, segmented, time, broken, waiting, progress } from '../social/kit.mjs';
import { uuid, pid } from '../social/net.mjs';
import { lockBar, locked, oops } from './parts.mjs';
import { ACTS, SPECIES, STAGES, petBust } from './pet-draw.mjs';
import { FOODS, LIKES, SLOTS, THINGS, WEAR, diary, petMood, petSpec, toGrow } from './pet-state.mjs';
import { FOOD_NAMES } from './farm-data.mjs';
import { petScene, toneAt } from './pet-scene.mjs';
import { act, beside, farmOf, pixel, seasonNow, thingPix, zone } from './pet-kit.mjs';

await css(import.meta.url, './pet.css');
const DO = { feed: ['餵食', 'meal', 'eat', ['餵了', '']], play: ['陪玩', 'thread', 'play', ['陪', '玩']], wash: ['洗澡', 'bubble', 'wash', ['幫', '洗澡']], pat: ['摸摸', 'hand', 'pat', ['摸了摸', '']] };
const WHY = { full: '已經吃飽了', calm: '玩夠了，想休息', clean: '還很乾淨' };
const DAYMS = 86400000;
const daysOf = (d, now) => Math.max(1, Math.floor((now - d.born) / DAYMS) + 1);
/** 依序去掉重複、最近找到的在前 */
const finds = (d) => Object.entries(d.found || {}).sort((a, b) => b[1][0] - a[1][0]).map(([k]) => k);
const busts = new Map();
const bust = (spec, mood = 'open') => { const k = JSON.stringify([spec.sp, spec.coat, spec.stage, spec.wear, mood]); if (!busts.has(k)) busts.set(k, petBust(spec, mood)); return busts.get(k); };

export default {
  open(app, item) {
    const s = app.store, near = beside(app, 'farm', () => v?.redraw?.()); let on = item && s.get(item)?.kind === 'pet' ? item : null, v = null;
    if (item && s.get(item)?.kind === 'day') on = s.get(item).parent;
    const pets = () => s.list('pet'), pet = () => pets().find((x) => x.id === on) || pets()[0] || null;
    const farm = () => farmOf(near.store);
    app.page((view) => { v = view; home(app, view, { pets, pet, farm, near, pick: (id) => { on = id; view.redraw(); } }); });
  },
  brief(app) { const x = app.store.list('pet')[0]; return x ? x.title + '，' + petMood(x.data, app.store.now()).line : ''; }
};

// ---------- 牠的家 ----------
function home(app, v, o) {
  const s = app.store, { pet, pets } = o, me = pid(); let last = null, busy = false, draft = null;
  const fail = oops(app, () => v.redraw());
  v.el.classList.add('mpt');
  const scene = petScene({
    now: () => s.now(), label: '寵物', onpat: (n) => care('pat', null, n), onwant: () => { const w = pet() && petMood(pet().data, s.now()).want; if (w) start(w); },
    get: () => { const x = pet(), season = seasonNow(s.now()); if (!x) return { spec: draft && { sp: draft.sp, coat: draft.coat, stage: 0, wear: {}, seed: 'new' }, mood: 'open', season, shelf: [] }; const m = petMood(x.data, s.now()); return { spec: petSpec(x), mood: m.face, want: locked(app) ? null : m.want, asleep: m.face === 'sleep', season, shelf: finds(x.data) }; }
  });
  v.on(() => scene.stop());
  // 頂列疊在牆上：牆是亮的用深字、晚上用淺字；捲上去之後換成一般的底
  const bar = () => { v.el.classList.toggle('lit', toneAt(s.now()) !== 'night'); };
  v.body.addEventListener('scroll', () => v.el.classList.toggle('stuck', v.body.scrollTop > scene.el.offsetHeight - 110), { passive: true }); bar();
  const beat = setInterval(() => { if (!document.hidden) { bar(); v.redraw(); } }, 60000); v.on(() => clearInterval(beat));   // 肚子餓、天色：一分鐘看一次就夠

  // 對方剛剛照顧了牠：馬上看得到
  v.on(s.on(() => { const x = pet(); if (!x) return; const l = x.data.last, k = l && x.id + l.at; if (last && k && k !== last.k && last.id === x.id && l.p !== me) { const [, , a, t] = DO[l.a]; scene.act(a); app.toast(app.room.nameOf(l.p) + t.join(x.title)); } last = { id: x.id, k: k || 'none' }; }));
  { const x = pet(); last = x && { id: x.id, k: x.data.last ? x.id + x.data.last.at : 'none' }; }

  async function care(a, food, n = 1) {
    const x = pet(); if (!x || busy) return; if (locked(app)) { app.toast('你們現在不是好友，只能看'); return; }
    busy = a !== 'pat'; const t0 = performance.now(); if (a !== 'pat') scene.act(DO[a][2], { food });
    try {
      const r = await act('pet_care', { p_pet: x.id, p_act: a, p_food: food || null, p_n: n }, s, o.near.store);
      last = { id: x.id, k: x.id + pet()?.data.last?.at };
      if (!r.done) { scene.act('no'); app.toast(WHY[r.why] || '牠現在不需要'); return; }
      if (r.grew || r.found) { setTimeout(() => { if (v.alive && app.stage.top === v) r.grew ? grew(app, pet()) : found(app, r.found, x); }, Math.max(0, (ACTS[DO[a][2]] || 0) - (performance.now() - t0))); return; }   // 等牠吃完、玩完再打開
      const said = [r.liked && '是牠最愛的', r.both && '今天你們都來過', !r.both && r.turn && '輪流照顧，多一點親密', r.away && '牠等了你們很久'].filter(Boolean)[0];
      if (said && a !== 'pat') app.toast(said);
    } catch (e) { scene.act('no'); fail(e); } finally { busy = false; }
  }
  const start = (a) => (a === 'feed' ? feed() : a === 'pat' ? scene.pat() : care(a));

  function feed() {
    const x = pet(), like = LIKES[x.data.sp] || [], barn = o.farm()?.data.barn || {}, own = FOODS.filter((k) => k !== 'meal' && barn[k] > 0);
    own.sort((a, b) => like.includes(b) - like.includes(a));
    const l = app.stage.sheet({ title: '餵' + x.title, body: () => [
      h('div.mpt-foods', ['meal', ...own].map((k) => h('button.mpt-food', { key: k, onclick: () => { l.close(); care('feed', k === 'meal' ? null : k); } }, thingPix(k, 52), h('b', FOOD_NAMES[k]), h('small', k === 'meal' ? '不限量' : '剩 ' + barn[k]), like.includes(k) && h('i.mpt-like', { 'aria-label': '最愛' }, icon('heart', 'fill'))))),
      !own.length && list(row({ lead: thingPix('carrot', 36), title: '去農場種點心', onclick: () => { l.close(); app.open('farm'); } }))
    ] });
  }

  const caption = (x, m) => { const l = x.data.last, ago = l && time.ago(l.at); return h('div.mpt-now', { key: 'now' }, h('h2', m.line), h('p', l ? [h('span', { 'data-no-hans': '' }, l.p === me ? '你' : app.room.nameOf(l.p)), (/^\d/.test(ago) ? ' ' : '') + ago + (l.a === 'feed' ? '餵過牠' : l.a === 'play' ? '陪牠玩過' : l.a === 'wash' ? '幫牠洗過澡' : '摸過牠')] : '剛搬進來')); };
  const meter = (label, n, low) => h('div.mpt-meter', { key: label, class: n < low && 'low' }, h('span', label), progress(n, 100, { label }));

  v.draw(() => {
    const x = pet(), all = pets(), now = s.now();
    if (!x) {
      draft ||= { sp: 'cat', coat: 0, name: '' }; v.el.classList.add('new'); v.title('共同寵物'); v.right(app.more([], { share: null, home: true })); scene.label('還沒領養的寵物');
      v.foot(!locked(app) && btn('領養', app.run(async () => { const id = uuid(), name = draft.name.trim(); if (!name) { v.inner.querySelector('.mpt-form input')?.focus(); throw new Error('先幫牠取個名字。'); } const r = await act('pet_adopt', { p_room: app.room.id, p_id: id, p_name: name, p_sp: draft.sp, p_coat: draft.coat, p_zone: zone() }, s); draft = null; document.activeElement?.blur?.(); v.body.scrollTop = 0; scene.act('happy'); if (r) app.toast(name + '搬進來了', { action: { label: '發到聊天', run: () => app.share(s.get(id)).catch(fail) }, ms: 4500 }); }), { kind: 'main', block: true }));
      return [scene.el, h('div.mpt-panel', { key: 'panel' }, lockBar(app), adoptForm(app, draft, () => { v.redraw(); scene.draw(); }))];
    }
    v.el.classList.remove('new'); draft = null;
    const d = x.data, m = petMood(d, now), days = daysOf(d, now), page = s.list('day', { parent: x.id, sort: (a, b) => (a.slot < b.slot ? 1 : -1) })[0], got = finds(d).length, line = page && diary(page, { me, foods: FOOD_NAMES, seed: x.id }).at(-1);
    v.title(x.title, { sub: SPECIES[d.sp].name + '・第 ' + days + ' 天' }); scene.label(x.title + '，' + m.line);
    v.right(app.more(() => [{ icon: 'pencil', label: '改名字', run: () => rename(x) }, all.length < 6 && { icon: 'plus', label: '再領養一隻', run: () => adoptMore() }, { icon: 'smartphone', label: '放到主畫面', run: () => app.open('widget') }, app.lead && { icon: 'trash', label: '送養', bad: true, run: () => leave(x) }], { share: () => x }));
    v.foot(!locked(app) && h('div.mpt-acts', Object.entries(DO).map(([k, [label, th]]) => h('button.mpt-act', { key: k, class: m.want === k && 'want', onclick: () => start(k) }, thingPix(th, 34, { max: 2 }), h('span', label)))));
    return [scene.el, h('div.mpt-panel', { key: 'panel' }, lockBar(app),
      all.length > 1 && h('div.mpt-who', { key: 'who', role: 'tablist', 'aria-label': '寵物' }, all.map((p) => h('button', { key: p.id, role: 'tab', 'aria-selected': p.id === x.id, 'aria-label': p.title, onclick: () => o.pick(p.id) }, pixel(bust(petSpec(p)), 40), h('span.so-clip', { 'data-no-hans': '' }, p.title)))),
      caption(x, m), h('div.mpt-meters', { key: 'meters' }, meter('飽足', m.full, 34), meter('心情', m.joy, 38), meter('乾淨', m.clean, 34)),
      h('div.so-list', { key: 'rows' },
        row({ key: 'diary', lead: thingPix('book', 34), title: '日記', sub: line && sentence(app, line), onclick: () => openDiary(app, x.id) }),
        row({ key: 'grow', lead: pixel(bust(petSpec(x)), 34), title: '成長', value: STAGES[d.stage || 0], onclick: () => growth(app, x.id) }),
        row({ key: 'wear', lead: thingPix('hat', 34), title: '衣櫃', value: Object.values(d.wear || {}).map((k) => WEAR[k]?.name).filter(Boolean).slice(0, 2).join('、') || '還沒穿', onclick: () => closet(app, x.id, o) }),
        row({ key: 'found', lead: thingPix('box', 34), title: '牠的收藏', value: got + '／' + Object.keys(THINGS).length, onclick: () => shelf(app, x.id) })))];
  });
  const rename = async (x) => { const t = await app.stage.ask({ title: '改名字', value: x.title, max: 12, allowEmpty: false }); if (t && t !== x.title) s.save(x.id, { title: t }).catch(fail); };
  const leave = async (x) => { if (!await app.stage.confirm({ title: '送養' + x.title + '？', text: '日記、收藏和親密都會一起離開，其他人也看不到牠了。', ok: '送養', danger: true })) return; s.drop(x.id).then(() => app.toast(x.title + '離開了', { action: { label: '接回來', run: () => s.restore(x.id).catch(fail) } }), fail); };
  function adoptMore() {
    const f = { sp: 'dog', coat: 0, name: '' }; let sc = null;
    app.push((w) => {
      w.title('領養'); w.el.classList.add('mpt', 'new'); w.el.classList.toggle('lit', toneAt(s.now()) !== 'night');
      sc = petScene({ now: () => s.now(), get: () => ({ spec: { sp: f.sp, coat: f.coat, stage: 0, wear: {}, seed: 'new' }, mood: 'open', season: seasonNow(s.now()), shelf: [] }) }); w.on(() => sc.stop());
      w.draw(() => [sc.el, h('div.mpt-panel', { key: 'panel' }, adoptForm(app, f, () => { w.redraw(); sc.draw(); }))]);
      w.foot(btn('領養', app.run(async () => { if (!f.name.trim()) { w.inner.querySelector('.mpt-form input')?.focus(); throw new Error('先幫牠取個名字。'); } const id = uuid(); await act('pet_adopt', { p_room: app.room.id, p_id: id, p_name: f.name.trim(), p_sp: f.sp, p_coat: f.coat, p_zone: zone() }, s); w.close(); o.pick(id); app.toast(f.name.trim() + '搬進來了'); }), { kind: 'main', block: true }));
    });
  }
}
/** 選種類、毛色、名字 */
function adoptForm(app, f, redraw) {
  const sp = SPECIES[f.sp], kinds = Object.keys(SPECIES).map((k) => [k, bust({ sp: k, coat: k === f.sp ? f.coat : 0, stage: 0, wear: {} })]), fit = Math.max(...kinds.flatMap(([, p]) => [p.w, p.h]));
  return h('div.mpt-form', { key: 'form' },
    h('div.mpt-now', h('h2', sp.name), h('p', sp.line)),
    h('div.mpt-kinds', { role: 'radiogroup', 'aria-label': '種類' }, kinds.map(([k, p]) => h('button', { key: k, role: 'radio', 'aria-checked': k === f.sp, 'aria-label': SPECIES[k].name, onclick: () => { f.sp = k; f.coat = 0; redraw(); } }, pixel(p, 48, { fit })))),
    h('div.so-fld', h('div.lb', '毛色'), h('div.mpt-coats', { role: 'radiogroup', 'aria-label': '毛色' }, sp.coats.map((c, i) => h('button', { key: f.sp + i, role: 'radio', 'aria-checked': i === f.coat, onclick: () => { f.coat = i; redraw(); } }, h('i', { style: { background: `linear-gradient(135deg, ${c.a} 0 52%, ${c.x || c.c} 52% 76%, ${c.b} 76%)` } }), c.name)))),
    field('名字', input({ value: f.name, placeholder: '幫牠取名', max: 12, label: '名字', oninput: (t) => { f.name = t; } })));
}
/** 日記的一句：人的編號換成名字 */
const sentence = (app, parts) => parts.map((p) => (p && typeof p === 'object' ? h('bdi', { 'data-no-hans': '' }, app.room.nameOf(p.p)) : p));

// ---------- 小日記 ----------
function openDiary(app, id) {
  const s = app.store; let n = 30;
  app.page((v) => {
    v.el.classList.add('mpt-paper');
    v.draw(() => {
      const x = s.get(id); if (!x) return empty({ title: '牠已經離開了' });
      v.title(x.title + '的日記'); const days = s.list('day', { parent: id, sort: (a, b) => (a.slot < b.slot ? 1 : -1) }), now = s.now();
      return [h('div.mpt-days', days.slice(0, n).map((y, i) => {
        const t = time.fromKey(y.slot), lines = diary(y, { me: pid(), foods: FOOD_NAMES, seed: id }), dt = new Date(t), first = !i || days[i - 1].slot.slice(0, 7) !== y.slot.slice(0, 7);
        return [first && h('h2.mpt-month', { key: 'm' + y.slot }, dt.getFullYear() + ' 年 ' + (dt.getMonth() + 1) + ' 月'),
          h('article.mpt-day', { key: y.id }, h('header', h('b', String(dt.getDate())), h('small', time.dayGap(t, now) === 0 ? '今天' : time.weekday(t))), h('div', lines.map((l) => h('p', sentence(app, l))), (y.data.found || []).length ? h('span.mpt-pics', y.data.found.map((k) => thingPix(k, 40, { max: 2 }))) : null))];
      })), days.length > n && h('div', { style: { padding: '20px', textAlign: 'center' } }, btn('更早的日記', () => { n += 30; v.redraw(); }, { small: true }))];
    });
  });
}

// ---------- 成長 ----------
function growth(app, id) {
  const s = app.store, x = s.get(id); if (!x) return;
  const body = () => {
    const d = s.get(id)?.data; if (!d) return null; const now = s.now(), g = toGrow(d, now), st = d.stage || 0, sp = petSpec({ ...x, data: d });
    return [h('div.mpt-steps', STAGES.map((label, i) => h('div', { key: i, class: i === st ? 'on' : i > st && 'later' }, pixel(petBustAt(sp, i), 78, { max: 2 }), h('b', label), h('small', i === st ? '現在' : i < st ? (d.grew?.[i] ? time.date(d.grew[i]) : i === 0 ? time.date(d.born) : '') : i === st + 1 && g ? [g.bond ? '親密還差 ' + g.bond : '', g.days ? '再 ' + g.days + ' 天' : ''].filter(Boolean)[0] || '就快了' : '')))),
      g && h('div', { style: { margin: '18px 0 4px' } }, progress(g.part, 1, { label: '離長大還有多遠' })),
      h('dl.mpt-nums', [['親密', d.bond], ['一起', daysOf(d, now) + ' 天'], ['都來過', (d.both || 0) + ' 天'], ['輪流', (d.turns || 0) + ' 次']].map(([k, n]) => h('div', { key: k }, h('dt', k), h('dd', String(n))))),
      h('p.so-note', { style: { margin: '14px 0 0' } }, '輪流照顧、同一天都來，會更親密。')];
  };
  const l = app.stage.sheet({ title: '成長', body }); const off = s.on(() => l.open && l.redraw()); l.done.then(off);
}
const petBustAt = (spec, stage) => bust({ ...spec, stage, wear: {} });

// ---------- 衣櫃 ----------
function closet(app, id, o) {
  const s = app.store; let slot = 'head', trying = null;
  app.push((v) => {
    v.title('衣櫃'); v.el.classList.add('mpt', 'mpt-closet'); v.el.classList.toggle('lit', toneAt(s.now()) !== 'night');
    const wearNow = () => { const w = { ...(s.get(id)?.data.wear || {}) }; if (trying) { if (trying[1]) w[trying[0]] = trying[1]; else delete w[trying[0]]; } return w; };
    const scene = petScene({ now: () => s.now(), get: () => { const x = s.get(id); return { spec: x && { ...petSpec(x), wear: wearNow() }, mood: 'open', season: seasonNow(s.now()), shelf: [] }; } }); v.on(() => scene.stop()); v.on(s.on(() => v.redraw()));
    const put = async (sl, k) => { if (locked(app)) { app.toast('你們現在不是好友，只能看'); return; } trying = [sl, k]; v.redraw(); scene.act('happy'); try { await act('pet_wear', { p_pet: id, p_slot: sl, p_key: k }, s); } catch (e) { oops(app)(e); } finally { trying = null; v.redraw(); scene.draw(); } };
    v.draw(() => {
      const x = s.get(id); if (!x) return empty({ title: '牠已經離開了' });
      const d = x.data, w = wearNow(), own = o.farm()?.data.own || {}, spec = petSpec(x);
      const need = (k) => { const c = WEAR[k]; return d.bond < c.bond ? '親密 ' + c.bond : c.found && !d.found?.[c.found] ? THINGS[c.found][1] : c.own && !own[k] ? '農場交換' : ''; };
      const keys = Object.keys(WEAR).filter((k) => WEAR[k].slot === slot).sort((a, b) => !!need(a) - !!need(b));
      return [scene.el, h('div.mpt-panel', { key: 'panel' }, segmented(SLOTS, slot, (k) => { slot = k; v.redraw(); }, { label: '穿在哪', name: 'mpt-slot' }),
        h('div.mpt-wears', { key: slot }, keys.map((k) => { const why = need(k), on = w[slot] === k; return h('button', { key: k, 'aria-pressed': on, class: why && 'no', onclick: () => (why ? app.toast(WEAR[k].own ? '在農場用收成交換' : why + '之後就能穿') : put(slot, on ? null : k)) }, pixel(wearing(spec, slot, k), 72, { max: 3 }), h('b', WEAR[k].name), why ? h('small', why) : null); })))];
    });
  });
}
const wearing = (spec, slot, k) => bust({ ...spec, wear: { [slot]: k } });

// ---------- 收藏 ----------
function shelf(app, id) {
  const s = app.store;
  app.page((v) => v.draw(() => {
    const x = s.get(id); if (!x) return empty({ title: '牠已經離開了' });
    const got = x.data.found || {}, keys = [...finds(x.data), ...Object.keys(THINGS).filter((k) => !got[k])];
    v.title('牠的收藏', { sub: finds(x.data).length + '／' + keys.length });
    return h('div.mpt-shelf', keys.map((k) => h('button', { key: k, class: !got[k] && 'no', onclick: () => got[k] && look(app, k, got[k]) , disabled: !got[k] }, thingPix(k, 48, { max: 3, dim: !got[k] }), h('b', got[k] ? THINGS[k][0] : '？'), h('small', got[k] ? time.date(got[k][0]) : THINGS[k][1]))));
  }));
}
function look(app, k, [at, who]) { app.stage.sheet({ title: THINGS[k][0], body: h('div.mpt-big', thingPix(k, 132), h('p', THINGS[k][1]), h('small', time.fullDate(at) + '，和', h('bdi', { 'data-no-hans': '' }, who === pid() ? '你' : app.room.nameOf(who)), '在一起的時候')) }); }
function found(app, k, x) { const l = app.stage.sheet({ title: x.title + '找到了東西', body: h('div.mpt-big', thingPix(k, 132), h('h3', THINGS[k][0]), h('p', THINGS[k][1])), foot: () => btn('收好', () => l.close(), { kind: 'main', block: true }) }); }
function grew(app, x) { const l = app.stage.sheet({ title: x.title + '長大了', body: h('div.mpt-big', pixel(bust(petSpec(x), 'happy'), 180), h('p', '現在是' + STAGES[x.data.stage] + '了')), foot: () => [btn('發到聊天', app.run(async () => { await app.share(x, x.title + '長大了'); l.close(); })), btn('好', () => l.close(), { kind: 'main' })] }); }
