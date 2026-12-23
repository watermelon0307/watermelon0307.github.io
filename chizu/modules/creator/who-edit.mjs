// 角色的每一張小表單：新增、基本資料、讀音、替身、能力、經歷、台詞、差分、時期、關係。
import { html, useState } from '../../core/lib.mjs';
import { Btn, ColorField, Field, IconBtn, Input, Options, Select, Slider, confirm, prompt, sheet, toast } from '../../core/ui.mjs';
import { shade } from './tint.mjs';
import { openForm } from '../home/life/form.mjs';
import { store } from '../../core/store.mjs';
import { RELS, ROLES, STATES, atStage, backOf, chaptersOf, dropBond, dropFrom, people, putIn, saveBond, saveWho, uid, works } from './data.mjs';
import { BASE, EXTRAS, HAIRS, SKINS, WEARS, figureSvg } from './figure.mjs';

export const LANGS = [['zh-TW', '中文'], ['ja-JP', '日文'], ['en-US', '英文'], ['ko-KR', '韓文'], ['zh-HK', '粵語'], ['nan', '台語'], ['x', '其他']];
export const addWho = ({ workId, title = '', ...more } = {}) => openForm({ title: '新角色', size: 's', value: { title, work: workId || null, role: 'side', ...more }, ok: '建立角色', fields: [
  { id: 'title', label: '名字', auto: !title, required: '先取一個名字，之後都能改' }, { id: 'line', label: '一句話', placeholder: '他是誰，或他會說的一句話' }, { id: 'role', label: '定位', type: 'opts', options: ROLES.map((r) => ({ v: r.id, label: r.name })) },
  { id: 'work', label: '屬於哪個作品', type: 'pick', placeholder: '還沒決定', options: works().map((w) => ({ v: w.id, label: w.title })), when: () => !workId && works().length > 0 }, { id: 'photo', label: '立繪', type: 'photo', ratio: '3/4', more: true }
], save: (d) => people.add({ ...d, work: d.work ? [d.work] : [], state: 'draft' }) });

export const editBasics = (p, stage) => openForm({ title: stage ? `${p.title}・${p.stageName}` : '基本資料', value: { ...p, died: p.died?.year ?? null }, fields: [
  { id: 'title', label: '名字', required: '角色要有名字', when: () => !stage }, { id: 'line', label: '一句話', type: 'area' }, { id: 'role', label: '定位', type: 'opts', options: ROLES.map((r) => ({ v: r.id, label: r.name })), when: () => !stage },
  { id: 'age', label: '年齡', type: 'number', unit: '歲', half: true }, { id: 'job', label: '身分', half: true, placeholder: '見習郵差' }, { id: 'birth', label: '出生那年', type: 'number', half: true, when: () => !stage }, { id: 'birthday', label: '生日', half: true, placeholder: '霜月初三', when: () => !stage },
  { id: 'sex', label: '性別', half: true }, { id: 'species', label: '種族', half: true }, { id: 'height', label: '身高', half: true, placeholder: '168 公分' }, { id: 'died', label: '過世那年', type: 'number', half: true, hint: '填了，之後又出現會提醒你', when: () => !stage },
  { id: 'traits', label: '性格', type: 'tags' }, { id: 'aliases', label: '別名、暱稱', type: 'tags', hint: '寫到這些名字也會連過來', when: () => !stage }, { id: 'state', label: '進度', type: 'seg', options: STATES.map((s) => ({ v: s.id, label: s.name })), when: () => !stage }
], save: ({ died, ...d }) => { const keys = ['title', 'line', 'role', 'age', 'job', 'birth', 'birthday', 'sex', 'species', 'height', 'traits', 'aliases', 'state'], patch = Object.fromEntries(keys.map((k) => [k, d[k]])); return saveWho(p.id, stage ? patch : { ...patch, died: died === null || died === undefined ? null : { year: died } }, { stage, label: '修改基本資料' }); } });

export const editText = (p, stage, key, title, placeholder) => openForm({ title, value: { [key]: p[key] || '' }, fields: [{ id: key, label: title, type: 'area', rows: 6, placeholder }], save: (d) => saveWho(p.id, { [key]: d[key] }, { stage, label: `修改${title}` }) });

