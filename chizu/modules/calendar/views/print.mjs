// 列印、存成圖片、時間格線的設定。都是「更多」裡才用到的，按了才載入。
import { html, useEffect, useRef, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { calTz } from '../../../core/agenda.mjs';
import { sheet, Btn, Field, Seg, Select, Stepper, Toggle, Note, TimeField, toast, download, loadCSS } from '../../../core/ui.mjs';
import { isHidden } from '../../../cal/share.mjs';
import { ZONES, zoneName } from '../create/zones.mjs';
import { paint, TYPES } from './paint.mjs';
import { hourHeight } from './time.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);
const nameOf = (type, date, i, n) => `日程-${type === 'year' ? date.slice(0, 4) : date.slice(0, type === 'week' ? 10 : 7)}${n > 1 ? `-${i + 1}` : ''}.png`;
const blobOf = (c) => new Promise((ok, no) => { c.toBlob((b) => (b ? ok(b) : no(new Error('這張圖沒有存成功'))), 'image/png'); });
/** 送去列印：一頁一張圖 */
export async function printPages(list, title, landscape) {
  const { printHTML } = await import('../../../fmt/print.mjs'), urls = (await Promise.all(list.map(blobOf))).map((b) => URL.createObjectURL(b));
  try { await printHTML(`<!DOCTYPE html><html lang="zh-Hant-TW"><head><meta charset="utf-8"><style>html,body{margin:0}img{display:block;width:100%;break-after:page;break-inside:avoid}img:last-child{break-after:auto}</style></head><body>${urls.map((u) => `<img src="${u}" alt="">`).join('')}</body></html>`, title, { landscape, margin: 'narrow', footer: '' }); } finally { setTimeout(() => urls.forEach((u) => URL.revokeObjectURL(u)), 60000); }
}
/** 存成圖片：手機交給系統的分享選單（可以存進相簿），電腦直接下載 */
export async function savePages(list, names) {
  const files = (await Promise.all(list.map(blobOf))).map((b, i) => new File([b], names[i], { type: 'image/png' }));
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files })) { try { await navigator.share({ files }); return true; } catch (e) { if (e.name === 'AbortError') return false; } }
  for (const f of files) { download(f, f.name, 'image/png'); await new Promise((r) => setTimeout(r, 250)); } return true;
}
// 有沒有哪件（或重複的某一次）不想給別人看
const anyHidden = () => store.where('event', (e) => [e, ...Object.values(e.overrides || {})].some((x) => isHidden(x, { many: true }))).length > 0;
const MANY = ['month', 'season', 'week'], TURN = [{ v: 'w', label: '橫的' }, { v: 't', label: '直的' }], LOOKS = [{ v: 'rows', label: '一列一個月' }, { v: 'grid', label: '小月曆' }];
function PrintSheet({ date, start, look: from, close }) {
  const [type, setType] = useState(start), [wide, setWide] = useState(true), [count, setCount] = useState(1), [look, setLook] = useState(from), [pages, setPages] = useState(null), [busy, setBusy] = useState(false), [others, setOthers] = useState(false);
  const box = useRef(), many = MANY.includes(type), opt = { landscape: wide, grid: look === 'grid', count: many ? count : 1, others }, n = type === 'list' ? pages || 1 : opt.count;
  // 預覽只畫第一頁，真的要印或存的時候才全部畫
  useEffect(() => {
    let on = true;
    (document.fonts?.ready || Promise.resolve()).then(() => {
      if (!on) return; const l = paint(type, date, { ...opt, count: 1 }), c = l[0]; setPages(type === 'list' ? l.length : null);
      c.setAttribute('role', 'img'); c.setAttribute('aria-label', '預覽'); box.current?.replaceChildren(c);
    });
    return () => { on = false; };
  }, [type, wide, look, date, others]);
  const run = async (fn) => { setBusy(true); try { await fn(paint(type, date, opt)); } catch (e) { toast(e.message || '沒有成功，請再試一次', { tone: 'bad' }); } finally { setBusy(false); } };
  const save = () => run(async (l) => { if (await savePages(l, l.map((_, i) => nameOf(type, date, i, n)))) close(); }), print = () => run((l) => printPages(l, `日程 ${date.slice(0, type === 'year' ? 4 : 7)}`, wide));
  return html`<div class="cv-print"><div class=${wide ? 'cv-print-p' : 'cv-print-p is-tall'} ref=${box} /><${Field} label="內容"><${Seg} block label="內容" value=${type} options=${TYPES} onChange=${setType} /></${Field}>
    <div class="cv-print-r"><${Field} label="方向"><${Seg} block label="方向" value=${wide ? 'w' : 't'} options=${TURN} onChange=${(v) => setWide(v === 'w')} /></${Field}>
      ${many && html`<${Field} label="印幾頁"><${Stepper} value=${count} min=${1} max=${12} onChange=${setCount} label="印幾頁" /></${Field}>`}
      ${type === 'year' && html`<${Field} label="樣子"><${Seg} block label="樣子" value=${look} options=${LOOKS.map((o) => (o.v === 'rows' && !wide ? { ...o, label: '一欄一個月' } : o))} onChange=${setLook} /></${Field}>`}</div>
    ${anyHidden() && html`<${Field} row label="要給別人看" hint=${others ? '「只有我」「指定的人」的日程只寫「忙碌」。' : '每件的名稱都會寫出來。'}><${Toggle} on=${others} label="要給別人看" onChange=${setOthers} /></${Field}>`}
    <div class="cv-print-a"><${Btn} icon="image-down" busy=${busy} onClick=${save}>存成圖片</${Btn}><${Btn} kind="primary" icon="printer" busy=${busy} onClick=${print}>列印</${Btn}></div></div>`;
}
/** kind：從哪一種檢視過來的，先選好最像的版面 */
export function openPrint({ date, kind = 'month' }) {
  const start = { day: 'week', three: 'week', week: 'week', list: 'list', year: 'year', heat: 'year', wall: settings.peek('cal.wallZoom') === 'year' ? 'year' : 'season' }[kind] || 'month', look = ['year', 'heat'].includes(kind) ? 'grid' : 'rows';
  return sheet(({ close }) => html`<${PrintSheet} date=${date} close=${close} start=${start} look=${look} />`, { title: '列印或存成圖片', size: 'm' });
}

