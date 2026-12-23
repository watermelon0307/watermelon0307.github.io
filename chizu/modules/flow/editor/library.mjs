// 元件庫與「接什麼？」：同一份清單、同一種找法。左邊的面板可以拖進畫布；小選單用在連線、「＋」與右鍵。
import { html, useState, useMemo, useRef, useEffect, useLayoutEffect } from '../../../core/lib.mjs';
import { settings } from '../../../core/settings.mjs';
import { Icon, IconBtn, Search, popover, cx, isPhone } from '../../../core/ui.mjs';
import { TRIGGER, GROUPS, nodeList, triggerList, nodeType, triggerType, groupOf } from '../../../flow/index.mjs';

// ---------- 找 ----------
const flat = (t) => String(t || '').toLowerCase().replace(/[\s_\-.・／/]+/g, '');
const inOrder = (word, text) => { let i = 0; for (const c of text) if (c === word[i]) i++; return i === word.length; };
// 說法和名稱前後對調也找得到：「新增筆記」→ 關鍵字裡有「筆記」和「新增」的步驟
const nearly = (w, text) => { if (!/^[\u3400-\u9fff]{4,}$/.test(w)) return false; let hit = 0; for (let i = 0; i < w.length - 1; i++) if (text.includes(w.slice(i, i + 2))) hit++; return hit / (w.length - 1) >= 0.5; };
/** 中文名稱、英文代號、關鍵字都找得到；打錯一兩個字母的英文也盡量猜 */
export function findSteps(list, query) {
  const words = String(query).toLowerCase().split(/\s+/).map(flat).filter(Boolean); if (!words.length) return list;
  return list.map((d, i) => {
    const name = flat(d.name), type = flat(d.type), keys = flat(d.keywords), desc = flat(d.desc), group = flat(groupOf(d.type)?.name); let total = 0;
    for (const w of words) { const p = name === w ? 120 : name.startsWith(w) ? 100 : name.includes(w) ? 80 : keys.includes(w) ? 60 : type.includes(w) ? 50 : desc.includes(w) || group === w ? 30 : /^[a-z0-9]{4,}$/.test(w) && inOrder(w, type) ? 12 : nearly(w, name + '｜' + keys + '｜' + desc) ? 10 : 0; if (!p) return null; total += p; }
    return { d, p: total - (d.type.startsWith('tool.') ? 25 : 0) - i * 0.001 };
  }).filter(Boolean).sort((a, b) => b.p - a.p).map((x) => x.d);
}
const COMMON = ['calendar.get_events', 'tasks.get_pending', 'notes.search', 'weather.forecast', 'ai.generate', 'logic.if', 'note.create', 'notification.send'];
// 前一步是哪一類，後面最常接什麼
const NEXT = { data: ['ai.generate', 'ai.summarize', 'logic.if', 'logic.foreach', 'data.filter', 'notification.send'], ai: ['user.approval', 'note.create', 'notification.send', 'logic.if', 'task.create', 'file.write'], action: ['notification.send', 'logic.if', 'note.create', 'logic.wait'], logic: ['ai.generate', 'task.create', 'notification.send', 'note.create', 'logic.stop'], approval: ['note.create', 'task.create', 'mail.send', 'notification.send'], error: ['notification.send', 'error.undo', 'logic.stop'], code: ['logic.if', 'data.filter', 'ai.generate', 'note.create'] };
const real = (types) => types.map((t) => nodeType(t)).filter(Boolean);

const SHORT = { logic: '條件流程' };
const Row = ({ d, at, onPick, onGrab }) => { const g = d.group === 'trigger' ? { tone: 'cheese' } : groupOf(d.type); return html`<button type="button" role="option" aria-selected=${!!at} class=${cx('fe-row t-' + g.tone, at && 'is-at')} data-type=${d.type} title=${d.desc} onClick=${(e) => { if (e.currentTarget.dataset.dragged) { delete e.currentTarget.dataset.dragged; return; } onPick(d); }} onPointerDown=${onGrab ? (e) => onGrab(e, d) : undefined}><span class="fe-ic"><${Icon} n=${d.icon} /></span><span class="fe-row-t"><b>${d.name}</b><small>${d.desc}</small></span></button>`; };

