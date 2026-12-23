// 打包：一只打開的行李箱。一類東西一個收納袋，裝一樣拉鍊就拉上一點，裝完整袋闔起來。
//   data.t：one＝有一個人帶就好（duty 是誰）、each＝每個人都要帶、mine＝某個人自己的（of）
// one 分給誰，就會出現在誰的箱子裡。
import { h, svg, icon, btn, iconBtn, field, input, chips, segmented, stepper, avatar, name } from '../../social/kit.mjs';
import { pickPeople } from '../parts.mjs';
import { marks, myMark } from '../store.mjs';
import { form, commit, toss, dayCount, goers, call } from './common.mjs';

export const CATS = [['docs', '證件和錢'], ['wear', '衣服'], ['wash', '盥洗'], ['power', '充電和電器'], ['meds', '藥'], ['gear', '裝備'], ['food', '吃的'], ['other', '其他']];
const catName = (k) => CATS.find((c) => c[0] === k)?.[1] || '其他';
const GUESS = [['docs', /護照|簽證|身分證|健保|駕照|機票|車票|訂房|保險|現金|外幣|信用卡|錢包|悠遊卡|西瓜卡|門票/], ['wear', /衣|褲|裙|襪|鞋|帽|圍巾|手套|外套|睡|泳|內衣|皮帶|墨鏡|雨/], ['wash', /牙|洗|毛巾|卸妝|保養|防曬|乳液|化妝|刮鬍|梳|隱形眼鏡|衛生棉|面紙|濕紙巾/], ['power', /充電|線|行動電源|轉接|相機|耳機|記憶卡|網卡|SIM|腳架|平板|電池|手電筒/i], ['meds', /藥|OK繃|貼布|蚊|暈車|體溫|口罩|益生菌/i], ['gear', /帳篷|睡袋|睡墊|登山|頭燈|爐|營|雪|浮潛|防水袋|繩/], ['food', /零食|水壺|泡麵|咖啡|餅乾|糖|奶粉/]];
const guess = (s) => GUESS.find(([, re]) => re.test(s))?.[0] || 'other';
const packs = (s, t) => s.list('pack', { parent: t.id });
/** 這一樣對我來說裝好了沒 */
const doneFor = (x, me) => (x.data.t === 'each' ? marks(x, 'done').some((m) => m.p === me) : x.state === 'done');
/** 某個人的箱子裡該有什麼 */
const bagOf = (list, p) => list.filter((x) => x.data.t === 'each' || (x.data.t === 'mine' ? x.data.of === p : x.duty === p));

