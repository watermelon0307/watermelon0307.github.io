// 一格資料：<Value/> 只顯示；<Cell/> 點了就能改；editValue(按鈕, …) 打開對應的選取器（日期、選項、關聯、檔案…）。
import { html, useState, useRef, useEffect } from '../core/lib.mjs';
import { cx, Icon, IconBtn, Btn, Check, Img, Avatar, Input, Search, Area, Seg, Slider, TimeField, MonthCal, popover, pickTime, pickColor, pickFiles, lightbox, toast, openObject, isPhone } from '../core/ui.mjs';
import { store } from '../core/store.mjs';
import { blobs } from '../core/blobs.mjs';
import { titleOf, iconOf } from '../core/registry.mjs';
import { today, dateOf, timeOf, hasTime, atISO, addDays, startOfWeek, fmtRelDay, fmtDuration } from '../core/time.mjs';
import { TONES, toText, isErr, isEmpty, isReadonly, optionOf, typeInfo, dateText, placeText, computedText, fromText, RE_IMAGE, iconFor, readDuration } from './fields.mjs';
import { addOption, saveText, whyBad } from './edit.mjs';
import { has } from '../core/find.mjs';

const many = (v) => (v === null || v === undefined || v === '' ? [] : [].concat(v));
export const toneProps = (color) => (!color ? { class: '' } : color[0] === '#' ? { class: 'is-hex', style: { '--tc': color } } : { class: 't-' + (TONES.includes(color) ? color : 'gray') });
/** 選項的小標籤 */
export const Opt = ({ o, class: c }) => { const t = toneProps(o.color || 'gray'); return html`<span class=${cx('vw-opt', t.class, c)} style=${t.style}>${o.name}</span>`; };
const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : /^[\w-]+(\.[\w-]+)+(\/|$)/.test(u || '') ? 'https://' + u : null);
const shortUrl = (u) => String(u).replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
const pic = (f) => f?.blobId || f?.url || null, isPic = (f) => f?.mime?.startsWith('image/') || RE_IMAGE.test(f?.url || '') || /\.(png|jpe?g|gif|webp|avif|svg)$/i.test(f?.name || '');
export const picsOf = (v) => many(v).filter((f) => pic(f) && (isPic(f) || !f.mime));
async function openFile(files, f) { if (isPic(f)) { const l = picsOf(files); return lightbox(l.map((x) => ({ blobId: x.blobId, url: x.url, caption: x.name })), Math.max(0, l.indexOf(f))); } const u = f.blobId ? await blobs.url(f.blobId) : safeUrl(f.url); if (!u) return toast('這個檔案不在這台裝置上', { tone: 'warn' }); const a = document.createElement('a'); a.href = u; if (f.blobId) a.download = f.name || '檔案'; else { a.target = '_blank'; a.rel = 'noopener noreferrer'; } a.click(); }

