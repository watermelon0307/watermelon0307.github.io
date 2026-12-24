// 每一種題型怎麼填。只靠 Preact 與 logic.mjs，傳出去的單一檔案也用這一份，所以不能引用 core/ui。
// 每個元件收到 { q, value, set, lab:{ id, err }, bad, ctx }；ctx：{ kiosk, seed, Img, keep(file) }
import { html, useState, useRef, useLayoutEffect, useId } from '../../../core/lib.mjs';
import { isBlank, isMany, isSolo, pickIds, scaleOf, numberText } from './logic.mjs';

export const cx = (...a) => a.filter(Boolean).join(' ');
// 圖示取自 Lucide（ISC 授權）。傳出去的檔案讀不到 App 的圖示檔，所以直接帶路徑。
const PATHS = {
  star: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.12 2.12 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.12 2.12 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.12 2.12 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.12 2.12 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.12 2.12 0 0 0 1.597-1.16z"/>',
  heart: '<path d="M2 9.5a5.5 5.5 0 0 1 9.591-3.676.56.56 0 0 0 .818 0A5.49 5.49 0 0 1 22 9.5c0 2.29-1.5 4-3 5.5l-5.492 5.313a2 2 0 0 1-3 .019L5 15c-1.5-1.5-3-3.2-3-5.5"/>',
  thumb: '<path d="M15 5.88 14 10h5.83a2 2 0 0 1 1.92 2.56l-2.33 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.76a2 2 0 0 0 1.79-1.11L12 2a3.13 3.13 0 0 1 3 3.88"/><path d="M7 10v12"/>',
  check: '<path d="M20 6 9 17l-5-5"/>', down: '<path d="m6 9 6 6 6-6"/>', left: '<path d="m15 18-6-6 6-6"/>', x: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', minus: '<path d="M5 12h14"/>', plus: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  clip: '<path d="m16 6-8.414 8.586a2 2 0 0 0 2.829 2.829l8.414-8.586a4 4 0 1 0-5.657-5.657l-8.379 8.551a6 6 0 1 0 8.485 8.485l8.379-8.551"/>',
  image: '<rect width="18" height="18" x="3" y="3" rx="2" ry="2"/><circle cx="9" cy="9" r="2"/><path d="m21 15-3.086-3.086a2 2 0 0 0-2.828 0L6 21"/>',
  undo: '<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>', copy: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  share: '<path d="M12 2v13"/><path d="m16 6-4-4-4 4"/><path d="M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8"/>', save: '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>', mail: '<path d="m22 7-8.991 5.727a2 2 0 0 1-2.009 0L2 7"/><rect x="2" y="4" width="20" height="16" rx="2"/>',
  qr: '<rect width="5" height="5" x="3" y="3" rx="1"/><rect width="5" height="5" x="16" y="3" rx="1"/><rect width="5" height="5" x="3" y="16" rx="1"/><path d="M21 16h-3a2 2 0 0 0-2 2v3"/><path d="M21 21v.01"/><path d="M12 7v3a2 2 0 0 1-2 2H7"/><path d="M3 12h.01"/><path d="M12 3h.01"/><path d="M12 16v.01"/><path d="M16 12h1"/><path d="M21 12v.01"/><path d="M12 21v-1"/>',
  alert: '<circle cx="12" cy="12" r="10"/><path d="M12 8v4"/><path d="M12 16h.01"/>', clock: '<path d="M12 6v6l4 2"/><circle cx="12" cy="12" r="10"/>', send: '<path d="M14.536 21.686a.5.5 0 0 0 .937-.024l6.5-19a.496.496 0 0 0-.635-.635l-19 6.5a.5.5 0 0 0-.024.937l7.93 3.18a2 2 0 0 1 1.112 1.11z"/><path d="m21.854 2.147-10.94 10.939"/>', done: '<circle cx="12" cy="12" r="10"/><path d="m16 9-5.5 5.5L8 12"/>'
};
export const Ic = ({ n, size = 20 }) => html`<svg class="ff-ic" width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" dangerouslySetInnerHTML=${{ __html: PATHS[n] }} />`;
const PlainImg = ({ id, alt = '' }) => html`<img src=${id} alt=${alt} loading="lazy" />`;
const half = (s) => s.replace(/[０-９．－，]/g, (c) => ({ '．': '.', '－': '-', '，': ',' })[c] || String.fromCharCode(c.charCodeAt(0) - 0xfee0));
// 選項要打散時，同一個人看到的順序固定，不會每按一下就換位置
const dice = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.codePointAt(0), 16777619); return h >>> 0; };
export const inOrder = (q, seed) => (q.shuffle && seed ? [...(q.options || [])].sort((a, b) => dice(seed + a.id) - dice(seed + b.id)) : q.options || []);
const wire = (lab, bad) => ({ 'aria-labelledby': lab.id, 'aria-invalid': bad ? 'true' : undefined, 'aria-describedby': bad ? lab.err : undefined });

