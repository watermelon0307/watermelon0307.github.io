// 「填一填就做好」的收藏共用這一頁：電子票根、展覽海報、興趣郵票。上面是成品，改什麼馬上變；中間換樣子，下面填內容。
//   maker(stage, { id, t:'ticket', name:'票根', d 初始內容, forms:[[鍵, 名稱]], look(d, 寬) → 節點, wide(d) 預覽寬, fields(d) → 欄位表, title(d) → 名稱, shoot(d) → 要存成圖的節點, scale })
//   欄位：{ k, label, kind:'text'｜'area'｜'date'｜'time'｜'pic'｜'color'｜'pick'｜'switch'｜'items', max, ph, options }
//   fit(node, 原寬, 原高, 要的寬)：成品照固定大小畫，再整個縮放，字和線的比例永遠一樣
import { h, icon, iconBtn, btn, field, input, area, chips, switchRow, empty, css } from '../social/kit.mjs';
import { den, piece, keep, toss, art, photo, swatches, ship, shoot as shot } from './made.mjs';
await css(import.meta.url, './vault.css');

export const fit = (node, bw, bh, w) => h('div.vf', { style: { width: w + 'px', height: bh * w / bw + 'px' } }, h('div', { style: { width: bw + 'px', height: bh + 'px', transform: 'scale(' + w / bw + ')' } }, node));
export const dots = (d, sep = '.') => (d ? String(d).split('-').join(sep) : '');
const WD = ['日', '一', '二', '三', '四', '五', '六']; export const week = (d) => (/^\d{4}-\d{2}-\d{2}$/.test(d || '') ? WD[new Date(d + 'T12:00').getDay()] : '');
/** 條碼：同一串字永遠長一樣 */
export const bars = (s, n = 34) => { let x = 7; for (const c of String(s)) x = (x * 31 + c.charCodeAt(0)) >>> 0; return h('span.vb', { 'aria-hidden': 'true' }, Array.from({ length: n }, () => { x = (x * 1103515245 + 12345) >>> 0; return h('i', { style: { flexGrow: 1 + (x >>> 16) % 4, opacity: (x >>> 12) % 3 ? 1 : 0 } }); })); };

export function maker(stage, o) {
  return stage.push((v) => {
    const src = o.id && piece(o.id), d = src ? JSON.parse(JSON.stringify(src.d)) : { ...o.d }; let dirty = false; const was = JSON.stringify(d); if (o.id && !src) { v.draw(() => empty({ title: '這一件已經刪掉了' })); return; }
    v.title(src ? '編輯' + o.name : '新' + o.name); const touch = () => { dirty = true; }, put = (k, x) => { d[k] = x; touch(); v.redraw(); };
    const make = () => shot(o.shoot ? o.shoot(d) : o.look(d, 350), { scale: o.scale || 4 }), save = async () => { const r = await keep({ ...(o.id ? { id: o.id } : { t: o.t }), title: o.title(d) || o.name, d }); o.id = r.id; dirty = false; return r.id; };
    v.right(o.id && iconBtn('trash', '刪除', async () => { dirty = false; await toss(stage, o.id); v.close(); }), iconBtn('share', '分享', stage.run(async () => { const id = await save(); ship(stage, { id, name: o.title(d) || o.name, make }); })));
    v.guard(async () => (dirty && JSON.stringify(d) !== was ? stage.confirm({ title: '放棄這次的內容？', text: '離開後不會保留。', ok: '放棄', danger: true }) : true));
    const one = (f) => {
      const set = (x) => put(f.k, x), lab = f.label;
      if (f.kind === 'area') return field(lab, area({ value: d[f.k], max: f.max || 200, placeholder: f.ph || '選填', oninput: set }), { key: f.k });
      if (f.kind === 'date' || f.kind === 'time') return field(lab, input({ type: f.kind, value: d[f.k] || '', onchange: set }), { key: f.k });
      if (f.kind === 'color') return h('div.so-fld', { key: f.k }, h('label', lab), swatches(d[f.k], set));
      if (f.kind === 'pick') return h('div.so-fld', { key: f.k }, h('label', lab), chips(f.options, d[f.k] ?? f.options[0][0], set, { label: lab }));
      if (f.kind === 'switch') return h('div.so-list', { key: f.k }, switchRow({ title: lab, on: !!d[f.k], onchange: set }));
      if (f.kind === 'pic') return h('div.so-fld', { key: f.k }, h('label', lab), h('div.vm-pic', h('button', { 'aria-label': d[f.k] ? '換圖' : '放圖', onclick: stage.run(async () => { const x = await art(stage, { side: 1500, bytes: 360000 }); if (x) set(x); }) }, d[f.k] ? photo(d[f.k]) : icon('image-plus', 24)), d[f.k] && btn('拿掉', () => set(''), { small: true })));
      if (f.kind === 'items') { const l = d[f.k] || []; return h('div.so-fld', { key: f.k }, h('label', lab), h('div.vm-items', l.map((x, i) => h('div', { key: x.i + i }, h('button', { 'aria-label': '拿掉', onclick: () => set(l.filter((_, n) => n !== i)) }, photo(x.i), icon('x', 13)), input({ value: x.t || '', max: 20, raw: true, placeholder: '名稱', label: '展品名稱', oninput: (t) => { x.t = t; touch(); v.redraw(); } }))), l.length < (f.max || 6) && h('button.add', { onclick: stage.run(async () => { const x = await art(stage, { multi: true, max: (f.max || 6) - l.length, side: 900, bytes: 200000 }); if (x.length) set([...l, ...x.map((i) => ({ i, t: '' }))].slice(0, f.max || 6)); }) }, icon('plus', 20), '加圖'))); }
      return field(lab, input({ value: d[f.k] ?? '', max: f.max || 40, raw: true, mode: f.mode, placeholder: f.ph || '選填', oninput: set }), { key: f.k });
    };
    v.draw(() => { const w = Math.min(o.wide ? o.wide(d) : 330, (v.body.clientWidth || innerWidth) - 40); return [h('div.vm-top', { key: 'top' }, o.look(d, w)), h('div.vm-forms', { key: 'forms', role: 'radiogroup', 'aria-label': '樣子' }, o.forms.map(([k, n]) => h('button', { key: k, role: 'radio', 'aria-checked': d.f === k, onclick: () => put('f', k) }, h('span', o.look({ ...d, f: k }, o.thumb ? o.thumb(k) : 76)), n))), pair(o.fields(d).filter(Boolean), one)]; });
    v.foot(btn(o.id ? '儲存' : '收好', stage.run(async () => { const fresh = !o.id; await save(); v.close(o.id); if (fresh) stage.toast('收好了'); }), { kind: 'main', block: true }));
  });
}
/** half 標記的兩個欄位並排 */
const pair = (l, one) => { const out = []; for (let i = 0; i < l.length; i++) { if (l[i].half && l[i + 1]?.half) { out.push(h('div.oe-two', { key: l[i].k + '2' }, one(l[i]), one(l[i + 1]))); i++; } else out.push(one(l[i])); } return out; };
export { den };
