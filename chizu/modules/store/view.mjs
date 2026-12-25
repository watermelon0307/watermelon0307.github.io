// 擴充商店：外掛、小工具、主題。附的東西全在這個網站裡，加入時不連到別的地方；要連外、要看內容的，加入前先寫清楚。
import { html, useState, useEffect, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { widgetList, modules, moduleList, regSig } from '../../core/registry.mjs';
import { usePane, go } from '../../core/router.mjs';
import { allThemes, themeNow, pickTheme } from '../../core/theme.mjs';
import { themeFrom } from '../../core/color.mjs';
import { Page, Btn, IconBtn, Icon, Seg, Search, Toggle, Note, Empty, Tile, Section, Guard, Skeleton, cx, sheet, menu, toast, download, pickFiles, useFileDrop, loadCSS } from '../../core/ui.mjs';
import { Mini } from '../../core/ui/look.mjs';
import { SchemaForm } from '../../core/ui/toolform.mjs';
import { PERM, installed, live, specOf, install, uninstall, approve, setPluginOn, readSpec, packSpec, perform, needBuilt, built } from '../../core/plugins.mjs';
import { currentLayout, saveLayout } from '../today/layout.mjs';
import { saveTheme, readPack as readLook, applyPack } from '../themes/tools.mjs';
import { readPack as readTpl, addPack } from '../templates/data.mjs';
import { THEMES } from './catalog.mjs';

const TABS = [['', '外掛'], ['widgets', '小工具'], ['themes', '主題']];
export default function Store({ path }) {
  regSig.value; const pane = usePane(), tab = TABS.some(([v]) => v && v === path[0]) ? path[0] : '', box = useRef(), [q, setQ] = useState(''); useFileDrop(box, { onFiles: (f) => take(f[0]) });
  useEffect(() => { needBuilt(); }, []); useEffect(() => { if (path[0] && !tab) { const o = store.peek(path[0]); needBuilt().then((l) => { const p = o ? specOf(o) : l.find((x) => x.id === path[0]); if (p) openPlugin(p, o); pane.go('#/store', { replace: true }); }); } }, [path[0]]);
  return html`<${Page} title="擴充商店" class="st" actions=${pane.size === 'narrow' ? html`<${IconBtn} n="file-plus" label="從檔案加入" onClick=${fromFile} />` : html`<${Btn} icon="file-plus" onClick=${fromFile}>從檔案加入</${Btn}>`} more=${[{ label: '自己寫一個', icon: 'code', run: () => go('#/dev/plugins') }]} tabs=${html`<div class="st-tabs"><${Seg} label="看哪一種" value=${tab} onChange=${(v) => { setQ(''); pane.go('#/store' + (v ? '/' + v : ''), { replace: true }); }} options=${TABS.map(([v, label]) => ({ v, label }))} />${tab !== 'themes' && html`<${Search} value=${q} onInput=${setQ} placeholder=${tab ? '找小工具' : '找外掛'} />`}</div>`}><div ref=${box}>${tab === 'widgets' ? html`<${Widgets} q=${q} />` : tab === 'themes' ? html`<${Themes} />` : html`<${Plugins} q=${q} />`}</div></${Page}>`;
}

// ---------- 外掛 ----------
const about = (p) => [p.hosts?.length && `會連到 ${p.hosts.join('、')}`, p.perms.includes('write') ? '會改你的內容' : p.perms.includes('read') && '會看你的內容'].filter(Boolean).join('，') || '不看內容、不連外', STATE = { ask: '內容有變，要重新答應', gone: '商店裡沒有這個了', off: '關著' };
function Plugins({ q }) {
  const my = installed().filter((o) => o.ref || o.spec), st = live.value, s = q.trim().toLowerCase(), hit = (p) => !s || [p.name, p.desc, ...(p.actions || []).map((x) => x.title), ...(p.widgets || []).map((x) => x.title)].join(' ').toLowerCase().includes(s), has = new Set(my.map((o) => o.ref)), own = my.filter((o) => { const p = specOf(o); return p ? hit(p) : !s; }), rest = built.value.filter((p) => !has.has(p.id) && hit(p));
  return html`${own.length > 0 && html`<${Section} title="裝好的"><ul class="st-own">${own.map((o) => { const p = specOf(o), w = st.get(o.id); return html`<li key=${o.id}><button type="button" onClick=${() => openPlugin(p, o)}><${Tile} n=${o.icon || p?.icon} tone=${p?.tint} size=${36} /><span><b>${o.title}</b><small class=${cx((w === 'ask' || w === 'gone') && 'is-warn')}>${STATE[w] || p?.desc}</small></span></button>${w === 'ask' ? html`<${Btn} size="s" onClick=${() => openPlugin(p, o)}>看一下</${Btn}>` : p && html`<${Toggle} on=${o.on} label=${`打開「${o.title}」`} onChange=${(v) => setPluginOn(o, v)} />`}</li>`; })}</ul></${Section}>`}
    ${rest.length > 0 && html`<${Section} title=${own.length ? '還可以加' : ''}><div class="st-grid">${rest.map((p) => html`<article key=${p.id}><button type="button" onClick=${() => openPlugin(p)} aria-label=${`看「${p.name}」`}><${Tile} n=${p.icon} tone=${p.tint} /><b>${p.name}</b><p>${p.desc}</p><small>${about(p)}</small></button></article>`)}</div></${Section}>`}
    ${!own.length && !rest.length && s && html`<${Empty} small title=${`沒有「${q}」`} text="可以自己寫一個，或從檔案加入。" action=${html`<${Btn} onClick=${() => go('#/dev/plugins')}>自己寫一個</${Btn}>`} />`}`;
}
/** 看一個外掛：做什麼、要什麼權限、設定。o 是裝好的那一份 */
export const openPlugin = (p, o) => sheet(({ close }) => html`<${Detail} p0=${p} id=${o?.id} close=${close} />`, { title: p?.name || o?.title, sub: p ? [p.author, '版本 ' + p.version].filter(Boolean).join('・') : '', size: 'm' });
function Detail({ p0, id, close }) {
  const [oid, setId] = useState(id), o = oid && store.get(oid), p = (o && specOf(o)) || p0, w = o && live.value.get(o.id), [code, setCode] = useState(false), [busy, setBusy] = useState(false), on = w === 'on', L = currentLayout(), key = o && 'x_' + (o.ref || o.id).replace(/[^\w]/g, '_');
  const add = async () => { setBusy(true); try { const n = o ? (await approve(o), o.id) : await install(p.id ? { ref: p.id } : { spec: p }); setId(n); toast(`「${p.name}」可以用了`, { tone: 'ok' }); } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false); };
  if (!p) return html`<div class="st-d"><p>這個外掛是商店附的，但這個版本裡已經沒有它了。</p><footer class="cz-out-f"><${Btn} onClick=${() => { uninstall(o); close(); }}>拿掉</${Btn}></footer></div>`;
  return html`<div class="st-d"><header><${Tile} n=${p.icon} tone=${p.tint} size=${52} /><p>${p.desc}</p></header>
    ${w === 'ask' && html`<${Note} tone="warn">這個外掛的內容和你上次答應的不一樣了，先停用著。看過下面的權限再決定。</${Note}>`}
    <section><h4>它可以做什麼</h4><ul class="st-perm">${p.perms.map((k) => html`<li key=${k}><${Icon} n=${{ read: 'eye', write: 'pencil-simple', net: 'globe' }[k]} /><span><b>${PERM[k][0]}</b><small>${k === 'net' ? `只能連到 ${p.hosts.join('、')}` : PERM[k][1]}</small></span></li>`)}${!p.perms.length && html`<li><${Icon} n="shield-check" /><span><b>不看內容，也不連外</b></span></li>`}</ul>${p.perms.includes('read') && p.perms.includes('net') && html`<${Note} tone="warn">它看得到你的內容，也能連到外面，所以有能力把內容送出去。信得過寫的人再加。</${Note}>`}</section>
    <section><h4>裡面有</h4><ul class="st-in">${(p.actions || []).map((x) => html`<li key=${x.id}><${Icon} n=${x.icon || 'zap'} /><span><b>${x.title}</b><small>${x.say?.[0] ? `跟芝芝說「${x.say.find((t) => !t.includes('{')) || x.say[0].replace(/\{(\w+)\}/g, (_, n) => x.params?.properties?.[n]?.default ?? '…')}」也可以` : x.desc}</small></span>${on && html`<${Btn} size="s" onClick=${() => perform(o, x)}>試試看</${Btn}>`}</li>`)}${(p.widgets || []).map((x) => { const wid = `${key}.${x.id}`, has = o && L.items.some((i) => i.id === wid); return html`<li key=${x.id}><${Icon} n="layout-dashboard" /><span><b>${x.title}</b><small>${x.desc || '首頁小工具'}</small></span>${on && html`<${Btn} size="s" icon=${has ? 'check' : undefined} onClick=${() => put(wid, x.sizes, has)}>${has ? '在首頁' : '放到首頁'}</${Btn}>`}</li>`; })}</ul></section>
    ${on && p.opts && html`<section><h4>設定</h4><${SchemaForm} schema=${p.opts} value=${{ ...Object.fromEntries(Object.entries(p.opts.properties).filter(([, s]) => s.default !== undefined).map(([k, s]) => [k, s.default])), ...o.opts }} onChange=${(v) => store.update(o.id, { opts: v }, { label: `改「${p.name}」的設定`, merge: 'opts' })} /></section>`}
    ${code && html`<section class="st-code"><h4>程式</h4>${[p.lib && ['共用', p.lib], ...(p.actions || []).map((x) => [x.title, x.code]), ...(p.widgets || []).map((x) => [x.title, x.code])].filter(Boolean).map(([t, c]) => html`<details key=${t}><summary>${t}</summary><pre>${c}</pre></details>`)}</section>`}
    <footer class="cz-out-f">${on ? html`<${Btn} icon="trash" onClick=${async () => { await uninstall(o); toast(`「${p.name}」拿掉了`, { undo: true }); close(); }}>拿掉</${Btn}>` : html`<${Btn} kind="primary" busy=${busy} onClick=${add}>${w === 'ask' ? '答應並繼續用' : w === 'off' ? '打開' : '加入'}</${Btn}>`}<span class="sp" /><${IconBtn} n="dots-three" label="更多" onClick=${(e) => menu(e.currentTarget, [{ label: code ? '收起程式' : '看程式', icon: 'code', run: () => setCode(!code) }, { label: '拿去改成自己的', icon: 'copy', run: async () => { close(); const m = await import('../dev/plugins.mjs'); m.fork(p); } }, { label: '存成檔案', icon: 'export', run: () => download(packSpec({ ...p, id: undefined }), p.name + '.chizu-plugin.json', 'application/json') }, o && !on && { label: '拿掉', icon: 'trash', danger: true, run: () => { uninstall(o); close(); } }].filter(Boolean))} /></footer></div>`;
}
const put = (id, sizes = ['m'], has) => { const L = currentLayout(); saveLayout(L.id, (l) => ({ items: has ? l.items.filter((i) => i.id !== id) : [...l.items.filter((i) => i.id !== id), { id, size: sizes.includes('m') ? 'm' : sizes[0] }] })); toast(has ? '從首頁拿掉了' : `放到首頁「${L.name}」了`, { action: { label: '去看看', run: () => go('#/today') } }); };

