// 每張圖共用的外框：標題、單位、圖例、提示、表格檢視、空狀態、載入中、錯誤、鍵盤與報讀。
// 圖表檔只要回答「畫面長怎樣（draw）」和「表格長怎樣（table）」，其餘都在這裡。
import { html, h, Component, useRef, useState, useEffect, useLayoutEffect, useId, useSignal, signal } from '../core/lib.mjs';
import { useTheme, useWidth, useStyles, paint, lineColor, rootScale, VEIL } from './theme.mjs';
import { usePointer, walk } from './input.mjs';
import { clamp } from './scale.mjs';

const SPRITE = new URL('../icons/sprite.svg', import.meta.url).href;
export const Icon = ({ name, cls = '' }) => html`<svg class=${'cht-ic ' + cls} width="18" height="18" aria-hidden="true" focusable="false"><use href=${SPRITE + '#' + name} /></svg>`;

const FONT = { s: 12, m: 13, l: 18 };
export const fontSize = (size) => Math.round((typeof size === 'number' ? size : FONT[size] || FONT.m) * rootScale() * 2) / 2;
/** 字放大時圖也跟著長高，線和長條才不會被字擠扁 */
export const roomy = (height, fs) => Math.round(height * Math.max(1, fs / FONT.m));

/** 全部圖表的偏好（無障礙設定用）：chartPrefs.value = { texture: true } 會讓色塊疊上斜紋，不靠顏色也分得開。 */
export const chartPrefs = signal({ texture: false });

// 屬性沒變就不重畫：儀表板上別的地方更新時，幾十張圖不用跟著重算
export function memo(render) {
  return class extends Component {
    shouldComponentUpdate(next) {
      const a = this.props, keys = Object.keys(next);
      return keys.length !== Object.keys(a).length || keys.some((k) => a[k] !== next[k]);
    }
    render(props) { return h(render, props); }
  };
}

const cls = (...a) => a.filter(Boolean).join(' ');

// 顏色跟著項目走，不跟著名次走：同一張圖換月份、重新排序時，「交通」永遠是同一個顏色
export function useSlots() {
  const seen = useRef(new Map());
  return (list) => {
    const m = seen.current, names = new Set(list.map((d) => d.id));
    if (m.size > 200) m.clear();
    return list.map((d) => {
      if (d.color || d.slot === -1) return d;
      const used = new Set([...m].filter(([k]) => names.has(k) && k !== d.id).map(([, v]) => v));
      if (!m.has(d.id) || used.has(m.get(d.id))) { let k = 0; while (used.has(k) && k < 8) k++; m.set(d.id, k < 8 ? k : -1); }
      return { ...d, slot: m.get(d.id) };
    });
  };
}

/* ---- 圖例 ---- */

const SHAPE = {
  circle: 'M12 7a5 5 0 1 1-10 0a5 5 0 0 1 10 0Z', square: 'M2.6 2.6h8.8v8.8H2.6Z', triangle: 'M7 1.8 12.6 11.6H1.4Z', diamond: 'M7 .9 13.1 7 7 13.1.9 7Z',
  down: 'M7 12.2 1.4 2.4H12.6Z', cross: 'M5 1.6h4V5h3.4v4H9v3.4H5V9H1.6V5H5Z'
};
export const SHAPES = Object.keys(SHAPE);

export function Swatch({ mark = 'rect', color, off }) {
  const fill = off ? 'none' : color, edge = off ? 'currentColor' : 'none';
  if (mark === 'line' || mark === 'dash') return html`<svg class="cht-swatch line" width="18" height="14" viewBox="0 0 18 14" aria-hidden="true"><path d="M2 7H16" stroke=${off ? 'currentColor' : color} stroke-width="2.5" stroke-linecap="round" stroke-dasharray=${mark === 'dash' ? '4 4' : undefined} opacity=${off ? 0.45 : 1} /></svg>`;
  if (SHAPE[mark]) return html`<svg class="cht-swatch" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d=${SHAPE[mark]} fill=${fill} stroke=${edge} stroke-opacity=".5" /></svg>`;
  return html`<svg class="cht-swatch" width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><rect x="2" y="2" width="10" height="10" rx="3" fill=${fill} stroke=${edge} stroke-opacity=".5" /></svg>`;
}

