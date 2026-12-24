// 編輯主頁用的面板：每一種方塊的內容、每一條資料。改一個字，底下的主頁馬上跟著變；關掉面板就是改好了，要反悔按復原。
//   await EDITORS.photos(stage, 內容, put)      put(新的內容) 每改一次叫一次
//   await editFact(stage, 'birth', 現在的值)    回傳新的值、null＝拿掉、undefined＝沒有改
import { h, svg, icon, btn, field, input, area, select, segmented, chips, switchRow, pic, time } from '../../social/kit.mjs';
import { pickPhotos, putMedia, mediaURL } from '../../social/media.mjs';
import { DOING, count, host } from '../blocks.mjs';

let n = 0; const mark = (x) => ({ ...x, $: ++n }), bare = ({ $, ...x }) => x;
const done = (s) => btn('完成', () => s.close(), { kind: 'main', block: true });

/** 一份可以加、可以拿掉的清單：平常收成一列一列，點開那一列才有欄位可以填 */
function many(stage, { title, items, max, blank, line, form, add, good, put }) {
  let all = (items.length ? items : [blank()]).map(mark), open = items.length ? 0 : all[0].$;
  const send = () => put(all.filter(good).map(bare)), set = (x) => (p) => { Object.assign(x, p); send(); s.redraw(); };
  const shift = (i, k) => { const [x] = all.splice(i, 1); all.splice(i + k, 0, x); send(); s.redraw(); };
  const s = stage.sheet({ title, body: () => [
    h('div.pf-many', { key: 'many' }, all.map((x, i) => { const on = open === x.$; return h('section', { key: x.$, class: on && 'on' },
      h('button.head', { 'aria-expanded': on, onclick: () => { open = on ? 0 : x.$; s.redraw(); } }, line(x), icon(on ? 'chevron-up' : 'chevron-down')),
      on && h('div.form', { key: 'form' }, form(x, set(x)), h('div.pf-tail', { key: 'tail' }, all.length > 1 && [h('button', { disabled: i === 0, onclick: () => shift(i, -1) }, icon('arrow-up'), '往上'), h('button', { disabled: i === all.length - 1, onclick: () => shift(i, 1) }, icon('arrow-down'), '往下')], h('button.bad', { onclick: () => { all.splice(i, 1); if (!all.length) { send(); s.close(); return; } open = 0; send(); s.redraw(); } }, icon('trash'), '拿掉')))); })),
    all.length < max && h('button.pf-plus', { key: 'plus', onclick: () => { const x = mark(blank(all.at(-1))); all.push(x); open = x.$; s.redraw.now(); const el = s.body.querySelector('.pf-many > .on input'); el?.focus(); el?.scrollIntoView({ block: 'center' }); } }, icon('plus', 18), add)
  ], foot: (l) => done(l) });
  if (!items.length) requestAnimationFrame(() => s.body.querySelector('.pf-many input')?.focus({ preventScroll: true }));
  return s.done;
}