/** 清單本體。triggers：要不要列觸發器 */
function StepList({ s, near, onPick, onGrab, triggers = false, auto = false, foot }) {
  const [q, setQ] = useState(''), [group, setGroup] = useState(null), [open, setOpen] = useState(null), [at, setAt] = useState(0), box = useRef();
  const all = useMemo(() => [...(triggers ? triggerList().map((d) => ({ ...d, group: 'trigger' })) : []), ...nodeList()], [triggers]), groups = GROUPS.filter((g) => triggers || g.id !== 'trigger');
  const sections = useMemo(() => {
    if (q.trim()) {   // 觸發方式選了會換掉開頭，和「加一步」分開列；選著開頭、或還沒有任何步驟時才先列開頭，免得按 Enter 就把開頭換掉
      const l = findSteps(all, q).slice(0, 60), starts = l.filter((d) => d.group === 'trigger'), steps = l.filter((d) => d.group !== 'trigger'), both = starts.length && steps.length, a = { id: 'q', name: both ? '加一步' : '', items: steps }, b = { id: 'qt', name: both ? '換掉開頭的觸發方式' : '', items: starts };
      return (near === TRIGGER || !s.flow.peek().nodes.length ? [b, a] : [a, b]).filter((x) => x.items.length);
    }
    if (group) {
      const l = all.filter((d) => d.group === group), app = l.filter((d) => /^(service|mcp)\./.test(d.type)), tool = l.filter((d) => d.type.startsWith('tool.')), rest = l.filter((d) => !app.includes(d) && !tool.includes(d));
      return [{ id: 'main', items: rest }, app.length && { id: 'app', name: '連接的應用', items: app, fold: rest.length > 0 }, tool.length && { id: 'tool', name: '芝芝的其他工具', items: tool, fold: rest.length > 0 }].filter(Boolean);
    }
    const used = real(settings.peek('flow.edit.recent', [])).slice(0, 4), node = near && near !== TRIGGER ? s?.node(near) : null, next = real(node ? NEXT[groupOf(node.type).id] || COMMON : COMMON).filter((d) => !used.includes(d));
    return [used.length && { id: 'used', name: '最近用過', items: used }, { id: 'next', name: node ? '接著常用' : '常用', items: next.slice(0, 8 - Math.min(2, used.length)) }].filter(Boolean);
  }, [q, group, all, near]);
  const shown = sections.flatMap((x) => (x.fold && open !== x.id ? [] : x.items)), pick = Math.min(at, shown.length - 1);
  useEffect(() => { setAt(0); }, [q, group]);
  useEffect(() => { box.current?.querySelector('.is-at')?.scrollIntoView({ block: 'nearest' }); }, [pick, q]);
  // 打開就能打字：浮窗擺好位置之前是隱藏的，輸入框自己先設成看得見才拿得到焦點
  useLayoutEffect(() => { const el = auto && !isPhone.peek() && box.current?.parentElement.querySelector('input'); if (el) { el.style.visibility = 'visible'; el.focus({ preventScroll: true }); } }, []);
  const key = (e) => { if (e.isComposing) return; const d = { ArrowDown: 1, ArrowUp: -1 }[e.key]; if (d) { e.preventDefault(); setAt((pick + d + shown.length) % Math.max(1, shown.length)); } else if (e.key === 'Enter' && shown[pick] && (e.target.tagName === 'INPUT' || e.target.classList.contains('fe-lib-l'))) { e.preventDefault(); onPick(shown[pick]); } };
  let n = -1;
  return html`<div class="fe-lib-b" onKeyDown=${key}>
    <${Search} placeholder="找步驟，例如 摘要、notify" value=${q} onInput=${setQ} auto=${auto && !isPhone.peek()} />
    ${!q.trim() && html`<div class="fe-kinds" role="group" aria-label="分類">${groups.map((g) => html`<button type="button" key=${g.id} class=${cx('t-' + g.tone, group === g.id && 'is-on')} aria-pressed=${group === g.id} title=${g.desc} onClick=${() => setGroup(group === g.id ? null : g.id)}><${Icon} n=${g.icon} /><span>${SHORT[g.id] || g.name}</span></button>`)}</div>`}
    <div class="fe-lib-l" ref=${box} role="listbox" aria-label="步驟">
      ${sections.map((x) => html`<div key=${x.id} class="fe-lib-s">${x.name && (x.fold !== undefined && x.fold ? html`<button type="button" class="fe-lib-h is-fold" aria-expanded=${open === x.id} onClick=${() => setOpen(open === x.id ? null : x.id)}><${Icon} n=${open === x.id ? 'chevron-down' : 'chevron-right'} />${x.name}<small>${x.items.length}</small></button>` : html`<h4 class="fe-lib-h">${x.name}</h4>`)}${(!x.fold || open === x.id) && x.items.map((d) => { n++; const i = n; return html`<${Row} key=${d.type} d=${d} at=${i === pick && !isPhone.value && (q.trim() || at > 0)} onPick=${onPick} onGrab=${onGrab} />`; })}</div>`)}
      ${!shown.length && html`<p class="fe-none">${q.trim() ? `找不到「${q.trim()}」。換個說法，或用「自訂程式」「連到網址」自己做。` : '這一類還沒有東西。'}</p>`}
    </div>${foot}</div>`;
}