// ---------- 時間格 ----------
const SIZES = [{ v: 40, label: '小' }, { v: 52, label: '中' }, { v: 72, label: '大' }];
function GridOptions() {
  const h = settings.get('cal.hours', { start: '08:00', end: '21:00' }), hh = hourHeight(), near = SIZES.reduce((a, b) => (Math.abs(b.v - hh) < Math.abs(a.v - hh) ? b : a)).v, zone = settings.get('cal.tz2', '') || '', bad = h.start >= h.end, travel = settings.get('cal.travel');
  const set = (k, v) => settings.set('cal.hours', { ...h, [k]: v });
  return html`<div class="cv-opt"><${Field} label="每小時的高度"><${Seg} block label="每小時的高度" value=${near} options=${SIZES} onChange=${(v) => settings.set('cal.hourH', v)} /></${Field}>
    <${Field} label="拖曳時一格"><${Seg} block label="拖曳時一格" value=${settings.get('cal.step', 15)} options=${[5, 10, 15, 30].map((v) => ({ v, label: `${v} 分` }))} onChange=${(v) => settings.set('cal.step', v)} /></${Field}>
    <${Field} label="平常活動的時間" hint=${bad ? '結束要比開始晚' : '其他時間會收淡，找空檔也只看這一段。'}><div class="cv-opt-h"><${TimeField} value=${h.start} onChange=${(v) => v && set('start', v)} label="開始" /><span>到</span><${TimeField} value=${h.end} onChange=${(v) => v && set('end', v)} label="結束" /></div></${Field}>
    ${travel?.on ? html`<${Note}>旅行模式開著，左邊已經一起顯示${zoneName(travel.home)}的時間。</${Note}>` : html`<${Field} label="第二個時區"><${Select} label="第二個時區" value=${zone} options=${[{ v: '', label: '不顯示' }, ...ZONES.filter(([z]) => z !== calTz()).map(([v, label]) => ({ v, label }))]} onChange=${(v) => settings.set('cal.tz2', v || null)} /></${Field}>`}
    <label class="cv-lay-s"><span>留給自己的時間</span><${Toggle} on=${settings.get('cal.showProtect', true)} label="留給自己的時間" onChange=${(v) => settings.set('cal.showProtect', v)} /></label></div>`;
}
export const openGridOptions = () => sheet(() => html`<${GridOptions} />`, { title: '時間格', size: 's' });
