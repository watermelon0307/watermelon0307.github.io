// 打開衣櫃：上衣、下身、外套掛在橫桿上，鞋子和包包放在層板上。點一件看細節，右上角加衣服。
import { html, useMemo, useState } from '../../core/lib.mjs';
import { has } from '../../core/find.mjs';
import { usePane } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { Btn, Chip, Empty, Icon, IconBtn, Img, Page, Seg, Search, confirm, cx, lightbox, menu, pickFiles, toast, loadCSS } from '../../core/ui.mjs';
import { Gone, attempt, money, relDate, shortDate } from '../home/life/kit.mjs';
import { openForm } from '../home/life/form.mjs';
import { keep, savePhoto } from '../home/life/photo.mjs';
import { clothes, dressUp, inCloset, looks, piecesOf, toBasket, unwear, washed, wear, wears } from './data.mjs';
import { Board, arrange, warmText } from './board.mjs';
import { Garment, picOf } from './garments.mjs';
import { CARE, CUTS, OCCASIONS, SEASONS, TYPES, cutFrom, cutOf, typeName } from './kinds.mjs';
import { idleDays, perWear } from './pick.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const now = () => '春春夏夏夏夏夏夏秋秋冬冬'.charAt((new Date().getMonth() + 10) % 12), HUNG = ['top', 'bottom', 'dress', 'outer'];
export function Closet({ tabs, query }) {
  const all = inCloset(), pane = usePane(), [q, setQ] = useState(''), [season, setSeason] = useState(''), [mode, setMode] = useState(query?.looks ? 'looks' : 'all'), saved = looks.all();
  const list = all.filter((g) => (!season || (g.seasons || []).includes(season)) && has([g.title, g.brand, typeName(g.type), cutOf(g.cut).name, ...(g.fits || []), ...(g.tags || [])], q)), add = html`<${Btn} kind="primary" size="s" icon="plus" onClick=${() => addClothes()}>加衣服</${Btn}>`;
  return html`<${Page} title="衣櫃" tabs=${tabs} actions=${add} more=${() => [{ label: '用表格看', icon: 'table', run: () => pane.go(clothes.table()) }, { label: '很久沒穿的', icon: 'hourglass', run: () => pane.go('#/wardrobe/idle') }, { label: '洗衣籃', icon: 'washing-machine', run: () => pane.go('#/wardrobe/wash') }]} class="wd">
    <div class="wd-tools">${saved.length > 0 && html`<${Seg} size="s" label="看什麼" value=${mode} onChange=${setMode} options=${[{ v: 'all', label: '一件一件' }, { v: 'looks', label: '搭好的' }]} />`}${mode === 'all' && html`<div class="wd-seasons">${SEASONS.map((s) => html`<${Chip} key=${s} on=${season === s} onClick=${() => setSeason(season === s ? '' : s)}>${s}${s === now() ? '（現在）' : ''}</${Chip}>`)}</div>`}</div>
    ${mode === 'all' && all.length > 12 && html`<${Search} value=${q} onInput=${setQ} placeholder="找衣服" />`}
    ${mode === 'looks' ? html`<${Looks} list=${saved} />` : !all.length ? html`<${Empty} icon="shirt" title="衣櫃還是空的" text="拍一張照片，或先寫名稱和顏色。" />` : !list.length ? html`<${Empty} small icon="search" title="沒有符合的衣服" />`
    : html`<div class="wd-closet">${TYPES.map((t) => { const l = list.filter((g) => g.type === t.v).sort((a, b) => ((b.lastWorn || '') > (a.lastWorn || '') ? 1 : -1)); return l.length > 0 && html`<section key=${t.v} class=${cx('wd-rail', !HUNG.includes(t.v) && 'is-shelf')}><h2>${t.label}<small>${l.length}</small></h2><div>${l.map((g) => html`<a key=${g.id} href=${'#/wardrobe/' + g.id} class=${cx(g.state === 'wash' && 'is-wash')}><${Garment} g=${g} size=${HUNG.includes(t.v) ? 92 : 78} lazy /><b>${g.title}</b>${g.state === 'wash' && html`<small>在洗衣籃</small>`}</a>`)}</div></section>`; })}</div>`}</${Page}>`;
}
function Looks({ list }) {
  const more = (l) => (e) => menu(e.currentTarget, [{ label: '今天穿這套', icon: 'check', run: () => attempt(() => wear(piecesOf(l)), '記下來了，今天就穿這套') }, '-', { label: '刪除', icon: 'trash-2', danger: true, run: () => attempt(() => looks.drop(l.id), '刪掉了') }]);
  return html`<div class="wd-looks">${list.map((l) => html`<article key=${l.id}><${Board} small=${150} pieces=${piecesOf(l)} /><header><b>${l.title}</b><${IconBtn} n="dots-three" size="s" label="更多" onClick=${more(l)} /></header></article>`)}</div>`;
}

