// 每一種欄位怎麼填。新名片的一題一頁、編輯頁的面板都用同一支。
//   control({ stage, k, v, set, redraw, alias, face, ask }) → 節點
//     v 現在的值、set(新的值)（空的給 null）、redraw() 重畫、ask：在「一題一頁」裡（字大一點、少放選項）
//   openField(stage, { k, entry, alias, face, save(entry) })   面板或整頁，填完按完成
// 值的形狀看 fields.mjs 檔頭；大小與網址的檢查以伺服器為準，這裡只先擋明顯的。
import { publicWorks } from './fromden.mjs';
import { h, icon, btn, iconBtn, textBtn, row, list, section, field, input, area, select, chips, segmented, switchRow, range, css, okImg, time, empty, waiting } from '../social/kit.mjs';
import { rpc } from '../social/net.mjs';
import { pickPhotos, putMedia, mediaURL, record, voice } from '../social/media.mjs';
import { go } from '../social/go.mjs';
import { FIELDS, ZODIAC, LANG_KIND, LANGS, RESUME, BIRTH, NOW, blank, signOf, dateText } from './fields.mjs';
await css(import.meta.url, './edit.css');

const clean = (s, max) => [...String(s || '').replace(/\s+/g, ' ').trim()].slice(0, max).join('');
const okURL = (u) => /^https:\/\/[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)+(:\d{2,5})?([/?#][^\s<>"'\\`]*)?$/.test(u);

/** 一張圖：挑、縮小、上傳。回傳 { img, r 長寬比 } 或 null */
export async function photo(stage, side = 1280) {
  const [p] = await pickPhotos({ multi: false, max: 1, side }); if (!p) return null; stage.toast('正在上傳');
  try { const img = await putMedia(p.data, { name: p.name, w: p.w, h: p.h }); stage.toast('已放上圖片'); return { img, r: Math.round(p.w / p.h * 100) / 100 }; } catch (e) { stage.fail(e); return null; }
}
const thumb = (id, cls = '') => { const el = h('span.fe-th', { key: 'p' + id, keep: true, class: cls }, h('img', {})); mediaURL(id).then((u) => { el.firstChild.src = u; }, () => el.classList.add('lost')); return el; };
/** 一行輸入加一顆「加入」：打完按 Enter 就進去，可以連續加 */
/** 打了字還沒按「加入」就按完成：一起收進去，不會不見 */
export const flush = (root) => root?.querySelectorAll('.fe-add').forEach((x) => { if (x.firstChild.value.trim()) x.lastChild.click(); });
const adder = (key, placeholder, max, add) => { const go_ = (el) => { const t = clean(el.value, max); if (!t) { el.focus(); return; } if (add(t) !== false) { el.value = ''; el.focus(); } }; return h('div.fe-add', { key }, input({ placeholder, max, enter: 'done', label: placeholder, onenter: (_, e) => go_(e.currentTarget) }), h('button.so-btn.soft', { onclick: (e) => go_(e.currentTarget.previousSibling) }, '加入')); };

const make = {
  text: ({ F, v, set, ask }) => field(null, input({ value: v || '', max: F.max, placeholder: F.hint, raw: F.raw, label: F.t, caps: F.raw ? 'off' : 'sentences', oninput: (t) => set(t || null) })),
  long: ({ F, v, set }) => field(null, area({ value: v || '', max: F.max, rows: 5, tall: 300, placeholder: F.hint, label: F.t, oninput: (t) => set(t.trim() ? t : null) }), { count: [...(v || '')].length + '/' + F.max }),
  pick: ({ F, v, set }) => [chips(F.opts.map((x) => [x, x]), F.opts.includes(v) ? v : null, set, { off: true, key: 'c', label: F.t }), h('div.fe-or', { key: 'o' }, input({ value: F.opts.includes(v) ? '' : v || '', max: F.max, placeholder: '自己寫', label: '自己寫', oninput: (t) => set(clean(t, F.max) || null) }))],
  zodiac: ({ v, set }) => chips(Object.entries(ZODIAC), v || null, set, { off: true, label: '星座' }),
  photo({ stage, v, set, alias, face }) {
    const has = v?.img, own = !alias && okImg(face);
    const pick = async () => { const p = await photo(stage, 1440); if (p) set({ img: p.img }); };
    return h('div.fe-photo', { key: 'ph' }, h('button.fe-frame', { onclick: pick, 'aria-label': has ? '換一張' : '選一張圖' }, has ? thumb(v.img) : own ? h('img', { src: face, key: 'own' }) : h('span.no', icon('image-plus', 30))), h('div.fe-photo-x', btn(has ? '換一張' : '選擇圖片', pick, { small: true, icon: 'image' }), has && btn('移除', () => set(null), { small: true, kind: 'text' })), !has && own && h('p.so-note', '未選擇時使用帳號頭像'));
  },
  birthday({ v, set }) {
    const [y, m, d] = (() => { const p = String(v?.d || '').split('-'); return p.length === 3 ? p : ['', p[0] || '', p[1] || '']; })(), now = new Date().getFullYear();
    const put = (a, b, c, show = v?.show) => { if (!b && !c && !a) return set(null); set({ d: [a, b || '01', c || '01'].filter(Boolean).join('-'), show: !a && (!show || show === 'full') ? 'day' : show || 'day' }); };
    const pad = (n) => String(n).padStart(2, '0'), nums = (a, b, u) => Array.from({ length: Math.abs(b - a) + 1 }, (_, i) => a + (b > a ? i : -i)).map((n) => [u === '年' ? String(n) : pad(n), n + ' ' + u]), days = new Date(+y || 2000, +m || 1, 0).getDate();
    return [h('div.fe-date', { key: 'd' }, select([['', '年份'], ...nums(now, 1920, '年')], y, (x) => put(x, m, d), { label: '年' }), select([['', '月'], ...nums(1, 12, '月')], m, (x) => put(y, x, +d > new Date(+y || 2000, +x || 1, 0).getDate() ? '01' : d), { label: '月' }), select([['', '日'], ...nums(1, days, '日')], d, (x) => put(y, m, x), { label: '日' })),
      v && [h('div.fe-lb', { key: 'l' }, '顯示'), segmented(Object.entries(BIRTH).filter(([k]) => k !== 'full' || y), v.show, (x) => set({ ...v, show: x }), { key: 's', name: 'birth', label: '生日顯示方式' }), v.show === 'sign' && h('p.so-note', { key: 'z' }, ZODIAC[signOf(v.d)])]];
  },
  many({ stage, F, v, set, ask, redraw }) {
    const l = v || [], on = l.map((x) => x.t), put = (x) => set(x.length ? x : null);
    const add = (t) => { if (on.includes(t)) return true; if (l.length >= F.max) { stage.toast('最多 ' + F.max + ' 個'); return false; } put([...l, { t }]); return true; };
    const say = async (x) => { const n = await stage.ask({ title: x.t, label: '點開後顯示的說明', value: x.n || '', max: 80, multi: true }); if (n != null) put(l.map((y) => (y.t === x.t ? { t: y.t, ...(n ? { n } : {}) } : y))); };
    return [chips([...new Set([...on, ...F.opts])].map((x) => [x, x]), on, (x) => { if (x.length > on.length && l.length >= F.max) { stage.toast('最多 ' + F.max + ' 個'); redraw(); return; } put(x.map((t) => l.find((y) => y.t === t) || { t })); }, { multi: true, key: 'c', label: F.t }), adder('ad', '自訂', F.tmax || 12, add),
      !ask && F.note && l.length > 0 && section('說明', { key: 'n', class: 'fe-sec' }, list(l.map((x) => row({ key: x.t, title: x.t, value: x.n || '選填', onclick: () => say(x) }))))];
  },
  langs({ stage, F, v, set }) {
    const l = v || [], put = (x) => set(x.length ? x : null);
    const edit = async (i) => { const x = await sheet(stage, l[i].t, l[i], (d, s) => [segmented(Object.entries(LANG_KIND), d.k || 'use', (k) => { d.k = k; s.redraw(); }, { name: 'lang', label: '使用方式' }), field('程度', input({ value: d.s || '', max: 16, placeholder: '例：N2', oninput: (t) => { d.s = t; } }))]); if (x === 'drop') put(l.filter((_, n) => n !== i)); else if (x) put(l.map((y, n) => (n === i ? strip(x) : y))); };
    const add = (t) => { if (!l.some((x) => x.t === t) && l.length < F.max) put([...l, { t, k: l.length ? 'learn' : 'native' }]); };
    return [l.length > 0 && list(l.map((x, i) => row({ key: x.t, title: x.t, value: [LANG_KIND[x.k], x.s].filter(Boolean).join('・'), onclick: () => edit(i) }))), h('div.fe-gap', { key: 'g' }, chips(LANGS.filter((t) => !l.some((x) => x.t === t)).map((t) => [t, t]), null, add, { label: '加入語言' })), adder('ad', '其他語言', 16, (t) => { add(t); })];
  },
  bars({ stage, F, v, set, redraw }) {
    const l = v || [], put = (x) => set(x.length ? x : null), add = (t) => { if (l.length >= F.max) { stage.toast('最多 ' + F.max + ' 項'); return false; } if (!l.some((x) => x.t === t)) put([...l, { t, v: 60 }]); return true; };
    const more = (i, e) => stage.menu(e.currentTarget, [{ icon: 'pencil', label: '說明', run: async () => { const n = await stage.ask({ title: l[i].t, label: '點開後顯示的說明', value: l[i].n || '', max: 80, multi: true }); if (n != null) put(l.map((x, k) => (k === i ? strip({ ...x, n }) : x))); } }, i > 0 && { icon: 'arrow-up', label: '上移', run: () => put(move(l, i, i - 1)) }, { icon: 'trash', label: '移除', bad: true, run: () => put(l.filter((_, k) => k !== i)) }]);
    return [l.length > 0 && h('div.so-list.fe-bars', { key: 'l' }, l.map((x, i) => h('div', { key: x.t }, h('b.so-clip', x.t), h('output', String(Math.round(x.v))), iconBtn('more', x.t + '的更多選項', (e) => more(i, e)), range(x.v, (n) => { put(l.map((y, k) => (k === i ? { ...y, v: n } : y))); }, { label: x.t, step: 5 })))),
      l.length < F.max && [h('div.fe-gap', { key: 'g' }, chips(F.opts.filter((t) => !l.some((x) => x.t === t)).map((t) => [t, t]), null, add, { label: '加入興趣' })), adder('ad', '其他興趣', 12, add)]];
  },
  items({ stage, F, k, v, set, ask }) {
    const l = v || [], put = (x) => set(x.length ? x : null), W = F.with || [], pics = F.need === 'img';
    const full = () => { if (l.length >= F.max) { stage.toast('最多 ' + F.max + ' 筆'); return true; } return false; };
    const edit = async (i, first) => {
      const cur = i < 0 ? { t: '', ...first } : l[i];
      const x = await sheet(stage, i < 0 ? '新增' : '編輯', cur, (d, s) => [
        W.includes('img') && h('div.fe-pic', { key: 'pic' }, h('button', { 'aria-label': d.img ? '換一張' : '選一張圖', onclick: async () => { const p = await photo(stage); if (p) { d.img = p.img; d.r = p.r; s.redraw(); } } }, d.img ? thumb(d.img) : h('span.no', icon('image-plus', 24))), d.img && !pics && textBtn('移除圖片', () => { delete d.img; delete d.r; s.redraw(); })),
        F.opts && i < 0 && chips(F.opts.map((t) => [t, t]), d.t, (t) => { d.t = t; s.redraw(); }, { key: 'op', label: F.hint }),
        field(F.hint || '名稱', input({ value: d.t || '', max: F.tmax || 40, oninput: (t) => { d.t = t; } }), { key: 't' + (F.opts ? d.t : '') }),
        W.includes('by') && field(F.by || '出處', input({ value: d.by || '', max: 40, oninput: (t) => { d.by = t; } }), { key: 'by' }),
        W.includes('s') && field(F.say || '說明', area({ value: d.s || '', max: F.smax || 120, rows: 2, oninput: (t) => { d.s = t; } }), { key: 's' }),
        W.includes('url') && field('連結', input({ value: d.url || '', max: 400, type: 'url', mode: 'url', placeholder: 'https://', raw: true, oninput: (t) => { d.url = t; } }), { key: 'u' })
      ], { drop: i >= 0, up: i > 0, check: (d) => (!clean(d.t, 80) && !(pics && d.img) ? '請輸入' + (F.hint || '名稱') : d.url?.trim() && !okURL(d.url.trim()) ? '連結需以 https:// 開頭' : pics && !d.img ? '請選擇圖片' : '') });
      if (x === 'drop') put(l.filter((_, n) => n !== i)); else if (x === 'up') put(move(l, i, i - 1)); else if (x) { const y = strip({ ...x, t: clean(x.t, F.tmax || 40), by: clean(x.by, 40), url: x.url?.trim() }); put(i < 0 ? [...l, y] : l.map((z, n) => (n === i ? y : z))); }
    };
    const many = async () => { if (full()) return; const ps = await pickPhotos({ multi: true, max: F.max - l.length, side: 1280 }); if (!ps.length) return; stage.toast('正在上傳 ' + ps.length + ' 張'); const out = []; try { for (const p of ps) out.push({ img: await putMedia(p.data, { w: p.w, h: p.h }), r: Math.round(p.w / p.h * 100) / 100 }); } catch (e) { stage.fail(e); } if (out.length) put([...l, ...out]); };
    if (pics) return h('div.fe-pics', { key: 'pics' }, l.map((x, i) => h('button', { key: x.img, 'aria-label': x.t || '編輯圖片', onclick: () => edit(i) }, thumb(x.img), x.t && h('small.so-clip', x.t))), l.length < F.max && h('button.no', { key: 'add', 'aria-label': '加入圖片', onclick: many }, icon('image-plus', 24)));
    const quick = !F.opts && !W.includes('url');
    return [l.length > 0 && list(l.map((x, i) => row({ key: i, lead: x.img ? thumb(x.img, 'sm') : undefined, title: x.t, sub: [x.by, x.s].filter(Boolean).join('・'), onclick: () => edit(i) }))),
      quick ? adder('ad', F.hint, F.tmax || 40, (t) => { if (full()) return false; put([...l, { t }]); return true; }) : null,
      (!quick || W.includes('img')) && h('div.fe-gap', { key: 'g' }, btn(W.includes('img') && quick ? '加入圖片與說明' : '新增', () => full() || edit(-1), { icon: 'plus', block: true })), !ask && l.length > 0 && null];
  },
  games({ stage, F, v, set }) {
    const l = v || [], put = (x) => set(x.length ? x : null), R = [['t', '遊戲', 30], ['s', '遊戲暱稱', 30], ['sv', '伺服器', 20], ['r', '段位', 20], ['h', '常玩時段', 20]];
    const edit = async (i) => { const x = await sheet(stage, i < 0 ? '新增遊戲' : '編輯', i < 0 ? {} : l[i], (d) => R.map(([k, t, max]) => field(t, input({ value: d[k] || '', max, raw: k === 's', placeholder: k === 't' ? '' : '選填', oninput: (z) => { d[k] = z; } }), { key: k })), { drop: i >= 0, up: i > 0, check: (d) => (clean(d.t, 30) ? '' : '請輸入遊戲名稱') }); if (x === 'drop') put(l.filter((_, n) => n !== i)); else if (x === 'up') put(move(l, i, i - 1)); else if (x) put(i < 0 ? [...l, strip(x)] : l.map((y, n) => (n === i ? strip(x) : y))); };
    return [l.length > 0 && list(l.map((x, i) => row({ key: i, title: x.t, sub: [x.s, x.sv, x.r].filter(Boolean).join('・'), onclick: () => edit(i) }))), l.length < F.max && h('div.fe-gap', { key: 'g' }, btn('新增遊戲', () => edit(-1), { icon: 'plus', block: true }))];
  },
  resume({ stage, F, v, set }) {
    const l = v || [], put = (x) => set(x.length ? x : null), Y = new Date().getFullYear();
    const edit = async (i, first) => { const x = await sheet(stage, i < 0 ? '新增一筆' : '編輯', i < 0 ? { d: String(Y), k: 'in', t: '', ...first } : l[i], (d, s) => { const [y, m] = d.d.split('-'); return [segmented(Object.entries(RESUME), d.k, (k) => { d.k = k; s.redraw(); }, { name: 'rs', label: '類別' }), h('div.fe-date.two', { key: 'd' }, select(Array.from({ length: 70 }, (_, n) => [String(Y - n), Y - n + ' 年']), y, (z) => { d.d = z + (m ? '-' + m : ''); }, { label: '年' }), select([['', '不寫月份'], ...Array.from({ length: 12 }, (_, n) => [String(n + 1).padStart(2, '0'), n + 1 + ' 月'])], m || '', (z) => { d.d = d.d.slice(0, 4) + (z ? '-' + z : ''); }, { label: '月' })), field('發生了什麼', input({ value: d.t || '', max: 40, placeholder: '例：第一次追番', oninput: (z) => { d.t = z; } }), { key: 't' }), field('補充', area({ value: d.s || '', max: 120, rows: 2, placeholder: '選填', oninput: (z) => { d.s = z; } }), { key: 's' })]; }, { drop: i >= 0, check: (d) => (clean(d.t, 40) ? '' : '請寫下發生了什麼') });
      if (x === 'drop') put(l.filter((_, n) => n !== i)); else if (x) put((i < 0 ? [...l, strip(x)] : l.map((y, n) => (n === i ? strip(x) : y)))); };
    const order = l.map((x, i) => [x, i]).sort((a, b) => String(b[0].d).localeCompare(String(a[0].d)));
    const bring = async () => { const got = await fromLists(stage, 'resume'); if (got?.length) put([...l, ...got].slice(0, F.max)); };
    return [l.length > 0 && list(order.map(([x, i]) => row({ key: i, lead: h('time.fe-when', dateText(x.d)), title: x.t, sub: [RESUME[x.k], x.s].filter(Boolean).join('・'), onclick: () => edit(i) }))), h('div.fe-gap', { key: 'g' }, l.length < F.max && btn('新增一筆', () => edit(-1), { icon: 'plus', block: true }), l.length < F.max && btn('從坑單帶入', bring, { icon: 'library', block: true }))];
  },
  bounds({ stage, F, v, set }) {
    const d = { tags: v?.tags || [], text: v?.text || '' }, put = (x) => { const y = { ...d, ...x }; set(y.tags.length || y.text.trim() ? { ...(y.tags.length ? { tags: y.tags } : {}), ...(y.text.trim() ? { text: y.text } : {}) } : null); }, on = d.tags.map((x) => x.t);
    return [chips([...new Set([...on, ...F.opts])].map((x) => [x, x]), on, (x) => put({ tags: x.slice(0, F.max).map((t) => ({ t })) }), { multi: true, key: 'c', max: F.max, label: F.t }), adder('ad', '自訂話題', 12, (t) => { if (!on.includes(t) && on.length < F.max) put({ tags: [...d.tags, { t }] }); }), h('div.fe-gap', { key: 'g' }, field('補充說明', area({ value: d.text, max: 200, rows: 2, placeholder: '選填', oninput: (t) => put({ text: t }) })))];
  },
  talk({ stage, v, set }) {
    const rec = async () => { const r = await record(stage, { max: 60, title: '錄製語音自介' }); if (!r) return; stage.toast('正在上傳'); try { const snd = await putMedia(r.data, { secs: r.secs }); set({ ...(v?.text ? { text: v.text } : {}), snd, secs: Math.round(r.secs), wave: r.wave.slice(0, 40) }); stage.toast('已放上語音'); } catch (e) { stage.fail(e); } };
    if (!v?.snd) return h('div.fe-rec', { key: 'r' }, h('button', { onclick: rec, 'aria-label': '開始錄音' }, icon('mic', 30)), h('p', '最長 60 秒'));
    return [h('div.fe-voice', { key: 'v' }, voice(() => mediaURL(v.snd), v.secs, { wave: v.wave, key: v.snd })), h('div.fe-photo-x', { key: 'x' }, btn('重錄', rec, { small: true, icon: 'mic' }), btn('移除', () => set(null), { small: true, kind: 'text' })), h('div.fe-gap', { key: 'g' }, field('文字稿', area({ value: v.text || '', max: 600, rows: 3, placeholder: '選填，方便不便聽的人', oninput: (t) => set({ ...v, text: t }) })))];
  },
  pixel(o) { if (!pixels) { import('./pixel-edit.mjs').then((m) => { pixels = m; o.redraw(); }, (e) => o.stage.fail(e)); return waiting(); } return pixels.pixelEditor(o); },
  now({ stage, v, set, redraw }) {
    const d = v || null;
    return list(switchRow({ key: 'on', title: '放在名片上', on: !!d, onchange: (x) => set(x ? { on: true, mood: true } : null) }), d && switchRow({ key: 'mood', title: '顯示我的狀態', on: d.mood !== false, onchange: (x) => set({ ...d, mood: x }) }), row({ key: 'go', title: '編輯最近在看', onclick: () => go(stage, 'cardnow') }));
  },
  hundred: ({ stage, v, set }) => list(switchRow({ key: 'on', title: '放在名片上', on: !!v, onchange: (x) => set(x ? { on: true } : null) }), row({ key: 'go', title: '100 問', value: '選擇公開題目', onclick: () => go(stage, 'hundred') })),
  sheet({ stage, v, set, redraw }) {
    if (!sheets) { rpc('card_sheets').then((r) => { sheets = r.mine; redraw(); }, (e) => { sheets = []; stage.fail(e); redraw(); }); return waiting(); }
    if (!sheets.length) return empty({ small: true, icon: 'clipboard', title: '還沒有問卷', action: { label: '建立問卷', onclick: () => { sheets = null; go(stage, 'asks', { create: true }); } } });
    return list(row({ key: 'no', title: '不放', checked: !v?.id, onclick: () => set(null) }), sheets.map((s) => row({ key: s.id, title: s.title, sub: s.n + ' 題', checked: v?.id === s.id, onclick: () => set({ id: s.id }) })));
  }
};
let sheets = null, pixels = null;
const strip = (o) => Object.fromEntries(Object.entries(o).filter(([, x]) => x != null && x !== '').map(([k, x]) => [k, typeof x === 'string' ? x.trim() : x]));
const move = (l, a, b) => { const x = l.slice(); x.splice(b, 0, x.splice(a, 1)[0]); return x; };
/** 小面板：改一筆。回傳改好的物件、'drop'、'up' 或 null */
async function sheet(stage, title, value, body, { check, drop = true, up } = {}) {
  const d = { ...value }, s = stage.sheet({ title, right: (drop || up) && iconBtn('more', '更多', (e) => stage.menu(e.currentTarget, [up && { icon: 'arrow-up', label: '上移', run: () => s.close('up') }, drop && { icon: 'trash', label: '移除', bad: true, run: () => s.close('drop') }])), body: (l) => h('div.fe-sheet', body(d, l)), foot: btn('完成', () => { const e = check?.(d); if (e) { stage.toast(e); return; } s.close(d); }, { kind: 'main' }) });
  return (await s.done) ?? null;
}

// ---------- 從坑單帶入 ----------
async function fromLists(stage) {
  const all = (await publicWorks()).filter((x) => x.t), on = new Set(); if (!all.length) { stage.toast('坑單裡沒有公開的作品'); return []; }
  const s = stage.sheet({ title: '從坑單帶入', body: () => list(all.map((x, i) => row({ key: i, title: x.t, sub: x.d ? dateText(x.d.slice(0, 7)) : '', checked: on.has(i), onclick: () => { if (on.has(i)) on.delete(i); else on.add(i); s.redraw(); } }))), foot: btn('加入', () => s.close('ok'), { kind: 'main' }) });
  return (await s.done) === 'ok' ? [...on].map((i) => ({ d: (all[i].d || String(new Date().getFullYear())).slice(0, 7), k: 'in', t: clean(all[i].t, 40) })) : [];
}

export function control(o) {
  const F = FIELDS[o.k]; return make[F.in]({ ...o, F });
}
/** 誰看得到這一欄 */
const SEES = [['', '跟隨名片'], ['friends', '僅好友'], ['me', '僅自己']];
const WIDE = new Set(['many', 'items', 'langs', 'bars', 'games', 'resume', 'bounds', 'pixel']);
/** 改一欄。entry＝{ k, v, see }；每改一下就 save(entry)（v 是 null＝拿掉），所以上面的預覽會跟著動 */
export function openField(stage, { k, entry, alias, face, save, onclose }) {
  const F = FIELDS[k]; let e = { ...entry, k }; if (F.in === 'sheet') sheets = null;
  const put = (x) => { e = { ...e, ...x }; save(e); redraw(); };
  const body = () => [control({ stage, k, v: e.v, alias, face, set: (v) => put({ v }), redraw: () => redraw() }),
    !blank(e.v) && !['name', 'avatar'].includes(k) && h('div.fe-see', { key: 'see' }, h('div.fe-lb', '誰可以看'), segmented(alias ? SEES.filter((x) => x[0] !== 'friends') : SEES, e.see || '', (x) => put({ see: x || undefined }), { name: 'see-' + k, label: '誰可以看這一欄' }))];
  let redraw;
  if (WIDE.has(F.in)) {
    const v = stage.push((v) => { v.title(F.t); v.el.classList.add('fe-page'); redraw = () => v.redraw(); v.draw(body); v.foot(btn('完成', () => { flush(v.body); v.close(); }, { kind: 'main', block: true })); }); return v.done.then(onclose);
  }
  const s = stage.sheet({ title: F.t, focus: ['text', 'long'].includes(F.in), body: () => { redraw ||= () => s?.redraw(); return h('div.fe-sheet', body()); }, foot: btn('完成', () => { flush(s.body); s.close(); }, { kind: 'main' }) }); redraw = () => s.redraw(); return s.done.then(onclose);
}