// ---------- 小工具：直接用你的資料畫出來 ----------
function Widgets({ q }) {
  loadCSS(new URL('../today/style.css', import.meta.url).href); const L = currentLayout(), has = new Set(L.items.map((i) => i.id)), s = q.trim().toLowerCase(), order = moduleList().map((m) => m.id), list = widgetList().filter((w) => !s || [w.title, w.desc, modules.get(w.module)?.name].join(' ').toLowerCase().includes(s)).sort((a, b) => (a.plugin ? -1 : order.indexOf(a.module)) - (b.plugin ? -1 : order.indexOf(b.module)));
  return html`<p class="cz-dim st-hint">用你現在的內容畫的。加了會放到首頁的「${L.name}」版面。</p><div class="st-ws">${list.map((w) => html`<article key=${w.id}><${Peek} w=${w} /><footer><span><b>${w.title}</b><small>${modules.get(w.module)?.name || '外掛'}</small></span><${Btn} size="s" icon=${has.has(w.id) ? 'check' : 'plus'} aria-label=${`${has.has(w.id) ? '拿掉' : '放上'}「${w.title}」`} onClick=${() => put(w.id, w.sizes, has.has(w.id))}>${has.has(w.id) ? '在首頁' : '放上'}</${Btn}></footer></article>`)}</div>${!list.length && html`<${Empty} small title=${`沒有「${q}」`} />`}`;
}
function Peek({ w }) {
  const r = useRef(), [V, set] = useState(null); useEffect(() => { let on = true; const io = new IntersectionObserver((e) => { if (!e.some((x) => x.isIntersecting)) return; io.disconnect(); w.load().then((m) => on && set({ C: m.default || m }), () => on && set({ bad: true })); }, { rootMargin: '300px' }); io.observe(r.current); return () => { on = false; io.disconnect(); }; }, [w.id]);
  return html`<div class="st-peek td-w" ref=${r} inert><div class="td-c">${V?.C ? html`<${Guard} name=${w.title}><${V.C} size=${w.sizes.includes('m') ? 'm' : w.sizes[0]} cfg=${{}} setCfg=${() => {}} title=${w.title} /></${Guard}>` : html`<div class="td-b">${V?.bad ? html`<p class="cz-dim">畫不出來</p>` : html`<${Skeleton} lines=${3} />`}</div>`}</div></div>`;
}

