// 心智圖下方的工具列與面板：結構、造型、節點樣式、備註與連結、更多動作、匯出、大綱模式。
// 工具全部放在下面：手機一隻手拿著，拇指就按得到。這裡只負責畫面，動作由 mind.mjs 傳進來。
import { html, useEffect, useLayoutEffect, useMemo, useRef, useState } from '../core/lib.mjs';
import { Icon, cls } from './base.mjs';
import { layoutTree, STRUCTURES } from './layout.mjs';
import { LOOKS, STRUCTURE_NAME, COLORS, buildMap, newMemo, still, colorOf } from './mind-draw.mjs';
import { TONE_NAME, css } from './color.mjs';
import { SvgPen } from './pen.mjs';

const ICON_NAME = { star: '星星', heart: '愛心', flag: '旗子', lightbulb: '點子', 'circle-check': '完成', 'circle-alert': '注意', 'circle-question-mark': '疑問', zap: '閃電', flame: '火', target: '目標', trophy: '獎盃', crown: '皇冠', clock: '時鐘', calendar: '日曆', bell: '鈴鐺', 'map-pin': '地點', 'book-open': '書', 'graduation-cap': '學業', briefcase: '工作', house: '家', users: '人', 'message-circle': '對話', phone: '電話', 'shopping-bag': '購物', banknote: '錢', 'trending-up': '成長', camera: '相機', music: '音樂', plane: '飛機', gift: '禮物', coffee: '咖啡', leaf: '葉子', settings: '設定', lock: '鎖', search: '放大鏡', puzzle: '拼圖' };
export const ICONS = Object.keys(ICON_NAME);
const ORDER = ['both', 'right', 'left', 'org', 'up', 'radial', 'fishbone', 'timeline'].filter((s) => STRUCTURES.includes(s));
// 快捷鍵提示照這台機器的鍵盤寫
const MAC = /Mac|iPhone|iPad|iPod/.test(globalThis.navigator?.platform || globalThis.navigator?.userAgent || '');
export const MOD = MAC ? '⌘' : 'Ctrl ', ALT = MAC ? '⌥' : 'Alt ';
// 按工具列時不要搶走輸入框的焦點：手機鍵盤才不會收起來又彈出來
const keep = (e) => e.preventDefault();

export function Tool({ icon, label, onClick, on, disabled, title }) {
  return html`<button type="button" class=${cls('mm-t', on && 'is-on')} title=${title || label} aria-pressed=${on === undefined ? undefined : String(!!on)} disabled=${disabled} onMouseDown=${keep} onClick=${onClick}><${Icon} name=${icon} /><span>${label}</span></button>`;
}
export function Item({ icon, label, hint, onClick, disabled, danger }) {
  return html`<button type="button" role="menuitem" class=${cls('mm-i', danger && 'is-bad')} disabled=${disabled} onClick=${onClick}><${Icon} name=${icon} /><span>${label}</span>${hint && html`<kbd>${hint}</kbd>`}</button>`;
}

// 面板。選單點外面就關；寬螢幕的面板靠右邊、不擋圖，會一直開著，換選別的節點可以接著改；手機貼著工具列，點外面就關
export function Panel({ title, onClose, children, at, menu, grid }) {
  const box = useRef(null);
  useLayoutEffect(() => {
    const el = box.current, root = el.closest('.mm'); if (menu) el.focus({ preventScroll: true }); if (!at) return;
    // 右鍵選單靠近邊緣時往回收，不要被切掉
    el.style.left = `${Math.max(8, Math.min(at.x, root.clientWidth - el.offsetWidth - 8))}px`; el.style.top = `${Math.max(8, Math.min(at.y, root.clientHeight - el.offsetHeight - 8))}px`;
  }, [at]);
  useEffect(() => {
    const el = box.current, root = el.closest('.mm'), away = (e) => { if (!el.contains(e.target) && !e.target.closest?.('.mm-bar') && (menu || root.clientWidth <= 620)) onClose(); }, esc = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onClose(true); } };
    document.addEventListener('pointerdown', away, true); el.addEventListener('keydown', esc);
    return () => document.removeEventListener('pointerdown', away, true);
  }, []);
  const arrows = (e) => { if (!menu || !['ArrowDown', 'ArrowUp'].includes(e.key)) return; e.preventDefault(); const all = [...box.current.querySelectorAll('button:not(:disabled)')], i = all.indexOf(document.activeElement); all[e.key === 'ArrowDown' ? (i + 1) % all.length : (Math.max(i, 0) - 1 + all.length) % all.length]?.focus(); };
  return html`<div ref=${box} class=${cls('mm-panel', menu && 'is-menu', grid && 'is-grid', at && 'is-at')} style=${at ? `left:${at.x}px;top:${at.y}px` : undefined} role=${menu ? 'menu' : 'dialog'} aria-label=${title} tabindex="-1" onKeyDown=${arrows}>
    ${!menu && html`<header><b>${title}</b><button type="button" class="gx-x" aria-label="關閉" onClick=${() => onClose(true)}><${Icon} name="x" /></button></header>`}${children}
  </div>`;
}

