// 右邊的面板（手機在下面）：調整、來源與筆記、顏色。圖一直看得到，邊調邊看。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { Btn, IconBtn, Icon, Field, Input, Area, Seg, Slider, Stepper, Toggle, useAsync, copyText, toast } from '../../core/ui.mjs';
import { settings } from '../../core/settings.mjs';
import { colorsOf, nameOf } from '../../core/color.mjs';
import { STEPS, GRIDS, adjOf, plain } from './adjust.mjs';
import { cropped } from './soft.mjs';
import { palettes, savePalette, dropPalette } from './data.mjs';

const TITLES = { adjust: '調整', info: '這張圖', colors: '顏色' };

export function Panel({ s, small }) {
  const name = s.panel.value, body = { adjust: Adjust, info: Info, colors: Colors }[name];
  useRoom(s, small && !!body);
  if (!body) return null;
  return html`<aside class="rb-panel rb-ui" aria-label=${TITLES[name]}>
    <header><b>${TITLES[name]}</b><${IconBtn} n="x" size="s" label="關閉" onClick=${() => { s.panel.value = null; }} /></header>
    <div class="rb-panel-b"><${body} s=${s} /></div>
  </aside>`;
}
/** 手機上面板會蓋住下半部：圖先移到看得到的地方，關掉再回去 */
function useRoom(s, on) {
  useEffect(() => {
    const ids = on ? s.picked() : [];
    if (!ids.length) return undefined;
    const f = s.surface, was = f.view, tall = f.el.clientHeight, old = { top: 60, bottom: 84, left: 12, right: 12 };
    f.setOptions({ insets: { ...old, bottom: Math.round(tall * 0.5) } });
    f.fit(ids, { maxZoom: 40, padding: 12, ms: 220 });
    let moved = null; const landed = setTimeout(() => { moved = f.view.zoom; }, 300);      // 等動畫停了才知道移到哪裡
    return () => { clearTimeout(landed); if (!s.surface) return; f.setOptions({ insets: old }); if (!moved || Math.abs(f.view.zoom / moved - 1) < 0.02) f.setView(was, 220); };
  }, [on]);
}
const chosen = (s) => { s.rev.value; s.sel.value; return s.picked().map((id) => s.surface.node(id)).filter(Boolean); };

// ── 調整 ──
const signed = (v) => (v > 0 ? '+' + v : String(v));
const KNOBS = [
  { key: 'light', label: '亮度', min: -80, max: 80, show: signed },
  { key: 'contrast', label: '對比', min: -80, max: 100, show: signed },
  { key: 'opacity', label: '不透明度', min: 5, max: 100, show: (v) => v + '%' },
  { key: 'blur', label: '模糊', min: 0, max: 100, show: String }
];
function Adjust({ s }) {
  const list = chosen(s), n = list[0];
  if (!n) return null;
  const ids = list.map((x) => x.id), a = adjOf(n), grid = n.data.grid, own = typeof grid === 'object' && grid ? grid : null;
  const now = (key) => (key === 'opacity' ? Math.round((n.style.opacity ?? 1) * 100) : a[key]);
  const setGrid = (v) => s.set(ids, { 'data.grid': v === 'own' ? { cols: 4, rows: 4 } : v || null }, '格線');
  const reset = () => s.set(ids, { 'data.adj': null, 'data.gray': null, 'data.grid': null, 'style.opacity': null }, '拿掉調整');
  const dirty = list.some((x) => !plain(x) || x.data.gray || x.data.grid || x.style.opacity != null);
  return html`<div class="rb-adj">
    ${KNOBS.map((k) => html`<label key=${k.key} class="rb-knob is-line"><span>${k.label}</span><${Slider} value=${now(k.key)} min=${k.min} max=${k.max} label=${k.label} format=${k.show} onChange=${(v) => s.adjust(ids, k.key, v)} onDone=${(v) => s.adjust(ids, k.key, v, true)} /></label>`)}
    <div class="rb-knob is-row"><span>灰階</span><${Toggle} on=${!!n.data.gray} label="灰階" onChange=${() => s.grayPics()} /></div>
    <div class="rb-knob is-line"><span>色階</span><${Seg} block label="色階簡化" value=${a.steps} options=${STEPS.map((v) => ({ v, label: v ? String(v) : '關' }))} onChange=${(v) => s.adjust(ids, 'steps', v, true)} /></div>
    <div class="rb-knob is-line"><span>格線</span><${Seg} block label="格線" value=${own ? 'own' : grid || ''} options=${GRIDS} onChange=${setGrid} /></div>
    ${own && html`<div class="rb-knob is-row"><span>直的 × 橫的</span><span class="rb-two"><${Stepper} value=${own.cols} min=${1} max=${20} label="幾欄" onChange=${(cols) => s.set(ids, { 'data.grid': { ...own, cols } }, '格線')} /><${Stepper} value=${own.rows} min=${1} max=${20} label="幾列" onChange=${(rows) => s.set(ids, { 'data.grid': { ...own, rows } }, '格線')} /></span></div>`}
    ${dirty && html`<${Btn} block icon="rotate-ccw" onClick=${reset}>拿掉調整</${Btn}>`}
  </div>`;
}