// ---------- 主題 ----------
function Themes() {
  const now = themeNow.value, mine = settings.get('theme.mine', []), all = allThemes();
  return html`<div class="st-th">${THEMES.map(([id, name, desc, c]) => { const got = mine.find((t) => t.from === 'store:' + id), k = got?.k || themeFrom(c), on = got && now === got.id && all.some((t) => t.id === got.id); return html`<article key=${id} class=${cx(on && 'is-on')}><button type="button" aria-label=${`換成「${name}」`} aria-pressed=${on} onClick=${() => { const old = now, t = got || saveTheme({ name, desc, k, from: 'store:' + id }, { use: false }); pickTheme(t.id); toast(`換成「${name}」`, { action: { label: '換回去', run: () => pickTheme(old) } }); }}><${Mini} id="store" t=${{ k }} /><span><b>${on && html`<${Icon} n="check" />`}${name}</b><small>${desc}</small></span></button></article>`; })}</div><p class="st-hint cz-dim">換過的會留在主題工坊，可以再改顏色。</p><${Btn} icon="palette" onClick=${() => go('#/themes')}>去主題工坊</${Btn}>`;
}

// ---------- 檔案：外掛、外觀、模板都收 ----------
export async function fromFile() { const f = (await pickFiles({ accept: '.json,application/json' }))?.[0]; if (f) take(f); }
async function take(f) {
  try {
    if (f.size > 5e6) throw new Error('檔案太大了，外掛和主題不會超過 5 MB。'); const s = await f.text(); let j; try { j = JSON.parse(s); } catch { throw new Error('讀不懂這個檔案，內容不是 JSON。'); }
    if (j?.type === 'plugin') return openPlugin(readSpec(j)); if (j?.type === 'templates') { const l = readTpl(s); addPack(l); return toast(`加進了 ${l.length} 個模板`, { undo: true }); }
    if (j?.chizu === 'look') { const p = readLook(j), old = themeNow.peek(); await applyPack(p); return toast(`換成「${p.name}」`, { action: { label: '換回去', run: () => pickTheme(old) } }); } throw new Error('這不是芝芝的外掛、外觀或模板檔。');
  } catch (e) { toast(e.message, { tone: 'bad' }); }
}