// ---------- 顯示 ----------
/** wrap：可以換行；link：名稱點了會跳過去；bare：不要多餘的圖示（卡片、清單用） */
export function Value({ field, value: v, source, item, link, wrap, bare }) {
  if (isErr(v)) return html`<span class="vw-err" title=${v.message}><${Icon} n="warning-circle" />算不出來</span>`; if (field.type === 'check') return html`<${Icon} n=${v ? 'square-check' : 'square'} class=${cx('vw-ck', v && 'is-on')} />`; if (isEmpty(v)) return null;
  switch (field.type) {
    case 'select': case 'status': return html`<${Opt} o=${optionOf(field, v)} />`;
    case 'multi': return html`<span class=${cx('vw-many', wrap && 'is-wrap')}>${many(v).map((x) => html`<${Opt} key=${x} o=${optionOf(field, x)} />`)}</span>`;
    case 'tags': return html`<span class=${cx('vw-many', wrap && 'is-wrap')}>${many(v).map((x) => html`<span key=${x} class="vw-tag">#${x}</span>`)}</span>`;
    case 'person': return html`<span class=${cx('vw-many', wrap && 'is-wrap')}>${many(v).map((x) => { const o = store.get(x), name = o ? titleOf(o) : String(x); return html`<span key=${x} class="vw-who"><${Avatar} name=${name} src=${o?.avatar || o?.cover} size=${20} />${name}</span>`; })}</span>`;
    case 'relation': return html`<span class=${cx('vw-many', wrap && 'is-wrap')}>${many(v).map((x) => { const o = store.get(x); if (!o || o.deletedAt) return null; const T = link ? 'button' : 'span'; return html`<${T} key=${x} type=${link ? 'button' : undefined} class="vw-ref" onClick=${link ? (e) => { e.stopPropagation(); openObject(o); } : undefined}>${!bare && html`<${Icon} n=${iconOf(o)} />`}<span>${titleOf(o)}</span></${T}>`; })}</span>`;
    case 'rating': { const max = field.max || 5; return html`<span class="vw-stars" role="img" aria-label=${`${v} 顆星，最多 ${max}`}>${Array.from({ length: bare ? v : max }, (_, i) => html`<${Icon} key=${i} n="star" fill=${i < v} class=${i < v ? 'is-on' : ''} />`)}</span>`; }
    case 'progress': return html`<span class="vw-pg" role="img" aria-label=${`進度 ${v}%`}><i style=${{ '--p': Math.max(0, Math.min(100, v)) + '%' }} /><b>${Math.round(v)}%</b></span>`;
    case 'vote': return html`<span class="vw-ic"><${Icon} n="thumbs-up" />${v}</span>`;
    case 'date': { const late = field.due && dateOf(v) < today() && !source?.done?.(item); return html`<span class=${cx('vw-t', late && 'is-late')}>${dateText(v, field)}</span>`; }
    case 'image': return html`<span class="vw-pics">${picsOf(v).slice(0, wrap ? 40 : 6).map((f, i) => (link ? html`<button type="button" key=${i} aria-label=${f.name || '看圖'} onClick=${(e) => { e.stopPropagation(); openFile(v, f); }}><${Img} id=${pic(f)} /></button>` : html`<${Img} key=${i} id=${pic(f)} />`))}</span>`;
    case 'file': return html`<span class=${cx('vw-many', wrap && 'is-wrap')}>${many(v).map((f, i) => { const T = link ? 'button' : 'span'; return html`<${T} key=${i} type=${link ? 'button' : undefined} class="vw-ref" onClick=${link ? (e) => { e.stopPropagation(); openFile(v, f); } : undefined}><${Icon} n=${isPic(f) ? 'image' : 'paperclip'} /><span>${f.name || shortUrl(f.url || '檔案')}</span></${T}>`; })}</span>`;
    case 'url': { const u = safeUrl(v); return u && link ? html`<a class="vw-link" href=${u} target="_blank" rel="noopener noreferrer" onClick=${(e) => e.stopPropagation()}>${shortUrl(v)}</a>` : html`<span class="vw-t">${shortUrl(v)}</span>`; }
    case 'email': case 'phone': return link ? html`<a class="vw-link" href=${(field.type === 'email' ? 'mailto:' : 'tel:') + encodeURI(String(v).replace(/\s/g, ''))} onClick=${(e) => e.stopPropagation()}>${v}</a>` : html`<span class="vw-t">${v}</span>`;
    case 'location': return html`<span class="vw-ic">${!bare && html`<${Icon} n="map-pin" />`}<span class="vw-t">${placeText(v)}</span></span>`;
    case 'color': return html`<span class="vw-ic"><i class="vw-sw" style=${{ background: v }} />${v}</span>`;
    case 'json': return html`<code class="vw-t">${typeof v === 'string' ? v : JSON.stringify(v)}</code>`;
    case 'formula': case 'rollup': if (typeof v === 'boolean') return html`<${Icon} n="square-check" class="vw-ck is-on" />`; return html`<span class=${cx('vw-t', typeof v === 'number' && 'is-num')}>${computedText(field, v)}</span>`;
    case 'longtext': return html`<span class=${cx('vw-t', wrap && 'is-wrap')}>${v}</span>`;
    default: return html`<span class=${cx('vw-t', typeInfo(field.type).family === 'number' && 'is-num')}>${toText(field, v, source)}</span>`;
  }
}
/** 卡片與清單上的小資訊：有意義才顯示，沒填的不佔位子 */
export const Meta = ({ source, item, fields }) => fields.map((f) => { const v = source.get(item, f.id); return isEmpty(v) || isErr(v) || v === f.quiet ? null : html`<span class=${cx('vw-meta', 'k-' + f.type)} key=${f.id} title=${f.name}>${f.type === 'check' ? html`<span class="vw-ic"><${Icon} n="check" />${f.name}</span>` : ['number', 'duration', 'percent'].includes(f.type) || (f.type === 'formula' && typeof v === 'number') ? html`<span class="vw-kv"><small>${f.name}</small><${Value} field=${f} value=${v} source=${source} item=${item} bare /></span>` : html`<${Value} field=${f} value=${v} source=${source} item=${item} bare />`}</span>`; });

