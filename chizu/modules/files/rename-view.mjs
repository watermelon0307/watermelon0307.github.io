// 批次改名：規則一條一條疊上去，下面馬上看到每個檔案改完的樣子，按了才真的改。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Btn, IconBtn, Icon, Input, Select, Seg, Stepper, Toggle, Chip, sheet, menu, toast, loadCSS } from '../../core/ui.mjs';
import { RULES, newRule, wrongWith, plan, changedPart, DATE_FORMS, dateText } from './rename.mjs';
import { aboutOf } from './about.mjs';
import { rename } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const START = [
  ['統一名字，後面編號', 'list-ordered', ['whole', 'number']], ['把某幾個字換掉', 'replace', ['replace']],
  ['前面加上拍攝日期', 'calendar', ['date']], ['清掉「(1)」「複製」', 'eraser', ['clean']]
];
const AT = [{ v: 'start', label: '放前面' }, { v: 'end', label: '放後面' }], SEP = [{ v: ' ', label: '空一格' }, { v: '-', label: '-' }, { v: '_', label: '_' }, { v: '', label: '不隔開' }];
const F = ({ label, children }) => html`<label class="fx-rn-f"><span>${label}</span>${children}</label>`;
const G = ({ label, children }) => html`<div class="fx-rn-f"><span>${label}</span>${children}</div>`;
function Fields({ r, put }) {
  const text = (k, label, ph, more) => html`<${F} label=${label}><${Input} value=${r[k]} onInput=${(v) => put({ [k]: v })} placeholder=${ph} ...${more} /></${F}>`, where = html`<${G} label="位置"><${Seg} size="s" label="位置" value=${r.at} options=${AT} onChange=${(at) => put({ at })} /></${G}>`, sep = html`<${G} label="中間"><${Select} label="中間隔什麼" value=${r.sep} options=${SEP} onChange=${(v) => put({ sep: v })} /></${G}>`;
  if (r.t === 'whole') return text('text', '新的名字', '例如：京都旅行'); if (r.t === 'replace') return html`${text('find', '找到這些字', '例如：IMG_')}${text('to', '換成', '空著就是刪掉')}`; if (r.t === 'insert') return html`${text('text', '要加的字', '例如：初稿 ')}${where}`;
  if (r.t === 'number') return html`<${G} label="從幾號開始"><${Stepper} value=${Number(r.from) || 0} min=${0} max=${99999} onChange=${(from) => put({ from })} label="從幾號開始" /></${G}><${G} label="幾位數"><${Select} label="幾位數" value=${r.pad} options=${[{ v: 1, label: '1、2、3' }, { v: 2, label: '01、02、03' }, { v: 3, label: '001、002' }, { v: 4, label: '0001、0002' }]} onChange=${(v) => put({ pad: v })} /></${G}>${where}${sep}`;
  if (r.t === 'date') return html`<${G} label="用哪一天"><${Seg} size="s" label="用哪一天" value=${r.src} options=${[{ v: 'taken', label: '拍攝' }, { v: 'at', label: '加入' }]} onChange=${(src) => put({ src })} /></${G}><${G} label="寫法"><${Select} label="日期寫法" value=${r.form} options=${DATE_FORMS.map((f) => ({ v: f, label: dateText('2026-05-20T09:30:00', f) }))} onChange=${(form) => put({ form })} /></${G}>${where}${sep}`;
  if (r.t === 'case') return html`<${G} label="英文改成"><${Seg} size="s" label="英文大小寫" value=${r.mode} options=${[{ v: 'lower', label: '小寫' }, { v: 'upper', label: '大寫' }, { v: 'title', label: '字首大寫' }]} onChange=${(mode) => put({ mode })} /></${G}>`;
  if (r.t === 'ext') return html`<${G} label="副檔名改成"><${Seg} size="s" label="副檔名大小寫" value=${r.mode} options=${[{ v: 'lower', label: '小寫 .jpg' }, { v: 'upper', label: '大寫 .JPG' }]} onChange=${(mode) => put({ mode })} /></${G}>`;
  if (r.t === 'clean') return html`<div class="cz-chips fx-rn-w">${[['copy', '「複製」「(1)」'], ['space', '底線和多的空白'], ['half', '全形英數改半形']].map(([k, label]) => html`<${Chip} key=${k} on=${!!r[k]} onClick=${() => put({ [k]: !r[k] })}>${label}</${Chip}>`)}</div>`;
  const wrong = wrongWith(r); return html`${text('find', '找', '例如：^IMG_(\\d+)', { spellcheck: false, 'aria-invalid': !!wrong })}${text('to', '換成', '例如：照片 $1', { spellcheck: false })}${wrong && html`<p class="fx-bad fx-rn-w">${wrong}</p>`}<${G} label="大小寫"><${Seg} size="s" label="大小寫" value=${r.i ? 1 : 0} options=${[{ v: 0, label: '要一樣' }, { v: 1, label: '不管' }]} onChange=${(v) => put({ i: !!v })} /></${G}>`;
}
const ORDER = [{ v: 'given', label: '現在的順序' }, { v: 'name', label: '照名稱' }, { v: 'taken', label: '照拍攝時間' }, { v: 'at', label: '照加入時間' }];
const sorted = (rows, by) => (by === 'given' ? rows : [...rows].sort((a, b) => (by === 'name' ? a.name.localeCompare(b.name, 'zh-Hant', { numeric: true }) : by === 'at' ? (a.at < b.at ? -1 : 1) : (a.taken || a.at) < (b.taken || b.at) ? -1 : 1)));

