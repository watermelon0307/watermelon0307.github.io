// 編輯一位 OC，與以前的版本。每次儲存會把原本的樣子留成一個版本（最多 20 個）。
import { h, icon, iconBtn, btn, row, list, section, field, input, area, toggle, empty, time, css } from '../social/kit.mjs';
import { den } from './store.mjs';
import { art, photo } from './made.mjs';
import { ocs, oc, blank, saveOc, pasts, restore } from './ocs.mjs';
import { openOne } from './oc.mjs';
await css(import.meta.url, './oc.css');

const swap = (l, i, j) => { [l[i], l[j]] = [l[j], l[i]]; };
export function openEdit(stage, { id } = {}) {
  return stage.push((v) => {
    const was = id ? oc(id) : null, d = was ? { ...structuredClone({ ...was, raw: null }) } : blank(), cast = ocs().filter((x) => x.id !== id); let dirty = false, err = '';
    v.title(id ? '編輯 OC' : '新增 OC'); v.guard(async () => (dirty ? stage.confirm({ title: '放棄這次的內容？', text: '離開後不會保留。', ok: '放棄', danger: true }) : true));
    const set = (k) => (t) => { d[k] = t; dirty = true; }, touch = () => { dirty = true; v.redraw(); }, add = (k, x) => () => { d[k].push(x); touch(); requestAnimationFrame(() => [...v.el.querySelectorAll('.oc-ed-' + k + ' input')].at(k === 'pay' ? -4 : -2)?.focus({ preventScroll: false })); }, tools = (k, i) => [d[k].length > 1 && k === 'line' && i > 0 && iconBtn('arrow-up', '往上移', () => { swap(d[k], i, i - 1); touch(); }), iconBtn('x', '刪除這一項', () => { d[k].splice(i, 1); touch(); })];
    const pickRel = async (r) => { const got = await stage.choose({ title: '對象', items: [...cast.map((x) => ({ id: x.id, title: x.name, sub: x.world })), { id: '', title: '其他人', icon: 'pencil' }] }); if (got == null) return; if (got) { r.id = got; r.n = cast.find((x) => x.id === got).name; } else { const t = await stage.ask({ title: '對象', value: r.id ? '' : r.n, max: 30, allowEmpty: false, ok: '確定', placeholder: '輸入名字' }); if (!t) return; r.n = t; delete r.id; } touch(); };
    v.draw(() => [
      h('button.oc-pick', { key: 'cover', onclick: stage.run(async () => { const x = await art(stage, { title: '立繪', side: 1200, bytes: 380000 }); if (x) { d.cover = x; touch(); } }), 'aria-label': '換立繪' }, d.cover ? photo(d.cover) : null, h('span', { class: d.cover && 'has' }, icon('image', 18), d.cover ? '換一張' : '立繪')),
      field('名字', input({ value: d.name, max: 30, raw: true, placeholder: '輸入名字', oninput: set('name') }), { error: err }), h('div.oc-half', { key: 'h1' }, field('年齡', input({ value: d.age, max: 20, oninput: set('age') })), field('種族', input({ value: d.race, max: 30, oninput: set('race') }))), field('世界觀', input({ value: d.world, max: 60, placeholder: '同一個世界的會放在一起', oninput: set('world') })),
      field('性格', area({ value: d.nature, max: 300, rows: 2, oninput: set('nature') })), h('div.oc-half', { key: 'h2' }, field('喜歡', input({ value: d.like, max: 80, oninput: set('like') })), field('討厭', input({ value: d.hate, max: 80, oninput: set('hate') }))),
      field('故事', area({ value: d.story, max: 6000, rows: 6, tall: 420, oninput: set('story') })), field('服裝與外觀', area({ value: d.wear, max: 600, rows: 2, oninput: set('wear') })),
      section('關係', { key: 'rel', class: 'oc-ed-rel', more: d.rel.length < 24 && { label: '新增', onclick: async () => { const r = { n: '', k: '' }; await pickRel(r); if (r.n) { d.rel.push(r); touch(); } } } }, d.rel.length ? h('div.so-card', d.rel.map((r, i) => h('div.oc-er', { key: i }, h('button.who', { onclick: () => pickRel(r), 'data-no-hans': '' }, r.n), input({ value: r.k, max: 30, placeholder: '關係', label: '和' + r.n + '的關係', oninput: (t) => { r.k = t; dirty = true; } }), tools('rel', i)))) : null),
      section('時間軸', { key: 'line', class: 'oc-ed-line', more: d.line.length < 80 && { label: '新增', onclick: add('line', { d: '', t: '' }) } }, d.line.length ? h('div.so-card', d.line.map((r, i) => h('div.oc-er.col', { key: i }, h('div', input({ value: r.d, max: 30, placeholder: '時間', label: '時間', oninput: (t) => { r.d = t; dirty = true; } }), tools('line', i)), input({ value: r.t, max: 120, placeholder: '發生的事', label: '發生的事', oninput: (t) => { r.t = t; dirty = true; } })))) : null),
      section('圖片', { key: 'pics', more: d.pics.length < 12 && { label: '新增', onclick: stage.run(async () => { const l = await art(stage, { title: '圖片', multi: true, max: 12 - d.pics.length }); if (l?.length) { d.pics.push(...l); touch(); } }) } }, d.pics.length ? h('div.oc-pics.ed', d.pics.map((p, i) => h('div', { key: p }, photo(p), h('button', { 'aria-label': '拿掉這張', onclick: () => { d.pics.splice(i, 1); touch(); } }, icon('x', 15))))) : null),
      section('委託紀錄', { key: 'pay', class: 'oc-ed-pay', note: d.pay.length ? '只有你看得到，不會給任何人看。' : '', more: d.pay.length < 40 && { label: '新增', onclick: add('pay', { a: '', p: 0, due: '', use: '', ok: false }) } }, d.pay.map((r, i) => h('div.so-card', { key: i }, h('div.oc-er', input({ value: r.a, max: 40, placeholder: '繪師', label: '繪師', oninput: (t) => { r.a = t; dirty = true; } }), input({ value: r.p || '', mode: 'decimal', max: 9, placeholder: '金額', label: '金額', oninput: (t) => { r.p = Math.max(0, parseFloat(t) || 0); dirty = true; } }), tools('pay', i)), h('div.oc-er', input({ type: 'date', value: r.due, label: '交稿日', oninput: (t) => { r.due = t; dirty = true; } }), input({ value: r.use, max: 60, placeholder: '授權範圍', label: '授權範圍', oninput: (t) => { r.use = t; dirty = true; } })), h('div.oc-er.end', h('span', '已完成'), toggle(!!r.ok, (x) => { r.ok = x; dirty = true; }, '已完成')))))
    ]);
    v.foot(btn('儲存', stage.run(async () => {
      if (!d.name.trim()) { err = '輸入名字'; v.redraw(); v.body.scrollTop = 0; return; } const { raw, at, ...rest } = d; const o = await saveOc({ ...rest, id, rel: d.rel.filter((r) => r.n), line: d.line.filter((r) => r.t.trim() || r.d.trim()), pay: d.pay.filter((r) => r.a.trim() || r.p) }); dirty = false; v.close(o); if (!id) openOne(stage, { id: o.id });
    }), { kind: 'main' }));
  });
}
export function openPasts(stage, { id }) {
  return stage.push((v) => {
    v.title('版本紀錄');
    v.draw(() => { const l = pasts(id); return l.length ? list(l.map((p) => row({ key: p.id, title: time.at(p.at), sub: [p.d.name, p.d.age, p.d.race].filter(Boolean).join('・') || '', onclick: () => see(p) }))) : empty({ icon: 'history', title: '還沒有以前的版本', text: '每次儲存，原本的內容會留在這裡。' }); });
    const see = (p) => { const s = stage.sheet({ title: time.at(p.at), full: true, body: () => h('div.oc-past', p.d.cover && h('span.oc-im', photo(p.d.cover)), h('h3', { 'data-no-hans': '' }, p.d.name), [['年齡', p.d.age], ['種族', p.d.race], ['世界觀', p.d.world], ['性格', p.d.nature], ['喜歡', p.d.like], ['討厭', p.d.hate], ['故事', p.d.story], ['服裝與外觀', p.d.wear]].filter((x) => x[1]).map(([k, t]) => h('div', { key: k }, h('small', k), h('p', { 'data-no-hans': '' }, t)))), foot: btn('換回這個版本', stage.run(async () => { await restore(id, p); s.close(); stage.toast('已換回，剛才的樣子也留了一份'); }), { kind: 'main', block: true }) }); };
    v.on(den.on(() => v.redraw()));
  });
}
