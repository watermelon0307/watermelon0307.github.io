// 匯入別人給的應用：先看裡面有什麼、會用到什麼，同意才裝。權限一律先關著，用到的時候再問。
import { html, signal, useMemo, useRef, useState } from '../../../core/lib.mjs';
import { usePane } from '../../../core/router.mjs';
import { Page, Section, Btn, Icon, Area, Note, Field, Toggle, pickFiles, useFileDrop, sheet, toast, cx, loadCSS } from '../../../core/ui.mjs';
import { importApp, installApp } from '../../../genesis/install.mjs';
import { walkApp, walkSteps, eachStep, list } from '../../../genesis/spec.mjs';
import { unzip, decodeUtf8 } from '../../../fmt/zip.mjs';
import { AppIcon, Phone } from '../home/parts.mjs';
import { mend } from '../generate/mend.mjs';
import { pageSays } from '../generate/stages.mjs';
import { withoutSamples } from '../templates/index.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);
const taken = signal(null), LIMIT = 60e6, NEED_ICON = { ai: 'sparkles', notify: 'bell', flow: 'workflow', camera: 'camera', mic: 'mic', location: 'map-pin' };
/** 檔案 → 等著確認的應用。收 .json，也收網頁版的 .html 和 .zip（裡面都有同一份規格） */
export async function takeFile(file) {
  try {
    if (file.size > LIMIT) throw new Error('這個檔案太大了，最多 60 MB。'); let text;
    if (/\.zip$/i.test(file.name)) { const files = unzip(new Uint8Array(await file.arrayBuffer())), key = Object.keys(files).find((k) => /(?:^|\/)app\.json$/.test(k)) || Object.keys(files).find((k) => /\.json$/.test(k) && !/manifest/.test(k)); if (!key) throw new Error('這個壓縮檔裡沒有應用。'); text = decodeUtf8(files[key]); }
    else { text = await file.text(); if (/\.html?$/i.test(file.name)) { text = /id="solo-spec">([\s\S]*?)<\/script>/.exec(text)?.[1]; if (!text) throw new Error('這個網頁不是從芝芝匯出的應用。'); } }
    return takeText(text, file.name);
  } catch (e) { toast(e.message, { tone: 'bad' }); return false; }
}
export function takeText(text, from = '') {
  let raw; try { raw = JSON.parse(text); } catch { throw new Error('讀不懂這個檔案。朋友給的檔案，名稱通常是 .chizu-app.json 結尾。'); }
  if (!raw || typeof raw !== 'object' || !Array.isArray(raw.pages) || !raw.pages.length) throw new Error('這個檔案裡沒有應用。'); taken.value = { ...importApp(raw), from }; return true;
}
const codeIn = (spec) => { let n = 0; walkApp(spec, (x) => { if (x.type === 'custom') n++; }); walkSteps(spec, (steps) => eachStep(steps, (s) => { if (s.do === 'code') n++; })); return n; };
const Peek = ({ spec }) => html`<div class="ge-peek"><${Phone} spec=${spec} /><p>可以按按看，還沒有裝。</p></div>`;