function Rename({ rows: given, others, apply, close }) {
  const last = settings.peek('files.lastRename'), [rules, setRules] = useState([]), [order, setOrder] = useState('given'), [dedupe, setDedupe] = useState(true), [max, setMax] = useState(60), [busy, setBusy] = useState(false);
  const rows = useMemo(() => sorted(given.map((r) => ({ ...r, taken: aboutOf(r.id).taken || r.taken })), order), [given, order]), out = useMemo(() => plan(rows, rules, { dedupe, others }), [rows, rules, dedupe, others]), go = out.filter((x) => x.changed && !x.problem), odd = out.filter((x) => x.problem), wrong = rules.some(wrongWith);
  const set = (i, p) => setRules(rules.map((r, k) => (k === i ? { ...r, ...p } : r))), move = (i, d) => { const l = rules.slice(), [x] = l.splice(i, 1); l.splice(i + d, 0, x); setRules(l); };
  const begin = (l, box) => { setRules(l.map(newRule)); if (matchMedia('(pointer: fine)').matches) requestAnimationFrame(() => box?.querySelector('.fx-rn-r section:first-child input')?.focus()); };   // 接著就是打字；手機先不跳鍵盤
  const add = (e) => menu(e.currentTarget, Object.entries(RULES).map(([t, x]) => ({ label: x.name, icon: x.icon, run: () => setRules([...rules, newRule(t)]) })), { title: '再加一條規則' });
  const run = async () => { setBusy(true); try { settings.set('files.lastRename', rules); if (apply) { if (await apply(go) !== false) close(true); } else { rename(go.map((x) => ({ id: x.id, to: x.to }))); close(true); toast(`改好 ${go.length} 個檔名`, { undo: true }); } } catch (e) { toast(e.message, { tone: 'bad' }); } finally { setBusy(false); } };
  if (!rules.length) return html`<div class="fx-rn-0"><p>想怎麼改？</p><div>${START.map(([label, icon, l]) => html`<button type="button" key=${label} onClick=${(e) => begin(l, e.currentTarget.closest('.cz-sheet'))}><${Icon} n=${icon} /><span>${label}</span></button>`)}</div><${Btn} kind="plain" icon="plus" onClick=${add}>從別的規則開始</${Btn}>${Array.isArray(last) && last.length > 0 && html`<${Btn} kind="plain" icon="clock-counter-clockwise" onClick=${() => setRules(last.filter((r) => RULES[r.t]))}>和上次一樣：${last.map((r) => RULES[r.t]?.name).filter(Boolean).join('、')}</${Btn}>`}</div>`;
  return html`<div class="fx-rn"><div class="fx-rn-r">${rules.map((r, i) => html`<section key=${i}><header><${Icon} n=${RULES[r.t].icon} /><b>${RULES[r.t].name}</b>${i > 0 && html`<${IconBtn} n="arrow-up" size="s" label="往上移，先做這一條" onClick=${() => move(i, -1)} />`}<${IconBtn} n="x" size="s" label="拿掉這條規則" onClick=${() => setRules(rules.filter((_, k) => k !== i))} /></header><div><${Fields} r=${r} put=${(p) => set(i, p)} /></div></section>`)}<${Btn} size="s" kind="plain" icon="plus" onClick=${add}>再加一條規則</${Btn}></div>
    <div class="fx-rn-p"><div class="fx-rn-h"><${Select} size="s" label="順序" value=${order} options=${ORDER} onChange=${setOrder} /><${Toggle} on=${dedupe} onChange=${setDedupe} label="撞名時自己加數字" /><span>撞名加數字</span></div>
      <ul class="fx-rn-l" aria-label="改名前後">${out.slice(0, max).map((x) => { const [a, b, c] = changedPart(x.from, x.to); return html`<li key=${x.id} class=${x.problem ? 'is-bad' : x.changed ? '' : 'is-same'}><s>${x.from}</s><b>${x.changed ? html`${a}<mark>${b}</mark>${c}` : x.to}</b>${x.problem && html`<em>${x.problem === 'empty' ? '名字會變成空的，這個不改' : '和別的檔案撞名，這個不改'}</em>`}</li>`; })}</ul>${out.length > max && html`<${Btn} kind="plain" size="s" onClick=${() => setMax(max + 200)}>還有 ${out.length - max} 個，再列一些</${Btn}>`}</div>
    <footer><span>${odd.length ? `${odd.length} 個有問題，會跳過` : ''}</span><${Btn} kind="primary" busy=${busy} disabled=${!go.length || wrong} onClick=${run}>${go.length ? `改 ${go.length} 個檔名` : '還沒有要改的'}</${Btn}></footer></div>`;
}
/** rows 是要改的檔案；電腦上的資料夾給 apply(list)（自己動手改真檔）與 others（同一個資料夾裡其他的名字） */
export const openRename = (rows, { others = [], apply } = {}) => sheet(({ close }) => html`<${Rename} rows=${rows} others=${others} apply=${apply} close=${close} />`, { title: `改 ${rows.length} 個檔名`, size: 'l', center: true, sticky: true }).done;