// ── 這張圖：名稱、來源、筆記 ──
const sizeText = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
/** 現在螢幕上看到的，是原圖的幾倍大 */
const shownAt = (n, zoom) => (n.w * zoom * (window.devicePixelRatio || 1)) / (n.data.nw * (n.data.crop?.w || 1));
function Line({ label, value, onSave, ...p }) {
  const [v, set] = useState(value || '');
  useEffect(() => set(value || ''), [value]);
  return html`<${Field} label=${label}><${Input} value=${v} onInput=${set} onChange=${(x) => onSave(x.trim())} onEnter=${(x) => onSave(x.trim())} ...${p} /></${Field}>`;
}
function Info({ s }) {
  const n = chosen(s)[0], [note, setNote] = useState(n?.data.note || '');
  useEffect(() => setNote(n?.data.note || ''), [n?.id]);
  if (!n) return html`<p class="rb-dim">選一張圖，就能寫它的來源和筆記。</p>`;
  const save = (key, label) => (v) => { if ((n.data[key] || '') !== v) s.set([n.id], { ['data.' + key]: v || null }, label); };
  const ratio = shownAt(n, s.zoom.value), kind = (n.data.mime || '').replace(/^image\/|\+xml$/g, '').toUpperCase();
  const open = /^https?:/.test(n.data.from || '') && html`<${IconBtn} n="external-link" size="s" label="打開來源網頁" onClick=${() => window.open(n.data.from, '_blank', 'noopener')} />`;
  return html`<div class="rb-info" key=${n.id}>
    <${Line} label="名稱" value=${n.data.alt} placeholder="這是什麼" onSave=${save('alt', '改名稱')} />
    <${Line} label="來源網址" value=${n.data.from} type="url" inputmode="url" placeholder="https://" end=${open} onSave=${save('from', '改來源')} />
    <${Line} label="作者" value=${n.data.author} placeholder="誰畫的、誰拍的" onSave=${save('author', '改作者')} />
    <${Field} label="筆記"><${Area} value=${note} rows=${3} placeholder="想參考哪裡" onInput=${setNote} onBlur=${() => save('note', '改筆記')(note.trim())} /></${Field}>
    <dl><div><dt>原圖</dt><dd>${n.data.nw} × ${n.data.nh}${kind && `・${kind}`}${n.data.bytes ? `・${sizeText(n.data.bytes)}` : ''}</dd></div><div><dt>現在看到</dt><dd>${Math.round(ratio * 100)}%</dd></div></dl>
    ${ratio > 1.05 && html`<p class="rb-dim">已經超過原圖大小，再放大只會變糊。</p>`}
  </div>`;
}

// ── 顏色 ──
const say = async (hex) => { await copyText(hex); toast(`複製了 ${hex}`, { icon: 'check' }); };
function Colors({ s }) {
  const n = chosen(s)[0], [many, setMany] = useState(settings.peek('board.colors', 6));
  const key = n ? JSON.stringify([n.data.blobId, n.data.crop, many]) : '';
  const [data, error] = useAsync(async () => (n ? { key, list: await colorsOf(await cropped(n), many) } : null), [key]);
  const list = data?.key === key ? data.list : null, name = n?.data.alt || '圖片的顏色';
  const change = (v) => { setMany(v); settings.set('board.colors', v); };
  const hexes = list?.map((c) => c.hex.toUpperCase()) || [];
  return html`<div class="rb-col">
    ${n && html`<div class="rb-strip">${(list || []).map((c) => html`<i key=${c.hex} style=${{ background: c.hex, flexGrow: Math.max(0.07, c.share) }} />`)}</div>
      ${error && html`<p class="rb-dim">${error.message}</p>`}
      <ul class="rb-hexes">${(list || []).map((c, i) => html`<li key=${c.hex}><button type="button" onClick=${() => say(hexes[i])} aria-label=${`複製 ${hexes[i]}`}><i style=${{ background: c.hex }} /><b>${hexes[i]}</b><span>${nameOf(c.hex)}</span><small>${Math.round(c.share * 100)}%</small></button></li>`)}</ul>
      <div class="rb-knob is-row"><span>幾個顏色</span><${Stepper} value=${many} min=${5} max=${8} label="幾個顏色" onChange=${change} /></div>
      <div class="rb-pair"><${Btn} icon="image-plus" disabled=${!list} onClick=${() => { s.putSwatch(hexes, n, name); s.panel.value = null; }}>做成色卡</${Btn}><${Btn} icon="swatch-book" disabled=${!list} onClick=${() => { savePalette(hexes, name); toast('存進色票了', { icon: 'check' }); }}>存成色票</${Btn}></div>`}
    <${Saved} s=${s} alone=${!n} />
  </div>`;
}
function Saved({ s, alone }) {
  const list = palettes();
  if (!list.length) return alone ? html`<p class="rb-dim">選一張圖再打開這裡，就會抓出它的顏色。存起來的色票也會放在這裡。</p>` : null;
  return html`<h4>我的色票</h4><ul class="rb-saved">${list.map((p) => html`<li key=${p.id}>
    <button type="button" class="rb-strip" aria-label=${`把「${p.name}」放到板上`} title="放到板上" onClick=${() => s.putSwatch(p.colors, null, p.name)}>${p.colors.map((c) => html`<i key=${c} style=${{ background: c }} />`)}</button>
    <span>${p.name}</span><button type="button" class="rb-x" aria-label=${`刪掉色票「${p.name}」`} onClick=${() => dropPalette(p.id)}><${Icon} n="x" size=${16} /></button></li>`)}</ul>`;
}