export function packTab(ctx, t) {
  const { app, s, v, ui } = ctx, all = packs(s, t), mine = bagOf(all, app.me), ours = all.filter((x) => (x.data.t || 'one') === 'one'), wide = ctx.wide(); ui.bag ||= 'mine';
  if (!all.length) { v.foot(btn('自己寫', () => editPack(ctx, null), {}), btn('從範本裝', () => template(ctx, t), { kind: 'main' })); return h('div.trip-nobag', { key: 'none' }, trunk(), h('h2', '箱子還是空的'), h('p', '選去哪種地方、什麼天氣，常用的東西先放進來。')); }
  v.foot(quick(ctx));
  const half = (k) => { const list = k === 'mine' ? mine : ours, left = list.filter((x) => !doneFor(x, app.me)).length; return h('section.trip-half', { key: k, 'aria-label': k === 'mine' ? '我的行李' : '一起用的' }, wide && h('h3', k === 'mine' ? '我的行李' : '一起用的'), h('p.left', list.length ? (left ? ['還有 ', h('b', String(left)), ' 樣'] : '都裝好了') : k === 'mine' ? '還沒有東西' : '還沒有一起用的東西'), CATS.map(([c]) => cube(ctx, list.filter((x) => (x.data.cat || 'other') === c), c, k)), k === 'mine' && list.length ? others(ctx, t, all) : null); };
  return [
    wide ? null : h('div.trip-seg', { key: 'seg' }, segmented([['mine', '我的行李'], ['ours', '一起用的']], ui.bag, (k) => { ui.bag = k; v.redraw(); }, { label: '看哪一邊' })),
    h('div.trip-case', { key: 'case', class: wide && 'open' }, h('i.hd', { 'aria-hidden': 'true' }), wide ? [half('mine'), half('ours')] : half(ui.bag)),
    h('div.trip-under', { key: 'under' }, h('button', { onclick: () => template(ctx, t) }, icon('list-checks', 17), '從範本裝'), all.some((x) => doneFor(x, app.me)) ? h('button', { onclick: app.run(() => unpack(ctx, t)) }, icon('undo', 17), '全部拿出來') : null)
  ];
}
/** 一個收納袋 */
function cube(ctx, list, c, k) {
  if (!list.length) return null; const { app, ui } = ctx, me = app.me, done = list.filter((x) => doneFor(x, me)).length, full = done === list.length, key = k + c, open = ui['o' + key] ?? !full, sorted = [...list].sort((a, b) => doneFor(a, me) - doneFor(b, me) || a.pos - b.pos);
  return h('section.trip-cube', { key, class: full && 'full' }, h('button.hd', { 'aria-expanded': open, onclick: () => { ui['o' + key] = !open; ctx.v.redraw(); } }, h('b', catName(c)), h('small', full ? '拉上了' : done + ' / ' + list.length)), zipper(done / list.length, catName(c)), open ? h('div.in', sorted.map((x) => thing(ctx, x, k))) : null);
}
/** 拉鍊：拉到哪裡就是裝到哪裡 */
const zipper = (v, label) => h('span.trip-zip', { role: 'progressbar', 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(v * 100), 'aria-label': label + '裝了多少', style: { '--v': v } }, h('i'), svg('svg', { viewBox: '0 0 22 14', width: 22, height: 14, 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: 'M3 2.500h8l3 3v3l-3 3H3l-1.500-2v-5Z', class: 'p' }), svg('path', { d: 'M13 7h7', class: 'l' })));
function thing(ctx, x, k) {
  const { app, s } = ctx, me = app.me, t = x.data.t || 'one', on = doneFor(x, me), did = marks(x, 'done').filter((m) => m.p !== me && app.room.map?.has(m.p));
  const tick = () => (t === 'each' ? s.mark(x.id, 'done', on ? null : true) : s.save(x.id, { state: on ? '' : 'done' })).catch((e) => app.stage.fail(e));
  return h('div.trip-thing', { key: x.id, class: on && 'on' }, h('button.tick', { role: 'checkbox', 'aria-checked': on, 'aria-label': x.title + '，' + (on ? '拿出來' : '裝好了'), onclick: tick }, h('span.so-check.sq', icon('check'))),
    h('button.nm', { onclick: () => editPack(ctx, x) }, h('span', { 'data-no-hans': '' }, x.title), x.data.n > 1 && h('i', '×' + x.data.n), x.data.note && h('small.so-clip', x.data.note)),
    t === 'each' ? did.length ? h('span.did', { 'aria-label': did.map((m) => app.room.nameOf(m.p)).join('、') + '裝好了' }, did.slice(0, 3).map((m) => avatar(app.room.person(m.p), 28))) : null
      : t === 'one' && k === 'ours' ? h('button.duty', { onclick: (e) => bringer(ctx, x, e.currentTarget), 'aria-label': x.duty ? app.room.nameOf(x.duty) + '帶，換人' : '誰帶' }, x.duty ? [avatar(app.room.person(x.duty), 28), h('span', name(call(app, x.duty)))] : h('span.no', '誰帶')) : t === 'one' ? h('small.one', '大家用') : null);
}
const bringer = (ctx, x, at) => { const { app, s } = ctx, put = (duty) => s.save(x.id, { duty }, { force: true }).catch((e) => app.stage.fail(e)); app.stage.menu(at, [...app.room.people.map((p) => ({ label: p.id === app.me ? '我帶' : app.room.nameOf(p.id) + '帶', on: x.duty === p.id, run: () => put(p.id) })), x.duty && '-', x.duty && { label: '還沒決定', run: () => put(null) }]); };
/** 其他人裝到哪了：只給數字 */
function others(ctx, t, all) {
  const { app } = ctx, who = goers(app, t).filter((p) => p !== app.me).map((p) => { const bag = bagOf(all, p); return { p, n: bag.length, d: bag.filter((x) => doneFor(x, p)).length }; }).filter((x) => x.n).slice(0, 8); if (!who.length) return null;
  return h('div.trip-rest', { key: 'rest' }, who.map((o) => h('span', { key: o.p }, avatar(app.room.person(o.p), 28), name(app.room.nameOf(o.p)), h('small', o.d === o.n ? '裝好了' : o.d + ' / ' + o.n))));
}
async function unpack(ctx, t) {
  const { app, s } = ctx; if (!await app.stage.confirm({ title: '全部拿出來？', text: '我勾過的都變回還沒裝，回程再裝一次用得到。', ok: '拿出來' })) return;
  const list = [...new Set([...bagOf(packs(s, t), app.me), ...packs(s, t).filter((x) => (x.data.t || 'one') === 'one')])].filter((x) => doneFor(x, app.me)); for (const x of list) (x.data.t === 'each' ? s.mark(x.id, 'done', null) : s.save(x.id, { state: '' })).catch(() => {}); for (const k in ctx.ui) if (/^o(mine|ours)/.test(k)) delete ctx.ui[k];
}
function quick(ctx) {
  const { app, s, ui, v } = ctx, box = (ui.packBox ||= h('input', { 'aria-label': '加一樣東西', maxlength: 60, enterkeyhint: 'done', autocomplete: 'off', onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); ui.packAdd(); } } }));
  box.placeholder = ui.bag === 'mine' || ctx.wide() ? '還要帶什麼' : '一起用的，例如行動電源';
  ui.packAdd = async () => {
    const typed = box.value, m = /^(.*?)\s*[x×*]\s*(\d{1,2})$/i.exec(typed.trim()), title = (m ? m[1] : typed).replace(/\s+/g, ' ').trim(), t = ctx.trip; if (!title || !t) { box.focus(); return; } box.value = ''; const ours = ui.bag === 'ours' && !ctx.wide(), cat = guess(title); ui['o' + (ours ? 'ours' : 'mine') + cat] = true;
    try { await s.add('pack', { parent: t.id, title, pos: s.after(packs(s, t)), data: { cat, n: m ? +m[2] : null, ...(ours ? { t: 'one' } : { t: 'mine', of: app.me }) } }); } catch (e) { box.value ||= typed; app.stage.fail(e); } v.redraw();
  };
  return (ui.packFoot ||= h('div.mi-quick', box, iconBtn('plus', '放進箱子', () => ui.packAdd())));
}
export function editPack(ctx, x) {
  const { app, s } = ctx, t = ctx.trip, base = { title: x?.title || '', cat: x?.data.cat || null, n: x?.data.n || 1, t: x?.data.t || (ctx.ui.bag === 'ours' ? 'one' : 'mine'), duty: x?.duty || null, note: x?.data.note || '' };
  const l = form(app, {
    key: 'pack:' + (x?.id || 'new'), title: x ? '這樣東西' : '放一樣東西', base, focus: !x,
    fields: (f, _, set) => [
      field('帶什麼', input({ value: f.title, max: 60, placeholder: '雨衣', oninput: (v) => set({ title: v }) })),
      h('div.so-fld', { key: 't' }, h('div.lb', h('span', '誰要帶')), segmented([['mine', '只有我'], ['each', '每個人'], ['one', '一個人帶就好']], f.t, (v) => set({ t: v }, true), { label: '誰要帶' })),
      f.t === 'one' ? h('div.so-fld', { key: 'duty' }, h('div.lb', h('span', '誰帶')), pickPeople(app.room, f.duty ? [f.duty] : [], (ids) => set({ duty: ids[0] || null }, true), { one: true })) : null,
      h('div.so-fld.trip-count', { key: 'n' }, h('span', '數量'), stepper(f.n, (v) => set({ n: v }, true), { min: 1, max: 30, label: '數量' })),
      h('div.so-fld', { key: 'cat' }, h('div.lb', h('span', '放在哪一袋')), chips(CATS, f.cat || guess(f.title), (v) => set({ cat: v }, true), { label: '放在哪一袋' })),
      field('備註', input({ value: f.note, max: 100, placeholder: '在玄關的櫃子', oninput: (v) => set({ note: v }) }))
    ],
    extra: () => (x ? [btn(null, () => { l.forget(); l.close(); toss(app, x); }, { icon: 'trash', kind: 'bad', label: '刪除', class: 'fit' })] : []),
    save: async (f) => {
      const title = f.title.replace(/\s+/g, ' ').trim(); if (!title) throw new Error('寫一下要帶什麼。'); const next = { title, cat: f.cat || guess(title), n: f.n > 1 ? f.n : null, t: f.t, of: f.t === 'mine' ? x?.data.of || app.me : null, duty: f.t === 'one' ? f.duty : null, note: f.note.trim() || null };
      if (!x) { const { title: a, duty, ...data } = next; await s.add('pack', { parent: t.id, title: a, duty, pos: s.after(packs(s, t)), data }); return true; }
      return commit(app, x.id, { title: x.title, duty: x.duty ?? null, cat: x.data.cat ?? null, n: x.data.n ?? null, t: x.data.t ?? null, of: x.data.of ?? null, note: x.data.note ?? null }, next, { title: '名字', note: '備註', duty: '誰帶', cat: '放在哪一袋' });
    }
  }); return l;
}