/** 同一個名字在不同語言怎麼寫、怎麼念 */
function Names({ p, close }) {
  const [list, set] = useState(p.names?.length ? p.names : [{ id: uid(), lang: 'ja-JP', text: '' }]), put = (id, d) => set(list.map((n) => (n.id === id ? { ...n, ...d } : n)));
  return html`<div class="cr-form">${list.map((n) => html`<div class="cr-name-e" key=${n.id}><${Select} label="語言" value=${n.lang} onChange=${(lang) => put(n.id, { lang })} options=${LANGS.map(([v, label]) => ({ v, label }))} /><${Input} value=${n.text} aria-label="名字怎麼寫" placeholder="名字或讀音" onInput=${(text) => put(n.id, { text })} /><${IconBtn} n="x" label="拿掉這一種" onClick=${() => set(list.filter((x) => x.id !== n.id))} /></div>`)}
    <${Btn} kind="plain" icon="plus" onClick=${() => set([...list, { id: uid(), lang: 'en-US', text: '' }])}>再加一種語言</${Btn}><${Btn} kind="primary" size="l" block onClick=${() => { const names = list.filter((n) => n.text.trim()); saveWho(p.id, { names, reading: names.map((n) => n.text.trim()).join('・') }, { label: '修改讀音' }); close(true); }}>儲存</${Btn}></div>`;
}
export const editNames = (p) => sheet(({ close }) => html`<${Names} p=${p} close=${close} />`, { title: '名字怎麼念', size: 's' }).done;

/** 替身：沒有立繪也能先試玩。左邊看得到樣子，右邊換 */
function Doll({ p, stage, close }) {
  const [f, set] = useState({ ...BASE, ...p.figure }), put = (d) => set({ ...f, ...d }), pick = (label, key, list) => html`<${Field} label=${label}><${Options} cols=${4} label=${label} value=${f[key]} onChange=${(v) => put({ [key]: v })} options=${list.map(([v, l]) => ({ v, label: l }))} /></${Field}>`;
  return html`<div class="cr-doll"><div class="cr-doll-p" dangerouslySetInnerHTML=${{ __html: figureSvg(f) }} /><div class="cr-form">${pick('頭髮', 'hair', HAIRS)}${pick('衣服', 'wear', WEARS)}${pick('配件', 'extra', EXTRAS)}
    <div class="cr-dyes">${[['hairColor', '髮色'], ['eye', '眼睛'], ['color', '衣服'], ['shirt', '襯衣']].map(([k, n]) => html`<label key=${k}><${ColorField} label=${n} value=${f[k]} onChange=${(v) => v && put({ [k]: v })} /><span>${n}</span></label>`)}</div>
    <${Field} label="膚色"><div class="cr-skins" role="radiogroup" aria-label="膚色">${SKINS.map((c, i) => html`<button type="button" key=${c} role="radio" aria-checked=${f.skin === c} aria-label=${`膚色 ${i + 1}`} style=${{ background: c, borderColor: shade(c) }} onClick=${() => put({ skin: c })} />`)}</div></${Field}>
    <${Btn} kind="primary" size="l" block onClick=${() => { saveWho(p.id, { figure: f }, { stage, label: '換替身' }); close(true); }}>用這個替身</${Btn}></div></div>`;
}
export const editDoll = (p, stage) => sheet(({ close }) => html`<${Doll} p=${p} stage=${stage} close=${close} />`, { title: '替身', sub: '放上立繪之後就會換掉', size: 'm' }).done;

