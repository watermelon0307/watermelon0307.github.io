// 新增物件、連起兩個東西、自訂種類：三張表單。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { kinds, kindInfo, titleOf, iconOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { blobs } from '../../core/blobs.mjs';
import { shortId } from '../../core/id.mjs';
import { sheet, toast, confirm, Btn, IconBtn, Icon, Img, Input, Area, Search, Field, Options, Select, Toggle, ColorDots, IconField, TagField, Row, Empty, pickFiles, cx, moveIn, loadCSS } from '../../core/ui.mjs';
import { has } from '../../core/find.mjs';
import { typeInfo as fieldInfo, newField } from '../../views/index.mjs';
import { typeList, typeInfo, typeKey, createObject, ready, openOf, makeType, itemsOf, STARTERS } from './types.mjs';
import { relChoices, inverseOf } from './names.mjs';
import { connect } from './data.mjs';
import { Pic } from './relations.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** 收一張圖片，回傳檔案編號 */
export async function takePicture() { const [f] = await pickFiles({ accept: 'image/*' }); return f ? blobs.put(f, { name: f.name || '圖片' }) : null; }
/** 把幾張照片連到一個物件 */
export async function addPhotos(id, rel = '相關') {
  const files = await pickFiles({ accept: 'image/*', multiple: true }); if (!files.length) return 0; const made = []; for (const f of files) made.push({ f, blobId: await blobs.put(f, { name: f.name }) });
  store.tx(`加 ${files.length} 張照片`, () => made.forEach(({ f, blobId }) => store.create('media', { title: f.name.replace(/\.\w+$/, ''), mediaType: 'image', blobId, mime: f.type, size: f.size, takenAt: f.lastModified ? new Date(f.lastModified).toISOString() : null, links: [{ to: id, rel }] }))); toast(`加了 ${files.length} 張照片`, { undo: true, icon: 'images' }); return files.length;
}

// ---------- 新增 ----------
const KEY_FIELDS = { person: [['company', '公司或學校'], ['met', '怎麼認識的']], place: [['address', '地址']], book: [['author', '作者']], work: [['url', '網址']], item: [['keep', '收在哪'], ['shop', '在哪買的']] };
export function openNew(type = 'place', { title = '', link, onDone } = {}) { return sheet(({ close }) => html`<${NewForm} first=${type} title=${title} link=${link} done=${(o) => { close(o); if (onDone) onDone(o); else go(openOf(o)); toast(`已新增「${titleOf(o)}」`, { undo: true }); }} />`, { title: '新增', size: 'm', sticky: true }).done; }
function NewForm({ first, title: t0, link, done }) {
  const list = typeList(), [type, setType] = useState(list.some((t) => t.key === first) ? first : 'place'), [title, setTitle] = useState(t0), [v, setV] = useState({}), [note, setNote] = useState(''), [tags, setTags] = useState([]), [pic, setPic] = useState(null), [all, setAll] = useState(false), [err, setErr] = useState(''), t = typeInfo(type);
  const main = ['place', 'book', 'work', 'item', 'person'], shown = all || !main.includes(type) ? list : list.filter((x) => main.includes(x.key)), custom = t.custom ? t.set.fields.filter((f) => ['text', 'url', 'phone'].includes(f.type)).slice(0, 2).map((f) => [f.id, f.name]) : [], fields = KEY_FIELDS[type] || custom;
  const save = async () => { if (!title.trim()) return setErr('先寫個名稱'); try { await ready(type); done(createObject({ type, title, props: Object.fromEntries(Object.entries(v).filter(([, x]) => x?.trim())), cover: pic, tags, note: note.trim(), links: link ? [link] : [] })); } catch (e) { setErr(e.message); } };
  return html`<div class="cz-form ob-new"><${Field} label="種類"><${Options} value=${type} cols=${3} label="種類" options=${[...shown.map((x) => ({ v: x.key, label: x.name, icon: x.icon })), ...(shown.length < list.length ? [{ v: '…', label: '其他', icon: 'dots-three' }] : [])]} onChange=${(k) => (k === '…' ? setAll(true) : (setType(k), setErr('')))} /></${Field}>
    <${Field} label="名稱" error=${err}><${Input} value=${title} onInput=${(x) => { setTitle(x); setErr(''); }} placeholder=${t.ask} auto onEnter=${save} /></${Field}>
    ${fields.length > 0 && html`<div class=${fields.length > 1 ? 'cz-form-2' : ''}>${fields.map(([id, name]) => html`<${Field} key=${type + id} label=${name}><${Input} value=${v[id] || ''} onInput=${(x) => setV({ ...v, [id]: x })} /></${Field}>`)}</div>`}
    <${Field} label="備註"><${Area} value=${note} onInput=${setNote} rows=${2} /></${Field}>
    <div class="ob-new-2"><${Field} label="圖片"><button type="button" class=${cx('ob-drop', pic && 'has-pic')} onClick=${async () => { const id = await takePicture(); if (id) setPic(id); }}>${pic ? html`<${Img} id=${pic} />` : html`<${Icon} n="image" size=${22} /><span>放一張</span>`}</button></${Field}><${Field} label="標籤"><${TagField} value=${tags} onChange=${setTags} /></${Field}></div>
    <${Btn} kind="primary" size="l" block onClick=${save}>建立</${Btn}></div>`;
}