function Legend({ items, hidden, onToggle, onSolo, color }) {
  return html`<div class="cht-legend" role="group" aria-label="圖例，按一下可以隱藏或顯示">
    ${items.map((s) => {
      const off = hidden.has(s.id);
      return html`<button key=${s.id} type="button" class="cht-key" aria-pressed=${String(!off)} title=${off ? '顯示' : '隱藏；連按兩下只看這個'} onClick=${() => onToggle(s.id)} onDblClick=${() => onSolo(s.id)}>
        <${Swatch} mark=${s.mark} color=${color(s)} off=${off} /><span>${s.name}</span></button>`;
    })}
  </div>`;
}

/* ---- 表格檢視 ---- */

async function copyText(text) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* 沒有權限或不是安全連線，改用選取複製 */ }
  const t = document.createElement('textarea');
  t.value = text;
  t.style.cssText = 'position:fixed;opacity:0';
  document.body.appendChild(t);
  t.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { /* 真的不能複製 */ }
  t.remove();
  return ok;
}

// 貼到試算表要能算，所以複製原始數字，不是「1.2 萬」
const toTSV = ({ head, rows, raw }) => [head.map((c) => c.text ?? c), ...(raw || rows)].map((r) => r.map((c) => (c == null ? '' : String(c).replace(/[\t\n]/g, ' '))).join('\t')).join('\n');

function CopyButton({ data }) {
  const [said, say] = useState('');
  useEffect(() => { if (!said) return undefined; const t = setTimeout(() => say(''), 1800); return () => clearTimeout(t); }, [said]);
  return html`<button type="button" class="cht-btn" aria-label="複製表格" title="複製表格" onClick=${async () => say((await copyText(toTSV(data()))) ? '已複製' : '這個瀏覽器不讓網頁複製，請直接選取表格')}>
    <${Icon} name=${said === '已複製' ? 'check' : 'copy'} />${said && html`<span class="cht-said">${said}</span>`}</button><span class="cht-sr" role="status">${said}</span>`;
}

const PAGE = 200;
function TableView({ data, label }) {
  const [n, more] = useState(PAGE), { head, rows, note } = data;
  return html`<div class="cht-table" tabindex="0" role="region" aria-label=${label + '，表格'}>
    <table>
      <thead><tr>${head.map((c, i) => html`<th key=${i} scope="col" class=${i ? 'fig' : ''}>${c.text ?? c}</th>`)}</tr></thead>
      <tbody>${rows.slice(0, n).map((r, i) => html`<tr key=${i}>${r.map((c, j) => (j ? html`<td key=${j} class="fig">${c}</td>` : html`<th key=${j} scope="row">${c}</th>`))}</tr>`)}</tbody>
    </table>
    ${rows.length > n && html`<button type="button" class="cht-more" onClick=${() => more(n + PAGE)}>再看 ${Math.min(PAGE, rows.length - n)} 筆（共 ${rows.length} 筆）</button>`}
    ${note && html`<p class="cht-tnote">${note}</p>`}
  </div>`;
}

/* ---- 沒資料、載入中、出錯 ---- */

// 空狀態放這種圖自己的線條圖示，看得出這裡之後會長出什麼
const KIND_ICON = { line: 'chart-line', bar: 'chart-column', area: 'trending-up', donut: 'chart-pie', heatmap: 'layout-grid', radar: 'radar', scatter: 'chart-scatter', treemap: 'layout-dashboard', funnel: 'funnel', sankey: 'workflow', gauge: 'gauge', wheel: 'clock' };

function Blank({ value, kind }) {
  const e = typeof value === 'string' ? { title: value } : value || {};
  return html`<div class="cht-blank"><${Icon} name=${KIND_ICON[kind] || 'chart-column'} cls="big" /><p class="t">${e.title || '這裡還沒有資料'}</p><p class="h">${e.hint ?? (e.title ? '' : '有紀錄之後，圖會畫在這裡。')}</p>
    ${e.action && html`<button type="button" class="cht-act" onClick=${e.action.onClick}>${e.action.label}</button>`}</div>`;
}

const Skeleton = () => html`<div class="cht-skel" role="status"><span class="cht-sr">載入中</span>${[46, 72, 38, 88, 60, 78, 52].map((v, i) => html`<i key=${i} style=${{ height: v + '%' }} />`)}</div>`;