// ---------- 文字與數字 ----------
const KEYBOARD = { email: ['email', 'email', 'email'], phone: ['tel', 'tel', 'tel'], url: ['url', 'url', 'url'] };
function Short({ q, value, set, lab, bad, ctx }) {
  const [type, mode, fill] = KEYBOARD[q.format] || ['text', undefined, /姓名|名字|稱呼|你是誰/.test(q.title || '') ? 'name' : 'off'];
  // 資訊站會有很多人用同一台，自動填入會把上一個人的資料露出來
  return html`<input class="ff-in" type=${type} inputmode=${mode} autocomplete=${ctx.kiosk ? 'off' : fill} value=${value ?? ''} placeholder=${q.hint || ''} maxlength=${q.max ? q.max + 40 : 500} onInput=${(e) => set(e.currentTarget.value)} ...${wire(lab, bad)} />`;
}
function Long({ q, value, set, lab, bad }) {
  const box = useRef(), n = [...String(value || '')].length; useLayoutEffect(() => { const el = box.current; if (!el) return; el.style.height = 'auto'; el.style.height = Math.min(el.scrollHeight + 2, 480) + 'px'; }, [value]);
  return html`<div class="ff-long"><textarea class="ff-in" ref=${box} rows="4" value=${value ?? ''} placeholder=${q.hint || ''} maxlength=${q.max ? q.max + 200 : 10000} onInput=${(e) => set(e.currentTarget.value)} ...${wire(lab, bad)}></textarea>${q.max > 0 && html`<small class=${n > q.max ? 'is-over' : ''}>${n} / ${q.max}</small>`}</div>`;
}
function Num({ q, value, set, lab, bad }) {
  const [text, setText] = useState(value == null ? '' : String(value)), typed = useRef(value);
  if (typed.current !== value) { typed.current = value; setTimeout(() => setText(value == null ? '' : String(value))); }
  const put = (s) => { setText(s); const t = half(s).replace(/,/g, '').trim(), n = Number(t), v = t === '' ? undefined : isFinite(n) ? n : s; typed.current = v; set(v); };
  const step = (d) => { const lo = q.min ?? -Infinity, hi = q.max ?? Infinity, from = typeof value === 'number' ? value + d * (q.step || 1) : d > 0 ? Math.max(q.min ?? 1, 1) : q.min ?? 0; put(String(+Math.min(hi, Math.max(lo, from)).toFixed(6))); };
  const box = html`<input class="ff-in" type="text" inputmode=${q.integer && !(q.min < 0) ? 'numeric' : 'decimal'} autocomplete="off" value=${text} placeholder=${q.hint || ''} onInput=${(e) => put(e.currentTarget.value)} ...${wire(lab, bad)} />`;
  return html`<div class="ff-num">${q.integer ? html`<button type="button" class="ff-step" aria-label="減少" onClick=${() => step(-1)}><${Ic} n="minus" /></button>${box}<button type="button" class="ff-step" aria-label="增加" onClick=${() => step(1)}><${Ic} n="plus" /></button>` : box}${(q.unit || q.money) && html`<span class="ff-unit">${q.unit || '元'}</span>`}</div>`;
}
function Slide({ q, value, set, lab, bad }) {
  const lo = q.min ?? 0, hi = q.max ?? 100, on = typeof value === 'number', at = on ? value : (lo + hi) / 2, take = (e) => set(+e.currentTarget.value);
  return html`<div class=${cx('ff-slide', !on && 'is-unset')} style=${`--at:${((at - lo) / (hi - lo || 1)) * 100}%`}><output>${on ? numberText(q, value) : '拉一下'}</output><input type="range" min=${lo} max=${hi} step=${q.step || 1} value=${at} onInput=${take} onPointerUp=${take} onKeyDown=${(e) => { if (e.key === 'Enter') take(e); }} aria-valuetext=${on ? numberText(q, value) : '還沒回答'} ...${wire(lab, bad)} /><div class="ff-ends"><span>${q.lo || numberText(q, lo)}</span><span>${q.hi || numberText(q, hi)}</span></div></div>`;
}

