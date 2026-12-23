// 匯入流程：檔案、貼上的文字、別人給的連結都走這裡。先讓你看清楚會做什麼，同意了才存；存進來一律停用、沒有任何權限。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { Btn, Check, Icon, Note, Area, dialog, pickFiles, toast } from '../../core/ui.mjs';
import { fromJSON, neededPermissions } from '../../flow/index.mjs';
import { permInfo } from '../../flow/nodes/perms.mjs';
import { FILE_MAX, unpack } from './link.mjs';
import { FlowIcon, triggerText, flows } from './parts.mjs';
import { Mini } from './mini.mjs';

// 一個檔案可以放一條，也可以放一批（批次匯出的）
export function parseFlows(text) {
  let j; try { j = typeof text === 'string' ? JSON.parse(text.replace(/^\uFEFF/, '')) : text; } catch { throw new Error('這不是流程檔：內容不是完整的 JSON。副檔名要是 .flow.json 或 .json。'); }
  const list = Array.isArray(j) ? j : Array.isArray(j?.flows) ? j.flows : [j]; if (!list.length) throw new Error('檔案裡沒有流程。');
  return list.slice(0, 200).map((x) => fromJSON(x));
}
const fresh = (title) => { const has = new Set(flows().map((f) => f.title)); if (!has.has(title)) return title; let n = 2; while (has.has(`${title}（${n}）`)) n++; return `${title}（${n}）`; };
export function addFlows(list) {
  return store.tx(list.length === 1 ? '匯入自動化' : `匯入 ${list.length} 條自動化`, () => list.map(({ flow }) => { const { id, ...f } = flow; return store.create('flow', { ...f, title: fresh(f.title || '匯入的自動化'), enabled: false, granted: [], lastRun: null }); }));
}

const Perms = ({ flow }) => { const list = neededPermissions(flow).map(permInfo).sort((a, b) => (b.level === 'external') - (a.level === 'external')); return list.length > 0 && html`<div class="fs-inp"><b>啟用時會向你要這些權限</b><p>${list.map((p) => html`<span key=${p.id} class=${p.level === 'external' ? 'is-out' : ''}><${Icon} n=${p.icon} />${p.name}</span>`)}</p></div>`; };
function One({ item, from }) {
  const { flow, warnings } = item;
  return html`<header><${FlowIcon} flow=${flow} /><span><b>${flow.title}</b><small>${triggerText(flow)}・${flow.nodes.length} 個步驟</small></span></header>
    ${flow.desc && html`<p class="fs-ind">${flow.desc}</p>`}<${Mini} flow=${flow} height=${132} /><${Perms} flow=${flow} />
    ${warnings.length > 0 && html`<${Note} tone="warn">${warnings.map((w) => html`<div key=${w}>${w}</div>`)}</${Note}>`}
    <p class="fs-inn">${from ? `來自${from}。` : ''}匯入後是停用的，也沒有任何權限。看過內容、選好要用的連線，再自己打開。</p>`;
}
function Many({ items, picked, set }) {
  const flip = (i) => set(picked.includes(i) ? picked.filter((x) => x !== i) : [...picked, i]);
  return html`<ul class="fs-inl">${items.map((x, i) => html`<li key=${i}><${Check} on=${picked.includes(i)} label=${x.flow.title} onChange=${() => flip(i)} /><button type="button" onClick=${() => flip(i)}><b>${x.flow.title}</b><small>${triggerText(x.flow)}・${x.flow.nodes.length} 個步驟${x.warnings.length ? `・${x.warnings.length} 個提醒` : ''}</small></button></li>`)}</ul><p class="fs-inn">匯入後都是停用的，也沒有任何權限。</p>`;
}
function Look({ items, from, close }) {
  const [picked, set] = useState(items.map((_, i) => i));
  return html`<div class="fs-in1">${items.length === 1 ? html`<${One} item=${items[0]} from=${from} />` : html`<${Many} items=${items} picked=${picked} set=${set} />`}
    <footer><${Btn} onClick=${() => close()}>不要匯入</${Btn}><${Btn} kind="primary" disabled=${!picked.length} onClick=${() => close(picked)}>${items.length === 1 ? '匯入' : `匯入 ${picked.length} 條`}</${Btn}></footer></div>`;
}
/** 看過再匯入。回傳匯入的流程；取消是 [] */
export async function review(items, pane, { from = '' } = {}) {
  const picked = await dialog(({ close }) => html`<${Look} items=${items} from=${from} close=${close} />`, { title: items.length === 1 ? '匯入這條自動化？' : `裡面有 ${items.length} 條自動化`, icon: 'import', size: 'm' }).done;
  if (!picked?.length) return [];
  const made = addFlows(picked.sort((a, b) => a - b).map((i) => items[i]));
  toast(made.length === 1 ? `已匯入「${made[0].title}」，先停用著` : `已匯入 ${made.length} 條，都先停用著`, { tone: 'ok', action: made.length === 1 ? { label: '打開看看', run: () => pane.go('#/flow/edit/' + made[0].id) } : undefined });
  return made;
}
const oops = (e) => { toast(e.message, { tone: 'bad' }); return []; };
export async function importFiles(files, pane) {
  const items = [], bad = [];
  for (const f of files) { try { if (f.size > FILE_MAX) throw new Error('檔案太大了，流程檔通常不到 100 KB。'); items.push(...parseFlows(await f.text())); } catch (e) { bad.push(`${f.name}：${e.message}`); } }
  if (bad.length) toast(bad.length === 1 ? bad[0] : `${bad.length} 個檔案讀不懂：${bad[0]}`, { tone: 'bad' });
  return items.length ? review(items, pane) : [];
}
export const chooseFiles = async (pane) => { const files = await pickFiles({ accept: '.json,application/json', multiple: true }); return files.length ? importFiles(files, pane) : []; };
export async function importLink(code, pane) { try { return await review(parseFlows(await unpack(code)), pane, { from: '別人給的連結' }); } catch (e) { return oops(e); } }
// 貼上：流程檔的文字，或整個分享連結
export async function importPaste(pane) {
  const text = await dialog(({ close }) => html`<${Paste} close=${close} />`, { title: '貼上流程', icon: 'clipboard', size: 'm' }).done;
  if (!text?.trim()) return [];
  const code = /[?&]f=([\w-]+)/.exec(text)?.[1]; if (code) return importLink(code, pane);
  try { return await review(parseFlows(text.trim()), pane); } catch (e) { return oops(e); }
}
function Paste({ close }) { const [t, set] = useState(''); return html`<div class="fs-in1"><${Area} rows=${7} max=${300} value=${t} onInput=${set} auto placeholder="把 .flow.json 的內容，或別人給的分享連結貼在這裡" aria-label="流程檔的內容或連結" class="fs-code" /><footer><${Btn} onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" disabled=${!t.trim()} onClick=${() => close(t)}>看看內容</${Btn}></footer></div>`; }