function Broken({ value }) {
  const e = typeof value === 'string' ? { text: value } : value, act = e.action || (e.onRetry && { label: '再試一次', onClick: e.onRetry });
  return html`<div class="cht-blank" role="alert"><${Icon} name="circle-alert" cls="big bad" /><p class="t">${e.title || '這張圖畫不出來'}</p><p class="h">${e.text}</p>
    ${act && html`<button type="button" class="cht-act" onClick=${act.onClick}>${act.label}</button>`}</div>`;
}

/* ---- 圖面 ---- */

const Layer = ({ scene, active, part }) => { const a = active.value, f = a && scene.focus(a.key); return f?.[part] ? html`<g data-cht-skip>${f[part]}</g>` : null; };

// 提示永遠留在圖的寬度內；手指會擋住，所以觸控時放到最上面
function place(tip, f, by, W, H) {
  const w = tip.offsetWidth, ht = tip.offsetHeight;
  let x, y;
  if (by === 'touch' || f.side !== 'x') {
    x = f.x - w / 2;
    y = by === 'touch' && f.side === 'x' ? -ht * 0.35 : f.y - ht - (by === 'touch' ? 22 : 12);
    if (y < -ht * 0.8) y = Math.min(f.y + (f.below ?? 14), H - ht * 0.4);
  } else {
    x = f.x + 14 + w <= W ? f.x + 14 : f.x - 14 - w;
    y = clamp(f.y - ht / 2, 0, Math.max(0, H - ht));
  }
  tip.style.transform = `translate(${Math.round(clamp(x, 0, Math.max(0, W - w)))}px, ${Math.round(y)}px)`;
}

function Tip({ scene, active, W, H }) {
  const ref = useRef(), a = active.value, f = a && scene.focus(a.key);
  useLayoutEffect(() => { if (ref.current && f) place(ref.current, f, a.by, W, H); });
  if (!f || f.quiet || !(f.rows?.length || f.title)) return null;
  return html`<div class="cht-tip" ref=${ref} aria-hidden="true" style=${{ maxWidth: Math.min(280, W) + 'px' }}>
    ${f.title && html`<p class="t">${f.title}</p>`}
    ${f.rows?.map((r, i) => html`<p class=${cls('r', r.dim && 'dim')} key=${i}>${r.color ? html`<i class=${'k ' + (r.mark || 'rect')} style=${{ background: r.color }} />` : html`<i class="k none" />`}<span>${r.name}</span><b>${r.value}</b></p>`)}
    ${f.note && html`<p class="n">${f.note}</p>`}
  </div>`;
}

const Say = ({ scene, active }) => { const a = active.value; return html`<span class="cht-sr" role="status" aria-live="polite">${a?.by === 'key' ? scene.focus(a.key)?.text : ''}</span>`; };

function Canvas({ paint: draw, W, H, theme }) {
  const ref = useRef();
  useLayoutEffect(() => {
    const c = ref.current, k = Math.min(3, globalThis.devicePixelRatio || 1), g = c.getContext('2d');
    c.width = Math.round(W * k); c.height = Math.round(H * k);
    g.setTransform(k, 0, 0, k, 0, 0);
    g.clearRect(0, 0, W, H);
    draw(g);
  }, [draw, W, H, theme.key]);
  return html`<canvas ref=${ref} class="cht-canvas" style=${{ width: W + 'px', height: H + 'px' }} aria-hidden="true" />`;
}

// 斜紋：同色系深一階的線，相鄰的色塊方向相反，黑白列印或完全分不出顏色時也看得出分界
const Texture = ({ patterns, tone }) => html`<defs>${[...patterns].map(([id, { c, turn }]) => html`<pattern key=${id} id=${id} width="7" height="7" patternUnits="userSpaceOnUse" patternTransform=${`rotate(${turn})`}><rect width="7" height="7" fill=${c} /><path d="M0 3.5H7" stroke=${tone === 'dark' ? '#fff' : '#302c28'} stroke-opacity=".34" stroke-width="1.8" /></pattern>`)}</defs>`;

