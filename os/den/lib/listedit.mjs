// 編輯一張清單：挑封面的做法和顏色、名字和前言、每一部寫一句、拖順序。按「儲存」才送出；沒存就關掉，草稿會留在這台。
import { h, icon, btn, iconBtn, field, input, area, row } from '../../social/kit.mjs';
import { rpc, uid, uuid } from '../../social/net.mjs';
import { vault } from '../../social/media.mjs';
import { pickAudience, audienceText, audienceIcon } from '../../social/audience.mjs';
import { all, find } from './store.mjs';
import { cover, pens, TONES } from './cover.mjs';
import { listCover, LIST_STYLES } from './listcover.mjs';
import { parse } from './parse.mjs';
import { pickWorks } from './works.mjs';

const MAX = 300, draftKey = (id) => 'library:' + uid() + ':list:' + id;
/** 送給伺服器的一項：連著作品的只要編號和那句話，其他照抄 */
export const wire = (x) => ({ id: x.id, ...(x.work ? { work: x.work } : {}), title: x.title, ...Object.fromEntries(['alt', 'kind', 'year', 'creator', 'cover', 'art', 'line'].filter((k) => x[k]).map((k) => [k, x[k]])) });
const fromWork = (w) => ({ id: uuid(), work: w.id, title: w.title, alt: w.alt, kind: w.kind, year: w.year, creator: w.creator, cover: w.cover, art: w.art, hid: w.private });
/** 直接寫名字：一行一部。坑單裡有的會連過去，沒有的就只放名字 */
export async function byName(stage, items) {
  const text = await stage.ask({ title: '寫名字', multi: true, max: 4000, ok: '加進去', placeholder: '一行一部\n葬送的芙莉蓮\n孤獨搖滾', hint: '不在坑單裡的也可以，不會幫你加進坑單。', allowEmpty: false }); if (!text) return null;
  const rows = parse(text), has = (x) => items.some((y) => (x.work && y.work === x.work) || y.title === x.title), out = [];
  for (const r of rows) { const w = find(r)[0], x = w ? fromWork(w) : { id: uuid(), title: r.title, alt: r.alt || undefined, kind: r.kind || 'other', year: r.year || undefined, creator: r.creator || undefined, line: r.say || undefined }; if (!has(x) && !out.some((y) => y.title === x.title) && items.length + out.length < MAX) out.push(x); }
  if (!out.length) stage.toast(rows.length ? '都已經在裡面了' : '沒有讀到作品名字'); return out;
}

/** 抓著把手拖：其他列讓開，放手才換順序。每一列一樣高，所以只要算差幾列；靠近上下緣會自己捲 */
function grab(e, from, n, done) {
  const el = e.currentTarget, li = el.closest('.dl-ed'), box = li.parentElement, sc = li.closest('.so-body'), k = sc.getBoundingClientRect().height / sc.offsetHeight || 1, H = li.offsetHeight, y0 = e.clientY, s0 = sc.scrollTop, kids = [...box.children]; let y = y0, to = from, live = false, raf = 0;
  const place = () => { const dy = (y - y0) / k + sc.scrollTop - s0, at = Math.max(0, Math.min(n - 1, from + Math.round(dy / H))); li.style.transform = `translate3d(0,${Math.max(-from * H, Math.min((n - 1 - from) * H, dy))}px,0)`; if (at !== to) { to = at; try { navigator.vibrate?.(4); } catch { /* 不支援 */ } kids.forEach((x, i) => { if (x !== li) x.style.transform = i > from && i <= to ? `translate3d(0,${-H}px,0)` : i < from && i >= to ? `translate3d(0,${H}px,0)` : ''; }); } };
  const step = () => { const r = sc.getBoundingClientRect(), a = y - r.top, b = r.bottom - y, v = a < 80 ? -(80 - a) / 5 : b < 80 ? (80 - b) / 5 : 0; if (v) { sc.scrollTop += v; place(); } raf = requestAnimationFrame(step); };
  const move = (x) => { if (x.pointerId !== e.pointerId) return; y = x.clientY; if (!live) { if (Math.abs(y - y0) < 5) return; live = true; box.classList.add('sorting'); li.classList.add('up'); raf = requestAnimationFrame(step); } place(); };
  const up = (x) => { if (x.pointerId !== e.pointerId) return; for (const [t, f] of ears) el.removeEventListener(t, f); cancelAnimationFrame(raf); box.classList.remove('sorting'); li.classList.remove('up'); for (const i of kids) i.style.transform = ''; if (live) { el.__dragged = true; setTimeout(() => { el.__dragged = false; }, 60); if (x.type === 'pointerup') done(to); } };
  const ears = [['pointermove', move], ['pointerup', up], ['pointercancel', up]]; for (const [t, f] of ears) el.addEventListener(t, f); try { el.setPointerCapture(e.pointerId); } catch { /* 合成事件 */ }
}