/** 一件衣服自己的頁：左邊大圖，右邊穿過幾次、每次多少錢、怎麼洗 */
export function One({ id }) {
  const g = clothes.get(id), pane = usePane(), history = useMemo(() => wears.all().filter((w) => (w.pieces || []).some((p) => p.id === id)).sort((a, b) => (a.date < b.date ? 1 : -1)), [wears.all(), id]); if (!g) return html`<${Gone} what="這件衣服" home="#/wardrobe/closet" />`;
  const each = perWear(g), idle = idleDays(g, today()), rows = [['分類', `${typeName(g.type)}・${cutOf(g.cut).name}`], ['季節', (g.seasons || []).join('、')], ['適合', (g.fits || []).join('、')], ['暖度', warmText(g)], ['尺寸', g.size], ['品牌', g.brand], ['洗滌', CARE.find((c) => c.v === g.care)?.label], ['買的', [g.bought && shortDate(g.bought), money(g.price)].filter(Boolean).join('・')], ['備註', g.note]].filter((r) => r[1]);
  const drop = async () => { if (await confirm({ title: `刪除「${g.title}」？`, text: '會移到垃圾桶。只是不穿了的話，可以用「送走了」，穿搭日曆還會留著它。', ok: '刪除', danger: true })) { attempt(() => clothes.drop(id, `刪除「${g.title}」`), '刪掉了'); pane.go('#/wardrobe/closet', { replace: true }); } };
  const more = () => [{ label: '修改', icon: 'pencil', run: () => editClothes(g) }, { label: picOf(g) ? '換照片' : '加照片', icon: 'camera', run: () => changePhoto(g) }, g.cutout && g.whole && { label: '用原本的照片', icon: 'image', run: () => attempt(() => clothes.save(id, { photo: [g.whole], cutout: false }), '換回原本的照片') }, { label: g.state === 'gone' ? '拿回衣櫃' : '送走了', icon: 'hand-heart', run: () => attempt(() => clothes.save(id, { state: g.state === 'gone' ? 'in' : 'gone' }), g.state === 'gone' ? '拿回來了' : '收起來了，不會再出現在推薦裡') }, '-', { label: '刪除', icon: 'trash-2', danger: true, run: drop }].filter(Boolean);
  const did = history.some((w) => w.date === today());
  return html`<${Page} title=${g.title} back=${() => pane.go('#/wardrobe/closet')} more=${more} class="wd"><div class="wd-one"><button type="button" class="wd-big" aria-label="看大圖" onClick=${() => (picOf(g) ? lightbox([{ blobId: g.whole?.blobId || picOf(g) }]) : changePhoto(g))}><${Garment} g=${g} size=${230} />${!picOf(g) && html`<span><${Icon} n="camera" />加照片</span>`}</button>
    <div><div class="wd-nums"><p><b>${g.worn || 0}</b>穿過幾次</p>${each !== null && html`<p><b>${money(each, '')}</b>每次幾元</p>`}<p><b>${g.lastWorn ? idle : '–'}</b>${g.lastWorn ? '天沒穿' : '還沒穿過'}</p></div>
      <div class="wd-go">${g.state === 'wash' ? html`<${Btn} size="l" kind="primary" icon="check" onClick=${() => attempt(() => washed([id]), '洗好了，掛回衣櫃')}>洗好了</${Btn}>` : html`<${Btn} size="l" icon="washing-machine" onClick=${() => attempt(() => toBasket([id]), '丟進洗衣籃')}>丟洗衣籃</${Btn}><${Btn} size="l" kind="primary" disabled=${did} onClick=${() => attempt(() => wear([...piecesOf(wears.all().find((w) => w.date === today()) || {}), ...arrange([g])]), '記下來了')}>${did ? '今天穿了' : '今天穿'}</${Btn}>`}</div>
      <dl class="lf-kv">${rows.map(([k, v]) => html`<dt key=${k}>${k}</dt><dd>${v}</dd>`)}</dl></div></div>
    ${history.length > 0 && html`<section class="wd-hist"><h2>穿過的樣子</h2><div>${history.slice(0, 12).map((w) => html`<a key=${w.id} href=${'#/wardrobe/diary?d=' + w.date}><${Board} small=${96} pieces=${piecesOf(w)} /><small>${relDate(w.date)}</small></a>`)}</div></section>`}</${Page}>`;
}