// ---------- 結構與造型 ----------
const twig = (id, n = 0) => ({ id, children: Array.from({ length: n }, (_, i) => ({ id: `${id}-${i}`, children: [] })) }), SAMPLE = { id: 'r', children: [twig('a', 2), twig('b', 2), twig('c'), twig('d', 2)] };
// 小小的示意圖：真的用同一套排版算出來，不是另外畫的圖示
function Sketch({ structure }) {
  const art = useMemo(() => {
    const t = layoutTree(SAMPLE, { structure, gapX: 13, gapY: 5, size: (n) => (n.id === 'r' ? { w: 20, h: 11 } : n.id.includes('-') ? { w: 13, h: 4 } : { w: 15, h: 7 }) }), b = t.bounds, f = (v) => Math.round(v * 10) / 10;
    const line = (p) => 'M' + p.map((q) => `${f(q.x)} ${f(q.y)}`).join('L'), curve = (e) => { const [a, z] = e.points, side = e.side; if (e.points.length > 2 || structure === 'fishbone' || structure === 'timeline' || side === 'radial') return line(e.points); const mx = f((a.x + z.x) / 2), my = f((a.y + z.y) / 2); return side === 'right' || side === 'left' ? `M${f(a.x)} ${f(a.y)}C${mx} ${f(a.y)} ${mx} ${f(z.y)} ${f(z.x)} ${f(z.y)}` : `M${f(a.x)} ${f(a.y)}C${f(a.x)} ${my} ${f(z.x)} ${my} ${f(z.x)} ${f(z.y)}`; };
    return { box: `${f(b.x - 3)} ${f(b.y - 3)} ${f(b.w + 6)} ${f(b.h + 6)}`, wires: [...t.edges.map(curve), ...t.lines.map((l) => line(l.points))].join(''), nodes: t.nodes.map((n) => ({ x: f(n.x), y: f(n.y), w: n.w, h: n.h, d: n.depth })) };
  }, [structure]);
  return html`<svg class="mm-sk" viewBox=${art.box} aria-hidden="true"><path d=${art.wires} />${art.nodes.map((n) => html`<rect x=${n.x} y=${n.y} width=${n.w} height=${n.h} rx=${n.d === 2 ? 2 : 3} class=${'d' + n.d} />`)}</svg>`;
}
export function StructurePanel({ options, onChange, onClose }) {
  return html`<${Panel} title="結構" onClose=${onClose}>
    <div class="mm-pick" role="radiogroup" aria-label="結構">${ORDER.map((s) => html`<button type="button" role="radio" key=${s} aria-checked=${String(options.structure === s)} class=${cls(options.structure === s && 'is-on')} onClick=${() => onChange({ structure: s })}><${Sketch} structure=${s} /><span>${STRUCTURE_NAME[s]}</span></button>`)}</div>
    <label class="mm-slide"><span>鬆緊</span><input type="range" min="0.7" max="1.8" step="0.1" value=${options.spacing} style=${`--p:${((options.spacing - 0.7) / 1.1) * 100}%`} aria-label="鬆緊" onInput=${(e) => onChange({ spacing: +e.currentTarget.value })} /></label>
  <//>`;
}
const DEMO = { id: 'r', text: '主題', children: [{ id: 'a', text: '想法', children: [{ id: 'a1', text: '細節', children: [] }, { id: 'a2', text: '細節', children: [] }] }, { id: 'b', text: '想法', children: [] }] };
// 縮圖裡的字小到看不清楚，畫成一條線就好；手寫造型畫成波浪
class BarPen extends SvgPen {
  constructor(look) { super(); this.wavy = look === 'hand'; }
  text(s, x, y) {
    const size = +/([\d.]+)px/.exec(this.font)[1], w = [...s].length * size * 0.96, n = Math.round(w / size) * 2, step = w / n, color = this.strokeStyle;
    this.beginPath(); this.moveTo(x, y); if (this.wavy) for (let i = 0; i < n; i++) this.quadraticCurveTo(x + step * (i + 0.5), y + (i % 2 ? 1 : -1) * size * 0.36, x + step * (i + 1), y); else this.lineTo(x + w, y);
    Object.assign(this, { strokeStyle: this.fillStyle, lineWidth: size * (this.wavy ? 0.14 : 0.24), lineCap: 'round' }); this.stroke(); this.strokeStyle = color;
  }
}
function LookArt({ look, theme }) {
  const svg = useMemo(() => { const map = buildMap(DEMO, { structure: 'right', look, spacing: 0.7 }, theme, newMemo()), s = still(map, theme), pen = new BarPen(look); s.draw(pen); return pen.toString({ w: s.w, h: s.h }).replace(/ width="[\d.]+" height="[\d.]+" role="img"/, ' aria-hidden="true"'); }, [look, theme]);
  return html`<i class="mm-lk" dangerouslySetInnerHTML=${{ __html: svg }}></i>`;
}
export function LookPanel({ options, theme, onChange, onClose }) {
  return html`<${Panel} title="造型" onClose=${onClose}>
    <div class="mm-pick is-look" role="radiogroup" aria-label="造型">${LOOKS.map((l) => html`<button type="button" role="radio" key=${l.key} aria-checked=${String(options.look === l.key)} class=${cls(options.look === l.key && 'is-on')} onClick=${() => onChange({ look: l.key })}><${LookArt} look=${l.key} theme=${theme} /><span>${l.name}</span></button>`)}</div>
    <button type="button" role="switch" class="gx-tog" aria-checked=${String(options.tones !== 'one')} onClick=${() => onChange({ tones: options.tones === 'one' ? 'branch' : 'one' })}>每個分支一種顏色<i></i></button>
  <//>`;
}

