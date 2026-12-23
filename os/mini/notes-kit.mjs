// 共享筆記各個畫面共用的東西：書架的種類、頁與頁怎麼找、圖片怎麼拿、選書架與標籤的面板。
//
//   shelf：書架。data.type 空白＝資料夾、wiki、faq、lore（設定集）；body＝首頁的介紹
//   page ：一頁。parent＝書架（沒有＝不分類）；data：{ tags:[…], pin:true, cat:'人物', cover:'pic 編號', facts:[{ k, v }], media:{…} }
//   圖片放在聊天室的共享空間（putBlob），內文寫成 ![說明](pic:編號)。
import { h, icon, btn, iconBtn, input, field, row, list, chips, name, time } from '../social/kit.mjs';
import { pick, shrink, putBlob, blobURL } from '../social/media.mjs';
import { finder as linker, about, fold } from './notes-model.mjs';

export const TYPES = {
  '': { name: '資料夾', icon: 'folder', page: '筆記', add: '寫一頁', title: '標題' },
  wiki: { name: 'Wiki', icon: 'library', page: '條目', add: '寫一條', title: '條目名稱' },
  faq: { name: 'FAQ', icon: 'circle-help', page: '問題', add: '加問題', title: '問題' },
  lore: { name: '設定集', icon: 'book-marked', page: '設定', add: '加設定', title: '名稱' }
};
export const CATS = ['人物', '地點', '物品', '組織', '事件', '規則'];   // 設定集的分類；也可以自己取名
export const typeOf = (shelf) => TYPES[shelf?.data?.type || ''] || TYPES[''];