// ---------- 選項 ----------
const tag = (o) => (typeof o.n === 'number' && o.price ? html`<em>NT$ ${o.n.toLocaleString('en-US')}</em>` : '');
const short = (q) => (q.options || []).every((o) => [...(o.name || '')].length <= 7 && !o.price) && (q.options || []).length > 3;
/** 單選、複選、圖片選擇共用：真的 radio／checkbox，鍵盤與朗讀軟體才會照平常的方式運作 */
function Choice({ q, value, set, lab, bad, ctx }) {
  const many = isMany(q), ids = pickIds(value), name = useId(), full = many && q.max > 0 && ids.length >= q.max, Img = ctx.Img || PlainImg, picture = q.type === 'picture', list = inOrder(q, ctx.seed), text = (Array.isArray(value) ? value : [value]).find((x) => x && typeof x === 'object')?.other ?? '';
  const pick = (id, solo) => { const v = id === 'other' ? { other: text } : id; if (!many) return set(v); const old = (value || []).filter((x) => { const k = pickIds([x])[0]; return k !== id && !(solo || isSolo((q.options || []).find((o) => o.id === k) || {})); }); const next = ids.includes(id) ? (value || []).filter((x) => pickIds([x])[0] !== id) : [...old, v]; return set(next.length ? next : undefined); };
  const again = (id) => { if (!many && !q.required && ids[0] === id) set(undefined); };                 // 選填的單選，再點一次就取消
  const say = (s) => set(many ? (value || []).map((x) => (typeof x === 'object' ? { other: s } : x)) : { other: s });
  const input = (id, o) => html`<input type=${many ? 'checkbox' : 'radio'} name=${name} checked=${ids.includes(id)} disabled=${full && !ids.includes(id)} onChange=${() => pick(id, o && isSolo(o))} onClick=${() => again(id)} />`;
  const cols = q.cols || (picture ? 0 : short(q) ? 2 : 1);
  return html`<div class=${cx('ff-pick', picture && 'is-pic', many && 'is-many')} data-cols=${cols} role=${many ? 'group' : 'radiogroup'} ...${wire(lab, bad)}>
    ${list.map((o) => html`<label key=${o.id} class=${cx('ff-opt', ids.includes(o.id) && 'is-on', full && !ids.includes(o.id) && 'is-off')}>${input(o.id, o)}${picture && (o.img ? html`<${Img} id=${o.img} alt="" />` : html`<b class="ff-noimg"><${Ic} n="image" size=${28} /></b>`)}<i><${Ic} n="check" size=${14} /></i><span>${o.name}</span>${tag(o)}</label>`)}
    ${q.other && html`<div class=${cx('ff-opt is-other', ids.includes('other') && 'is-on', full && !ids.includes('other') && 'is-off')}><label>${input('other')}<i><${Ic} n="check" size=${14} /></i><span>${q.otherName || '其他'}</span></label>${ids.includes('other') && html`<input class="ff-in" type="text" value=${text} placeholder="寫一下是什麼" aria-label="其他：寫一下是什麼" maxlength="200" onInput=${(e) => say(e.currentTarget.value)} ref=${(el) => { if (el && !text && !el.dataset.seen) { el.dataset.seen = 1; el.focus({ preventScroll: true }); } }} />`}</div>`}</div>`;
}
function Drop({ q, value, set, lab, bad, ctx }) {
  const id = pickIds(value)[0] ?? '', text = value?.other ?? '';
  return html`<div class="ff-drop"><div class="ff-sel"><select class=${cx('ff-in', !id && 'is-blank')} value=${id} onChange=${(e) => { const v = e.currentTarget.value; set(v === 'other' ? { other: '' } : v || undefined); }} ...${wire(lab, bad)}><option value="">${q.hint || '選一個'}</option>${inOrder(q, ctx.seed).map((o) => html`<option key=${o.id} value=${o.id}>${o.name}${typeof o.n === 'number' && o.price ? `　NT$ ${o.n}` : ''}</option>`)}${q.other && html`<option value="other">${q.otherName || '其他'}</option>`}</select><${Ic} n="down" /></div>${id === 'other' && html`<input class="ff-in" type="text" value=${text} placeholder="寫一下是什麼" aria-label="其他：寫一下是什麼" onInput=${(e) => set({ other: e.currentTarget.value })} />`}</div>`;
}
function Rate({ q, value, set, lab, bad }) {
  const name = useId(), max = q.max || 5, icon = { star: 'star', heart: 'heart', thumb: 'thumb' }[q.icon] || 'star';
  return html`<div class="ff-rate" role="radiogroup" data-many=${max > 7} ...${wire(lab, bad)}>${Array.from({ length: max }, (_, i) => html`<label key=${i} class=${i < (value || 0) ? 'is-on' : ''}><input type="radio" name=${name} checked=${value === i + 1} aria-label=${`${i + 1} 分`} onChange=${() => set(i + 1)} onClick=${() => { if (!q.required && value === i + 1) set(undefined); }} /><${Ic} n=${icon} size=${30} /></label>`)}${value > 0 && html`<output>${value} 分</output>`}</div>`;
}
function Scale({ q, value, set, lab, bad }) {
  const name = useId(), list = scaleOf(q);
  return html`<div class="ff-scale"><div role="radiogroup" style=${`--n:${list.length}`} data-n=${list.length} ...${wire(lab, bad)}>${list.map((n) => html`<label key=${n} class=${value === n ? 'is-on' : ''}><input type="radio" name=${name} checked=${value === n} onChange=${() => set(n)} onClick=${() => { if (!q.required && value === n) set(undefined); }} /><span>${n}</span></label>`)}</div>${(q.lo || q.hi) && html`<div class="ff-ends"><span>${q.lo}</span><span>${q.hi}</span></div>`}</div>`;
}
function Matrix({ q, value, set, lab, bad }) {
  const name = useId(), cols = q.cols || [], v = value || {}, put = (r, c) => { const cur = v[r]; const next = q.many ? ((cur || []).includes(c) ? cur.filter((x) => x !== c) : [...(cur || []), c]) : c; set({ ...v, [r]: next }); }, on = (r, c) => (q.many ? (v[r] || []).includes(c) : v[r] === c);
  return html`<div class=${cx('ff-mx', q.many && 'is-many')} style=${`--n:${cols.length}`} role="group" ...${wire(lab, bad)}><div class="ff-mx-h" aria-hidden="true"><span></span>${cols.map((c) => html`<span key=${c.id}>${c.name}</span>`)}</div>
    ${(q.rows || []).map((r) => html`<div class=${cx('ff-mx-r', bad && isBlank(v[r.id]) && 'is-left')} key=${r.id} role=${q.many ? 'group' : 'radiogroup'} aria-label=${r.name}><b>${r.name}</b>${cols.map((c) => html`<label key=${c.id} class=${on(r.id, c.id) ? 'is-on' : ''}><input type=${q.many ? 'checkbox' : 'radio'} name=${name + r.id} checked=${on(r.id, c.id)} onChange=${() => put(r.id, c.id)} aria-label=${c.name} /><i><${Ic} n="check" size=${14} /></i><span>${c.name}</span></label>`)}</div>`)}</div>`;
}
/** 排序：照喜歡的順序點，點的先後就是名次。不用拖，手機和鍵盤都好用。 */
function Rank({ q, value, set, lab, bad, ctx }) {
  const v = value || [], top = Math.min(q.top || 99, (q.options || []).length), full = v.length >= top, tap = (id) => { const next = v.includes(id) ? v.filter((x) => x !== id) : full ? v : [...v, id]; set(next.length ? next : undefined); };
  return html`<div class="ff-rank" role="group" ...${wire(lab, bad)}>${inOrder(q, ctx.seed).map((o) => { const at = v.indexOf(o.id); return html`<button type="button" key=${o.id} class=${cx('ff-opt', at >= 0 && 'is-on', full && at < 0 && 'is-off')} aria-pressed=${at >= 0} onClick=${() => tap(o.id)}><i>${at >= 0 ? at + 1 : ''}</i><span>${o.name}</span></button>`; })}${v.length > 0 && html`<button type="button" class="ff-link" onClick=${() => set(undefined)}>重排</button>`}</div>`;
}