function Stats({ p, stage, close }) {
  const [list, set] = useState(p.stats?.length ? p.stats : ['力量', '敏捷', '體力', '智慧', '感知', '魅力'].map((name) => ({ id: uid(), name, value: 50 }))), put = (id, d) => set(list.map((x) => (x.id === id ? { ...x, ...d } : x)));
  return html`<div class="cr-form">${list.map((s) => html`<div key=${s.id} class="cr-stat-e"><${Input} value=${s.name} aria-label="能力名稱" onInput=${(name) => put(s.id, { name })} /><${Slider} value=${+s.value || 0} max=${100} label=${s.name} onChange=${(value) => put(s.id, { value })} format=${(v) => v} /><${IconBtn} n="x" label=${`拿掉${s.name}`} onClick=${() => set(list.filter((x) => x.id !== s.id))} /></div>`)}
    <${Btn} kind="plain" icon="plus" disabled=${list.length >= 10} onClick=${() => set([...list, { id: uid(), name: '', value: 50 }])}>加一項</${Btn}><${Btn} kind="primary" size="l" block onClick=${() => { saveWho(p.id, { stats: list.filter((x) => x.name.trim()) }, { stage, label: '修改能力' }); close(true); }}>儲存</${Btn}></div>`;
}
export const editStats = (p, stage) => sheet(({ close }) => html`<${Stats} p=${p} stage=${stage} close=${close} />`, { title: '能力值', size: 's' }).done;

/** 清單裡的一筆：技能、經歷、台詞、差分都是同一種存法 */
const itemForm = (p, stage, key, item, title, fields) => openForm({ title, size: 's', value: item || {}, fields, save: (d) => saveWho(p.id, { [key]: putIn(atStage(people.peek(p.id), stage)[key], { ...item, ...d }) }, { stage, label: title }), remove: item?.id && (() => { saveWho(p.id, { [key]: dropFrom(atStage(people.peek(p.id), stage)[key], item.id) }, { stage, label: `刪除${title}` }); toast('刪掉了', { undo: true }); }) });
export const editSkill = (p, stage, item) => itemForm(p, stage, 'skills', item, '技能', [{ id: 'name', label: '名稱', auto: !item, required: '技能要有名字' }, { id: 'text', label: '做什麼用、代價是什麼', type: 'area', rows: 3 }]);
export const editMoment = (p, stage, item) => itemForm(p, stage, 'story', item, '經歷', [
  { id: 'text', label: '發生了什麼', type: 'area', rows: 3, auto: !item, required: '寫一句發生了什麼' }, { id: 'year', label: '哪一年', type: 'number', half: true }, { id: 'age', label: '那時候幾歲', type: 'number', unit: '歲', half: true, hint: Number.isFinite(p.birth) ? '不填就照年份算' : '' }, { id: 'after', label: '身後的事（回憶、傳說）', type: 'toggle', when: () => !!p.died }]);
export const editLine = (p, stage, item) => itemForm(p, stage, 'lines', item, '台詞', [{ id: 'text', label: '他會怎麼說', type: 'area', rows: 3, auto: !item, required: '寫一句台詞' }, { id: 'when', label: '什麼時候說的', placeholder: '第一次見面' }]);
export const editLook = (p, stage, type, item) => itemForm(p, stage, 'looks', item || { type }, type === 'face' ? '表情' : '衣裝', [{ id: 'photo', label: '圖片', type: 'photo', ratio: '3/4' }, { id: 'name', label: '名稱', required: '取個名字，劇情裡才選得到', placeholder: type === 'face' ? '微笑' : '冬季制服' }, { id: 'note', label: '說明', type: 'area', when: () => type === 'outfit' }]);
export const editVoice = (p, stage) => openForm({ title: '聲音', size: 's', value: { text: p.voice?.text || '', cv: p.voice?.cv || '', files: p.voice?.files || [] }, fields: [{ id: 'text', label: '聽起來像什麼', type: 'area', rows: 3, placeholder: '偏低、慢，句尾會往下掉' }, { id: 'cv', label: '配音', placeholder: '還沒找到人' }, { id: 'files', label: '試音檔', type: 'files' }], save: (voice) => saveWho(p.id, { voice }, { stage, label: '修改聲音' }) });
export const editTurn = (p, stage) => openForm({ title: '三視圖', value: { front: p.turn?.front || [], side: p.turn?.side || [], back: p.turn?.back || [] }, fields: [['front', '正面'], ['side', '側面'], ['back', '背面']].map(([id, label]) => ({ id, label, type: 'photo', ratio: '1/2', half: true })), save: (turn) => saveWho(p.id, { turn }, { stage, label: '修改三視圖' }) });