// ---------- 選取器 ----------
// 點外面關掉也算完成，多選不用再找「完成」按鈕：把目前的值放在 box.value
// live：每選一個就先回報一次（篩選條件要馬上看到結果）
function pickWith(anchor, Pop, { live, ...props }, width) { let cur, touched = false; const box = { get value() { return cur; }, set value(v) { cur = v; touched = true; live?.(v); } }, p = popover(anchor, ({ close }) => html`<${Pop} ...${props} box=${box} close=${close} />`, { width, cls: 'vw-pop' }); return p.done.then((v) => (v !== undefined ? v : touched ? cur : undefined)); }

function OptionPop({ field, value, source, box, close, text = '' }) {
  const multi = field.type === 'multi', [q, setQ] = useState(text), [opts, setOpts] = useState(field.options || []), [sel, setSel] = useState(many(value)), [at, setAt] = useState(0), k = q.trim().toLowerCase(), list = opts.filter((o) => !k || has(o.name, k)), fresh = k && !opts.some((o) => o.name.toLowerCase() === k) && source.editable?.(field);
  const pick = (id) => { if (!multi) return close(sel.includes(id) ? null : id); const next = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]; setSel(next); setQ(''); box.value = next; }, make = () => { const o = addOption(source, field, q); if (!o) return; setOpts([...opts, o]); pick(o.id); };
  const key = (e) => { if (e.isComposing) return; const n = list.length + (fresh ? 1 : 0); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); setAt((i) => (i + (e.key === 'ArrowDown' ? 1 : -1) + n) % Math.max(1, n)); } else if (e.key === 'Enter') { e.preventDefault(); if (list[at]) pick(list[at].id); else if (fresh) make(); } else if (e.key === 'Tab') { e.preventDefault(); close(multi ? sel : undefined); } };
  return html`<div class="vw-pick" onKeyDown=${key}>${(opts.length > 6 || source.editable?.(field)) && html`<${Search} value=${q} onInput=${(x) => { setQ(x); setAt(0); }} placeholder=${source.editable?.(field) ? '找或新增選項' : '找選項'} auto=${!isPhone.value} />`}
    <div class="vw-pick-l" role="listbox">${list.map((o, i) => html`<button type="button" role="option" key=${o.id} aria-selected=${sel.includes(o.id)} class=${cx(sel.includes(o.id) && 'is-on', i === at && !isPhone.value && 'is-at')} onClick=${() => pick(o.id)}><${Opt} o=${o} /><span class="sp" />${sel.includes(o.id) && html`<${Icon} n="check" />`}</button>`)}${fresh && html`<button type="button" class=${cx(at >= list.length && 'is-at')} onClick=${make}><${Icon} n="plus" />新增「${q.trim()}」</button>`}${!list.length && !fresh && html`<p>${opts.length ? '沒有符合的選項' : '還沒有選項，打字就能新增'}</p>`}</div>
    ${!multi && sel.length > 0 && html`<footer><${Btn} kind="plain" size="s" onClick=${() => close(null)}>清除</${Btn}></footer>`}</div>`;
}
function TagPop({ value, box, close, text = '', all }) {
  const [q, setQ] = useState(text), [sel, setSel] = useState(many(value)), k = q.trim().replace(/^#/, ''), hits = all.filter((t) => !sel.includes(t) && has(t, k)).slice(0, 40), put = (next) => { setSel(next); box.value = next; }, add = (t) => { if (t && !sel.includes(t)) put([...sel, t]); setQ(''); };
  return html`<div class="vw-pick"><${Search} value=${q} onInput=${setQ} placeholder="找或新增標籤" auto=${!isPhone.value} onEnter=${() => (k ? add(k) : close(sel))} />
    <div class="vw-pick-l">${sel.map((t) => html`<button type="button" key=${'s' + t} class="is-on" onClick=${() => put(sel.filter((x) => x !== t))}><span class="vw-tag">#${t}</span><span class="sp" /><${Icon} n="check" /></button>`)}${k && !all.includes(k) && !sel.includes(k) && html`<button type="button" onClick=${() => add(k)}><${Icon} n="plus" />新增「${k}」</button>`}${hits.map((t) => html`<button type="button" key=${t} onClick=${() => add(t)}><span class="vw-tag">#${t}</span></button>`)}</div></div>`;
}
/** 選人物或關聯的那幾筆 */
function RefPop({ field, value, source, item, box, close, text = '' }) {
  const person = field.type === 'person', target = person ? null : source.related(field), multi = person ? field.many !== false : field.relation?.many !== false, [q, setQ] = useState(text), [sel, setSel] = useState(many(value)), k = q.trim().toLowerCase();
  const pool = person ? store.all('person') : (target?.items || []).filter((o) => o.id !== item?.id), hits = pool.filter((o) => !sel.includes(o.id) && (!k || titleOf(o).toLowerCase().includes(k))).slice(0, 60), exact = k && pool.some((o) => titleOf(o).toLowerCase() === k), can = k && !exact && (person || (target && !target.readonly));
  const pick = (id) => { if (!multi) return close(sel.includes(id) ? [] : [id]); const next = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]; setSel(next); setQ(''); box.value = next; }, make = () => pick((person ? store.create('person', { title: q.trim() }) : target.create({ title: q.trim() })).id);
  const row = (o, id, on) => html`<button type="button" key=${id} class=${cx(on && 'is-on')} onClick=${() => pick(id)}>${person ? html`<${Avatar} name=${o ? titleOf(o) : id} src=${o?.avatar} size=${24} />` : html`<${Icon} n=${o ? iconOf(o) : 'link-2'} />`}<span>${o ? titleOf(o) : id}</span>${on && html`<${Icon} n="check" class="end" />`}</button>`;
  if (!person && !target) return html`<div class="vw-pick"><p>關聯的資料庫不見了，可能被刪掉了。</p></div>`;
  return html`<div class="vw-pick"><${Search} value=${q} onInput=${setQ} placeholder=${person ? '找人或輸入名字' : `在「${target.name}」裡找`} auto=${!isPhone.value} onEnter=${() => (hits[0] && k ? pick(hits[0].id) : can ? make() : close(sel))} />
    <div class="vw-pick-l">${sel.map((id) => row(store.peek(id), id, true))}${hits.map((o) => row(o, o.id, false))}${can && html`<button type="button" onClick=${make}><${Icon} n="plus" />新增「${q.trim()}」</button>`}${!pool.length && !k && html`<p>${person ? '還沒有人物，輸入名字就能新增' : '這裡還沒有資料，輸入名稱就能新增'}</p>`}</div></div>`;
}
function DatePop({ field, value, close, box }) {
  const range = field.type === 'daterange', [v, set] = useState(range ? value || {} : value), [side, setSide] = useState('start'), t = today(), cur = range ? v[side] : v, put = (next) => { set(next); box.value = range && !next.start && !next.end ? null : next; }, keep = (d, old) => (old && hasTime(old) ? atISO(d, timeOf(old)) : d);
  const day = (d) => { if (!range) { if (!field.time) return close(d); return put(keep(d, v)); } let n = { ...v, [side]: keep(d, v[side]) }; if (side === 'start' && (!n.end || dateOf(n.end) < d)) n.end = keep(d, n.end); if (side === 'end' && (!n.start || dateOf(n.start) > d)) n.start = keep(d, n.start); put(n); if (side === 'start') setSide('end'); };
  const time = (which, x) => { const d = range ? v[which] : v; if (!d) return; const n = x ? atISO(dateOf(d), x) : dateOf(d); if (!range) return put(n); const other = which === 'start' ? 'end' : 'start', o = v[other]; put({ ...v, [which]: n, [other]: o && hasTime(o) !== !!x ? (x ? atISO(dateOf(o), x) : dateOf(o)) : o }); }, quick = [['今天', t], ['明天', addDays(t, 1)], ['下週一', addDays(startOfWeek(t), 7)]];
  return html`<div class="cz-pick">${range ? html`<div class="vw-two"><${Seg} block value=${side} onChange=${setSide} options=${[{ v: 'start', label: v.start ? fmtRelDay(dateOf(v.start)) : '開始' }, { v: 'end', label: v.end ? fmtRelDay(dateOf(v.end)) : '結束' }]} /></div>` : html`<div class="cz-pick-q">${quick.map(([l, d]) => html`<button type="button" key=${l} class=${v && dateOf(v) === d ? 'is-on' : ''} onClick=${() => day(d)}>${l}</button>`)}</div>`}
    <${MonthCal} key=${side} value=${cur ? dateOf(cur) : null} onPick=${day} range=${range && v.start && v.end ? [dateOf(v.start), dateOf(v.end)] : undefined} />
    ${field.time && html`<div class="vw-times">${(range ? ['start', 'end'] : ['one']).map((s) => { const d = range ? v[s] : v; return html`<${TimeField} key=${s} size="s" value=${d && hasTime(d) ? timeOf(d) : null} placeholder=${range ? (s === 'start' ? '開始時刻' : '結束時刻') : '加時刻'} onChange=${(x) => time(s, x)} />`; })}</div>`}
    <footer class="vw-pf">${!isEmpty(value) && html`<${Btn} kind="plain" size="s" onClick=${() => close(null)}>清除</${Btn}>`}<span class="sp" />${(range || field.time) && html`<${Btn} size="s" onClick=${() => close(box.value === undefined ? undefined : box.value)}>完成</${Btn}>`}</footer></div>`;
}
const imgSize = async (f) => { try { const b = await createImageBitmap(f), s = { w: b.width, h: b.height }; b.close(); return s; } catch { return null; } };
/** 檔案 → 存進這台裝置，回傳可以放進欄位的樣子 */
export async function keepFiles(files) {
  const out = []; for (const f of files) { try { out.push({ blobId: await blobs.put(f), name: f.name || '圖片', size: f.size, mime: f.type, ...(f.type.startsWith('image/') ? await imgSize(f) : null) }); } catch { toast(`「${f.name}」存不下，這台裝置的空間可能滿了`, { tone: 'bad' }); } }
  return out;
}
function FilePop({ field, value, box }) {
  const [list, set] = useState(many(value)), [url, setUrl] = useState(''), [busy, setBusy] = useState(false), img = field.type === 'image', put = (n) => { set(n); box.value = n; };
  const add = async () => { const files = await pickFiles({ accept: field.accept || (img ? 'image/*' : ''), multiple: true }); if (!files.length) return; setBusy(true); const made = await keepFiles(files); setBusy(false); set((l) => { const n = [...l, ...made]; box.value = n; return n; }); }, link = () => { const u = safeUrl(url.trim()); if (!u) return toast('網址要用 https 開頭', { tone: 'warn' }); put([...list, { url: u, name: shortUrl(u).split('/').pop() }]); setUrl(''); };
  return html`<div class="vw-pick"><div class="vw-pick-l">${list.map((f, i) => html`<div class="vw-file" key=${f.blobId || f.url || i}><button type="button" onClick=${() => openFile(list, f)}>${isPic(f) ? html`<${Img} id=${pic(f)} />` : html`<${Icon} n="paperclip" />`}<span>${f.name || shortUrl(f.url || '')}</span></button><${IconBtn} n="x" size="s" label="拿掉" onClick=${() => put(list.filter((x) => x !== f))} /></div>`)}${!list.length && html`<p>${img ? '還沒有圖片' : '還沒有檔案'}</p>`}</div>
    <footer class="vw-fadd"><${Btn} icon="plus" busy=${busy} onClick=${add} block>${img ? '選圖片' : '選檔案'}</${Btn}><${Input} value=${url} onInput=${setUrl} onEnter=${link} placeholder="或貼上網址" inputmode="url" aria-label="網址" end=${url && html`<${IconBtn} n="check" size="s" label="加入網址" onClick=${link} />`} /></footer></div>`;
}
function PlacePop({ value, box, close }) {
  const [v, set] = useState(value || {}), [busy, setBusy] = useState(false), saved = store.all('place').filter((p) => !v.name || titleOf(p).includes(v.name)).slice(0, 6), put = (n) => { set(n); box.value = n.name || n.lat != null ? n : null; };
  const here = () => { if (!navigator.geolocation) return toast('這個瀏覽器不能定位', { tone: 'warn' }); setBusy(true); navigator.geolocation.getCurrentPosition((p) => { setBusy(false); put({ ...v, name: v.name || '目前位置', lat: +p.coords.latitude.toFixed(6), lng: +p.coords.longitude.toFixed(6) }); }, () => { setBusy(false); toast('拿不到位置，請到系統設定允許定位', { tone: 'warn' }); }, { timeout: 12000 }); };
  return html`<div class="vw-pick"><${Input} value=${v.name || ''} onInput=${(name) => put({ ...v, name })} onEnter=${() => close(box.value)} placeholder="地點或地址" auto=${!isPhone.value} clear aria-label="地點" /><div class="vw-pick-l">${saved.map((p) => html`<button type="button" key=${p.id} onClick=${() => close({ name: titleOf(p), lat: p.lat ?? undefined, lng: p.lng ?? undefined, placeId: p.id })}><${Icon} n="map-pin" /><span>${titleOf(p)}</span></button>`)}<button type="button" disabled=${busy} onClick=${here}><${Icon} n="locate-fixed" /><span>${busy ? '正在找位置…' : '用現在的位置'}</span></button></div>${v.lat != null && html`<footer><small>${(+v.lat).toFixed(5)}, ${(+v.lng).toFixed(5)}</small><span class="sp" /><${Btn} kind="plain" size="s" onClick=${() => put({ name: v.name })}>不要座標</${Btn}></footer>`}</div>`;
}
function TextPop({ field, value, close, box, text }) {
  const json = field.type === 'json', [t, set] = useState(text ?? (json && value !== null && typeof value !== 'string' ? JSON.stringify(value, null, 2) : value || '')), [err, setErr] = useState(''), go = (x) => { set(x); if (!json) { box.value = x; return; } const r = fromText(field, x); setErr(r.bad ? whyBad(field) : ''); if (r.bad) delete box.value; else box.value = r.value; }, bad = useRef(''); bad.current = err;
  useEffect(() => () => { if (bad.current) toast('格式不對，這次沒有存下來', { tone: 'warn' }); }, []);
  return html`<div class="vw-pick vw-text"><${Area} class=${json ? 'is-code' : ''} value=${t} onInput=${go} rows=${6} max=${420} auto spellcheck=${!json} placeholder=${json ? '{ "名稱": "值" }' : ''} aria-label=${field.name} onKeyDown=${(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); if (!err) close(box.value); } }} />${err && html`<small class="cz-err">${err}</small>`}</div>`;
}
function NumberPop({ field, value, close, box }) {
  if (field.type === 'duration') { const [t, set] = useState(value ? String(value) : ''), n = readDuration(t); return html`<div class="vw-pick"><${Input} value=${t} onInput=${(x) => { set(x); const m = readDuration(x); if (!x.trim()) box.value = null; else if (m !== null) box.value = m; else delete box.value; }} onEnter=${() => close(box.value)} placeholder="例如 90、1 小時 30 分" auto aria-label=${field.name} />${t && html`<small class="vw-hint">${n === null ? whyBad(field) : fmtDuration(n)}</small>`}<div class="vw-quick">${[15, 30, 45, 60, 90, 120].map((m) => html`<button type="button" key=${m} class=${m === n ? 'is-on' : ''} onClick=${() => close(m)}>${fmtDuration(m)}</button>`)}</div></div>`; }
  const [v, set] = useState(value || 0); return html`<div class="vw-pick vw-prog"><${Slider} value=${v} step=${5} label=${field.name} onChange=${(x) => { set(x); box.value = x; }} format=${(x) => Math.round(x) + '%'} /><div class="vw-quick">${[0, 25, 50, 75, 100].map((n) => html`<button type="button" key=${n} class=${n === v ? 'is-on' : ''} onClick=${() => close(n)}>${n}%</button>`)}</div></div>`;
}
const allTagsOf = (source, field) => { const n = new Map(); for (const it of source.items) for (const t of many(source.get(it, field.id))) n.set(t, (n.get(t) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1]).map((x) => x[0]); };
/** 用選取器改的型別；其他的直接打字 */
export const usesPicker = (field) => ['select', 'status', 'multi', 'tags', 'person', 'relation', 'date', 'daterange', 'time', 'file', 'image', 'location', 'color', 'longtext', 'json', 'progress', 'duration'].includes(field.type);
/** 打開對應的選取器，回傳新的值；沒改就是 undefined。text 是使用者已經打的字。 */
export function editValue(anchor, { field, value, source, item, text, live }) {
  const p = { field, value, source, item, text, live };
  switch (field.type) {
    case 'select': case 'status': case 'multi': return pickWith(anchor, OptionPop, p, 260); case 'tags': return pickWith(anchor, TagPop, { ...p, all: allTagsOf(source, field) }, 260); case 'person': case 'relation': return pickWith(anchor, RefPop, p, 300);
    case 'date': case 'daterange': return pickWith(anchor, DatePop, p, 316); case 'time': return pickTime(anchor, value); case 'color': return pickColor(anchor, value); case 'file': case 'image': return pickWith(anchor, FilePop, p, 300);
    case 'location': return pickWith(anchor, PlacePop, p, 300); case 'longtext': case 'json': return pickWith(anchor, TextPop, p, 380); case 'progress': case 'duration': return pickWith(anchor, NumberPop, p, 280); default: return Promise.resolve(undefined);
  }
}

