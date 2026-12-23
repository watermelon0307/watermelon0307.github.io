// 新增、修改、核對名片都用這一張表單。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { toLunar, fromLunar, LUNAR_MONTHS, LUNAR_DAYS } from '../../cal/index.mjs';
import { sheet, toast, Btn, IconBtn, Icon, Input, Area, Select, Field, Seg, TagField, Avatar, Img, loadCSS } from '../../core/ui.mjs';
import { takePicture } from '../objects/sheets.mjs';
import { val, listOf, compare, people, groupsOf, EVERY } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const LABELS = { phones: ['手機', '住家', '公司', '傳真', '其他'], emails: ['個人', '公司', '學校', '其他'], addresses: ['住家', '公司', '其他'], socials: ['LINE', 'Instagram', 'Facebook', 'X', 'Threads', 'Telegram', 'Discord', 'GitHub', 'LinkedIn', 'YouTube', '網站'] };
const pad = (n) => String(n).padStart(2, '0');
/** 開表單。given：先填好的資料；image：核對名片時放在上面對照的圖 */
export function openPerson(id, given = {}, { image, title, me } = {}) { return sheet(({ close }) => html`<${PersonForm} id=${id} given=${given} image=${image} me=${me} close=${close} />`, { title: title || (id ? '修改' : '新增聯絡人'), size: 'm', sticky: true }).done; }

function Many({ kind, label, items, set, type = 'text', placeholder, mode }) {
  const rows = items.length ? items : [{ label: LABELS[kind][0], value: '' }], put = (i, p) => set(rows.map((x, k) => (k === i ? { ...x, ...p } : x)));
  return html`<${Field} label=${label}><div class="ct-many">${rows.map((x, i) => { const own = x.label && !LABELS[kind].includes(x.label) ? [x.label] : []; return html`<div key=${i}><${Select} value=${x.label || ''} label="標籤" placeholder="標籤" options=${[...own, ...LABELS[kind]].map((l) => ({ v: l, label: l }))} onChange=${(l) => put(i, { label: l })} /><${Input} type=${type} inputmode=${mode} autocomplete="off" value=${val(x)} onInput=${(v) => put(i, { value: v })} placeholder=${placeholder} aria-label=${label} />${i === rows.length - 1 ? html`<${IconBtn} n="plus" label=${`再加一個${label}`} disabled=${!val(x)} onClick=${() => set([...rows, { label: LABELS[kind][Math.min(rows.length, LABELS[kind].length - 1)], value: '' }])} />` : html`<${IconBtn} n="x" label="拿掉" onClick=${() => set(rows.filter((_, k) => k !== i))} />`}</div>`; })}</div></${Field}>`;
}
const readBirthday = (p) => { const m = /^(?:(\d{4})|-)-(\d\d)-(\d\d)$/.exec(p.birthday || ''); if (!m) return { y: '', m: '', d: '', lunar: !!p.birthdayLunar }; if (p.birthdayLunar && m[1]) { const l = toLunar(p.birthday); if (l) return { y: String(l.year), m: l.month, d: l.day, lunar: true }; } return { y: m[1] || '', m: +m[2], d: +m[3], lunar: !!p.birthdayLunar }; };
/** 表單上的年月日 → 存起來的樣子。農曆又知道年份的，換成那一天的國曆 */
export function birthdayValue(b) {
  if (!b.m && !b.d && !b.y) return { birthday: null, birthdayLunar: false }; if (!b.m || !b.d) return { error: '生日要有月和日' }; const y = String(b.y || '').trim(); if (y && (!/^\d{4}$/.test(y) || +y < 1880 || +y > +today().slice(0, 4))) return { error: '年份寫四位數的西元年，不知道就空著' };
  if (b.lunar && y) { const s = fromLunar({ year: +y, month: b.m, day: b.d }); return s ? { birthday: s, birthdayLunar: true } : { error: `農曆 ${y} 年沒有這一天` }; } if (!b.lunar) { const days = new Date(+(y || 2024), b.m, 0).getDate(); if (b.d > days) return { error: `${b.m} 月沒有 ${b.d} 日` }; } return { birthday: `${y || '-'}-${pad(b.m)}-${pad(b.d)}`, birthdayLunar: !!b.lunar };
}
function BirthdayField({ value: b, set, error }) { const n = (c, f) => [{ v: '', label: '—' }, ...Array.from({ length: c }, (_, i) => ({ v: i + 1, label: f(i) }))]; return html`<${Field} label="生日" error=${error} end=${html`<${Seg} size="s" value=${b.lunar ? 'l' : 's'} label="曆法" options=${[{ v: 's', label: '國曆' }, { v: 'l', label: '農曆' }]} onChange=${(v) => set({ ...b, lunar: v === 'l' })} />`}><div class="ct-bday"><${Input} inputmode="numeric" maxlength="4" value=${b.y} onInput=${(y) => set({ ...b, y: y.replace(/\D/g, '') })} placeholder="年，可不填" aria-label="年" /><${Select} value=${b.m} label="月" placeholder="月" options=${n(12, (i) => (b.lunar ? LUNAR_MONTHS[i] : `${i + 1} 月`))} onChange=${(m) => set({ ...b, m })} /><${Select} value=${b.d} label="日" placeholder="日" options=${n(b.lunar ? 30 : 31, (i) => (b.lunar ? LUNAR_DAYS[i] : `${i + 1} 日`))} onChange=${(d) => set({ ...b, d })} /></div></${Field}>`; }