function Plot({ scene, active, patterns, W, H, theme, name, label, onPick, view, still }) {
  const ref = useRef(), hint = useId();
  const pick = (key, e) => { const f = scene.focus(key); if (f) { f.pick?.(e); onPick?.(f.datum, e); } };
  usePointer(ref, () => ({ scene, active, W, H, pick }));
  // 用鍵盤移進來就直接報最後一筆（通常是最近的），不用先猜要按哪個鍵
  const onFocus = (e) => { if (active.peek() || !scene.keys.length) return; let kb = true; try { kb = e.currentTarget.matches(':focus-visible'); } catch { /* 太舊的瀏覽器就當作是鍵盤 */ } if (kb) active.value = { key: scene.first ?? scene.keys[scene.keys.length - 1], by: 'key' }; };
  const hidden = view === 'table';
  return html`<div class=${cls('cht-plot', scene.pickable && 'pick', still && 'still')} ref=${ref} style=${{ height: H + 'px' }} tabindex=${hidden || !scene.keys.length ? -1 : 0} role="application" aria-roledescription=${name} aria-label=${label} aria-describedby=${hint}
    onKeyDown=${(e) => walk(e, { scene, active, pick })} onFocus=${onFocus} onBlur=${() => { if (active.peek()?.by === 'key') active.value = null; }}>
    <span id=${hint} hidden>用方向鍵看每一筆的數字，Esc 收起；想看全部數字可以切換成表格。</span>
    ${scene.canvas && html`<${Canvas} paint=${scene.canvas} W=${W} H=${H} theme=${theme} />`}
    <svg class="cht-svg" width=${W} height=${H} viewBox=${`0 0 ${W} ${H}`} aria-hidden="true" focusable="false">
      ${patterns.size > 0 && html`<${Texture} patterns=${patterns} tone=${theme.tone} />`}<${Layer} scene=${scene} active=${active} part="under" />${scene.svg}<${Layer} scene=${scene} active=${active} part="over" />
    </svg>
    <${Tip} scene=${scene} active=${active} W=${W} H=${H} /><${Say} scene=${scene} active=${active} />
  </div>`;
}

/**
 * p：使用者給圖表的屬性。items：圖例 [{ id, name, slot, color?, mark }]。
 * axisUnit：單位已經寫在數值軸上；要畫了才知道有沒有軸的，由 scene.unitShown 決定。above：圖的上方多放一塊（樹圖的「全部 › 吃飯」）。
 * draw(ctx) → scene：{ svg, canvas?, height?, keys, hit(x, y), move?, focus(key), pickable? }
 *   focus(key) → { x, y, side:'x'|'top', title, rows:[{ color, mark, name, value }], note, under, over, text, datum }
 * table(ctx) → { head, rows, raw?, note? }
 * aside：{ width(總寬, 量字寬, 字級) → 右側欄寬或 0（0 就排在圖下面）, main 圖本身最寬多少, view(ctx, 這一欄的寬) }，圓環圖的清單用。
 */