export async function addStage(p) {
  const name = await prompt({ title: '新的時期', text: '同一個人的另一個樣子。先跟現在一樣，再改不同的地方。', placeholder: '少年時期', ok: '建立' }); if (!name?.trim()) return null;
  const id = uid(); people.save(p.id, { stages: [...(p.stages || []), { id, name: name.trim(), patch: {} }] }, { label: `新時期「${name.trim()}」` }); return id;
}
export async function dropStage(p, id) { const s = p.stages.find((x) => x.id === id); if (!s || !(await confirm({ title: `刪除「${s.name}」這個時期？`, text: '只刪掉這個時期不一樣的地方，平常的資料不會動。', ok: '刪除', danger: true }))) return false; people.save(p.id, { stages: dropFrom(p.stages, id) }, { label: '刪除時期' }); toast('刪掉了', { undo: true }); return true; }

// ---------- 關係 ----------
/** 每一章的好感：沒動過的章節沿用前一章 */
function Feel({ chapters, value = [], onChange }) {
  const list = chapters.length ? chapters : [{ id: 'now', name: '現在' }], at = (id) => value.find((f) => f.ch === id);
  return html`<div class="cr-feel">${list.map((c) => { const f = at(c.id); return html`<div key=${c.id} class=${f ? '' : 'is-off'}><span>${c.name}</span><${Slider} value=${f?.v ?? 0} min=${-100} max=${100} step=${5} label=${`${c.name}的好感`} onChange=${(v) => onChange([...value.filter((x) => x.ch !== c.id), { ...f, ch: c.id, v }])} format=${(v) => (f ? (v > 0 ? '+' + v : v) : '沿用')} />${f && html`<${IconBtn} n="x" size="s" label=${`${c.name}沿用前一章`} onClick=${() => onChange(value.filter((x) => x.ch !== c.id))} />`}</div>`; })}</div>`;
}
export function editBond({ w, from, to, bond }) {
  const a = people.peek(bond?.from || from), b = people.peek(bond?.to || to), all = people.all().filter((p) => !w || p.work?.[0] === w.id), who = (list) => list.map((p) => ({ v: p.id, label: p.title, sub: p.job }));
  return openForm({ title: b ? `${a.title} → ${b.title}` : a ? `${a.title}和誰` : '加一段關係', value: bond ? { ...bond, to: bond.to } : { from: a?.id || null, to: to || null, rel: '', back: '', feel: [], note: '' }, fields: [
    { id: 'from', label: '誰', type: 'pick', options: who(all), required: '選一個人', half: true, when: () => !a }, { id: 'to', label: '對象', type: 'pick', options: (d) => who(all.filter((p) => p.id !== (a?.id || d?.from))), required: '選一個人', half: !a, when: () => !b }, { id: 'rel', label: b ? `${b.title}是${a.title}的` : '對方是他的', auto: !bond, required: '寫一下是什麼關係', list: [...new Set(RELS.flat())], half: true, placeholder: '姊姊' },
    { id: 'back', label: '反過來是', half: true, list: [...new Set(RELS.flat())], hint: '空著就自己推' }, { id: 'feel', label: '好感', type: 'node', render: ({ value, put }) => html`<${Feel} chapters=${chaptersOf(w)} value=${value || []} onChange=${put} />` }, { id: 'note', label: '發生過什麼', type: 'area', more: true }
  ], save: (d) => { const me = a?.id || d.from, target = b?.id || d.to; if (!me || !target) throw new Error('先選好是哪兩個人'); if (me === target) throw new Error('兩邊要選不同的人'); saveBond(me, target, { rel: d.rel, back: d.back || backOf(d.rel), feel: d.feel || [], note: d.note || '' }, bond); return { from: me, to: target }; }, remove: bond && (() => { dropBond(bond); toast('關係刪掉了', { undo: true }); }) });
}
export const nameOf = (id) => store.peek(id)?.title || '';