// ---------- 點了就能改的一格 ----------
export const Stars = ({ field, value, onChange }) => html`<span class="vw-stars is-edit" role="radiogroup" aria-label=${field.name}>${Array.from({ length: field.max || 5 }, (_, i) => html`<button type="button" role="radio" key=${i} aria-checked=${value === i + 1} aria-label=${`${i + 1} 顆星`} class=${i < (value || 0) ? 'is-on' : ''} onClick=${(e) => { e.stopPropagation(); onChange(value === i + 1 ? null : i + 1); }}><${Icon} n="star" fill=${i < (value || 0)} /></button>`)}</span>`;
export const Vote = ({ field, value, onChange }) => html`<span class="vw-vote"><button type="button" aria-label=${`${field.name}加一票`} onClick=${(e) => { e.stopPropagation(); onChange((value || 0) + 1); }}><${Icon} n="thumbs-up" /></button><b>${value || 0}</b>${value > 0 && html`<button type="button" aria-label="收回一票" onClick=${(e) => { e.stopPropagation(); onChange(value - 1); }}><${Icon} n="minus" /></button>`}</span>`;
const KEYBOARD = { number: 'decimal', currency: 'decimal', percent: 'decimal', url: 'url', email: 'email', phone: 'tel' };
/** 表單與卡片用的可編輯格子；onChange(新值)。沒給 onChange 就只顯示。 */
export function Cell({ field, value, onChange, item, source, placeholder = '空白' }) {
  const ro = !onChange || isReadonly(field) || source?.readonly, [ed, setEd] = useState(false), [t, setT] = useState(''), [err, setErr] = useState(''), r = useRef(), unsaved = useRef(null), view = html`<${Value} field=${field} value=${value} source=${source} item=${item} link wrap />`;
  useEffect(() => () => unsaved.current?.(), []);                                     // 改到一半就換頁：打好的字也要存
  useEffect(() => { if (ed) { r.current?.focus(); r.current?.select?.(); } }, [ed]);
  if (ro) return html`<div class="vw-cell is-ro">${isEmpty(value) && !isErr(value) ? html`<span class="vw-none">—</span>` : isErr(value) ? html`<span class="vw-err"><${Icon} n="warning-circle" />${value.message}</span>` : view}</div>`;
  if (field.type === 'check') return html`<div class="vw-cell is-ctl"><${Check} on=${!!value} onChange=${onChange} label=${field.name} /></div>`; if (field.type === 'rating') return html`<div class="vw-cell is-ctl"><${Stars} field=${field} value=${value} onChange=${onChange} /></div>`; if (field.type === 'vote') return html`<div class="vw-cell is-ctl"><${Vote} field=${field} value=${value} onChange=${onChange} /></div>`;
  if (field.type === 'longtext') return html`<${LongCell} field=${field} value=${value} onChange=${onChange} placeholder=${placeholder} />`;
  const save = () => { unsaved.current = null; const s = t.trim(); if (s === toText(field, value, source).trim() || (field.type === 'percent' && s === String(value ?? ''))) { setEd(false); return; } const x = fromText(field, s, source); if (x.bad) { setErr(whyBad(field)); return; } setErr(''); setEd(false); onChange(x.value); };
  unsaved.current = ed && !err ? save : null;
  if (ed) return html`<div class="vw-cell is-ed"><input ref=${r} value=${t} inputmode=${KEYBOARD[field.type]} aria-label=${field.name} onInput=${(e) => { setT(e.target.value); setErr(''); }} onBlur=${() => { if (!err) save(); else { setErr(''); setEd(false); } }} onKeyDown=${(e) => { if (e.isComposing) return; if (e.key === 'Enter') { e.preventDefault(); save(); } if (e.key === 'Escape') { e.stopPropagation(); setErr(''); setEd(false); } }} />${err && html`<small class="cz-err">${err}</small>`}</div>`;
  const open = async (e) => { if (!usesPicker(field)) { setT(['number', 'currency', 'percent'].includes(field.type) ? String(value ?? '') : toText(field, value, source)); setEd(true); return; } const v = await editValue(e.currentTarget, { field, value, source, item }); if (v !== undefined) onChange(v); };
  return html`<div class=${cx('vw-cell', isEmpty(value) && 'is-empty')} role="button" tabindex="0" aria-label=${`${field.name}：${toText(field, value, source) || '空白'}`} onClick=${open} onKeyDown=${(e) => { if ((e.key === 'Enter' || e.key === ' ') && e.target === e.currentTarget) { e.preventDefault(); open(e); } }}>${isEmpty(value) ? html`<span class="vw-none">${placeholder}</span>` : view}</div>`;
}
function LongCell({ field, value, onChange, placeholder }) {
  const [t, set] = useState(value || ''), dirty = useRef(false), save = useRef(); save.current = () => { if (!dirty.current) return; dirty.current = false; if (t !== (value || '')) onChange(t); };
  useEffect(() => { if (!dirty.current) set(value || ''); }, [value]);
  // 換頁、切到別的 App 時不一定會先失焦，這兩種情況也要存
  useEffect(() => { const hide = () => { if (document.hidden) save.current(); }; document.addEventListener('visibilitychange', hide); return () => { document.removeEventListener('visibilitychange', hide); save.current(); }; }, []);
  return html`<div class="vw-cell is-long"><${Area} value=${t} rows=${1} max=${600} placeholder=${placeholder} aria-label=${field.name} onInput=${(x) => { dirty.current = true; set(x); }} onBlur=${() => save.current()} /></div>`;
}
export { iconFor, saveText };
