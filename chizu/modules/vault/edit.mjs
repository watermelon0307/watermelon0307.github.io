// 新增與修改。上面選種類，下面照那個種類真正會填的欄位；少用的收在「更多欄位」。寫到一半上鎖或離開，內容會加密留著。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { shortId } from '../../core/id.mjs';
import { Page, Btn, IconBtn, Icon, Field, Input, Area, Select, Toggle, Options, TagField, Empty, confirm, menu, toast, cx, loadCSS } from '../../core/ui.mjs';
import * as safe from './safe.mjs';
import { KINDS, IDS, idKind, fieldsOf, fresh, nameOf, titleOf, hintFor, readDate, slash, digits, groupCard, month, show, untilOf, readWifi, leadOf } from './kinds.mjs';
import { readOtp, otpUri } from './totp.mjs';
import { openGenerator } from './gen-sheet.mjs';
import { scanCode, canScan, findReader } from './scan.mjs';
import { TONES, toneFor, Strength, useCode, splitCode } from './parts.mjs';
import { FilesEdit } from './files.mjs';
import { PhotoSlot } from '../idcards/photo.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const TITLES = { login: '例如 Netflix', card: '例如 平常刷的那張', id: '可以不填', wifi: '例如 家裡、公司', bank: '例如 薪轉戶', license: '軟體的名字', note: '例如 保險箱', custom: '例如 腳踏車鎖' };
const plain = { autocomplete: 'off', autocapitalize: 'off', autocorrect: 'off', spellcheck: 'false', 'data-1p-ignore': '', 'data-lpignore': 'true', 'data-bwignore': '' };
const KEYS = { digits: 'numeric', tel: 'tel', email: 'email', url: 'url', month: 'numeric', date: 'numeric' };