function Drop({ pane }) {
  const box = useRef(), [paste, setPaste] = useState(null), over = useFileDrop(box, ({ files }) => files[0] && takeFile(files[0])), use = () => { try { takeText(paste); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  return html`<${Page} class="ge-import" title="匯入應用" back=${() => pane.go('#/genesis')}><div class=${cx('ge-drop', over && 'is-over')} ref=${box}><${Icon} n="import" /><h2>朋友給的應用</h2><p>先看裡面有什麼，再決定要不要裝。</p><${Btn} kind="primary" onClick=${async () => { const [f] = await pickFiles({ accept: '.json,.html,.zip,application/json,text/html,application/zip' }); if (f) takeFile(f); }}>選檔案</${Btn}></div>
    ${paste === null ? html`<p class="ge-or"><button type="button" class="cz-link" onClick=${() => setPaste('')}>改用貼上文字</button></p>` : html`<${Section} title="貼上文字"><${Area} value=${paste} onInput=${setPaste} rows=${6} auto placeholder="把整份內容貼在這裡" /><div class="ge-foot"><span class="sp" /><${Btn} disabled=${!paste.trim()} onClick=${use}>看內容</${Btn}></div></${Section}>`}</${Page}>`;
}
export default function Import() {
  const pane = usePane(), t = taken.value, wide = pane.size === 'wide', [data, setData] = useState(true); if (!t) return html`<${Drop} pane=${pane} />`;
  const { spec, errors, needs, warnings } = t, rows = spec.tables.reduce((n, x) => n + (x.rows?.length || 0), 0), code = useMemo(() => codeIn(spec), [spec]), autos = list(spec.automations).length, close = () => { taken.value = null; };
  const install = () => { try { const app = installApp({ ...(data ? spec : withoutSamples(spec)) }, { rows: true, by: 'import', from: t.from }); close(); pane.go('#/genesis/app/' + app.id, { replace: true }); toast(`「${app.title}」裝好了`, { tone: 'ok' }); } catch (e) { toast(e.message, { tone: 'bad' }); } };
  const fix = () => { const m = mend(spec); if (m.left.length) return toast('壞掉的地方太多，修不好。請朋友再給一次。', { tone: 'bad' }); taken.value = { ...t, ...importApp(m.spec), fixed: m.dropped }; };
  return html`<${Page} class="ge-import ge-edit" title="匯入應用" back=${close} foot=${html`<div class="ge-foot">${wide && html`<${Btn} onClick=${close}>不要</${Btn}>`}<span class="sp" />${!wide && !errors.length && html`<${Btn} icon="smartphone" onClick=${() => sheet(() => html`<${Peek} spec=${spec} />`, { title: '看看樣子', size: 'm' })}>看看樣子</${Btn}>`}<${Btn} kind="primary" disabled=${errors.length > 0} onClick=${install}>安裝</${Btn}></div>`}><div class=${cx('ge-cols', wide && 'is-two')}><div class="ge-main">
    <header class="ge-of is-big"><${AppIcon} icon=${spec.icon} color=${spec.color} size=${64} /><div><b>${spec.name}</b>${spec.desc && html`<p>${spec.desc}</p>`}<small>${[`V${spec.version || '1.0.0'}`, spec.author ? `作者 ${spec.author}` : '沒有寫作者'].join('・')}</small></div></header>
    ${errors.length > 0 && html`<${Note} tone="bad" icon="triangle-alert">這個檔案有 ${errors.length} 個地方壞了，現在裝不起來：${errors[0].text}<footer><${Btn} size="s" onClick=${fix}>拿掉壞的部分</${Btn}></footer></${Note}>`}${t.fixed?.length > 0 && html`<${Note} tone="warn" icon="circle-alert">拿掉了 ${t.fixed.length} 個壞掉的地方：${t.fixed.slice(0, 3).join('、')}</${Note}>`}
    <${Section} title="會用到"><ul class="ge-list">${needs.map((n) => html`<li key=${n.id}><${Icon} n=${NEED_ICON[n.id] || 'globe'} /><span><b>${n.name}</b><small>${n.why}</small></span></li>`)}${code > 0 && html`<li><${Icon} n="code" /><span><b>${code} 段別人寫的程式</b><small>關在隔離的框裡跑，碰不到你的資料和帳號</small></span></li>`}${autos > 0 && html`<li><${Icon} n="workflow" /><span><b>${autos} 個自動流程</b><small>裝好時是關著的，要不要打開由你決定</small></span></li>`}</ul><p class="ge-hmm">${needs.length ? '裝好後這些權限都先關著，用到的時候才會問你。' : '只會讀寫自己的資料，不連網、不用相機和位置。'}</p></${Section}>
    <${Section} title="有這些頁"><ul class="ge-list">${spec.pages.map((p) => html`<li key=${p.id}><${Icon} n=${p.icon || 'file'} /><span><b>${p.title.includes('{{') ? '一筆的內容' : p.title}</b><small>${pageSays(p)}</small></span></li>`)}</ul></${Section}>
    ${spec.tables.length > 0 && html`<${Section} title="會存這些資料"><ul class="ge-list">${spec.tables.map((x) => html`<li key=${x.id}><${Icon} n=${x.icon || 'database'} /><span><b>${x.name}</b><small>${x.kind ? '用你原本的待辦或日程' : list(x.fields).map((f) => f.name).slice(0, 8).join('、')}</small></span>${x.rows?.length > 0 && html`<small class="ge-n">${x.rows.length} 筆</small>`}</li>`)}</ul>${rows > 0 && html`<${Field} row label="連裡面的資料一起裝" hint=${`${rows} 筆`}><${Toggle} label="連裡面的資料一起裝" on=${data} onChange=${setData} /></${Field}>`}</${Section}>`}
    ${warnings.length > 0 && html`<p class="ge-hmm">有 ${warnings.length} 個小地方自動整理過了。</p>`}
  </div>${wide && html`<aside class="ge-see">${errors.length ? html`<div class="ge-phone is-wait" />` : html`<${Phone} spec=${spec} /><p>可以按按看，還沒有裝。</p>`}</aside>`}</div></${Page}>`;
}
