// 整理：先列出每個檔案打算放哪裡、為什麼。看過、改過、按了才放，放完還能一次復原。
import { html, useState, useEffect, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { canShareWithAI } from '../../core/registry.mjs';
import { warmFind } from '../../core/find.mjs';
import { Page, Btn, Icon, Check, Empty, Note, Skeleton, menu, prompt, toast, cx } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { load, loaded, allRows, boxes, forTidy } from './data.mjs';
import { loadTexts, readAll, indexing, textOf } from './about.mjs';
import { suggest, readPlan } from './tidy-rules.mjs';
import { applyTidy } from './tool-run.mjs';
import { Thumb } from './thumbs.mjs';

const ASK = '你在幫使用者把檔案分進資料夾。每個檔案有編號、檔名、種類和一小段內容。能放進現有資料夾就用現有的名稱，真的不合適才取新的，新名稱要短（2～8 個字）、同一類用同一個名稱。看不出來的不要列。只回 JSON：{"files":[{"i":編號,"folder":"資料夾名稱","why":"十五個字以內的理由"}]}';
async function askChizu(rows) {
  const [{ complete }, { wrapData }] = await Promise.all([import('../../ai/agent.mjs'), import('../../ai/context.mjs')]), names = boxes().filter((b) => !b.rule).map((b) => b.title), out = [];
  for (let at = 0; at < rows.length && at < 240; at += 60) { const part = rows.slice(at, at + 60), text = part.map((r, i) => `${i + 1}. ${r.name}（${r.type}）${textOf(r.id) ? '：' + textOf(r.id).slice(0, 160).replace(/\s+/g, ' ') : ''}`).join('\n'), got = await complete({ use: 'extract', system: ASK, prompt: `現有的資料夾：${names.join('、') || '（還沒有）'}\n\n${wrapData('檔案清單', text)}`, json: true }); out.push(...readPlan(got, part)); }
  return out;
}
const okToSend = (r) => (!r.obj || canShareWithAI(r.obj)) && r.owners.every((o) => canShareWithAI(store.peek(o.id)));

export default function Tidy() {
  const pane = usePane(), [mine, setMine] = useState({}), [off, setOff] = useState(new Set()), [from, setFrom] = useState([]), [ai, setAi] = useState({ ready: false, busy: false, err: '' }), [all, setAll] = useState(false), [ready, setReady] = useState(false);
  useEffect(() => { Promise.all([load(), loadTexts(), warmFind()]).then(() => { setReady(true); readAll(allRows().filter((r) => !r.boxes.length)); }); import('../../ai/agent.mjs').then((m) => setAi((a) => ({ ...a, ready: !!m.aiReady() }))).catch(() => {}); }, []);
  const rows = allRows(), loose = useMemo(() => rows.filter((r) => all || !r.boxes.length), [rows, all]), read = indexing.value, base = useMemo(() => { if (!ready) return new Map(); const m = new Map(suggest(loose.map(forTidy), { rows, boxes: boxes() }).map((x) => [x.id, x])); for (const x of from) if (loose.some((r) => r.id === x.id)) m.set(x.id, { ...x, ai: true }); return m; }, [ready, loose, from, read?.done]);
  const items = loose.map((r) => { const s = base.get(r.id), f = mine[r.id] ?? s?.folder ?? ''; return { r, folder: f, why: mine[r.id] !== undefined ? '你選的' : s?.why || '', ai: s?.ai && mine[r.id] === undefined }; }), placed = items.filter((x) => x.folder && !x.r.boxes.some((b) => store.peek(b)?.title === x.folder)), go = placed.filter((x) => !off.has(x.r.id)), lost = items.filter((x) => !x.folder), names = [...new Set([...boxes().filter((b) => !b.rule).map((b) => b.title), ...placed.map((x) => x.folder)])], have = new Set(boxes().filter((b) => !b.rule).map((b) => b.title));
  if (!loaded.value || !ready) return html`<div class="cz-page"><${Skeleton} lines=${8} /></div>`;
  const put = (id, folder) => { setMine((m) => ({ ...m, [id]: folder })); setOff((s) => { const n = new Set(s); n.delete(id); return n; }); }, flip = (ids, on) => setOff((s) => { const n = new Set(s); ids.forEach((i) => (on ? n.delete(i) : n.add(i))); return n; });
  const change = (e, x) => menu(e.currentTarget, [...names.map((n) => ({ label: n, icon: have.has(n) ? 'folder' : 'folder-plus', checked: n === x.folder, run: () => put(x.r.id, n) })), '-', { label: '別的資料夾…', icon: 'folder-plus', run: async () => { const t = await prompt({ title: '放進哪個資料夾', placeholder: '資料夾名稱', ok: '就放這裡' }); if (t?.trim()) put(x.r.id, t.trim()); } }, x.folder && { label: '先不要動', icon: 'x', run: () => put(x.r.id, '') }].filter(Boolean), { title: x.r.name });
  const rename = async (name, list) => { const t = await prompt({ title: '資料夾名稱', value: name, ok: '改名' }); if (t?.trim() && t.trim() !== name) setMine((m) => ({ ...m, ...Object.fromEntries(list.map((x) => [x.r.id, t.trim()])) })); };
  const apply = () => { const n = go.length, dirs = new Set(go.map((x) => x.folder)).size; applyTidy(go.map((x) => ({ id: x.r.id, folder: x.folder }))); setMine({}); setOff(new Set()); setFrom([]); toast(`${n} 個檔案放進 ${dirs} 個資料夾`, { icon: 'check', undo: true }); };
  const think = async () => { setAi({ ...ai, busy: true, err: '' }); try { const l = loose.filter(okToSend); setFrom(await askChizu(l)); setAi({ ready: true, busy: false, err: '' }); } catch (e) { setAi({ ready: true, busy: false, err: e.message }); } };
  const groups = names.map((n) => [n, placed.filter((x) => x.folder === n)]).filter(([, l]) => l.length);
  return html`<${Page} title="整理" back=${pane.size !== 'wide'} note=${placed.length ? `${placed.length} 個有建議` : ''} sub=${placed.length ? '看過再放。只會放進資料夾，不會刪掉或搬走任何檔案。' : ''} more=${[{ label: all ? '只看還沒分類的' : '連放好的也重新看', icon: 'folders', run: () => setAll(!all) }]}
      actions=${ai.ready && loose.length > 0 && html`<${Btn} class="t-ai fx-ai" icon="sparkle" busy=${ai.busy} onClick=${think}>請芝芝分</${Btn}>`} foot=${placed.length ? html`<div class="fx-foot"><span>${off.size ? `${off.size} 個先不動` : ''}</span><${Btn} kind="primary" disabled=${!go.length} onClick=${apply}>放好 ${go.length} 個檔案</${Btn}></div>` : null}>
    ${ai.err && html`<${Note} tone="bad" icon="alert-triangle">${ai.err}</${Note}>`}${read && html`<p class="fx-quiet">正在讀文件內容，還有 ${read.total - read.done} 份，建議會跟著變準。</p>`}
    ${groups.map(([name, list]) => { const on = list.filter((x) => !off.has(x.r.id)).length; return html`<section class="fx-td" key=${name}><header><${Check} on=${on === list.length} half=${on > 0 && on < list.length} label=${`「${name}」全部`} onChange=${() => flip(list.map((x) => x.r.id), on < list.length)} /><${Icon} n=${have.has(name) ? 'folder' : 'folder-plus'} /><button type="button" disabled=${have.has(name)} title=${have.has(name) ? undefined : '改這個新資料夾的名稱'} onClick=${() => rename(name, list)}>${name}</button>${!have.has(name) && html`<small>新的</small>`}<span>${list.length} 個</span></header>
      ${list.map((x) => html`<div key=${x.r.id} class=${cx('fx-td-r', off.has(x.r.id) && 'is-off')}><${Check} on=${!off.has(x.r.id)} label=${`放 ${x.r.name}`} onChange=${(v) => flip([x.r.id], v)} /><button type="button" class="fx-td-p" aria-label=${`看 ${x.r.name}`} onClick=${() => pane.go('#/files/open/' + x.r.id)}><${Thumb} r=${x.r} /></button><span><b>${x.r.name}</b><small>${x.ai && html`<${Icon} n="sparkle" />`}${x.why}</small></span><${Btn} size="s" kind="plain" iconEnd="chevron-down" onClick=${(e) => change(e, x)}>換</${Btn}></div>`)}</section>`; })}
    ${lost.length > 0 && placed.length > 0 && html`<section class="fx-td is-lost"><header><${Icon} n="circle-help" /><b>看不出來，先留著</b><span>${lost.length} 個</span></header>${lost.slice(0, 60).map((x) => html`<div key=${x.r.id} class="fx-td-r"><button type="button" class="fx-td-p" aria-label=${`看 ${x.r.name}`} onClick=${() => pane.go('#/files/open/' + x.r.id)}><${Thumb} r=${x.r} /></button><span><b>${x.r.name}</b></span><${Btn} size="s" kind="plain" iconEnd="chevron-down" onClick=${(e) => change(e, x)}>放進</${Btn}></div>`)}${lost.length > 60 && html`<p class="fx-quiet">還有 ${lost.length - 60} 個</p>`}</section>`}
    ${!placed.length && html`<${Empty} art=${html`<${Chizu} state="happy" size=${112} />`} title=${rows.length ? (lost.length ? '看不出來要放哪裡' : '都放好了') : '還沒有檔案'} text=${lost.length ? `有 ${lost.length} 個檔案從名字和內容猜不到，到清單自己放進資料夾就好。` : rows.length ? '每個檔案都在資料夾裡。' : '放進檔案之後，再來這裡分類。'} action=${html`<${Btn} onClick=${() => pane.go('#/files')}>看檔案</${Btn}>`} />`}</${Page}>`;
}