// 遮住的輸入框：編輯時要看得到自己打什麼，所以眼睛是開關，不用按住
export function HiddenInput({ value, onInput, label, tools, error, ...p }) {
  const [see, setSee] = useState(!value);
  return html`<${Input} ...${plain} ...${p} class=${cx('is-mono', !see && 'vt-mask')} value=${value} onInput=${onInput} aria-label=${label} end=${html`${tools}<${IconBtn} n=${see ? 'eye' : 'eye-closed'} size="s" label=${see ? '遮住' : '顯示'} onClick=${() => setSee(!see)} />`} />`;
}
const PassEdit = ({ value, onChange, label }) => html`<${HiddenInput} value=${value} onInput=${onChange} label=${label} tools=${html`<${IconBtn} n="dices" size="s" label="產生密碼" onClick=${() => openGenerator({ onUse: onChange })} />`} /><${Strength} password=${value} />`;
function OtpEdit({ value, onChange }) {
  const [bad, setBad] = useState(''), c = useCode(value), take = (t) => { onChange(t); setBad(''); }, scan = async () => { try { const t = await scanCode(); if (t) { readOtp(t); take(t); } } catch (e) { setBad(e.message); } };
  const check = () => { if (!value) return setBad(''); try { readOtp(value); setBad(''); } catch (e) { setBad(e.message); } };
  return html`<${HiddenInput} value=${value} onInput=${take} onChange=${check} label="兩步驟驗證" placeholder="貼上設定金鑰或 otpauth 網址" tools=${canScan() && html`<${IconBtn} n="scan-line" size="s" label="掃 QR" onClick=${scan} />`} />${bad ? html`<small class="cz-err">${bad}</small>` : c && html`<small class="vt-hint">現在是 <b class="num">${splitCode(c.code)}</b>，跟網站要的一樣就對了</small>`}`;
}
// 日期用打的比較快（證件上的生日、發證日），西元、民國都認得
function DateEdit({ value, onChange, label }) {
  const [t, set] = useState(slash(value)), was = useRef(value); useEffect(() => { if (value !== was.current) { was.current = value; set(slash(value)); } }, [value]);
  const iso = readDate(t), put = (v) => { set(v); const d = readDate(v); was.current = d || v; onChange(d || v); };
  return html`<${Input} ...${plain} value=${t} onInput=${put} onChange=${() => { if (iso) set(slash(iso)); }} placeholder="1995/3/7" aria-label=${label} />${iso ? html`<small class="vt-hint">${slash(iso)}　民國 ${iso.slice(0, 4) - 1911} 年</small>` : t.trim().length > 5 && html`<small class="vt-hint">看不懂這個日期，會照原樣存，不會提醒</small>`}`;
}
function Plain({ field, value, onChange }) {
  const [late, setLate] = useState(false), hint = late && hintFor(field, value);
  const done = (v) => { setLate(true); if (field.k === 'number' && field.tail) onChange(groupCard(v) || v); else if (field.type === 'month' && month(v)) onChange(show(field, v)); else if (field.check === 'twid') onChange(v.normalize('NFKC').toUpperCase().trim()); };
  const p = { value, onInput: onChange, onChange: done, placeholder: field.place || '', 'aria-label': field.label, inputmode: KEYS[field.type], ...plain };
  return html`${field.secret && !field.tail ? html`<${HiddenInput} ...${p} label=${field.label} />` : html`<${Input} ...${p} class=${field.mono ? 'is-mono' : ''} />`}${hint && html`<small class="cz-err">${hint}</small>`}`;
}
function FieldEdit({ field, value, onChange }) {
  if (field.type === 'flag') return html`<${Field} row label=${field.label}><${Toggle} on=${!!value} label=${field.label} onChange=${onChange} /></${Field}>`;
  const p = { value: value || '', onChange, label: field.label };
  return html`<${Field} label=${field.label}>${field.type === 'pass' ? html`<${PassEdit} ...${p} />` : field.type === 'otp' ? html`<${OtpEdit} ...${p} />` : field.type === 'date' ? html`<${DateEdit} ...${p} />`
    : field.type === 'pick' ? html`<${Select} label=${field.label} value=${value || field.start} options=${field.options.map(([v, label]) => ({ v, label }))} onChange=${onChange} />` : field.type === 'area' ? html`<${Area} value=${value || ''} onInput=${onChange} rows=${field.rows || 3} max=${520} class=${field.mono ? 'is-mono' : ''} aria-label=${field.label} spellcheck="false" />` : html`<${Plain} field=${field} value=${value || ''} onChange=${onChange} />`}</${Field}>`;
}
const wide = (list) => { const out = []; for (const x of list) { const last = out.at(-1); if (x.half && last?.length === 1 && last[0].half) last.push(x); else out.push([x]); } return out; };   // 標了 half 的兩兩放同一排
export const Dots = ({ value, onChange }) => html`<div class="vt-dots" role="radiogroup" aria-label="顏色">${Object.entries(TONES).map(([k, label]) => html`<button type="button" key=${k} role="radio" aria-checked=${value === k} aria-label=${label} class=${cx('t-' + k, value === k && 'is-on')} onClick=${() => onChange(k)} />`)}</div>`;
// 最常用的帳號先列出來，不用每次重打電子郵件
function commonUsers() { const n = new Map(); for (const it of safe.live.value) if (it.f.user) n.set(it.f.user, (n.get(it.f.user) || 0) + 1); return [...n].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([u]) => u); }
const LEADS = [[0, '不提醒'], [30, '一個月前'], [60, '兩個月前'], [90, '三個月前'], [180, '半年前']];

function Custom({ list, onChange }) {
  const put = (i, part) => onChange(list.map((c, k) => (k === i ? { ...c, ...part } : c)));
  return html`<div class="vt-cus">${list.map((c, i) => html`<div key=${c.id}><${Input} value=${c.label} onInput=${(label) => put(i, { label })} placeholder="欄位名稱" aria-label="欄位名稱" maxlength="40" /><${Input} ...${plain} value=${c.value} onInput=${(value) => put(i, { value })} class=${c.secret ? 'is-mono' : ''} placeholder="內容" aria-label=${`${c.label || '欄位'}的內容`} /><${IconBtn} n=${c.secret ? 'eye-closed' : 'eye'} size="s" label=${c.secret ? '平常會遮住，按一下改成直接顯示' : '平常直接顯示，按一下改成遮住'} onClick=${() => put(i, { secret: !c.secret })} /><${IconBtn} n="x" size="s" label=${`拿掉${c.label || '這個欄位'}`} onClick=${() => onChange(list.filter((_, k) => k !== i))} /></div>`)}
    <${Btn} size="s" kind="plain" icon="plus" class="vt-add" onClick=${() => onChange([...list, { id: shortId(6), label: '', value: '', secret: false }])}>加一個欄位</${Btn}></div>`;
}

