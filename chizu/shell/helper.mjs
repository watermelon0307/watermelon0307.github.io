// 芝芝懸浮助手：哪一頁都叫得到的一顆按鈕（可以拖到兩邊），和它打開的迷你對話。快捷指令在 cmd.mjs。
import { html, computed, effect, useRef, useState, useEffect, useLayoutEffect, useSignal } from '../core/lib.mjs';
import { route, bare } from '../core/router.mjs';
import { isOn } from '../core/registry.mjs';
import { openCapture, pasteLines, ResumeList } from './capture.mjs';
import { me } from '../core/account.mjs';
import { settings } from '../core/settings.mjs';
import { Face } from '../core/ui/face.mjs';
import { Icon, IconBtn, Kbd, Spinner } from '../core/ui/base.mjs';
import { useDictation, canListen } from '../core/speech.mjs';
import { menu, toast, hasLayer, dismissPrivate } from '../core/ui/overlay.mjs';
import { cx, isTouch } from '../core/ui/hooks.mjs';
import { working, unread } from '../ai/status.mjs';
import { booting, waysHere, aiWay, setWay, callAI, helper, helperText, ownCat, aiHere, wide, phone, solo, tiny } from './state.mjs';
import { studio } from './studio.mjs';
import { AIPanel } from './ai.mjs';

const SPOT = { x: 1, y: 1 }, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// 桌寵出來走的時候由牠當入口，不放兩隻
export const fabOn = computed(() => settings.get('ai.fab', true) && !(settings.get('pet.on', false) && settings.get('mascot.show', true)) && !solo && !tiny.value);
// 已經開著、這一頁自己就有芝芝、整頁對話、畫布和沉浸畫面：先收起來
const fabSeen = computed(() => fabOn.value && !helper.value && !(aiHere.value && wide.value) && !ownCat.value && route.value.id !== 'chat' && !bare.value && !studio.value?.rail);
effect(() => { if (route.value.id === 'chat' && helper.value === 'mini') helper.value = ''; });
export const hideFab = () => { settings.set('ai.fab', false); toast('收起來了，標題右邊還叫得到', { action: { label: '放回來', run: () => settings.set('ai.fab', undefined) } }); };
export const wayMenu = () => [...waysHere().map((w) => ({ label: w.label, icon: w.icon, hint: w.hint, run: () => callAI(w.v) })), '-', { label: '點一下時打開', icon: 'mouse-pointer-click', sub: waysHere().map((w) => ({ label: w.label, icon: w.icon, checked: aiWay() === w.v, run: () => setWay(w.v) })) }, fabOn.peek() && { label: '收起這顆按鈕', icon: 'eye-off', run: hideFab }].filter(Boolean);

// 拖著走：超過 7px 才算拖。按下去之後聽整個畫面的移動，滑鼠甩得快也不會掉。每次都量當下的格子大小，換方向、開鍵盤都不會跑掉
function useHaul({ grab = (e) => e.currentTarget, start, move, end }) {
  const skip = useRef(false), off = useRef(null); useEffect(() => () => off.current?.(), []);
  const down = (e) => {
    if (e.button || off.current) return; const el = grab(e), r = el.getBoundingClientRect(), b = el.parentElement.getBoundingClientRect(), id = e.pointerId, o = { el, x: e.clientX, y: e.clientY, ox: r.left - b.left, oy: r.top - b.top, w: r.width, h: r.height, b, on: false }; skip.current = false;
    const mv = (ev) => { if (ev.pointerId !== id) return; const dx = ev.clientX - o.x, dy = ev.clientY - o.y; if (!o.on) { if (Math.hypot(dx, dy) < 7) return; if (start?.(o, dx, dy) === false) return done(); o.on = true; skip.current = true; } move(o, dx, dy); };
    const up = (ev) => { if (ev.pointerId !== id) return; done(); if (!o.on) return; end(o, ev.clientX - o.x, ev.clientY - o.y, ev.type === 'pointercancel'); setTimeout(() => { skip.current = false; }, 60); }, done = () => { off.current = null; document.removeEventListener('pointermove', mv); document.removeEventListener('pointerup', up); document.removeEventListener('pointercancel', up); };
    off.current = done; document.addEventListener('pointermove', mv); document.addEventListener('pointerup', up); document.addEventListener('pointercancel', up);
  };
  return { skip, down };
}

