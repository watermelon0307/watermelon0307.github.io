// 寫外掛：左邊程式、右邊真的在跑的樣子，下面是它印的字。改了就重跑，錯在哪一行會標出來。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Icon, IconBtn, List, Row, Section, Seg, Note, Tile, Area, Skeleton, Empty, toast, menu, download, copyText, pickFiles } from '../../core/ui.mjs';
import { CodeArea, focusLine } from '../agents/code-area.mjs';
import { readPack, makeZip } from '../../ext/pack.mjs';
import { draft } from '../../ext/run.mjs';
import { extOf, inspect } from '../../ext/installed.mjs';
import { PACKS, packBytes } from '../../ext/packs/index.mjs';
import { kindsIn, needsCode } from '../../ext/kinds.mjs';
import { Looks } from '../store/looks.mjs';
import { askInstall, trouble } from '../store/install.mjs';
import { STARTERS } from './starters.mjs';

const nameIn = (s) => /"name"\s*:\s*"([^"]{1,60})"/.exec(s)?.[1] || '沒有名稱的外掛', iconIn = (s) => /"icon"\s*:\s*"([a-z0-9-]{1,40})"/.exec(s)?.[1] || 'puzzle', idIn = (s) => /"id"\s*:\s*"([a-z0-9-]{1,60})"/.exec(s)?.[1];
const begin = (source) => store.create('extdraft', { title: nameIn(source), icon: iconIn(source), source }, { label: '新增外掛草稿' });
/** 任何一個外掛都能打開來看怎麼寫的，另存成自己的一份 */
async function openPack(id) {
  const rec = extOf(id), p = await readPack(rec ? rec.pkg : await packBytes(id)), m = structuredClone(p.manifest), raw = { ...m, id: `my-${m.id}`.slice(0, 40), name: `${m.name}（我的）`, version: '1.0.0', author: '我', changelog: undefined, permissions: m.permissions.map(({ id: pid, why }) => (why ? { id: pid, why } : pid)) };
  for (const k of Object.keys(raw)) if (raw[k] === undefined || raw[k] === null || raw[k] === '' || (Array.isArray(raw[k]) && !raw[k].length)) delete raw[k]; const head = JSON.stringify(raw, null, 2); return begin(needsCode(m) ? `/* chizu\n${head}\n*/\n${p.code.replace(/^\s*\/\*\s*chizu[\s\S]*?\*\/\s*/, '')}` : head);
}
export function Drafts({ from }) {
  const pane = usePane(), list = store.all('extdraft').slice().sort((a, b) => (a.updatedAt < b.updatedAt ? 1 : -1)), open = (o) => pane.go('#/dev/make/' + o.id); useEffect(() => { if (from) openPack(from).then((o) => pane.go('#/dev/make/' + o.id, { replace: true }), trouble); }, [from]);
  const file = async () => { const [f] = await pickFiles({ accept: '.js,.json,.zip' }); if (!f) return; try { if (/\.zip$/i.test(f.name)) { const p = await readPack(new Uint8Array(await f.arrayBuffer())); open(begin(`/* chizu\n${JSON.stringify(p.manifest, null, 2)}\n*/\n${p.code || ''}`)); } else open(begin(await f.text())); } catch (e) { trouble(e); } };
  return html`<div class="dv-start">${list.length > 0 && html`<${Section} title="我的外掛"><${List}>${list.map((o) => { const r = extOf(idIn(o.source)); return html`<${Row} key=${o.id} lead=${html`<${Tile} n=${o.icon || 'puzzle'} tone="cocoa" />`} title=${o.title} sub=${`${fmtAgo(o.updatedAt)}改過${r ? `・裝著 ${r.version}` : ''}`} href=${'#/dev/make/' + o.id} />`; })}</${List}></${Section}>`}
    <${Section} title=${list.length ? '再做一個' : '從一個能跑的開始'}><div class="dv-begin">${STARTERS.map((s) => html`<button type="button" key=${s.id} onClick=${() => open(begin(s.source))}><${Icon} n=${s.icon} size=${24} /><b>${s.name}</b><small>${s.desc}</small></button>`)}</div></${Section}>
    <${Section} title="看看別的怎麼寫" note="打開會另存成你的一份"><div class="dv-peek">${PACKS.filter((p) => p.kinds.some((k) => ['widget', 'block', 'importer', 'exporter', 'source', 'canvas', 'calendar'].includes(k))).map((p) => html`<button type="button" key=${p.id} onClick=${() => openPack(p.id).then(open, trouble)}><${Icon} n=${p.icon} size=${18} />${p.name}</button>`)}<button type="button" onClick=${file}><${Icon} n="folder-open" size=${18} />打開檔案</button></div></${Section}></div>`;
}