/** d 是 warmth_link_list 給的那一份。存好關掉時 v.done 是 true */
export function openEditor(stage, d) {
  return stage.push((v) => {
    const first = () => ({ title: d.list.title, intro: d.list.intro || '', style: d.list.style || 0, ink: d.list.ink || 0, who: d.list.who, tags: d.list.tags || [], people: d.list.people || [], items: d.items.map((x) => ({ ...x })) }), was = JSON.stringify(first());
    let e = first(), ver = d.list.ver, dirty = false, saved = false, err = '', timer = 0; const id = d.list.id;
    const keep = () => { clearTimeout(timer); timer = setTimeout(() => { if (!saved) vault.set('kv', draftKey(id), { ver, e }).catch(() => {}); }, 700); };
    const touch = (patch, draw = true) => { Object.assign(e, patch); dirty = JSON.stringify(e) !== was; if ('title' in patch) err = ''; keep(); if (draw) v.redraw(); };
    const toss = () => { clearTimeout(timer); return vault.set('kv', draftKey(id), null).catch(() => {}); };
    vault.get('kv', draftKey(id)).then((x) => { if (!v.alive || dirty || !x?.e || JSON.stringify(x.e) === was) return; if (x.ver !== ver) { toss(); return; } e = x.e; dirty = true; v.redraw(); stage.toast('接著上次沒存的', { action: { label: '不要了', run: () => { e = first(); dirty = false; toss(); v.redraw(); } } }); }, () => {});

    /* ---------- 每一部 ---------- */
    const shift = (i, to) => { if (to === i || to < 0 || to >= e.items.length) return; const a = [...e.items]; a.splice(to, 0, a.splice(i, 1)[0]); touch({ items: a }); };
    const jump = stage.run(async (i) => { const t = await stage.ask({ title: '移到第幾個', value: String(i + 1), max: 3, mode: 'numeric', type: 'text', ok: '移過去', check: (x) => (+x >= 1 && +x <= e.items.length ? '' : '填 1 到 ' + e.items.length) }); if (t) shift(i, +t - 1); });
    const off = (i) => { const a = e.items, x = a[i]; touch({ items: a.filter((_, j) => j !== i) }); stage.toast('拿掉《' + x.title + '》了', { action: { label: '復原', run: () => { const b = [...e.items]; b.splice(Math.min(i, b.length), 0, x); touch({ items: b }); } } }); };
    const line = (x, i) => h('li.dl-ed', { key: x.id }, h('button.g', { 'aria-label': `《${x.title}》現在第 ${i + 1} 個。拖著移動，或按上下鍵`, 'data-no-press': '', onpointerdown: (ev) => { if (!ev.button) grab(ev, i, e.items.length, (to) => shift(i, to)); }, onclick: (ev) => { if (!ev.currentTarget.__dragged) jump(i); }, onkeydown: (ev) => { const n = { ArrowUp: -1, ArrowDown: 1 }[ev.key]; if (n) { ev.preventDefault(); shift(i, i + n); } } }, h('b', i + 1), icon('grip', 16)), cover(x, { size: 40 }),
      h('label', h('b.so-clip', x.title, x.hid && icon('lock', 12)), h('input', { value: x.line || '', maxlength: 140, placeholder: '寫一句推薦的話', 'aria-label': '《' + x.title + '》推薦的話', enterkeyhint: 'done', autocomplete: 'off', oninput: (ev) => { x.line = ev.currentTarget.value; touch({}, false); }, onkeydown: (ev) => { if (ev.key === 'Enter' && !ev.isComposing) ev.currentTarget.blur(); } })), iconBtn('x', '拿掉《' + x.title + '》', () => off(i)));
    const plus = (ev) => stage.menu(ev.currentTarget, [{ icon: 'library', label: '從坑單挑', run: stage.run(async () => { const has = new Set(e.items.map((x) => x.work)), got = await pickWorks(stage, { title: '加作品', ok: '加進去', max: Math.max(1, MAX - e.items.length), only: (w) => !has.has(w.id) }); if (got?.length) touch({ items: [...e.items, ...got.map(fromWork)] }); }) }, { icon: 'feather', label: '直接寫名字', run: stage.run(async () => { const got = await byName(stage, e.items); if (got?.length) touch({ items: [...e.items, ...got] }); }) }]);

    /* ---------- 儲存 ---------- */
    const save = async (over) => {
      const title = e.title.replace(/\s+/g, ' ').trim(); if (!title) { err = '清單要有名字'; v.redraw.now(); v.inner.querySelector('.dl-le input')?.focus(); return; }
      try { await rpc('list_save', { p_id: id, p_list: { title, intro: e.intro.trim(), style: e.style, ink: e.ink, who: e.who, tags: e.tags, people: e.people, items: e.items.map(wire), ...(over ? {} : { ver }) } }); } catch (x) {
        if (x.code !== 'LINK_STALE') throw x; const how = await stage.choose({ title: '這張清單在別的地方改過了', text: '要留哪一份？', items: [{ id: 'mine', icon: 'pencil', title: '用這裡改的', sub: '別的地方改的會被蓋掉' }, { id: 'new', icon: 'refresh', title: '看新的那份', sub: '這裡改的不留' }] });
        if (how === 'mine') return save(true); if (how === 'new') { saved = true; await toss(); v.close(true); } return;
      }
      saved = true; await toss(); v.close(true);
    };
    v.title('編輯清單'); v.on(() => clearTimeout(timer));
    v.guard(async () => { if (saved || !dirty) return true; const how = await stage.choose({ title: '還沒儲存', items: [{ id: 'save', icon: 'check', title: '儲存再離開' }, { id: 'keep', icon: 'feather', title: '先留著草稿', sub: '下次打開接著改' }, { id: 'toss', icon: 'trash', title: '不要了', bad: true }] }); if (how === 'save') { save().catch((x) => stage.fail(x)); return false; } if (how === 'toss') { saved = true; await toss(); return true; } if (how === 'keep') { clearTimeout(timer); await vault.set('kv', draftKey(id), { ver, e }).catch(() => {}); saved = true; return true; } return false; });
    v.draw(() => { const face = { title: e.title || '未命名', n: e.items.length, first: e.items.slice(0, 8), ink: e.ink };
      return h('div.dl-le', { key: 'le' }, h('div.dl-le-s', { key: 's', role: 'radiogroup', 'aria-label': '封面的做法', ref: (el) => { if (!el.__seen) { el.__seen = true; requestAnimationFrame(() => { const on = el.children[e.style]; if (on) el.scrollLeft = on.offsetLeft - el.offsetLeft - (el.clientWidth - on.offsetWidth) / 2; }); } } }, LIST_STYLES.map((t, i) => h('button', { key: i, role: 'radio', 'aria-checked': e.style === i, 'aria-label': t, onclick: () => touch({ style: i }) }, listCover({ ...face, style: i }), h('span', t)))),
        h('div.dl-inks', { key: 'inks', role: 'radiogroup', 'aria-label': '顏色' }, Array.from({ length: TONES }, (_, i) => h('button', { key: i, role: 'radio', 'aria-checked': e.ink === i, 'aria-label': '第 ' + (i + 1) + ' 種顏色', style: { '--a': pens.INKS[i][0], '--b': pens.INKS[i][1], '--c': pens.INKS[i][2] }, onclick: () => touch({ ink: i }) }, h('i')))),
        field('名字', input({ value: e.title, max: 40, placeholder: '入坑指南', oninput: (t) => touch({ title: t }) }), { key: 'title', error: err }), field('前言', area({ value: e.intro, max: 400, rows: 2, tall: 260, placeholder: '為什麼排這張、從哪一部開始', oninput: (t) => touch({ intro: t }, false) }), { key: 'intro' }),
        h('div.so-list', { key: 'who' }, row({ icon: audienceIcon(e), tone: 'quiet', title: '誰看得到', value: audienceText(e), onclick: stage.run(async () => { const r = await pickAudience(stage, { title: '誰看得到這張清單', value: e, sub: { me: '還是可以自己傳給朋友' } }); if (r) touch(r); }) })),
        h('header.dl-h.in', { key: 'h' }, h('h2', '順序'), h('sup', e.items.length), h('button', { onclick: plus, style: { marginLeft: 'auto' } }, icon('plus', 17), '加作品')),
        e.items.length ? h('ol.dl-eds', { key: 'items' }, e.items.map(line)) : h('p.dl-none', { key: 'none' }, all().length ? '還沒有作品，從坑單挑幾部' : '還沒有作品')); });
    v.foot(btn('儲存', stage.run(() => save()), { kind: 'main' }));
  });
}