// ---------- 日期 ----------
function When({ q, value, set, lab, bad }) {
  const want = q.want || 'date', [d, t] = want === 'time' ? ['', value || ''] : String(value || '').split('T'), put = (a, b) => set(want === 'date' ? a || undefined : want === 'time' ? b || undefined : a || b ? (b ? `${a}T${b}` : a) : undefined);
  return html`<div class="ff-when">${want !== 'time' && html`<input class=${cx('ff-in', !d && 'is-blank')} type="date" value=${d || ''} min=${q.min || undefined} max=${q.max || undefined} onInput=${(e) => put(e.currentTarget.value, t || '')} ...${wire(lab, bad)} />`}${want !== 'date' && html`<input class=${cx('ff-in', !t && 'is-blank')} type="time" value=${t || ''} onInput=${(e) => put(d || '', e.currentTarget.value)} ...${wire(lab, bad)} aria-label=${want === 'datetime' ? '時間' : undefined} />`}</div>`;
}

// ---------- 檔案與簽名 ----------
const sizeText = (n) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);
const readAs = (file) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = () => no(new Error('讀不到這個檔案')); r.readAsDataURL(file); });
/** 要傳回去的照片先縮小（長邊 1800），不然一份回覆會有幾十 MB */
async function smaller(file) {
  if (!/^image\/(jpeg|png|webp|heic|heif)$/.test(file.type) || file.size < 600000) return { name: file.name, mime: file.type || 'application/octet-stream', size: file.size, data: await readAs(file) };
  try { const bmp = await createImageBitmap(file), k = Math.min(1, 1800 / Math.max(bmp.width, bmp.height)), c = document.createElement('canvas'); c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k); const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(bmp, 0, 0, c.width, c.height); const data = c.toDataURL('image/jpeg', 0.85); return { name: file.name.replace(/\.\w+$/, '') + '.jpg', mime: 'image/jpeg', size: Math.round(data.length * 0.75), data }; } catch { return { name: file.name, mime: file.type, size: file.size, data: await readAs(file) }; }
}
function Files({ q, value, set, lab, bad, ctx }) {
  const v = value || [], max = q.max || 1, photo = q.accept === 'image', [busy, setBusy] = useState(false), [over, setOver] = useState(false), [say, setSay] = useState(''), Img = ctx.Img || PlainImg;
  const add = async (list) => { const files = [...list], big = files.find((f) => f.size > (q.mb || 10) * 1048576), take = files.filter((f) => f !== big && f.size <= (q.mb || 10) * 1048576 && (!photo || f.type.startsWith('image/'))).slice(0, max === 1 ? 1 : max - v.length); setSay(big ? `「${big.name}」超過 ${q.mb || 10} MB，沒有放進來。` : files.length > take.length ? `最多 ${max} 個${photo ? '，而且只收照片' : ''}。` : ''); if (!take.length) return; setBusy(true); try { const got = []; for (const f of take) got.push(ctx.keep ? await ctx.keep(f) : await smaller(f)); set(max === 1 ? got : [...v, ...got]); } catch (e) { setSay(e.message || '讀不到這個檔案'); } setBusy(false); };
  return html`<div class="ff-files">${v.map((f, i) => html`<div class="ff-file" key=${i}>${/^image\//.test(f.mime) && (f.data || f.blobId) ? html`<${Img} id=${f.data || f.blobId} alt="" />` : html`<b><${Ic} n="clip" /></b>`}<span><strong>${f.name}</strong><small>${sizeText(f.size)}</small></span><button type="button" aria-label=${`拿掉 ${f.name}`} onClick=${() => { const next = v.filter((_, k) => k !== i); set(next.length ? next : undefined); }}><${Ic} n="x" size=${18} /></button></div>`)}
    ${v.length < max && html`<label class=${cx('ff-up', over && 'is-over')} onDragOver=${(e) => { e.preventDefault(); setOver(true); }} onDragLeave=${() => setOver(false)} onDrop=${(e) => { e.preventDefault(); setOver(false); add(e.dataTransfer.files); }}><input type="file" multiple=${max > 1} accept=${photo ? 'image/*' : undefined} onChange=${(e) => { add(e.currentTarget.files); e.currentTarget.value = ''; }} ...${wire(lab, bad)} /><${Ic} n=${photo ? 'image' : 'clip'} /><span>${busy ? '讀取中…' : photo ? '拍照或選照片' : '選檔案'}</span><small>${max > 1 ? `最多 ${max} 個，` : ''}每個 ${q.mb || 10} MB 以內</small></label>`}${say && html`<p class="ff-say" role="status">${say}</p>`}</div>`;
}
/** 筆畫 → SVG 路徑。取中點畫曲線，字才不會一格一格的 */
export function strokePath(l) { if (l.length < 6) return `M${l[0]} ${l[1]}L${(l[2] ?? l[0]) + 0.1} ${l[3] ?? l[1]}`; let d = `M${l[0]} ${l[1]}`; for (let i = 2; i < l.length - 2; i += 2) d += `Q${l[i]} ${l[i + 1]} ${(l[i] + l[i + 2]) / 2} ${(l[i + 1] + l[i + 3]) / 2}`; return d + `L${l.at(-2)} ${l.at(-1)}`; }
export const signSVG = (v, ink = '#2f2822') => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${v.w} ${v.h}" width="${v.w}" height="${v.h}"><path d="${v.lines.map(strokePath).join('')}" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
function Sign({ value, set, lab, bad }) {
  const box = useRef(), line = useRef(null), [, tick] = useState(0), [typing, setTyping] = useState(!!value?.typed), v = value?.lines ? value : { lines: [] }, all = line.current ? [...v.lines, line.current] : v.lines;
  const at = (e) => { const r = box.current.getBoundingClientRect(), k = (v.w || Math.round(r.width)) / r.width; return [Math.round((e.clientX - r.left) * k * 10) / 10, Math.round((e.clientY - r.top) * k * 10) / 10]; };
  const down = (e) => { if (e.button) return; e.preventDefault(); e.currentTarget.setPointerCapture?.(e.pointerId); line.current = at(e); tick((n) => n + 1); };
  const move = (e) => { if (!line.current) return; for (const p of e.getCoalescedEvents?.() || [e]) { const [x, y] = at(p), l = line.current; if (Math.hypot(x - l.at(-2), y - l.at(-1)) > 1.6) l.push(x, y); } tick((n) => n + 1); };
  const up = () => { if (!line.current) return; const r = box.current.getBoundingClientRect(), l = line.current; line.current = null; set({ w: v.w || Math.round(r.width), h: v.h || Math.round(r.height), lines: [...v.lines, l] }); };
  if (typing) return html`<div class="ff-sign"><input class="ff-in" type="text" value=${value?.typed || ''} placeholder="打上你的姓名代替簽名" autocomplete="off" maxlength="60" onInput=${(e) => set(e.currentTarget.value.trim() ? { lines: [], typed: e.currentTarget.value } : undefined)} ...${wire(lab, bad)} /><button type="button" class="ff-link" onClick=${() => { setTyping(false); set(undefined); }}>改用手寫</button></div>`;
  return html`<div class="ff-sign"><svg ref=${box} viewBox=${v.w ? `0 0 ${v.w} ${v.h}` : undefined} onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} role="img" aria-label=${all.length ? '已經簽名' : '簽名的地方，用手指或滑鼠寫'}><path d=${all.map(strokePath).join('')} /></svg>${!all.length && html`<span class="ff-sign-hint">在這裡簽名</span>`}<div class="ff-sign-b">${all.length > 0 && html`<button type="button" class="ff-link" onClick=${() => set(undefined)}>重簽</button>`}<button type="button" class="ff-link" onClick=${() => { setTyping(true); set(undefined); }}>改用打字</button></div></div>`;
}

// ---------- 說明與計算 ----------
const URLS = /(https?:\/\/[^\s<>"'）)]+)/g;
export const Words = ({ text }) => String(text || '').split('\n').map((l, i) => html`${i > 0 && html`<br />`}${l.split(URLS).map((s) => (/^https?:\/\//.test(s) ? html`<a href=${s} target="_blank" rel="noopener noreferrer">${s}</a>` : s))}`);
const Calc = ({ q, calc }) => { const v = calc?.value; return html`<output class=${cx('ff-calc', v == null && 'is-wait')}>${v == null ? '填完上面就會算出來' : numberText(q, v)}</output>`; };

const CONTROLS = { short: Short, long: Long, number: Num, slider: Slide, single: Choice, multi: Choice, picture: Choice, select: Drop, rating: Rate, scale: Scale, matrix: Matrix, rank: Rank, date: When, file: Files, sign: Sign, calc: Calc };
const span = (a, b, unit) => (a && b ? (a === b ? `選 ${a} ${unit}` : `選 ${a} 到 ${b} ${unit}`) : a ? `至少選 ${a} ${unit}` : `最多選 ${b} ${unit}`);
const guide = (q) => (isMany(q) ? (q.min || q.max ? span(q.min, q.max, '個') : '可以選好幾個') : q.type === 'rank' ? (q.top ? `照順序點出前 ${q.top} 名` : '照順序點，先點的排前面') : q.type === 'matrix' && q.many ? '每一列可以選好幾個' : '');
/** 一題：題目、說明、作答、錯誤。mark 是「選填／必填」這種小字。 */
export function Question({ q, n, mark, value, set, err, calc, ctx = {}, title, desc }) {
  const id = useId(), lab = { id: id + 't', err: id + 'e' }, C = CONTROLS[q.type], Img = ctx.Img || PlainImg, tip = guide(q);
  return html`<section class=${cx('ff-q', 'ff-q-' + q.type, err && 'is-bad')} data-q=${q.id}>
    ${title || ((q.title || q.type !== 'text') && html`<h3 class="ff-t" id=${lab.id}>${n && html`<span class="ff-n">${n}</span>`}${q.title || '還沒寫題目'}${mark && html`<small>${mark}</small>`}</h3>`)}
    ${desc || (q.desc && html`<p class="ff-d"><${Words} text=${q.desc} /></p>`)}${tip && html`<p class="ff-tip">${tip}</p>`}${q.img && html`<div class="ff-img"><${Img} id=${q.img} alt="" /></div>`}
    ${C && html`<${C} q=${q} value=${value} set=${set} lab=${lab} bad=${!!err} ctx=${ctx} calc=${calc} />`}${err && html`<p class="ff-err" id=${lab.err}><${Ic} n="alert" size=${16} />${err}</p>`}</section>`;
}