// ---------- 照片的四種排法 ----------
const LOOKS = [['wall', '一面牆', 'M2 2h26v14H2zM31 2h15v14H31zM2 19h15v15H2zM20 19h26v15H20z'], ['grid', '格子', 'M2 2h13v10H2zM17.5 2h13v10h-13zM33 2h13v10H33zM2 14h13v10H2zM17.5 14h13v10h-13zM33 14h13v10H33zM2 26h13v8H2zM17.5 26h13v8h-13zM33 26h13v8H33z'], ['film', '底片', 'M0 8h48v20H0zM4 11.5h11v13H4zM18.5 11.5h11v13h-11zM33 11.5h11v13H33z'], ['pile', '一疊', 'M9 8l22-4 4.500 22-22 4.500zM16 6h24v24H16z']];
async function photos(stage, d, put) {
  let items = [...(d.items || [])], look = d.look || 'wall', busy = 0, first = !items.length;
  const send = () => { put({ look, items }); s.redraw(); };
  const add = stage.run(async () => {
    const got = await pickPhotos({ multi: true, max: 9 - items.length - busy }); if (!got.length) return; busy += got.length; s.redraw();
    for (const x of got) { try { const id = await putMedia(x.data, { name: x.name || 'photo.jpg', w: x.w, h: x.h }); items = [...items, { id, w: x.w, h: x.h }]; } catch (e) { stage.fail(e); } busy--; send(); }
  });
  const edit = (e, i) => { const x = items[i]; stage.menu(e.currentTarget, [
    { icon: 'text-quote', label: x.cap ? '改說明' : '寫說明', run: async () => { const t = await stage.ask({ title: '這張照片的說明', value: x.cap || '', max: 40, placeholder: '哪裡、什麼時候、那天怎麼了', raw: true }); if (t != null) { items = items.map((y) => (y.id === x.id ? { ...y, cap: t || undefined } : y)); send(); } } },
    i > 0 && { icon: 'arrow-left', label: '往前移', run: () => { const l = [...items]; l.splice(i - 1, 0, l.splice(i, 1)[0]); items = l; send(); } }, i < items.length - 1 && { icon: 'arrow-right', label: '往後移', run: () => { const l = [...items]; l.splice(i + 1, 0, l.splice(i, 1)[0]); items = l; send(); } },
    '-', { icon: 'trash', label: '拿掉', bad: true, run: () => { items = items.filter((y) => y.id !== x.id); send(); } }]); };
  const s = stage.sheet({ title: '照片牆', body: () => [
    h('div.pf-looks', { role: 'radiogroup', 'aria-label': '排法', key: 'looks' }, LOOKS.map(([k, name, path]) => h('button', { key: k, role: 'radio', 'aria-checked': look === k, onclick: () => { look = k; send(); } }, svg('svg', { viewBox: '0 0 48 36', 'data-so': '', 'aria-hidden': 'true' }, svg('path', { d: path, 'fill-rule': 'evenodd' })), h('span', name)))),
    h('div.pf-thumbs', { key: 'thumbs' }, items.map((x, i) => h('button', { key: x.id, 'aria-label': '第 ' + (i + 1) + ' 張' + (x.cap ? '，' + x.cap : '') + '，調整', onclick: (e) => edit(e, i) }, pic(() => mediaURL(x.id), { key: x.id, ratio: 1 }), x.cap && h('i', { 'data-no-hans': '' }, x.cap))),
      Array.from({ length: busy }, (_, i) => h('span.busy', { key: 'b' + i, role: 'status', 'aria-label': '上傳中' })), items.length + busy < 9 && h('button.add', { key: 'add', 'aria-label': '加照片', onclick: add }, icon('plus', 24)))
  ], foot: (l) => done(l) });
  if (first) { first = false; add(); }
  return s.done;
}

// ---------- 文字 ----------
const SAY = { plain: '想說的話', quote: '一句喜歡的話', list: '一行寫一件' };
function text(stage, d, put) {
  const f = { look: d.look || 'plain', text: d.text || '', by: d.by || '' }, send = () => { put({ ...f }); s.redraw(); };
  const s = stage.sheet({ title: '文字', focus: 'textarea', body: () => [h('div.pf-seg', { key: 'look' }, segmented([['plain', '一段話'], ['quote', '引用'], ['list', '清單']], f.look, (k) => { f.look = k; send(); }, { label: '寫成什麼樣子' })),
    h('div.pf-write', { key: 'w', class: f.look }, field(null, area({ value: f.text, max: 400, rows: 5, tall: 300, label: SAY[f.look], placeholder: SAY[f.look], oninput: (t) => { f.text = t; send(); } })), h('i', { class: 'n' }, [...f.text].length + '/400')),
    f.look === 'quote' && field('誰說的', input({ value: f.by, max: 40, placeholder: '選填', raw: true, oninput: (t) => { f.by = t; send(); } }), { key: 'by' })], foot: (l) => done(l) });
  return s.done;
}