/** 拍照 → 去背；做不好就留原圖並說原因 */
async function prepare(file) {
  const whole = await savePhoto(file), { cutOut } = await import('./cutout.mjs'), r = await cutOut(file).catch(() => ({ ok: false, why: '這張圖處理不了，先用原本的照片。' }));
  if (!r.ok) { toast(r.why, { tone: 'warn', ms: 5000 }); return { photo: [whole], cutout: false }; } return { photo: [await keep(r.blob, '去背.png')], whole, cutout: true, ...(r.hex && { hex: r.hex }) };
}
async function changePhoto(g) { const [f] = await pickFiles({ accept: 'image/*' }); if (f) attempt(async () => { const p = await prepare(f); return clothes.save(g.id, { ...p, ...(p.hex && !g.hexSet && { hex: p.hex }) }); }, '照片換好了'); }
const COLORS = [['#f5f2ea', '白'], ['#d9c7a8', '米'], ['#a47e5c', '咖啡'], ['#3a3a3d', '黑'], ['#8b8f96', '灰'], ['#3f567d', '深藍'], ['#7fa3c4', '藍'], ['#6f8f63', '綠'], ['#e0b252', '黃'], ['#d9776b', '紅'], ['#e8a9b8', '粉'], ['#9a86bd', '紫']];

/** 新增：一次可以選好幾張照片，一張一件；沒有照片就直接填 */
export async function addClothes() { return editClothes({}); }
export const editClothes = (g) => openForm({
  title: g.id ? '修改衣服' : '加衣服', value: { hex: '#d9c7a8', ...g }, size: 'm',
  fields: [
    { id: 'photo', type: 'photo', label: '拍照或選照片', ratio: '4/3', half: true, onFile: async (f) => { const p = await prepare(f); return { ...p.photo[0], extra: p }; }, change: (v) => { const p = v[0]?.extra; return p ? { photo: p.photo, whole: p.whole, cutout: p.cutout, ...(p.hex && { hex: p.hex }) } : { cutout: false, whole: null }; } },
    { id: 'preview', type: 'node', half: true, label: '看起來', render: ({ d }) => html`<div class="wd-try"><${Garment} g=${{ ...dressUp(d), hex: d.hex }} size=${104} /></div>` },
    { id: 'title', label: '名稱', required: '寫個名稱，例如「白襯衫」', placeholder: '白襯衫', change: (v) => { const c = cutFrom(v); return c ? { cut: c.id, type: c.type } : {}; } },
    { id: 'type', label: '分類', type: 'opts', cols: 4, options: TYPES, change: (v) => ({ cut: CUTS.find((c) => c.type === v).id }) }, { id: 'cut', label: '款式', type: 'pick', options: (d) => CUTS.filter((c) => c.type === (d.type || 'top')).map((c) => ({ v: c.id, label: c.name })), half: true },
    { id: 'size', label: '尺寸', half: true, placeholder: 'M' }, { id: 'hex', label: '顏色', type: 'dots', colors: COLORS },
    { id: 'seasons', label: '季節', type: 'multi', options: SEASONS, more: true }, { id: 'fits', label: '適合', type: 'multi', options: OCCASIONS, more: true }, { id: 'warm', label: '多暖', type: 'seg', options: [0, 1, 2, 3, 4, 5].map((v) => ({ v, label: ['很薄', '薄', '普通', '偏暖', '暖', '很暖'][v] })), more: true }, { id: 'brand', label: '品牌', half: true, more: true }, { id: 'price', label: '價格', type: 'money', half: true, more: true }, { id: 'bought', label: '買的日期', type: 'date', half: true, more: true }, { id: 'care', label: '怎麼洗', type: 'pick', options: CARE, placeholder: '還沒選', half: true, more: true }, { id: 'note', label: '備註', type: 'area', more: true }],
  save: ({ preview, ...d }) => { const x = dressUp(d); return g.id ? clothes.save(g.id, x, { label: `修改「${d.title}」` }) : clothes.add(x); }
}).then((r) => { if (r?.id && !g.id) toast(`「${r.title}」掛進衣櫃了`, { undo: true }); return r; });
