// 字體庫：一套一行，直接看它寫出來的樣子
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { setLook } from '../../core/theme.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Page, Btn, IconBtn, Input, Area, Slider, Chip, Check, Empty, Section, Field, Seg, Progress, Note, toast, useAsync, useDebounced, cx } from '../../core/ui.mjs';
import { addFiles, applyHand, applyUI, families, hasOf, loadFamily, pickAndAdd, register, usingHand, usingUI } from './library.mjs';
import { missingIn, sets } from './glyphs.mjs';

const DEF = '今天的風很輕，適合寫字。Aa 123';
const useSample = () => [settings.get('fonts.sample', DEF), useDebounced((v) => settings.set('fonts.sample', v || undefined), 250)];
const safe = (e) => toast(e.message, { tone: 'bad' });
const kb = (n) => (n > 1e6 ? (n / 1e6).toFixed(1) + ' MB' : Math.round(n / 1e3) + ' KB');
/** 用某套字體寫一段字；還沒載好先淡淡的 */
export function Text({ f, text, size, weight, axes, as = 'p', class: c }) {
  const [ok, err] = useAsync(() => loadFamily(f).then(() => true), [f.id, f.files.length]); const vary = Object.entries(axes || {}).map(([k, v]) => `"${k}" ${v}`).join(', ');
  return html`<${as} class=${cx('fo-text', !ok && !err && 'is-wait', c)} style=${{ fontFamily: f.stack, fontSize: size ? size + 'px' : undefined, fontWeight: weight || f.weights[0] || 400, fontVariationSettings: vary || undefined, fontSynthesis: 'none' }}>${err ? '這套字體的檔案不在這台裝置上' : text}</${as}>`;
}
// 拉桿前面要看得到是在調什麼
const Sl = (p) => html`<div class="fo-sl"><span>${p.label}</span><${Slider} ...${p} /></div>`;
function useMissing(f, text) { const [has] = useAsync(() => hasOf(f).catch(() => null), [f.id]); return useMemo(() => (has ? missingIn(text, has) : []), [has, text]); }
function Row({ f, text, size, picking, picked, onPick, pane }) {
  const lost = useMissing(f, text), go = () => (picking ? onPick() : pane.go('#/fonts/' + encodeURIComponent(f.family)));
  return html`<li class=${cx('fo-row', picked && 'is-on')}><button type="button" onClick=${go} aria-label=${(picking ? '比較 ' : '打開 ') + f.name} aria-pressed=${picking ? picked : undefined}><span class="fo-cap">${picking && html`<${Check} on=${picked} label="" onChange=${onPick} />`}<b>${f.name}</b><small>${f.own ? [f.axes.length ? '可變字體' : f.weights.length > 1 ? `${f.weights.length} 種粗細` : '', lost.length ? `少 ${lost.length} 個字` : ''].filter(Boolean).join('・') : '內建'}</small>${usingUI(f) && html`<em>芝芝在用</em>`}${usingHand(f) && html`<em>手帳在用</em>`}</span><${Text} f=${f} text=${text || DEF} size=${size} /></button></li>`;
}
function Home() {
  const pane = usePane(), all = families(), own = all.filter((f) => f.own), [saved, save] = useSample(), [text, setText] = useState(saved), [size, setSize] = useState(() => settings.peek('fonts.size', 30)), [picking, setPicking] = useState(false), [sel, setSel] = useState([]), [over, setOver] = useState(false);
  usePlace({ title: '字體庫', ids: own.flatMap((f) => f.files.map((o) => o.id)) });
  const flip = (id) => setSel(sel.includes(id) ? sel.filter((x) => x !== id) : sel.length >= 4 ? (toast('一次比四套就好'), sel) : [...sel, id]), drop = (e) => { if (!e.dataTransfer?.types.includes('Files')) return; e.preventDefault(); setOver(false); if (e.type === 'drop') addFiles([...e.dataTransfer.files]); };
  return html`<${Page} title="字體庫" class="fo" actions=${html`<${IconBtn} n=${picking ? 'x' : 'columns-2'} label=${picking ? '不比了' : '放在一起比'} on=${picking} onClick=${() => { setPicking(!picking); setSel([]); }} /><${IconBtn} n="plus" label="放字體進來" onClick=${pickAndAdd} />`} foot=${picking ? html`<div class="fo-foot"><${Btn} kind="primary" size="l" block disabled=${sel.length < 2} onClick=${() => pane.go('#/fonts/compare?of=' + sel.map(encodeURIComponent).join(','))}>${sel.length < 2 ? '挑兩套以上' : `比較這 ${sel.length} 套`}</${Btn}></div>` : null}>
    <div class=${cx('fo-w', over && 'is-over')} onDragOver=${(e) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); setOver(true); } }} onDragLeave=${(e) => e.currentTarget === e.target && setOver(false)} onDrop=${drop}>
      <div class="fo-try"><${Input} value=${text} onInput=${(v) => { setText(v); save(v); }} placeholder="試打一句話" aria-label="試打一句話" clear maxlength="120" /><${Sl} label="大小" value=${size} min=${16} max=${72} step=${1} onChange=${setSize} onDone=${(v) => settings.set('fonts.size', v)} /></div>
      <ul class="fo-list">${all.map((f) => html`<${Row} key=${f.id} f=${f} text=${text} size=${size} pane=${pane} picking=${picking} picked=${sel.includes(f.id)} onPick=${() => flip(f.id)} />`)}</ul>
      ${!own.length && html`<div class="fo-none"><p>有自己喜歡的字體嗎？放進來就能試打、比較、換上去。</p><${Btn} icon="upload" onClick=${pickAndAdd}>選字體檔</${Btn}></div>`}</div></${Page}>`;
}
function Compare({ ids }) {
  const all = families(), list = ids.map((id) => all.find((f) => f.id === id)).filter(Boolean), [saved, save] = useSample(), [text, setText] = useState(saved), [size, setSize] = useState(34), [weight, setWeight] = useState(400), [over, setOver] = useState(false), can = list.some((f) => f.weights.length > 1 || f.axes.some((a) => a.tag === 'wght'));
  if (list.length < 2) return html`<${Page} title="比較" back><${Empty} icon="columns-2" title="要比哪幾套" text="回到字體庫挑兩套以上。" /></${Page}>`;
  return html`<${Page} title="比較" back class="fo" wide><div class="fo-try"><${Input} value=${text} onInput=${(v) => { setText(v); save(v); }} placeholder="試打一句話" aria-label="試打一句話" /><${Sl} label="大小" value=${size} min=${14} max=${96} onChange=${setSize} />${can && html`<${Sl} label="粗細" value=${weight} min=${100} max=${900} step=${100} onChange=${setWeight} />`}${list.length === 2 && html`<${Btn} size="s" icon="layers-2" on=${over} onClick=${() => setOver(!over)}>${over ? '分開看' : '疊在一起'}</${Btn}>`}</div>
    ${over ? html`<div class="fo-over">${list.map((f, i) => html`<${Text} key=${f.id} f=${f} text=${text || DEF} size=${size} weight=${weight} class=${'o' + i} />`)}</div>` : html`<div class="fo-cmp">${list.map((f) => html`<section key=${f.id}><h2>${f.name}</h2><${Text} f=${f} text=${text || DEF} size=${size} weight=${weight} /></section>`)}</div>`}</${Page}>`;
}
const USES = [{ v: 'ok', label: '可以商用' }, { v: 'self', label: '只能自己用' }, { v: 'unknown', label: '不確定' }];
// 檔案裡標示的嵌入限制（OS/2 fsType）
const embedText = (n) => (n & 2 ? '字體檔標示：不允許嵌入到別的檔案裡。' : n & 4 ? '字體檔標示：可以嵌入預覽與列印，不能編輯。' : '');
function Covers({ f, missing }) { const c = f.files[0]?.covers || [], S = sets(); return html`<div class="fo-cov">${S.map((s) => { const x = c.find((o) => o.id === s.id), p = x ? (x.n / x.of) * 100 : 0; return html`<div key=${s.id}><span>${s.name}</span><${Progress} value=${p} max=${100} tone=${p > 99 ? 'matcha' : 'gray'} label=${s.name} /><b>${!x ? '—' : x.n === x.of ? '齊全' : x.n ? `少 ${(x.of - x.n).toLocaleString('en-US')} 字` : '沒有'}</b></div>`; })}${missing.length > 0 && html`<p class="fo-lost">上面那段字裡，這套沒有：<b>${missing.slice(0, 40).join(' ')}</b></p>`}</div>`; }
/** 配對：找一套粗細、筆畫感覺不同的當內文 */
function Pairs({ f, all }) {
  const zh = (x) => !x.own || (x.files[0]?.covers?.find((c) => c.id === 'tw')?.n || 0) > 4000, body = ['noto', 'serif', 'round'].filter((id) => id !== f.id).map((id) => all.find((x) => x.id === id)), mine = all.filter((x) => x.own && x.id !== f.id && zh(x)).slice(0, 2), list = [...mine, ...body].slice(0, 3);
  return html`<div class="fo-pairs">${list.map((b) => html`<article key=${b.id}><${Text} f=${f} as="h3" text="慢慢走的那個下午" /><${Text} f=${b} text="巷子口的麵包店剛出爐，香味一路跟到車站。她買了兩個，一個給自己，一個先放著。" /><small>內文：${b.name}</small></article>`)}</div>`;
}
function One({ family }) {
  const pane = usePane(), all = families(), f = all.find((x) => x.family === family), [saved, save] = useSample(), [text, setText] = useState(saved), [size, setSize] = useState(44), [weight, setWeight] = useState(null), [axes, setAxes] = useState({}), note = useRef(null), missing = useMissing(f || all[0], text), o = f?.files[0];
  useEffect(() => { if (f) setWeight(f.weights.includes(400) ? 400 : f.weights[0]); }, [f?.id]); usePlace(f ? { title: f.name, ids: f.files.map((x) => x.id) } : null);
  if (!f) return html`<${Page} title="字體庫" back><${Empty} icon="a-large-small" title="沒有這套字體" action=${html`<a class="cz-btn is-soft" href="#/fonts"><span>回字體庫</span></a>`} /></${Page}>`;
  const each = (x) => store.tx('字體備註', () => f.files.forEach((k) => store.update(k.id, x))), ui = usingUI(f), hand = usingHand(f), wght = f.axes.some((a) => a.tag === 'wght');
  const more = () => [f.own && { label: f.fav ? '取消收藏' : '收藏', icon: 'star', run: () => each({ pinned: !f.fav }) }, hand && { label: '手帳改回原本的字', icon: 'undo-2', run: () => applyHand(null) }, f.own && { label: '從字體庫刪除', icon: 'trash-2', danger: true, run: () => { if (ui) setLook({ font: 'noto' }); if (hand) applyHand(null); const n = f.name; store.remove(f.files.map((x) => x.id), { label: '刪除字體' }); register(); pane.go('#/fonts'); toast(`「${n}」移到垃圾桶了`, { undo: true }); } }].filter(Boolean);
  return html`<${Page} title=${f.name} back class="fo fo-one" more=${more}>
    <div class="fo-big" style=${{ fontFamily: f.stack }}><${Text} f=${f} text=${text || DEF} size=${size} weight=${weight} axes=${axes} /></div>
    <div class="fo-ctl"><${Input} value=${text} onInput=${(v) => { setText(v); save(v); }} placeholder="試打一句話" aria-label="試打一句話" clear /><${Sl} label="大小" value=${size} min=${12} max=${140} onChange=${setSize} />
      ${f.weights.length > 1 && !wght && html`<div class="cz-chips" role="group" aria-label="粗細">${f.weights.map((w) => html`<${Chip} key=${w} on=${weight === w} onClick=${() => setWeight(w)}>${w}</${Chip}>`)}</div>`}
      ${f.axes.map((a) => html`<${Sl} key=${a.tag} label=${a.name} value=${axes[a.tag] ?? a.def} min=${a.min} max=${a.max} step=${a.max - a.min > 20 ? 1 : 0.01} onChange=${(v) => { setAxes({ ...axes, [a.tag]: v }); if (a.tag === 'wght') setWeight(v); }} />`)}</div>
    <div class="fo-use"><${Btn} kind="primary" icon=${ui ? 'check' : 'wand-sparkles'} disabled=${ui} onClick=${() => applyUI(f).then(() => toast('整個芝芝都換成這套字了', { action: { label: '換回來', run: () => setLook({ font: 'noto' }) } }), safe)}>${ui ? '芝芝正在用' : '套用到芝芝'}</${Btn}><${Btn} disabled=${hand} onClick=${() => applyHand(f).then(() => toast('手帳和信紙會用這套字'), safe)}>${hand ? '手帳正在用' : '套用到手帳'}</${Btn}></div>
    <${Section} title="大小與粗細"><div class="fo-fall">${(f.weights.length > 1 ? f.weights.map((w) => [26, w]) : [[40], [28], [20], [16], [13]]).map(([s, w]) => html`<div key=${s + '-' + w}><small>${w || s}</small><${Text} f=${f} text=${text || DEF} size=${s} weight=${w || weight} /></div>`)}</div></${Section}>
    <${Section} title="配在一起"><${Pairs} f=${f} all=${all} /></${Section}>
    ${f.own && html`<${Section} title="有哪些字"><${Covers} f=${f} missing=${missing} /></${Section}>
    <${Section} title="授權"><div class="cz-form"><${Seg} block label="可以怎麼用" value=${o.use || 'unknown'} onChange=${(use) => each({ use })} options=${USES} /><${Area} areaRef=${note} value=${o.note || ''} onInput=${(v) => each({ note: v })} rows=${2} placeholder="在哪裡買的、可以用在哪裡" />
      ${embedText(o.fsType) && html`<${Note} tone="warn">${embedText(o.fsType)}</${Note}>`}${(o.license || o.designer || o.version) && html`<dl class="fo-lic">${o.designer && html`<div><dt>設計</dt><dd>${o.designer}</dd></div>`}${o.version && html`<div><dt>版本</dt><dd>${o.version.split(';')[0]}</dd></div>`}<div><dt>檔案</dt><dd>${f.files.map((x) => `${x.style} ${kb(x.size || 0)}`).join('、')}</dd></div>${o.license && html`<div><dt>檔案裡寫的</dt><dd>${o.license.slice(0, 600)}</dd></div>`}${/^https?:/.test(o.licenseUrl) && html`<div><dt>連結</dt><dd><a class="cz-link" href=${o.licenseUrl} target="_blank" rel="noopener noreferrer">${o.licenseUrl.replace(/^https?:\/\//, '').slice(0, 50)}</a></dd></div>`}</dl>`}</div></${Section}>`}</${Page}>`;
}
export default function Fonts({ path, query }) { return path[0] === 'compare' ? html`<${Compare} ids=${String(query?.of || '').split(',').map(decodeURIComponent)} />` : path[0] ? html`<${One} key=${path[0]} family=${safeName(path[0])} />` : html`<${Home} />`; }
const safeName = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