/** 沒有畫面的零件：給參數、按一下、看結果 */
function TryPart({ kind, p, run }) {
  const [args, set] = useState(() => JSON.stringify(Object.fromEntries((Array.isArray(p.params) ? p.params : Object.entries(p.params?.properties || {}).map(([id, s]) => ({ id, ...s }))).map((x) => [x.id, x.default ?? ''])), null, 1)), [out, setOut] = useState(null), [busy, setBusy] = useState(false);
  const go = async () => { let a; try { a = args.trim() ? JSON.parse(args) : {}; } catch { return setOut({ bad: '參數不是 JSON' }); } setBusy(true); try { setOut({ v: await (await run()).call(kind, p.id, kind === 'command' ? [] : [a]) }); } catch (e) { setOut({ bad: e.message }); } finally { setBusy(false); } };
  return html`<div class="dv-try"><b>${p.name}</b>${kind !== 'command' && html`<${Area} value=${args} onInput=${set} rows=${3} label="參數" class="is-code" />`}<${Btn} size="s" icon="play" busy=${busy} onClick=${go}>試跑</${Btn}>${out && (out.bad ? html`<${Note} tone="bad">${out.bad}</${Note}>` : html`<pre class="xs-pre">${JSON.stringify(out.v ?? null, null, 2)}</pre>`)}</div>`;
}
/** 打字停下來才換成新的內容，免得每個字都重跑一次 */
function useLate(v, ms) { const [now, set] = useState(v); useEffect(() => { const t = setTimeout(() => set(v), ms); return () => clearTimeout(t); }, [v]); return now; }
const LEVEL = { error: 'circle-alert', warn: 'triangle-alert' };
export function Studio({ id }) {
  const pane = usePane(), o = store.get(id), [src, setSrc] = useState(o?.source || ''), late = useLate(src, 700), [pack, setPack] = useState(null), [errs, setErrs] = useState([]), [line, setLine] = useState(0), [logs, setLogs] = useState([]), [side, setSide] = useState('code'), [size, setSize] = useState('m'), [pick, setPick] = useState(null), [net, setNet] = useState(false), ta = useRef(), narrow = pane.size !== 'wide';
  const add = (e) => setLogs((l) => [...l.slice(-199), { id: Math.random(), at: Date.now(), ...e }]);
  useEffect(() => { if (!o || src === o.source) return; const t = setTimeout(() => store.update(id, { source: src, title: nameIn(src), icon: iconIn(src) }, { label: '改外掛', merge: 'draft' + id }), 500); return () => clearTimeout(t); }, [src]);
  useEffect(() => { let on = true; setLine(0); readPack(late).then((p) => { if (!on) return; setErrs([]); setPack(p); setPick((v) => ([...(p.manifest.themes || []), ...(p.manifest.hats || [])].some((x) => x.id === v) ? v : (p.manifest.themes || p.manifest.hats)?.[0]?.id)); }, (e) => { if (!on) return; setErrs(e.list?.length ? e.list : [e.message]); }); return () => { on = false; }; }, [late]);
  const live = useMemo(() => (pack?.code ? draft({ manifest: pack.manifest, code: pack.code, net, say: (t) => add({ text: String(t) }), log: (e) => !e.ok && add({ level: 'error', text: `${e.what}：${e.error}` }), onLog: (e) => { add(e); if (e.level === 'error' && e.line) setLine(e.line); } }) : null), [pack, net]); useEffect(() => { setLogs([]); if (!live) return; live.run().then((s) => s.start()).catch(() => {}); return () => live.close(); }, [live]);
  if (!o) return html`<${Page} title="寫外掛" back=${() => pane.go('#/dev')}><${Empty} icon="hammer" title="這份草稿不在了" action=${html`<${Btn} onClick=${() => pane.go('#/dev')}>回去</${Btn}>`} /></${Page}>`;
  const m = pack?.manifest, had = m && extOf(m.id), put = async () => { try { const look = await inspect(src), r = await askInstall({ ...look, change: look.change === 'same' || look.change === 'older' ? 'update' : look.change }, { type: 'file' }); if (r) toast(`「${r.title}」裝好了`, { tone: 'ok', action: { label: '去看看', run: () => pane.go('#/store/ext/' + r.extId) } }); } catch (e) { trouble(e); } };
  const file = m && `${m.id}-${m.version}`, js = !/^\s*\{/.test(src), zip = async () => download(await makeZip({ ...m, ...(pack.code && { main: 'main.js' }) }, { ...(pack.code && { 'main.js': pack.code }) }), file + '.zip', 'application/zip'), more = (e) => menu(e, [{ label: '打包成 zip', icon: 'package', run: zip }, { label: js ? '下載 .js' : '下載 .json', icon: 'download', run: () => download(src, file + (js ? '.js' : '.json'), js ? 'text/javascript' : 'application/json') }, { label: '複製公布用的資料', icon: 'copy', run: () => copyText(JSON.stringify({ id: m.id, name: m.name, version: m.version, desc: m.desc, icon: m.icon, author: m.author, kinds: kindsIn(m), url: file + (js ? '.js' : '.json'), sha256: pack.hash }, null, 2), '複製了，貼進目錄檔的 items') }, { label: '看文件', icon: 'book-open-text', run: () => pane.go('#/dev/docs') }, '-', { label: '刪掉草稿', icon: 'trash-2', danger: true, run: () => { store.remove(id, { label: `刪掉「${o.title}」` }); toast('刪掉了，裝好的不受影響', { undo: true }); pane.go('#/dev'); } }].filter((x) => m || x === '-' || /文件|刪掉/.test(x.label)), { title: o.title });
  const code = html`<div class="dv-code"><${CodeArea} value=${src} onInput=${setSrc} error=${line} areaRef=${ta} label="外掛程式" min=${20} /></div>`, tries = m && [['node', m.nodes], ['tool', m.tools], ['command', m.commands]].flatMap(([k, l]) => (l || []).map((p) => [k, p]));
  const out = html`<div class="dv-out xs">${errs.length > 0 && html`<${Note} tone="bad"><b>說明書要改一下</b><ul>${errs.slice(0, 6).map((e, i) => html`<li key=${i}>${e}</li>`)}</ul></${Note}>`}${m ? html`<${Looks} key=${pack.hash + net} pack=${pack} run=${live?.run} pick=${pick} onPick=${setPick} size=${size} onSize=${setSize} />${live && tries.map(([k, p]) => html`<${TryPart} key=${k + p.id} kind=${k} p=${p} run=${live.run} />`)}` : !errs.length && html`<${Skeleton} lines=${5} />`}
    <section class="dv-log"><header><h3>訊息</h3>${m?.permissions.some((p) => p.id.startsWith('net:')) && html`<${Btn} size="s" kind="plain" icon=${net ? 'wifi' : 'wifi-off'} onClick=${() => setNet(!net)}>${net ? '預覽會連網' : '預覽不連網'}</${Btn}>`}${logs.length > 0 && html`<${Btn} size="s" kind="plain" onClick=${() => setLogs([])}>清掉</${Btn}>`}</header>${logs.length ? html`<ol>${logs.map((l) => html`<li key=${l.id} class=${l.level === 'error' ? 'is-bad' : l.level === 'warn' ? 'is-warn' : ''}>${LEVEL[l.level] && html`<${Icon} n=${LEVEL[l.level]} size=${15} />`}<span>${l.text}</span>${l.line > 0 && html`<button type="button" onClick=${() => { setSide('code'); setTimeout(() => focusLine(ta.current, l.line), 30); }}>第 ${l.line} 行</button>`}</li>`)}</ol>` : html`<p>${m ? '跑起來了，沒有錯誤。console.log 印的字會出現在這裡。' : '改好就會重跑。'}</p>`}</section></div>`;
  return html`<${Page} class="dv dv-studio" title=${o.title} wide flush=${!narrow} back=${() => pane.go('#/dev')} actions=${html`<${Btn} kind="primary" disabled=${!m || errs.length > 0} onClick=${put}>${had ? '更新裝好的' : '裝起來'}</${Btn}><${IconBtn} n="ellipsis" label="更多" onClick=${more} />`} tabs=${narrow && html`<${Seg} label="看哪一邊" value=${side} onChange=${setSide} options=${[{ v: 'code', label: '程式' }, { v: 'out', label: logs.some((l) => l.level === 'error') || errs.length ? '預覽・有錯' : '預覽' }]} />`}>${narrow ? (side === 'code' ? code : out) : html`<div class="dv-split">${code}${out}</div>`}</${Page}>`;
}