/** 跳出小選單挑一步，挑到就放進 where 說的位置。回傳新節點的代號 */
export function pickStep(anchor, s, where = {}, { title = '加一步' } = {}) {
  let made = null; const near = where.after || where.edge?.from || null;
  const pop = popover(anchor, ({ close }) => html`<div class="fe-pick"><header><b>${title}</b></header><${StepList} s=${s} near=${near} auto onPick=${(d) => { close(); made = s.add(d.type, where); }} /></div>`, { width: 332, cls: 'fe-pick-pop' });
  return pop.done.then(() => made);
}

// 從清單拖到畫布：滑鼠往任何方向，手指往旁邊拖（上下是捲清單）
function grabber(s, onDrop) {
  return (e, d) => {
    if (e.button > 0 || !s.canvas) return; const el = e.currentTarget, x0 = e.clientX, y0 = e.clientY, touch = e.pointerType !== 'mouse'; let ghost = null;
    const move = (ev) => {
      if (ev.pointerId !== e.pointerId) return; const dx = ev.clientX - x0, dy = ev.clientY - y0;
      if (!ghost) { if (touch ? Math.abs(dx) < 12 || Math.abs(dx) < Math.abs(dy) * 1.2 : Math.hypot(dx, dy) < 6) return; ghost = el.cloneNode(true); ghost.className = `fe-ghost ${el.className}`; document.body.append(ghost); el.dataset.dragged = 1; }
      ev.preventDefault(); ghost.style.transform = `translate(${ev.clientX - 112}px,${ev.clientY - 28}px)`; ghost.classList.toggle('is-in', s.canvas.aim(ev.clientX, ev.clientY));
    };
    const end = (ev) => { if (ev.pointerId !== e.pointerId) return; for (const [n, f] of on) removeEventListener(n, f, true); if (!ghost) return; ghost.remove(); setTimeout(() => { delete el.dataset.dragged; }, 0); const where = s.canvas?.place(ev.clientX, ev.clientY); if (where && ev.type === 'pointerup') onDrop(d, where); };
    const on = [['pointermove', move], ['pointerup', end], ['pointercancel', end]]; for (const [n, f] of on) addEventListener(n, f, { capture: true, passive: false });
  };
}
/** 左邊滑出的元件庫 */
export function Library({ s, onClose }) {
  const one = s.one.value, chosen = one && one !== TRIGGER ? s.node(one) : null, where = s.lib.value || {};
  const use = (d, at) => { if (d.group === 'trigger' || (triggerType(d.type) && !nodeType(d.type))) { s.setTrigger(d.type); s.show(TRIGGER); return; } s.add(d.type, at || (where.after || where.parent || where.edge ? where : one ? { after: one } : {})); if (isPhone.peek()) onClose(); };
  return html`<aside class="fe-lib" aria-label="元件庫"><header><b>加一步</b><${IconBtn} n="x" label="關閉元件庫" size="s" onClick=${onClose} /></header>
    <${StepList} s=${s} near=${one} triggers auto onPick=${(d) => use(d)} onGrab=${s.canvas ? grabber(s, use) : undefined} foot=${html`<p class="fe-lib-f">${chosen ? html`點一下會接在「${chosen.name}」後面，也可以拖到畫布上` : '點一下加到最後面，也可以拖到畫布上'}</p>`} /></aside>`;
}