// ---------- 日子、正在、連結 ----------
const summary = (title, sub, lead) => [lead, h('span', { key: 'x' }, h('b', { 'data-no-hans': '' }, title), h('small', sub))];
const dates = (stage, d, put) => many(stage, { title: '倒數與紀念', items: d.items || [], max: 6, add: '加一個日子', put: (items) => put({ items }), good: (x) => x.t.trim() && /^\d{4}-\d\d-\d\d$/.test(x.d),
  blank: () => ({ t: '', d: time.dayKey() }), line: (x) => { const c = x.d ? count(x) : null; return summary(x.t || '還沒取名字', c ? [c.before, c.n ? c.n.toLocaleString('en') : '', c.unit].filter(Boolean).join(' ') : '選一個日期'); },
  form: (x, set) => [field('什麼日子', input({ value: x.t, max: 16, placeholder: '生日、漫展、交稿', raw: true, oninput: (t) => set({ t }) }), { key: 't' }), field('日期', input({ type: 'date', value: x.d, min: '1900-01-01', max: '2199-12-31', oninput: (v) => set({ d: v }) }), { key: 'd' }), h('div.so-list.flat', { key: 'y' }, switchRow({ title: '每年都算', on: !!x.y, onchange: (y) => set({ y: y || undefined }) }))] });
const now = (stage, d, put) => many(stage, { title: '正在', items: d.items || [], max: 6, add: '加一樣', put: (items) => put({ items }), good: (x) => x.t.trim(),
  blank: (last) => ({ k: last ? { watch: 'listen', listen: 'read', read: 'play', play: 'watch' }[last.k] : 'watch', t: '', by: '' }), line: (x) => summary(x.t || '還沒寫', DOING[x.k][0], x.img ? h('span.pf-cov', { key: 'l' }, pic(() => mediaURL(x.img), { key: x.img })) : h('span.pf-cov', { key: 'l' }, icon(DOING[x.k][1], 18))),
  form: (x, set) => [chips(Object.entries(DOING).map(([k, [name, glyph]]) => [k, name, glyph]), x.k, (k) => set({ k }), { key: 'k', label: '在做什麼' }), field('名字', input({ value: x.t, max: 40, placeholder: { watch: '動畫、影集、電影', listen: '歌、專輯、廣播劇', play: '遊戲', read: '漫畫、小說' }[x.k], raw: true, oninput: (t) => set({ t }) }), { key: 't' }), field('補一句', input({ value: x.by, max: 30, placeholder: '第幾集、誰唱的、進度', raw: true, oninput: (by) => set({ by }) }), { key: 'by' }),
    h('button.pf-plus', { key: 'img', onclick: stage.run(async () => { if (x.img) { set({ img: undefined }); return; } const [p] = await pickPhotos({ multi: false, max: 1, side: 720, bytes: 240000 }); if (p) set({ img: await putMedia(p.data, { name: 'cover.jpg', w: p.w, h: p.h }) }); }) }, icon(x.img ? 'x' : 'image', 18), x.img ? '拿掉封面' : '放封面')] });