export function Fab() {
  const el = useRef(), zone = useRef(), held = useRef(0), [drag, setDrag] = useState(''), [tuck, setTuck] = useState(false), at = settings.get('ai.at', SPOT), seen = fabSeen.value, ph = phone.value;
  // 手機往下讀的時候縮到旁邊，往回捲就出來
  useEffect(() => { if (!ph || !seen) { setTuck(false); return; } const was = new WeakMap(), h = (e) => { const t = e.target; if (!t.closest?.('.sh-main')) return; const y = t.scrollTop, d = y - (was.get(t) ?? y); was.set(t, y); if (d > 6 && y > 40) setTuck(true); else if (d < -6 || y < 20) setTuck(false); }; document.addEventListener('scroll', h, true); return () => document.removeEventListener('scroll', h, true); }, [ph, seen]);
  const stop = () => { clearTimeout(held.current); held.current = 0; }, ask = () => { haul.skip.current = true; menu(el.current, wayMenu(), { title: '芝芝助手', width: 264 }); };
  const haul = useHaul({
    start: () => { stop(); setDrag('on'); },
    move: (o, dx, dy) => { const x = clamp(o.ox + dx, 0, o.b.width - o.w), y = clamp(o.oy + dy, 0, o.b.height - o.h), z = zone.current?.getBoundingClientRect(); o.el.style.left = x + 'px'; o.el.style.top = y + 'px'; o.off = !!z && Math.hypot(o.b.left + x + o.w / 2 - z.left - z.width / 2, o.b.top + y + o.h / 2 - z.top - z.height / 2) < 62; setDrag(o.off ? 'off' : 'on'); },
    end: (o, dx, dy, lost) => { setDrag(''); const x = o.ox + dx + o.w / 2 < o.b.width / 2 ? 0 : 1, y = clamp((o.oy + dy) / Math.max(1, o.b.height - o.h), 0, 1); o.el.style.left = o.el.style.top = ''; if (o.off) hideFab(); else if (!lost) settings.set('ai.at', x === 1 && y > 0.97 ? undefined : { x, y: +y.toFixed(3) }); }
  });
  if (!seen) return null;
  const press = (e) => { haul.down(e); if (e.pointerType !== 'mouse') held.current = setTimeout(() => { navigator.vibrate?.(8); ask(); }, 480); };
  const nudge = (e) => { const k = { ArrowUp: [0, -0.1], ArrowDown: [0, 0.1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key]; if (!k) return; e.preventDefault(); settings.set('ai.at', { x: clamp(at.x + k[0], 0, 1), y: +clamp(at.y + k[1], 0, 1).toFixed(3) }); };
  return html`<div class="sh-fab-w">${drag && html`<div class=${cx('sh-fab-x', drag === 'off' && 'is-over')} ref=${zone}><${Icon} n="x" /><span>收起來</span></div>`}<button type="button" ref=${el} class=${cx('sh-fab', drag && 'is-drag', tuck && !drag && 'is-tuck', at.x === 0 && 'is-l')} style=${{ '--x': at.x, '--y': at.y }} title="問芝芝" aria-label=${unread.value ? '芝芝回好了，打開看' : '問芝芝'} aria-haspopup="dialog" onPointerDown=${press} onPointerUp=${stop} onPointerCancel=${stop}
    onContextMenu=${(e) => { e.preventDefault(); if (!haul.skip.current) ask(); }} onKeyDown=${nudge} onClick=${() => { if (haul.skip.current) { haul.skip.current = false; return; } callAI(unread.peek() ? 'mini' : undefined); }}><${Face} size=${38} mood=${working.value ? 'work' : 'idle'} />${(unread.value || working.value > 0) && html`<i class=${working.value ? 'is-work' : ''} />`}</button></div>`;
}

// 迷你對話：電腦和平板是可以搬的小窗；手機從下面出來，標題往上推變整頁、往下拉收起
export function Mini() {
  const el = useRef(), ph = phone.value || tiny.value, at = settings.get('ai.mini', null) || { x: settings.get('ai.at', SPOT).x, y: 1 };
  useEffect(() => { const h = (e) => { if (e.key === 'Escape' && !hasLayer() && !e.defaultPrevented && !e.isComposing) { e.preventDefault(); helper.value = ''; } }; document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, []);
  const haul = useHaul({
    grab: () => el.current, start: (o, dx, dy) => (ph ? Math.abs(dy) > Math.abs(dx) : true),
    move: (o, dx, dy) => { if (ph) { o.el.style.transform = `translateY(${dy < 0 ? dy / 4 : dy}px)`; return; } o.el.style.translate = 'none'; o.el.style.left = clamp(o.ox + dx, 0, o.b.width - o.w) + 'px'; o.el.style.top = clamp(o.oy + dy, 0, o.b.height - o.h) + 'px'; },
    end: (o, dx, dy, lost) => { o.el.style.transform = ''; if (ph) { if (lost) return; if (dy < -56) callAI('full'); else if (dy > 70) helper.value = ''; return; } o.el.style.left = o.el.style.top = o.el.style.translate = ''; if (!lost) settings.set('ai.mini', { x: +clamp((o.ox + dx) / Math.max(1, o.b.width - o.w), 0, 1).toFixed(3), y: +clamp((o.oy + dy) / Math.max(1, o.b.height - o.h), 0, 1).toFixed(3) }); }
  });
  return html`<div class="sh-mini-w"><div ref=${el} class=${cx('sh-mini', ph && 'is-low')} role="dialog" aria-label="芝芝助手" style=${{ '--x': at.x, '--y': at.y }} onClickCapture=${(e) => { if (haul.skip.current) { haul.skip.current = false; e.stopPropagation(); e.preventDefault(); } }}><${AIPanel} mini head=${{ onPointerDown: haul.down }} onClose=${() => { helper.value = ''; }} /></div></div>`;
}
// 快捷指令的輸入框跟外殼一起開啟，規則與預覽稍後才到。輸入法組字、游標和原文都不換掉。
let C = null;
function CmdHost() {
  const [V, show] = useState(() => C), [q, set] = useState(helperText.peek()), [busy, setBusy] = useState(false);
  const controls = useRef(), inp = useRef(), box = useRef(), hasPlan = useSignal(false);
  const owner = me.value.id, openedBy = useRef(owner);
  const { mic, talk, cancelDictation } = useDictation('cmd', set, e => toast(e.message, { tone: 'bad' }));
  const close = (left = '') => { helperText.value = left; helper.value = ''; };
  useLayoutEffect(() => { if (owner !== openedBy.current) close(); }, [owner]);
  useLayoutEffect(() => {
    inp.current?.focus({ preventScroll: true });
    inp.current?.select();
    if (V) return;
    let active = true;
    import('./cmd.mjs').then(m => {
      C = m.Cmd;
      if (active) show(() => C);
    }, () => {
      if (!active) return;
      close(inp.current?.value);
      toast('快捷指令沒有載入成功', { tone: 'bad' });
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    const outside = e => {
      if (!hasLayer() && !box.current?.contains(e.target) && !e.target.closest?.('.cz-toasts, .cz-ov')) close(controls.current?.private ? '' : inp.current?.value);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, []);
  const change = value => { cancelDictation(); controls.current?.change(); set(value); };
  // 和今日共用多行預覽，取消後只在這次開啟的指令列保留清單，不寫入最近指令或「＋」的草稿。
  const [lines, setLines] = useState('');
  const sheet = useRef(null), hidden = settings.get('ledger.veil', false), wallet = isOn('ledger');
  const privacy = useRef({ hidden, wallet });
  useLayoutEffect(() => {
    const was = privacy.current;
    privacy.current = { hidden, wallet };
    if ((lines || sheet.current) && (hidden && !was.hidden || !wallet && was.wallet)) {
      if (sheet.current) dismissPrivate();
      close();
    }
  }, [hidden, wallet]);
  const expand = text => {
    if (busy || sheet.current || hasLayer() || me.peek().id !== owner) return;
    change('');
    setLines(text);
    const layer = sheet.current = openCapture({ text, list: true, onDraft: (left, done) => {
      if (me.peek().id !== owner || sheet.current !== layer) return;
      if (done) close();
      else setLines(left);
    } });
    layer.done.then(() => {
      if (sheet.current !== layer) return;
      sheet.current = null;
      if (!hasLayer()) box.current?.querySelector('.sh-resume, input')?.focus({ preventScroll: true });
    });
  };
  useLayoutEffect(() => () => {
    sheet.current?.close();
    sheet.current = null;
  }, []);
  const key = e => {
    if (lines) {
      if (e.key === 'Escape' && !hasLayer()) { e.preventDefault(); e.stopPropagation(); close(); }
      return;
    }
    if (controls.current) return controls.current.key(e);
    if (e.isComposing || e.keyCode === 229 || hasLayer()) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    if (e.key === 'Enter') e.preventDefault();
  };
  if (lines) return html`<div class="sh-cmd" ref=${box} role="dialog" aria-label="快捷指令" onKeyDown=${key}>
    <div class="sh-cmd-in">
      <${Face} size=${30} mood="idle" />
      <${ResumeList} text=${lines} resume=${() => expand(lines)} />
      <${IconBtn} n="x" label="清除清單" size="s" onClick=${() => { setLines(''); requestAnimationFrame(() => inp.current?.focus()); }} />
    </div>
  </div>`;
  return html`<div class="sh-cmd" ref=${box} role="dialog" aria-label="快捷指令" onKeyDown=${key}>
    ${V && html`<${V} q=${q} set=${set} inp=${inp} controls=${controls} close=${close} busy=${busy} setBusy=${setBusy}
      cancelDictation=${cancelDictation} hasPlan=${hasPlan} />`}
    <label class="sh-cmd-in">
      <${Face} size=${30} mood=${mic ? 'listen' : busy || !V ? 'work' : 'idle'} />
      <input ref=${inp} value=${q} onInput=${e => change(e.target.value)} onPaste=${e => pasteLines(e, expand)}
        placeholder=${mic === 'waiting' ? '準備聽寫…' : mic ? '我在聽…' : '問芝芝，或直接輸入指令……'}
        aria-label="快捷指令" autocomplete="off" autocapitalize="off" spellcheck=${false} enterkeyhint="go" />
      ${(!V || q.trim() && booting.value) && html`<${Spinner} />`}
      ${(!q || mic) && canListen() && html`<${IconBtn} n="microphone" label=${mic === 'waiting' ? '取消聽寫' : mic ? '停止聽寫' : '用說的'}
        on=${mic ? true : undefined} class=${mic ? 'is-live' : ''} onClick=${e => { e.preventDefault(); talk(); }} />`}
      ${q && !mic && html`<${IconBtn} n="x" label="清除" size="s" onClick=${e => { e.preventDefault(); change(''); inp.current?.focus(); }} />`}
      ${!isTouch.value && html`<${Kbd}>${hasPlan.value || q.trim() ? 'Enter' : 'Esc'}</${Kbd}>`}
    </label>
  </div>`;
}
export const Helper = () => html`<${Fab} />${helper.value === 'mini' && html`<${Mini} />`}${helper.value === 'cmd' && html`<${CmdHost} />`}`;