/** 這個聊天室的整本筆記。頁一變，對照表就重算一次 */
export class Book {
  constructor(app) { this.app = app; this.s = app.store; this.key = null; }
  get pages() { return this.s.list('page'); }
  get shelves() { return this.s.list('shelf'); }
  in(shelf) { return this.s.list('page', { parent: shelf || null }); }
  /** find('頁名', 目前的書架) → 頁 或 null */
  find(name, near) {
    const pages = this.pages, key = pages.map((p) => p.id + p.title + p.parent).join() + this.shelves.map((x) => x.title).join();
    if (key !== this.key) { this.key = key; this.map = linker(pages, this.shelves); }
    return this.map(name, near);
  }
  img(src) { return src.startsWith('pic:') ? () => blobURL(src.slice(4)) : null; }
  /** 這個書架裡提到、但還沒有人寫的頁名 */
  wanted(shelf) {
    const out = new Map();
    for (const p of [...this.in(shelf.id), { ...shelf, data: {} }]) for (const l of about(p).pages) if (!this.find(l.name, shelf.id)) out.set(fold(l.name), l.name);
    return [...out.values()].slice(0, 24);
  }
  tags() { const n = new Map(); for (const p of this.pages) for (const t of about(p).tags) n.set(t, (n.get(t) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).map((x) => x[0]); }
}

/** 誰、什麼時候改的 */
export const who = (app, id) => (id === app.me ? '我' : app.room.nameOf(id));
export const byline = (app, p) => who(app, p.editor || p.author) + '・' + time.ago(p.changed);

/** 挑照片、放進聊天室 → [{ src:'pic:…', alt:'' }]。files 給了就不用再挑 */
export async function addPhotos(app, files, max = 9) {
  const picked = (files || await pick({ multi: max > 1 })).filter((f) => f.type.startsWith('image/')).slice(0, max), out = [];
  for (const f of picked) { const x = await shrink(f, { side: 1600, bytes: 900000 }); out.push({ src: 'pic:' + await putBlob(app.room.id, x.data, f.name), alt: '' }); }
  return out;
}

/** 選書架。回傳 編號、''（不分類）或 null（取消） */
export const chooseShelf = (app, book, value, title = '放在哪裡') => app.stage.choose({ title, value: value || '', items: [{ id: '', title: '不分類', icon: 'notebook' }, ...book.shelves.map((x) => ({ id: x.id, title: name(x.title), icon: typeOf(x).icon, tone: 't1' }))] });

/** 標籤：打字按換行就加一個，點一下拿掉；下面列出用過的 */
export function tagField(value, known, onchange) {
  const add = (t, el) => { const x = t.replace(/^#+/, '').replace(/[\s,，、#]+/g, '').slice(0, 20); if (el) el.value = ''; if (x && !value.includes(x)) onchange([...value, x].slice(0, 12)); };
  const rest = known.filter((t) => !value.includes(t)).slice(0, 12);
  return h('div.so-fld', { key: 'tags' }, h('div.lb', '標籤'), h('div.nt-tags', value.map((t) => h('button.nt-tag', { key: t, 'aria-label': '拿掉 ' + t, onclick: () => onchange(value.filter((x) => x !== t)) }, name(t), icon('x', 14))),
    h('input', { key: 'in', placeholder: value.length ? '再加一個' : '輸入標籤', 'aria-label': '新增標籤', maxlength: 20, enterkeyhint: 'done', autocomplete: 'off', onkeydown: (e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); add(e.currentTarget.value, e.currentTarget); } }, onblur: (e) => add(e.currentTarget.value, e.currentTarget) })),
    rest.length ? h('div.nt-known', rest.map((t) => h('button', { key: t, onclick: () => add(t) }, '#' + t))) : null);
}

/** 這一頁的資料：書架、標籤；設定集多了分類、封面、欄位 */
export async function editDetails(app, book, p) {
  const f = { parent: p.parent || '', tags: [...(p.data.tags || [])], cat: p.data.cat || '', cover: p.data.cover || null, facts: (p.data.facts || []).map((x) => ({ ...x })) };
  const lore = () => book.s.get(f.parent)?.data.type === 'lore';
  const cats = () => [...new Set([...CATS, ...book.in(f.parent).map((x) => x.data.cat).filter(Boolean), f.cat].filter(Boolean))];
  const l = app.stage.sheet({ title: '頁面資料', body: () => [
    h('div.so-list.flat', { key: 'where' }, row({ title: '書架', value: book.s.get(f.parent)?.title || '不分類', onclick: async () => { const id = await chooseShelf(app, book, f.parent); if (id != null) { f.parent = id; l.redraw(); } } })),
    lore() && h('div.so-fld', { key: 'cat' }, h('div.lb', '分類'), chips([...cats().map((c) => [c, c]), ['+', '自訂', 'plus']], f.cat, async (c) => {
      if (c === '+') { const t = await app.stage.ask({ title: '自訂分類', placeholder: '輸入分類', max: 12, allowEmpty: false }); if (t) f.cat = t; } else f.cat = c || '';
      l.redraw();
    }, { off: true })),
    lore() && h('div.so-fld', { key: 'cover' }, h('div.lb', '封面'), h('div.nt-cover-pick', f.cover ? h('img', { key: f.cover, alt: '封面', ref: (el) => blobURL(f.cover).then((u) => { el.src = u; }, () => {}) }) : h('span', icon('image')),
      btn(f.cover ? '換一張' : '選照片', app.run(async () => { const [x] = await addPhotos(app, null, 1); if (x) { f.cover = x.src.slice(4); l.redraw(); } }), { small: true }), f.cover && btn('拿掉', () => { f.cover = null; l.redraw(); }, { small: true, kind: 'text' }))),
    lore() && h('div.so-fld', { key: 'facts' }, h('div.lb', '欄位'), h('div.nt-facts-edit', f.facts.map((x, i) => h('div', { key: 'f' + i }, input({ value: x.k, placeholder: '項目', max: 16, label: '項目', oninput: (t) => { x.k = t; } }), input({ value: x.v, placeholder: '內容', max: 200, label: '內容', oninput: (t) => { x.v = t; } }), iconBtn('x', '拿掉這一欄', () => { f.facts.splice(i, 1); l.redraw(); })))),
      f.facts.length < 20 && btn('加欄位', () => { f.facts.push({ k: '', v: '' }); l.redraw(); }, { small: true, icon: 'plus' })),
    tagField(f.tags, book.tags(), (t) => { f.tags = t; l.redraw(); })
  ], foot: () => [btn('儲存', app.run(async () => {
    const facts = f.facts.map((x) => ({ k: x.k.trim(), v: x.v.trim() })).filter((x) => x.k || x.v);
    await app.store.save(p.id, { parent: f.parent || null, data: { tags: f.tags.length ? f.tags : null, cat: f.cat || null, cover: f.cover, facts: facts.length ? facts : null } }); l.close(true);
  }), { kind: 'main' })] });
  return l.done;
}

/** 新增或修改書架。回傳 編號（新增）、true（改好了）或 null */
export async function editShelf(app, book, x, type = '') {
  const f = { title: x?.title || '', type: x ? x.data.type || '' : type };
  const l = app.stage.sheet({ title: x ? '書架' : '新增書架', focus: !!x, body: () => [
    field('名稱', input({ value: f.title, placeholder: '輸入名稱', max: 30, oninput: (t) => { f.title = t; } }), { key: 'n' }),
    h('div.so-fld', { key: 't' }, h('div.lb', '種類'), h('div.nt-kinds', { role: 'radiogroup', 'aria-label': '種類' }, Object.entries(TYPES).map(([k, t]) => h('button', { key: k || 'dir', role: 'radio', 'aria-checked': f.type === k, onclick: () => { f.type = k; l.redraw(); } }, sketch(k), h('b', t.name)))))
  ], foot: () => [btn(x ? '儲存' : '新增', app.run(async () => {
    const title = f.title.replace(/\s+/g, ' ').trim(); if (!title) throw new Error('幫書架取個名字。');
    if (x) { await app.store.save(x.id, { title, data: { type: f.type || null } }); l.close(true); return; }
    const p = app.store.add('shelf', { title, data: f.type ? { type: f.type } : {}, pos: app.store.after(book.shelves) }); await p; l.close(p.id);
  }), { kind: 'main' })] });
  return (await l.done) || null;
}
/** 四種書架各自的樣子：畫成一小張版面，看圖就知道差在哪裡 */
function sketch(k) {
  const bar = (w, c) => h('i', { class: c, style: { width: w + '%' } });
  const inside = { '': [bar(86), bar(70), bar(78), bar(54)], wiki: [bar(44, 'a'), h('span', bar(30, 'n'), bar(58)), h('span', bar(30, 'n'), bar(46)), h('span', bar(30, 'n'), bar(52))], faq: [bar(74, 'a'), bar(92), bar(66), bar(80, 'a')], lore: [h('span.g', h('i.b'), h('i.b')), h('span.g', h('i.b'), h('i.b'))] }[k];
  return h('span.nt-sketch', { class: 'is-' + (k || 'dir'), 'aria-hidden': 'true' }, inside);
}