// ---------- 連一個 ----------
/** 先挑對象，再說兩個是什麼關係。回傳連好的那個物件 */
export function openLink(id) { return sheet(({ close }) => html`<${LinkForm} id=${id} close=${close} />`, { title: '連一個', size: 'm', sticky: true }).done; }
const LINKABLE = ['person', 'place', 'record', 'project', 'course', 'idea', 'note', 'event', 'gathering', 'task', 'media', 'journal', 'canvas', 'textbook', 'collection'];
function LinkForm({ id, close }) {
  const me = store.get(id), [q, setQ] = useState(''), [to, setTo] = useState(null), [rel, setRel] = useState('相關'), [back, setBack] = useState(''), [own, setOwn] = useState(false), mine = typeKey(me);
  const list = useMemo(() => { const s = q.trim(), pool = LINKABLE.filter((k) => kinds.has(k)).flatMap((k) => store.all(k)).filter((o) => o.id !== id && (o.kind !== 'collection' || !o.system)); return pool.filter((o) => !s || has([titleOf(o), o.nick, ...(o.tags || [])], s)).sort((a, b) => (s ? titleOf(a).indexOf(s) - titleOf(b).indexOf(s) : 0) || b.updatedAt.localeCompare(a.updatedAt)).slice(0, 40); }, [q]);
  if (!to) return html`<div class="ob-link"><${Search} auto value=${q} onInput=${setQ} placeholder="找人、地方、書、筆記…" onEnter=${() => list[0] && setTo(list[0])} /><div class="cz-list ob-link-l">${list.map((o) => html`<${Row} key=${o.id} lead=${html`<${Pic} o=${o} size=${34} />`} title=${titleOf(o)} meta=${typeInfo(typeKey(o))?.name || kindInfo(o.kind).name} onClick=${() => { setTo(o); setRel(relChoices(mine, typeKey(o))[0].rel); setBack(''); }} />`)}${!list.length && html`<${Empty} small title=${q ? '沒有找到' : '還沒有別的東西可以連'} />`}</div>${q.trim() && html`<${Btn} block icon="plus" onClick=${async () => { const o = await openNew(mine === 'person' ? 'place' : 'person', { title: q.trim(), onDone: () => {} }); if (o) { setTo(o); setRel(relChoices(mine, typeKey(o))[0].rel); } }}>新增「${q.trim()}」</${Btn}>`}</div>`;
  const other = back.trim() || inverseOf(rel), choices = relChoices(mine, typeKey(to)), save = () => { try { connect(id, to.id, rel.trim() || '相關', back); close(to); toast(`連好了：${titleOf(to)} 是${rel === '相關' ? '相關的' : rel}`, { undo: true, icon: 'link' }); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  return html`<div class="cz-form ob-link"><button type="button" class="ob-link-to" onClick=${() => setTo(null)}><${Pic} o=${to} size=${40} /><b>${titleOf(to)}</b><span>換一個</span></button>
    <${Field} label=${`${titleOf(to)} 是 ${titleOf(me)} 的`}><div class="cz-chips ob-rels">${choices.map((c) => html`<button type="button" key=${c.rel} class=${cx('cz-chip', !own && rel === c.rel && 'is-on')} aria-pressed=${!own && rel === c.rel} onClick=${() => { setRel(c.rel); setBack(''); setOwn(false); }}>${c.rel}</button>`)}<button type="button" class=${cx('cz-chip', own && 'is-on')} aria-pressed=${own} onClick=${() => { setOwn(true); setRel(''); }}>自己取名</button></div></${Field}>
    ${own && html`<div class="cz-form-2"><${Field} label="叫什麼"><${Input} value=${rel} onInput=${setRel} placeholder="例如 導師" auto /></${Field}><${Field} label="反過來叫"><${Input} value=${back} onInput=${setBack} placeholder=${inverseOf(rel) || '例如 學生'} /></${Field}></div>`}
    ${other !== '相關' && html`<p class="cz-dim ob-link-b">反過來，${titleOf(me)} 是 ${titleOf(to)} 的「${other}」</p>`}
    <${Btn} kind="primary" size="l" block disabled=${own && !rel.trim()} onClick=${save}>連起來</${Btn}></div>`;
}

// ---------- 自訂種類 ----------
const TYPES = ['text', 'longtext', 'number', 'date', 'select', 'status', 'multi', 'rating', 'check', 'currency', 'person', 'relation', 'image', 'file', 'url', 'location'];
export function openType(id) { return sheet(({ close }) => html`<${TypeForm} id=${id} close=${close} />`, { title: id ? '改這個種類' : '新的種類', size: 'm', sticky: true }).done; }
function TypeForm({ id, close }) {
  const old = id ? store.get(id) : null, [title, setTitle] = useState(old?.title || ''), [icon, setIcon] = useState(old?.icon || 'cube'), [color, setColor] = useState(old?.color || 'taro'), [fields, setFields] = useState(() => old?.fields?.map((f) => ({ ...f })) || [newField('text', { name: '說明' })]), [nav, setNav] = useState(old ? !!old.inNav : true), [from, setFrom] = useState(''), [err, setErr] = useState('');
  const start = (k) => { const s = STARTERS.find((x) => x.title === k); setFrom(k); if (s) { setTitle(s.title); setIcon(s.icon); setColor(s.color); setFields(s.fields.map((f) => ({ ...f, id: 'f_' + shortId(7) }))); } else { setTitle(''); setFields([newField('text', { name: '說明' })]); } setErr(''); };
  const put = (i, p) => setFields(fields.map((f, k) => (k === i ? { ...f, ...p } : f))), change = (i, type) => { const { id: fid, name } = fields[i], had = fieldInfo(fields[i].type).name === name; setFields(fields.map((f, k) => (k === i ? newField(type, { id: fid, name: had ? fieldInfo(type).name : name }) : f))); };
  const save = () => { if (!title.trim()) return setErr('先取個名字'); const list = fields.filter((f) => f.name.trim()).map((f) => ({ ...f, name: f.name.trim() })); if (new Set(list.map((f) => f.name)).size < list.length) return setErr('有兩個欄位同名，改一下其中一個'); if (old) { store.update(id, { title: title.trim(), icon, color, fields: list, inNav: nav }, { label: '改種類' }); close(old); } else { const c = makeType({ title, icon, color, fields: list, inNav: nav }); close(c); go('#/objects/type/' + c.id); } };
  const drop = async () => { const n = itemsOf(typeInfo(id)).length; if (await confirm({ title: `刪除「${old.title}」這個種類？`, text: n ? `裡面的 ${n} 個東西也會一起移到垃圾桶。` : '', ok: '刪除', danger: true })) { store.remove([id, ...store.all('record').filter((r) => r.collectionId === id).map((r) => r.id)], { label: `刪除種類「${old.title}」` }); close(); go('#/objects'); toast('已移到垃圾桶', { undo: true }); } };
  return html`<div class="cz-form ob-type">${!old && html`<${Field} label="從哪裡開始"><${Options} value=${from} cols=${3} label="從哪裡開始" options=${[{ v: '', label: '空白', icon: 'cube' }, ...STARTERS.map((s) => ({ v: s.title, label: s.title, icon: s.icon }))]} onChange=${start} /></${Field}>`}
    <${Field} label="名稱" error=${err}><div class="ob-type-n"><${IconField} value=${icon} onChange=${setIcon} color=${`var(--${color})`} /><${Input} value=${title} onInput=${(x) => { setTitle(x); setErr(''); }} placeholder="例如 遊戲角色" /></div></${Field}><${Field} label="顏色"><${ColorDots} value=${color} onChange=${setColor} custom=${false} colors=${[['cheese', '起司黃'], ['caramel', '焦糖橘'], ['strawberry', '草莓粉'], ['taro', '芋泥紫'], ['sea', '海鹽藍'], ['matcha', '抹茶綠'], ['cocoa', '可可']]} /></${Field}>
    <${Field} label="要記什麼"><div class="ob-fields">${fields.map((f, i) => html`<div key=${f.id}><${Input} value=${f.name} onInput=${(name) => put(i, { name })} placeholder="欄位名稱" aria-label="欄位名稱" /><${Select} value=${f.type} label="種類" options=${TYPES.map((t) => ({ v: t, label: fieldInfo(t).name }))} onChange=${(t) => change(i, t)} /><${IconBtn} n="arrow-up" label="往上移" disabled=${!i} onClick=${() => setFields(moveIn(fields.map((x) => x.id), f.id, i - 1).map((k) => fields.find((x) => x.id === k)))} /><${IconBtn} n="x" label="拿掉這個欄位" onClick=${() => setFields(fields.filter((_, k) => k !== i))} /></div>`)}<${Btn} size="s" kind="plain" icon="plus" onClick=${() => setFields([...fields, newField('text', { name: '' })])}>加一個欄位</${Btn}></div></${Field}>
    <${Field} label="放在側欄" row><${Toggle} on=${nav} label="放在側欄" onChange=${setNav} /></${Field}>
    <${Btn} kind="primary" size="l" block onClick=${save}>${old ? '儲存' : '建立'}</${Btn}>${old && html`<${Btn} kind="plain" block onClick=${drop}>刪除這個種類</${Btn}>`}</div>`;
}