function PersonForm({ id, given, image, me, close }) {
  const start = { ...(id ? store.peek(id) : {}), ...given }, [p, setP] = useState(() => ({ title: '', nick: '', company: '', role: '', met: '', likes: '', note: '', every: 0, tags: [], avatar: null, ...start, phones: listOf(start.phones).map((x) => ({ label: x.label || '', value: val(x) })), emails: listOf(start.emails).map((x) => ({ label: x.label || '', value: val(x) })), addresses: listOf(start.addresses), socials: listOf(start.socials) }));
  const [b, setB] = useState(() => readBirthday(start)), [more, setMore] = useState(!!id || !!image), [err, setErr] = useState({}), put = (k) => (v) => { setP((o) => ({ ...o, [k]: v })); if (err[k]) setErr({ ...err, [k]: '' }); }, twin = !id && p.title.trim() ? compare([{ title: p.title.trim(), phones: p.phones, emails: p.emails }])[0].had : null;
  const save = () => {
    const title = p.title.trim(), born = birthdayValue(b), bad = p.emails.find((e) => val(e).trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val(e).trim())), e = { ...(title ? {} : { title: '先寫名字' }), ...(born.error ? { birthday: born.error } : {}), ...(bad ? { emails: `「${val(bad)}」不像 Email` } : {}) }; if (Object.keys(e).length) { setErr(e); if (e.birthday) setMore(true); return; }
    const clean = (l) => l.map((x) => ({ label: x.label || '', value: val(x).trim() })).filter((x) => x.value), data = { title, nick: p.nick.trim(), company: p.company.trim(), role: p.role.trim(), met: p.met.trim(), likes: p.likes.trim(), note: p.note.trim(), every: p.every || 0, tags: p.tags, avatar: p.avatar, birthday: born.birthday, birthdayLunar: born.birthdayLunar, phones: clean(p.phones), emails: clean(p.emails), addresses: clean(p.addresses), socials: clean(p.socials), ...(given.cards ? { cards: given.cards } : {}), ...(me ? { me: true } : {}) };
    const o = id ? store.update(id, data, { label: `修改「${title}」` }) : store.create('person', data, { label: `新增「${title}」` }); close(o); if (!id && !me) { go('#/contacts/' + o.id); toast(`已新增「${title}」`, { undo: true }); } else toast('存好了', { undo: true });
  };
  return html`<div class="cz-form ct-form">${image && html`<div class="ct-shot"><${Img} id=${image} alt="名片" /></div>`}
    <div class="ct-top"><button type="button" class="ct-face" aria-label="放照片" onClick=${async () => { const x = await takePicture(); if (x) put('avatar')(x); }}>${p.avatar ? html`<${Avatar} name=${p.title} src=${p.avatar} size=${64} />` : html`<span><${Icon} n="camera" size=${22} /></span>`}</button><${Field} label="名字" error=${err.title}><${Input} value=${p.title} onInput=${put('title')} placeholder="怎麼稱呼" auto=${!id && !image} /></${Field}></div>
    ${twin && html`<button type="button" class="ct-twin" onClick=${() => { close(); go('#/contacts/' + twin.id); }}><${Icon} n="info" /><span>已經有「${titleOf(twin)}」了，要打開他嗎</span><${Icon} n="caret-right" /></button>`}
    <${Many} kind="phones" label="電話" type="tel" mode="tel" items=${p.phones} set=${put('phones')} placeholder="0912 345 678" /><${Many} kind="emails" label="Email" type="email" mode="email" items=${p.emails} set=${put('emails')} placeholder="name@example.com" />${err.emails && html`<small class="cz-err">${err.emails}</small>`}
    <div class="cz-form-2"><${Field} label="公司或學校"><${Input} value=${p.company} onInput=${put('company')} /></${Field}><${Field} label="職稱或身分"><${Input} value=${p.role} onInput=${put('role')} /></${Field}></div>
    ${!me && html`<${Field} label="群組"><${TagField} value=${p.tags} onChange=${put('tags')} placeholder=${groupsOf(people()).slice(0, 2).map((g) => g[0]).join('、') || '例如 同學'} /></${Field}>`}
    ${more ? html`<${BirthdayField} value=${b} set=${setB} error=${err.birthday} /><${Many} kind="socials" label="社群" items=${p.socials} set=${put('socials')} placeholder="帳號或網址" /><${Many} kind="addresses" label="地址" items=${p.addresses} set=${put('addresses')} />${me ? html`<${Field} label="一句話介紹"><${Input} value=${p.note} onInput=${put('note')} placeholder="例如 角色動畫與特效" /></${Field}>` : html`<div class="cz-form-2"><${Field} label="暱稱"><${Input} value=${p.nick} onInput=${put('nick')} /></${Field}><${Field} label="多久聯絡一次"><${Select} value=${p.every || 0} label="多久聯絡一次" options=${EVERY.map(([v, label]) => ({ v, label }))} onChange=${put('every')} /></${Field}></div><${Field} label="怎麼認識的"><${Input} value=${p.met} onInput=${put('met')} placeholder="例如 社團迎新" /></${Field}><${Field} label="喜好"><${Input} value=${p.likes} onInput=${put('likes')} placeholder="例如 貓、黑咖啡、不吃香菜" /></${Field}><${Field} label="備註"><${Area} value=${p.note} onInput=${put('note')} rows=${2} /></${Field}>`}` : html`<${Btn} kind="plain" icon="caret-down" onClick=${() => setMore(true)}>生日、社群、怎麼認識的…</${Btn}>`}
    <${Btn} kind="primary" size="l" block onClick=${save}>${id ? '儲存' : '存進名片夾'}</${Btn}></div>`;
}