// ---------- 節點 ----------
export function StylePanel({ node, theme, onSet, onClose }) {
  const own = node.color && !COLORS.includes(node.color) ? css(colorOf(node.color, theme) || [0, 0, 0]) : '', [emoji, setEmoji] = useState(node.icon && !/^[a-z]/.test(node.icon) ? node.icon : '');
  return html`<${Panel} title="顏色與圖示" onClose=${onClose}>
    <div class="mm-cols" role="radiogroup" aria-label="顏色">
      <button type="button" role="radio" aria-checked=${String(!node.color)} class=${cls('is-auto', !node.color && 'is-on')} title="跟著分支" aria-label="跟著分支" onClick=${() => onSet({ color: undefined })}><${Icon} name="prohibit" /></button>
      ${COLORS.map((c) => html`<button type="button" role="radio" key=${c} aria-checked=${String(node.color === c)} class=${cls(node.color === c && 'is-on')} style=${`--c:${css(colorOf(c, theme))}`} title=${TONE_NAME[c]} aria-label=${TONE_NAME[c]} onClick=${() => onSet({ color: c })}></button>`)}
      <label class=${cls('is-own', own && 'is-on')} title="自己選" style=${own ? `--c:${own}` : undefined}><${Icon} name="pipette" /><input type="color" value=${own || '#e9af63'} aria-label="自己選顏色" onInput=${(e) => onSet({ color: e.currentTarget.value }, 'color')} /></label>
    </div>
    <div class="mm-ics" role="radiogroup" aria-label="圖示">
      <button type="button" role="radio" aria-checked=${String(!node.icon)} class=${cls(!node.icon && 'is-on')} title="不用圖示" aria-label="不用圖示" onClick=${() => { setEmoji(''); onSet({ icon: undefined }); }}><${Icon} name="prohibit" /></button>
      ${ICONS.map((i) => html`<button type="button" role="radio" key=${i} aria-checked=${String(node.icon === i)} title=${ICON_NAME[i]} aria-label=${ICON_NAME[i]} class=${cls(node.icon === i && 'is-on')} onClick=${() => { setEmoji(''); onSet({ icon: i }); }}><${Icon} name=${i} /></button>`)}
    </div>
    <label class="mm-f is-row"><span>或用表情符號</span><input type="text" value=${emoji} maxlength="16" placeholder="貼一個進來" onInput=${(e) => { const v = [...new Set([e.currentTarget.value.replace(/[\s{}=]/g, '')])].join(''); setEmoji(v); onSet({ icon: v || undefined }, 'icon'); }} /></label>
  <//>`;
}
export function NotePanel({ node, focus, onSet, onOpen, onClose, readOnly }) {
  const box = useRef(null), [bad, setBad] = useState('');
  useLayoutEffect(() => { if (!readOnly) box.current?.querySelector(focus === 'link' ? 'input' : 'textarea')?.focus({ preventScroll: true }); }, []);   // 同一輪畫面就把焦點移好，中間有空檔的話那一下打的字會跑到節點上
  const link = (v) => { const s = v.trim(), url = !s ? undefined : /^(\[\[.+\]\]|[a-z][a-z\d+.-]*:|\/|#)/i.test(s) ? s : /^[\w-]+(\.[\w-]+)+/.test(s) ? `https://${s}` : s; setBad(url && /^(javascript|data|vbscript):/i.test(url) ? '這種連結不安全，沒有存。' : ''); if (!/^(javascript|data|vbscript):/i.test(url || '')) onSet({ link: url }, 'link'); };
  if (readOnly) return html`<${Panel} title="備註" onClose=${onClose}><p class="mm-read">${node.note}</p>${node.link && html`<button type="button" class="gx-text" onClick=${onOpen}>打開連結</button>`}<//>`;
  return html`<${Panel} title="備註與連結" onClose=${onClose}><div ref=${box}>
    <label class="mm-f"><span>備註</span><textarea rows="4" value=${node.note || ''} placeholder="補充說明、出處、還沒想清楚的地方" onInput=${(e) => onSet({ note: e.currentTarget.value.replace(/\s+$/, '') || undefined }, 'note')}></textarea></label>
    <label class="mm-f"><span>連結</span><input type="text" inputmode="url" autocapitalize="off" autocomplete="off" spellcheck="false" value=${node.link || ''} placeholder="網址，或 [[筆記名稱]]" onChange=${(e) => link(e.currentTarget.value)} /></label>
    ${bad && html`<p class="gx-note" role="alert">${bad}</p>`}${node.link && html`<button type="button" class="gx-text" onClick=${onOpen}>打開連結</button>`}
  </div><//>`;
}

// ---------- 大綱模式 ----------
export function OutlineBox({ text, onInput, onClose, readOnly }) {
  const box = useRef(null), [value, setValue] = useState(text); useLayoutEffect(() => { box.current?.focus({ preventScroll: true }); box.current?.setSelectionRange(0, 0); }, []);
  const put = (el, from, to, s, a, b = a) => { el.setRangeText(s, from, to, 'end'); el.setSelectionRange(a, b); setValue(el.value); onInput(el.value); };
  // 選到的每一行一起縮排或退一層
  const shift = (step) => {
    const el = box.current, { selectionStart: a, selectionEnd: b, value: v } = el, from = v.lastIndexOf('\n', a - 1) + 1, end = v.indexOf('\n', b), to = end < 0 ? v.length : end, rows = v.slice(from, to).split('\n'), next = rows.map((r) => (step > 0 ? '  ' + r : r.replace(/^(?: {1,2}|\t)/, '')));
    put(el, from, to, next.join('\n'), Math.max(from, a + next[0].length - rows[0].length), b + next.join('\n').length - (to - from)); el.focus();
  };
  const key = (e) => {
    if (e.isComposing || e.keyCode === 229) return; const el = e.currentTarget;
    if (e.key === 'Escape') { e.stopPropagation(); onClose(); } else if (e.key === 'Tab') { e.preventDefault(); shift(e.shiftKey ? -1 : 1); }
    // 換行時接著同一層的項目符號；空的項目再按一次就退一層
    else if (e.key === 'Enter' && !e.shiftKey && !e.metaKey && !e.ctrlKey) { const a = el.selectionStart, from = el.value.lastIndexOf('\n', a - 1) + 1, m = /^(\s*)([-*+]\s+)(\[[ xX]\]\s+)?/.exec(el.value.slice(from, a)); if (!m) return; e.preventDefault(); if (m[0].length === a - from && !el.value.slice(a).split('\n')[0].trim() && m[1].length) { shift(-1); return; } const s = `\n${m[1]}${m[2]}${m[3] ? '[ ] ' : ''}`; put(el, a, el.selectionEnd, s, a + s.length); }
  };
  return html`<section class="mm-out" aria-label="大綱">
    <header><b>大綱</b><span class="gx-sp"></span>${!readOnly && html`<button type="button" class="gx-btn" title="退一層" aria-label="退一層" onMouseDown=${keep} onClick=${() => shift(-1)}><${Icon} name="text-outdent" /></button><button type="button" class="gx-btn" title="縮排" aria-label="縮排" onMouseDown=${keep} onClick=${() => shift(1)}><${Icon} name="text-indent" /></button>`}<button type="button" class="gx-main" onClick=${onClose}>回到心智圖</button></header>
    <textarea ref=${box} value=${value} readonly=${readOnly} spellcheck="false" aria-label="大綱文字，一行一個節點，縮排代表層級" onInput=${(e) => { setValue(e.currentTarget.value); onInput(e.currentTarget.value); }} onKeyDown=${key}></textarea>
    <p>一行一個節點，縮排代表層級。改這裡，心智圖會跟著變。</p>
  </section>`;
}