const http = (u) => { const t = u.trim(); return !t || /^https?:\/\//i.test(t) ? t : 'https://' + t.replace(/^\/+/, ''); }, okLink = (u) => /^https?:\/\/([a-z0-9]([a-z0-9-]*[a-z0-9])?\.)+[a-z]{2,24}(:\d{2,5})?([/?#][^\s<>"]*)?$/i.test(u);
const links = (stage, d, put) => many(stage, { title: '連結', items: d.items || [], max: 5, add: '加一個連結', put: (items) => put({ items: items.map((x) => ({ t: x.t, u: http(x.u) })) }), good: (x) => okLink(http(x.u)),
  blank: () => ({ t: '', u: '' }), line: (x) => summary(x.t || (okLink(http(x.u)) ? host(http(x.u)) : '新的連結'), okLink(http(x.u)) ? host(http(x.u)) : '貼上網址'),
  form: (x, set) => [field('網址', input({ type: 'url', mode: 'url', value: x.u, max: 300, placeholder: 'https://', raw: true, oninput: (u) => set({ u }) }), { key: 'u', error: x.u.length > 6 && !okLink(http(x.u)) ? '這個網址不完整' : null }), field('顯示的名字', input({ value: x.t, max: 24, placeholder: okLink(http(x.u)) ? host(http(x.u)) : '選填', raw: true, oninput: (t) => set({ t }) }), { key: 't' })] });
export const EDITORS = { text, photos, dates, now, links };

// ---------- 資料 ----------
const SIGNS = ['摩羯座', '水瓶座', '雙魚座', '牡羊座', '金牛座', '雙子座', '巨蟹座', '獅子座', '處女座', '天秤座', '天蠍座', '射手座'], EDGE = [20, 19, 21, 20, 21, 21, 23, 23, 23, 23, 22, 22];
/** '03-07' → 雙魚座 */
export const signOf = (v) => { const [m, d] = v.split('-').map(Number); return SIGNS[d >= EDGE[m - 1] ? m % 12 : m - 1]; };
export async function editFact(stage, k, cur) {
  const f = { v: '', t: '', all: false, ...cur }, [m0, d0] = k === 'birth' && f.v ? f.v.split('-').map(Number) : [0, 0]; let m = m0, dd = d0, err = '', result;
  const days = () => new Date(2024, m || 1, 0).getDate(), up = () => { err = ''; s.redraw(); };
  const FORM = {
    place: () => field(null, input({ value: f.v, max: 20, label: '所在地', placeholder: '台中、海邊、書房', raw: true, oninput: (t) => { f.v = t; } }), { error: err }),
    birth: () => h('div.pf-two', select([[0, '月'], ...Array.from({ length: 12 }, (_, i) => [i + 1, i + 1 + ' 月'])], m, (x) => { m = +x; dd = Math.min(dd, days()); up(); }, { label: '月' }), select([[0, '日'], ...Array.from({ length: days() }, (_, i) => [i + 1, i + 1 + ' 日'])], dd, (x) => { dd = +x; up(); }, { label: '日' })),
    star: () => chips(SIGNS.map((x) => [x, x]), f.v, (x) => { f.v = x; up(); }, { label: '星座' }),
    pron: () => [chips(['她', '他', 'TA', '都可以'].map((x) => [x, x]), f.v, (x) => { f.v = x; up(); }, { label: '代詞', key: 'c' }), field('或自己寫', input({ value: ['她', '他', 'TA', '都可以'].includes(f.v) ? '' : f.v, max: 20, raw: true, oninput: (t) => { f.v = t; } }), { key: 'i' })],
    own: () => [field('名稱', input({ value: f.t, max: 6, placeholder: '身高、血型、CP', raw: true, oninput: (t) => { f.t = t; } }), { key: 't', error: err }), field('內容', input({ value: f.v, max: 20, raw: true, oninput: (t) => { f.v = t; } }), { key: 'v' })]
  }, NAME = { place: '所在地', birth: '生日', star: '星座', pron: '代詞', own: '自訂的資料' };
  const save = () => { if (k === 'birth') f.v = m && dd ? String(m).padStart(2, '0') + '-' + String(dd).padStart(2, '0') : ''; f.v = f.v.trim(); f.t = f.t.trim(); if (!f.v || (k === 'own' && !f.t)) { if (k === 'own' && (f.v || f.t)) { err = '名稱和內容都要寫'; s.redraw(); return; } result = null; } else result = { k, v: f.v, ...(k === 'own' ? { t: f.t } : {}), ...(f.all ? { all: true } : {}) }; s.close(); };
  const s = stage.sheet({ title: NAME[k], focus: k === 'place' || k === 'own', body: () => [h('div.pf-fact', { key: 'f' }, FORM[k]()), h('div.so-list.flat', { key: 'all', style: { marginTop: '8px' } }, switchRow({ title: '陌生人也看得到', sub: k === 'birth' ? '只會顯示幾月幾日' : '關著就只有好友看得到', on: f.all, onchange: (x) => { f.all = x; } }))],
    foot: [cur && btn('拿掉', () => { result = null; s.close(); }, { kind: 'ghost' }), btn('完成', () => save(), { kind: 'main' })] });
  await s.done; return result;
}
