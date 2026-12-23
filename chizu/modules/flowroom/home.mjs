// 流程室首頁：打字的地方就是主角，圖跟著長出來。
import { html, useState, useMemo, useRef } from '../../core/lib.mjs';
import { Page, Btn, Chip, Area, Section, useMore, useDebounced, pickFiles, toast } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { aiReady } from '../../ai/providers.mjs';
import { createCanvas, Item } from '../canvas/list.mjs';
import { Thumb } from '../canvas/thumb.mjs';
import { readText, toDoc, isEmptyDiagram, isMermaid } from '../canvas/diagram/index.mjs';
import { SAMPLES, HINT } from './samples.mjs';
import { ArrowKeys, tabArrow, askChart } from './words.mjs';

const KEY = 'flowroom.draft', example = toDoc(readText(HINT));
export const nameFor = (d) => d.title || (d.type === 'sequence' ? d.actors.map((a) => a.text).slice(0, 3).join('、') : d.nodes ? d.nodes[0]?.text.replace(/\s+/g, ' ') + (d.nodes.length > 1 ? '…' : '') : d.root?.text) || '流程圖';
/** 文字 → 一張新的圖 */
export function makeChart(text, { title } = {}) { const d = readText(text); if (isEmptyDiagram(d)) return null; const doc = toDoc(d); return createCanvas({ title: title || nameFor(d).slice(0, 30), doc, mode: 'flow', source: text, dir: d.dir || 'TB', textStyle: isMermaid(text) ? 'mermaid' : 'arrows' }); }

export default function Home() {
  const pane = usePane(), area = useRef(), [text, set] = useState(() => settings.peek(KEY, '')), [busy, setBusy] = useState(false), keep = useDebounced((v) => settings.set(KEY, v), 500), write = (v) => { set(v); keep(v); };
  const made = useMemo(() => { if (!text.trim()) return null; try { const d = readText(text); return isEmptyDiagram(d) ? null : { d, doc: toDoc(d) }; } catch (e) { console.warn(e); return null; } }, [text]);
  const all = store.all('canvas'), charts = useMemo(() => all.filter((o) => o.mode === 'flow').sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)), [all]), [n, end] = useMore(charts.length, 24);
  const open = () => { const o = makeChart(text); if (!o) return; set(''); settings.set(KEY, ''); pane.go('#/flowroom/' + o.id); };
  const tidy = async () => { setBusy(true); const v = await askChart(text); setBusy(false); if (v) write(v); };
  const load = async () => { const [f] = await pickFiles({ accept: '.mmd,.mermaid,.md,.txt,text/plain' }); if (f) { const v = (await f.text()).slice(0, 60000); if (isEmptyDiagram(readText(v))) toast(`「${f.name}」裡看不出流程`, { tone: 'warn' }); else write(v); } };
  return html`<${Page} title="流程室" wide more=${() => [{ label: '打開文字檔', icon: 'folder-input', run: load }, { label: '所有畫布', icon: 'bezier-curve', run: () => pane.go('#/canvas') }]}>
    <div class="fr-make"><div class="fr-in"><${Area} areaRef=${area} value=${text} rows=${6} max=${420} placeholder=${HINT} aria-label="用文字寫流程" spellcheck="false" autocapitalize="off" onInput=${write} onKeyDown=${(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); open(); } else tabArrow(e, !!text.trim()); }} /><${ArrowKeys} area=${area} />
        <footer>${aiReady() && text.trim().length > 8 && html`<${Btn} icon="sparkle" busy=${busy} onClick=${tidy}>請芝芝整理成流程</${Btn}>`}<${Btn} kind="primary" iconEnd="arrow-right" disabled=${!made} onClick=${open}>打開來編輯</${Btn}></footer></div>
      <div class=${made ? 'fr-live' : 'fr-live is-hint'} aria-live="off"><${Thumb} doc=${made?.doc || example} px=${520} ratio=${1.35} whole label=${made ? '現在的樣子' : '範例'} /></div></div>
    <div class="fr-eg"><span>照著改</span>${SAMPLES.map(([name, body]) => html`<${Chip} key=${name} onClick=${() => { if (text.trim() && !SAMPLES.some((s) => s[1] === text)) { const was = text; toast('換成範例了', { action: { label: '換回來', run: () => write(was) } }); } write(body); }}>${name}</${Chip}>`)}</div>
    ${charts.length > 0 && html`<${Section} title="最近的圖"><div class="cnv-list">${charts.slice(0, n).map((o) => html`<${Item} key=${o.id} o=${o} />`)}</div><i ref=${end} /></${Section}>`}</${Page}>`;
}