const IDLE = ['kind', 'sec', 'lead', 'hidden'], filled = (form, photos) => form.title.trim() || form.note.trim() || Object.entries(form.f).some(([k, v]) => !IDLE.includes(k) && String(v || '').trim()) || form.custom.some((c) => c.value) || form.files.length || photos.front || photos.back || form.photos.front;
// 存之前整理：號碼只留數字、金鑰存成標準網址、空的欄位不存
function clean(form) {
  const f = {}; for (const [k, v] of Object.entries(form.f)) if (v !== '' && v != null && v !== false) f[k] = typeof v === 'string' && k !== 'pass' && k !== 'body' ? v.trim() : v;
  if (form.type === 'card') for (const k of ['number', 'cvc', 'pin']) if (f[k]) f[k] = digits(f[k]) || f[k]; if (form.type === 'bank' && f.account) f.account = f.account.replace(/\s/g, ''); if (f.otp) f.otp = otpUri(readOtp(f.otp));
  return { ...form, title: form.title.trim(), f, custom: form.custom.filter((c) => c.label.trim() || c.value) };
}

// otpauth 網址裡本來就有網站和帳號，還沒填的話順便帶進來
const inOtp = (v) => { try { return readOtp(v); } catch { return {}; } }, named = (o, v) => (!o.title && inOtp(v).issuer ? { title: inOtp(v).issuer } : {}), userIn = (o, v) => (!o.f.user && inOtp(v).account ? { user: inOtp(v).account } : {});
export function Editor({ id, type = 'login', kind, base = 'vault' }) {
  const pane = usePane(), old = id ? safe.find(id) : null, route = `#/${base}/${id ? `${id}/edit` : 'new'}`, onlyId = base === 'idcards', saved = useRef(false), now = useRef();
  const [form, setForm] = useState(() => (old ? structuredClone(old) : fresh(onlyId ? 'id' : type, kind ? { kind } : {}))), [photos, setPhotos] = useState({}), [dirty, setDirty] = useState(false), [busy, setBusy] = useState(false), [all, setAll] = useState(false);
  now.current = { form, photos, dirty };
  const left = () => { const n = now.current; return n.dirty && !saved.current && filled(n.form, n.photos) ? { route, form: n.form, photos: n.photos } : null; };
  useEffect(() => {
    findReader(); const d = safe.draft.peek(); if (d?.route === route) safe.takeDraft(d).then((x) => { setForm(x.form); setPhotos(x.photos); setDirty(true); toast('接回剛才沒存完的內容'); }).catch(console.warn);
    const off = safe.beforeLock(left); return () => { off(); const rest = left(); if (rest) safe.keepDraft(rest).catch(() => {}); };
  }, []);
  if (id && !old) return html`<${Page} title="找不到這一筆" back=${() => pane.go('#/' + base)}><${Empty} icon="search" title="這一筆不在了" /></${Page}>`;
  const edit = (part) => { setForm((o) => ({ ...o, ...part })); setDirty(true); }, setF = (k, v) => { setForm((o) => ({ ...o, ...(k === 'otp' && named(o, v)), f: { ...o.f, ...(k === 'otp' && userIn(o, v)), [k]: v } })); setDirty(true); };
  const swap = (t) => { setForm((o) => ({ ...fresh(t, { user: o.f.user, pass: o.f.pass }), title: o.title, tags: o.tags, note: o.note, color: o.color, custom: o.custom, files: o.files })); setAll(false); };
  const leave = async () => { if (dirty && filled(form, photos) && !(await confirm({ title: '還沒存，要離開嗎？', ok: '不存了', cancel: '繼續寫', danger: true }))) return; saved.current = true; pane.go(old ? `#/${base}/${id}` : '#/' + base, { replace: true }); };
  const save = async () => {
    if (!filled(form, photos)) return toast('先填一個欄位', { icon: 'pencil-line' }); setBusy(true);
    try { const it = await safe.save(clean(form), { photos }); saved.current = true; pane.go(`#/${base}/${it.id}`, { replace: true }); toast('存好了', { tone: 'ok', icon: 'check' }); } catch (e) { setBusy(false); toast(e.message, { tone: 'bad' }); }
  };
  const fields = fieldsOf(form), rare = fields.filter((x) => x.rare && !form.f[x.k]), show1 = fields.filter((x) => all || !rare.includes(x)), users = form.type === 'login' && !form.f.user ? commonUsers() : [], tags = [...new Set(safe.live.value.flatMap((it) => it.tags))];
  const scanWifi = async () => { try { const t = await scanCode(), w = t && readWifi(t); if (w) edit({ f: { ...form.f, ...w } }); else if (t) toast('這不是 Wi-Fi 的 QR'); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  return html`<${Page} class="vt-ed" title=${old ? `修改${nameOf(old)}` : onlyId ? '新增證件' : '新增'} back=${leave} foot=${html`<div class="vt-save"><${Btn} kind="primary" size="l" block busy=${busy} onClick=${save}>存起來</${Btn}></div>`}><div class="cz-form" onKeyDown=${(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) save(); }}>
    ${!old && !onlyId && html`<${Field} label="要放什麼"><${Options} cols=${4} label="種類" value=${form.type} onChange=${swap} options=${Object.entries(KINDS).map(([v, k]) => ({ v, label: k.short, icon: k.icon }))} /></${Field}>`}
    ${form.type === 'id' && html`<${Field} label="哪一種證件"><${old ? Select : Options} cols=${old ? undefined : 3} label="哪一種證件" value=${form.f.kind} onChange=${(v) => setF('kind', v)} options=${Object.entries(IDS).map(([v, k]) => ({ v, label: k.name, icon: k.icon }))} /></${Field}>
      <${Field} label="照片" hint="會跟資料一起加密，不會存進相簿"><div class="vt-shots">${[['front', '正面'], ['back', '背面']].map(([side, label]) => html`<${PhotoSlot} key=${side} label=${label} ratio=${idKind(form).ratio} blob=${photos[side]} saved=${form.photos[side]} onChange=${(blob) => { setPhotos((o) => ({ ...o, [side]: blob })); if (!blob) edit({ photos: { ...form.photos, [side]: undefined } }); setDirty(true); }} />`)}</div></${Field}>`}
    ${form.type !== 'id' && html`<${Field} label="名稱"><${Input} value=${form.title} onInput=${(title) => edit({ title })} placeholder=${TITLES[form.type]} maxlength="120" aria-label="名稱" auto=${!old && matchMedia('(hover: hover)').matches} /></${Field}>`}
    ${form.type === 'wifi' && canScan() && !form.f.ssid && html`<${Btn} icon="scan-line" onClick=${scanWifi}>掃 Wi-Fi 的 QR 填進來</${Btn}>`}
    ${wide(show1).map((row) => { const cells = row.map((x) => html`<${FieldEdit} key=${form.type + x.k} field=${x} value=${form.f[x.k]} onChange=${(v) => setF(x.k, v)} />`); return html`${row.length > 1 ? html`<div class="cz-form-2" key=${row[0].k}>${cells}</div>` : cells}${row[0].k === 'user' && users.length > 0 && html`<div class="cz-chips vt-users">${users.map((u) => html`<button type="button" key=${u} class="cz-chip" onClick=${() => setF('user', u)}>${u}</button>`)}</div>`}`; })}
    ${form.type === 'id' && untilOf(form) && html`<${Field} label="到期提醒" hint="通知只會說「有一張證件快到期」"><${Select} label="到期提醒" value=${leadOf(form)} options=${LEADS.map(([v, label]) => ({ v, label }))} onChange=${(v) => setF('lead', v)} /></${Field}>`}
    ${rare.length > 0 && !all && html`<${Btn} size="s" kind="plain" icon="plus" class="vt-add" onClick=${() => setAll(true)}>${rare.length < 3 ? rare.map((x) => x.label).join('、') : '更多欄位'}</${Btn}>`}
    ${form.type !== 'note' && html`<${Field} label="備註"><${Area} value=${form.note} onInput=${(note) => edit({ note })} rows=${2} aria-label="備註" /></${Field}>`}
    <div class="vt-extra"><${Custom} list=${form.custom} onChange=${(custom) => edit({ custom })} /><${FilesEdit} list=${form.files} onChange=${(files, data) => { edit({ files }); setPhotos((o) => ({ ...o, ...data })); }} /></div>
    ${form.type === 'id' && html`<${Field} label="自己取的名字"><${Input} value=${form.title} onInput=${(title) => edit({ title })} placeholder=${idKind(form).name} maxlength="60" aria-label="自己取的名字" /></${Field}>`}
    <${Field} label="標籤"><${TagField} value=${form.tags} suggest=${tags} onChange=${(t) => edit({ tags: t })} /></${Field}><${Field} label="顏色"><${Dots} value=${toneFor(form)} onChange=${(color) => edit({ color })} /></${Field}></div></${Page}>`;
}