// ---------- 範本 ----------
// 每一樣：名字、哪一袋、each 每個人都要／one 一個人帶就好；d＝照天數算件數
const E = (cat, names, t = 'each') => names.split(' ').map((q) => { const m = /^(.+)\*(d|\d+)$/.exec(q); return { title: m ? m[1] : q, cat, t, n: m ? m[2] : null }; });
const SETS = {
  base: ['一定會用到', [...E('docs', '身分證 錢包 信用卡'), ...E('wear', '內衣褲*d 襪子*d 換洗衣服*d 睡衣'), ...E('wash', '牙刷牙膏 保養品 毛巾'), ...E('power', '手機充電器'), ...E('power', '行動電源 延長線', 'one'), ...E('meds', '個人藥品'), ...E('meds', '腸胃藥 OK繃 止痛藥', 'one'), ...E('other', '環保袋 塑膠袋', 'one')]],
  abroad: ['出國', [...E('docs', '護照 簽證 外幣 機票'), ...E('docs', '旅遊保險單 訂房資料', 'one'), ...E('power', '轉接頭 網卡', 'one'), ...E('other', '原子筆', 'one')]],
  cold: ['會冷', [...E('wear', '厚外套 毛衣 發熱衣*2 圍巾 手套 毛帽'), ...E('wash', '護唇膏 乳液'), ...E('other', '暖暖包')]],
  hot: ['很熱', [...E('wear', '短袖*d 帽子 墨鏡'), ...E('wash', '防曬'), ...E('meds', '防蚊液', 'one'), ...E('other', '水壺')]],
  rain: ['會下雨', [...E('wear', '雨衣'), ...E('other', '摺疊傘'), ...E('other', '防水袋', 'one')]],
  sea: ['海邊', [...E('wear', '泳衣 拖鞋 罩衫'), ...E('wash', '防曬'), ...E('gear', '浮潛面鏡 防水手機袋'), ...E('gear', '沙灘巾 野餐墊', 'one')]],
  hike: ['爬山露營', [...E('wear', '登山鞋 排汗衣*2 薄外套'), ...E('gear', '頭燈 睡袋 睡墊 登山杖'), ...E('gear', '帳篷 爐頭 瓦斯罐 鍋具 急救包', 'one'), ...E('food', '行動糧 水壺')]],
  snow: ['滑雪', [...E('wear', '雪衣 雪褲 厚襪*2 毛帽'), ...E('gear', '雪鏡 雪地手套 護具'), ...E('wash', '防曬 護唇膏'), ...E('other', '暖暖包')]],
  photo: ['拍照', [...E('power', '相機 鏡頭 記憶卡 相機電池 腳架', 'one')]],
  kid: ['帶小孩', [...E('wear', '小孩衣服*d', 'one'), ...E('wash', '尿布 濕紙巾', 'one'), ...E('food', '奶粉 副食品', 'one'), ...E('other', '推車 玩具', 'one'), ...E('docs', '小孩健保卡', 'one')]]
};
const HOT = [5, 6, 7, 8, 9], COLD = [12, 1, 2];
function template(ctx, t) {
  const { app, s } = ctx, have = new Set(packs(s, t).map((x) => x.title)), month = t.data.from ? +t.data.from.slice(5, 7) : 0, D = Math.min(9, dayCount(t)), off = new Set(), art = t.data.art;
  let on = ['base', art === 'snow' ? 'snow' : null, art === 'sea' || art === 'isle' ? 'sea' : null, art === 'peak' || art === 'wood' ? 'hike' : null, HOT.includes(month) ? 'hot' : COLD.includes(month) ? 'cold' : null].filter(Boolean);
  const items = () => { const seen = new Map(); for (const k of on) for (const x of SETS[k][1]) if (!seen.has(x.title)) seen.set(x.title, x); return [...seen.values()]; }, count = (x) => (x.n === 'd' ? D : +x.n || 1), picked = () => items().filter((x) => !have.has(x.title) && !off.has(x.title));
  const l = app.stage.sheet({
    title: '從範本裝', full: true,
    body: (l) => [
      chips(Object.entries(SETS).map(([k, x]) => [k, x[0]]), on, (v) => { on = v; l.redraw.now(); feet(); }, { multi: true, label: '去哪種地方、什麼天氣' }),
      CATS.map(([c, label]) => { const list = items().filter((x) => x.cat === c); return list.length ? h('section.trip-tpl', { key: c }, h('h3', label), h('div', list.map((x) => { const got = have.has(x.title), no = got || off.has(x.title); return h('button', { key: x.title, 'aria-pressed': !no, disabled: got, onclick: () => { if (!off.delete(x.title)) off.add(x.title); l.redraw.now(); feet(); } }, icon(no ? 'plus' : 'check', 15), h('span', x.title + (count(x) > 1 ? ' ×' + count(x) : '')), got ? h('small', '有了') : x.t === 'one' ? h('small', '一起用') : null); }))) : null; })
    ],
    foot: () => []
  });
  const feet = () => { const n = picked().length; l.foot(btn(n ? '裝進 ' + n + ' 樣' : '沒有要加的', app.run(async () => { const list = picked(); let pos = s.after(packs(s, t)); l.close(); try { for (let i = 0; i < list.length; i += 8) await Promise.all(list.slice(i, i + 8).map((x) => s.add('pack', { parent: t.id, title: x.title, pos: (pos += 1024), data: { cat: x.cat, t: x.t, n: count(x) > 1 ? count(x) : null } }))); app.toast('裝進 ' + list.length + ' 樣了'); } catch (e) { app.stage.fail(e); } }), { kind: 'main', disabled: !n })); };
  feet();
}
/** 空箱子：深色剪影、錯開的套色 */
const trunk = () => svg('svg.trip-trunk', { viewBox: '0 0 240 170', width: 240, height: 170, 'aria-hidden': 'true', 'data-so': '' },
  svg('path', { d: 'M92 30V18c0-7 5-12 12-12h32c7 0 12 5 12 12v12h-9V19c0-2-1-3-3-3h-32c-2 0-3 1-3 3v11Z', class: 'n' }), svg('path', { d: 'M34 34h180c9 0 14 6 14 14v92c0 9-5 14-14 14H34c-9 0-14-5-14-14V48c0-8 5-14 14-14Z', class: 'p' }), svg('path', { d: 'M28 30h180c9 0 14 6 14 14v92c0 9-5 14-14 14H28c-9 0-14-5-14-14V44c0-8 5-14 14-14Z', class: 'n' }),
  svg('path', { d: 'M46 30h12v120H46ZM178 30h12v120h-12Z', class: 'p' }), svg('path', { d: 'M46 84h12v11H46ZM178 84h12v11h-12Z', class: 'c' }), svg('path', { d: 'M14 44C14 36 20 30 28 30h12L14 56ZM222 44c0-8-6-14-14-14h-12l26 26ZM14 136c0 8 6 14 14 14h12L14 124ZM222 136c0 8-6 14-14 14h-12l26-26Z', class: 'f' }), svg('path', { d: 'M86 62l46-8 8 34-46 8Z', class: 'c' }), svg('path', { d: 'M94 84l12-15 8 8 6-6 11 9-33 6Z', class: 'f' }), svg('path', { d: 'M120 118a17 17 0 1 0 34 0a17 17 0 1 0 -34 0Z', class: 'p' }), svg('path', { d: 'M126 120l8-3 6-8 3 1-1 7 7-1 1 2-22 7Z', class: 'c' }), svg('path', { d: 'M28 150h14v8H28ZM194 150h14v8h-14Z', class: 'n' }));