export function Frame({ p, kind, name, items = [], empty = false, height = 220, draw, table, summary = '', legend = items.length > 1, note, above, aside, axisUnit = false }) {
  const root = useRef(), main = useRef(), id = 'cht' + useId().replace(/\W/g, '');
  useStyles();
  const theme = useTheme(root, p.tone), full = useWidth(main), active = useSignal(null), fs = fontSize(p.textSize);
  const [hidden, setHidden] = useState(() => new Set(p.hidden || [])), [view, setView] = useState(p.view === 'table' ? 'table' : 'chart');
  const state = p.error ? 'error' : empty ? (p.loading ? 'loading' : 'empty') : 'ready';
  // 沒東西可畫時不留清單那一欄，說明文字才會在正中間
  const side = aside && full && theme && state === 'ready' ? aside.width(full, (t, px = fs, weight = 400) => theme.width(t, px, weight), fs) : 0, W = side ? Math.min(aside.main || Infinity, full - side - 24) : full;
  const H = p.height || (typeof height === 'function' ? height(W || 320, theme) : height);
  const texture = !!(p.texture ?? chartPrefs.value.texture) || (typeof matchMedia === 'function' && matchMedia('(forced-colors: active)').matches);
  const color = (s, thin) => (!theme ? '#0000' : s.color ? (thin ? lineColor : paint)(theme, s.color, root.current) : s.slot >= 0 ? theme.colors[s.slot % 8] : theme.mute);
  const change = (set) => { setHidden(set); active.value = null; p.onHide?.([...set]); };
  const toggle = (k) => { const s = new Set(hidden); if (!s.delete(k)) s.add(k); change(s); };
  const solo = (k) => { const others = items.filter((s) => s.id !== k).map((s) => s.id), alone = !hidden.has(k) && others.every((o) => hidden.has(o)); change(new Set(alone ? [] : others)); };

  const ready = state === 'ready' && theme && W > 0;
  const patterns = new Map();
  const fill = (c, i = 0) => { if (!texture) return c; const key = `${id}-t${i % 2}${c.slice(1)}`; patterns.set(key, { c, turn: i % 2 ? 135 : 45 }); return `url(#${key})`; };
  const ctx = ready && { W, H, fill, fs, theme, hidden, id, texture, color, phone: W < 480, root: root.current, active, width: (t, px = fs, weight = 400) => theme.width(t, px, weight), hero: theme.hero, toggle };
  const gone = items.length > 0 && items.every((s) => hidden.has(s.id));
  const scene = ready && !gone ? draw(ctx) : null, PH = scene?.height || H, label = [p.title, name, summary].filter(Boolean).join('，');
  const getTable = () => table(ctx || { hidden, fs, W, H, theme });
  // 有數值軸的圖把單位寫在最上面那格刻度，這裡就不重複
  const sub = [p.subtitle, p.unit && !(scene?.unitShown ?? axisUnit) ? '單位：' + p.unit : ''].filter(Boolean).join('　');
  const canTable = state === 'ready' && table && p.table !== false;

  return html`<figure class=${cls('cht', 'cht-chart', p.class)} ref=${root} data-kind=${kind} data-tone=${theme?.tone} data-view=${view} data-busy=${p.loading && state === 'ready' ? '' : undefined} style=${{ opacity: VEIL, ...theme?.vars, '--cht-fs': fs + 'px', ...p.style }}>
    ${(p.title || sub || canTable) && !p.bare && html`<figcaption class="cht-head">
      <div class="cht-cap">${p.title && html`<strong class="cht-title">${p.title}</strong>`}${sub && html`<span class="cht-sub">${sub}</span>`}</div>
      <div class="cht-tools">${p.tools}${canTable && view === 'table' && html`<${CopyButton} data=${getTable} />`}
        ${canTable && html`<button type="button" class="cht-btn" aria-pressed=${String(view === 'table')} title=${view === 'table' ? '看圖' : '看表格'} aria-label=${view === 'table' ? '看圖' : '看表格'} onClick=${() => { active.value = null; setView(view === 'table' ? 'chart' : 'table'); }}><${Icon} name=${view === 'table' ? 'chart-column' : 'table'} /></button>`}</div>
    </figcaption>`}
    ${legend && p.legend !== false && state === 'ready' && html`<${Legend} items=${items} hidden=${hidden} onToggle=${toggle} onSolo=${solo} color=${(s) => color(s, s.mark === 'line' || s.mark === 'dash')} />`}
    ${above && state === 'ready' && view === 'chart' && above}
    <div class=${cls('cht-main', side && 'split')} ref=${main}><div class="cht-body" style=${{ minHeight: PH + 'px', width: side ? W + 'px' : undefined }}>
      ${scene && html`<${Plot} scene=${{ ...scene, pickable: !!p.onPick || scene.pickable }} active=${active} patterns=${patterns} W=${W} H=${PH} theme=${theme} name=${name} label=${label} onPick=${p.onPick} view=${view} still=${p.animate === false} />`}
      ${ready && gone && html`<div class="cht-blank"><p class="t">全部都隱藏了</p><button type="button" class="cht-act" onClick=${() => change(new Set())}>全部顯示</button></div>`}
      ${view === 'table' && canTable && html`<${TableView} data=${getTable()} label=${p.title || name} />`}
      ${state === 'empty' && html`<${Blank} value=${p.empty} kind=${kind} />`}${state === 'loading' && html`<${Skeleton} />`}${state === 'error' && html`<${Broken} value=${p.error} />`}
    </div>${aside && ready && html`<div class="cht-side" style=${{ width: side ? side + 'px' : undefined }}>${aside.view(ctx, side || full)}</div>`}</div>
    ${(note || p.note) && state === 'ready' && html`<p class="cht-note">${[note, p.note].filter(Boolean).join('　')}</p>`}
  </figure>`;
}
