// 演講者視窗：這一張、下一張、備註、時間。換頁從這裡或投影的那個視窗按都可以，兩邊一起動。
import { html, useRef, useState, useEffect } from '../../core/lib.mjs';
import { IconBtn, Btn, Icon, Stepper, Field, popover, toast, cx, inField, useLatest } from '../../core/ui.mjs';
import { useBare, usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { deckOf } from './deck.mjs';
import { sceneOf } from './scene.mjs';
import { nameOf } from './model.mjs';
import { Thumb } from './page.mjs';
import { Screen } from './play.mjs';
import { Ink } from './ink.mjs';
import { openLink } from './link.mjs';
import { clock, paceAt } from './practice.mjs';

const pop = (hash, name) => { const u = new URL(location.href); u.hash = hash; const w = window.open(u.href, name, 'popup,width=1120,height=720'); if (!w) toast('瀏覽器擋住了新視窗。允許這個網站開新視窗，再按一次', { tone: 'warn' }); return w; };
export const openSpeaker = (id, i = 0) => pop(`#/slides/${id}/speaker?at=${i + 1}`, 'chizu-speaker-' + id), openPlay = (id, i = 0) => pop(`#/slides/${id}/play?at=${i + 1}`, 'chizu-play-' + id);
const after = (deck, i, d) => { for (let k = i + d; k >= 0 && k < deck.slides.length; k += d) if (!deck.slides[k].skip) return k; return -1; };

export function Speaker({ id, query = {} }) {
  useBare(true); const deck = deckOf(id), pane = usePane(), n = deck.slides.length, [st, set] = useState({ i: Math.min(n - 1, Math.max(0, (+query.at || 1) - 1)), step: 0, turn: 0, dir: 1, began: 0, black: '' }), [live, setLive] = useState(null), [now, tick] = useState(Date.now()), link = useRef(), [laser, setLaser] = useState(false), [ink, setInk] = useState({}), size = settings.get('slides.notes') || 20;
  const i = Math.min(st.i, n - 1), slide = deck.slides[i], scene = sceneOf(deck, i), nx = after(deck, i, 1), target = (deck.target || 0) * 60000;
  const took = useLatest((m) => { if (m.t === 'state') { setLive(true); set((s) => ({ ...m, turn: s.i === m.i ? s.turn : s.turn + 1, dir: m.i >= s.i ? 1 : -1 })); } else if (m.t === 'bye') setLive(false); });
  useEffect(() => { link.current = openLink(id, (m) => took.current(m)); link.current.send({ t: 'hello' }); const t = setTimeout(() => setLive((v) => v ?? false), 700), c = setInterval(() => tick(Date.now()), 500); return () => { clearTimeout(t); clearInterval(c); link.current.close(); }; }, []);
  // 投影的視窗還沒開也能先翻：自己記到哪一張
  const cmd = (act, more) => { if (live) return link.current.send({ t: 'cmd', do: act, ...more }); set((s) => { if (act === 'go') return { ...s, i: more.i, step: 0, turn: s.turn + 1 }; if (act === 'restart') return { ...s, began: Date.now() }; const d = act === 'next' ? 1 : act === 'prev' ? -1 : 0; if (!d) return s; const steps = sceneOf(deck, s.i).steps, step = s.step + d; if (step >= 0 && step <= steps) return { ...s, step, began: s.began || Date.now() }; const k = after(deck, s.i, d); return k < 0 ? s : { ...s, i: k, step: d > 0 ? 0 : sceneOf(deck, k).steps, turn: s.turn + 1, dir: d, began: s.began || Date.now() }; }); };
  const keys = useLatest((e) => { if (inField(e.target) || e.metaKey || e.ctrlKey || document.querySelector('.cz-pop-w, .cz-sheet-w')) return; if (e.target.closest?.('button') && [' ', 'Enter'].includes(e.key)) return; const act = { ArrowRight: 'next', ArrowDown: 'next', PageDown: 'next', ' ': 'next', Enter: 'next', ArrowLeft: 'prev', ArrowUp: 'prev', PageUp: 'prev', Backspace: 'prev', b: 'black', B: 'black', '.': 'black' }[e.key]; if (act) { e.preventDefault(); cmd(act); } });
  useEffect(() => { const h = (e) => keys.current(e); addEventListener('keydown', h); return () => removeEventListener('keydown', h); }, []);
  const gone = st.began ? now - st.began : 0, late = target && st.began ? gone - paceAt(deck, i, target) : 0, share = target ? Math.min(1, gone / target) : 0, over = target && gone > target, frac = (e) => { const b = e.currentTarget.querySelector('.sl-show').getBoundingClientRect(); return { x: (e.clientX - b.left) / b.width, y: (e.clientY - b.top) / b.height }; };
  const timer = (e) => popover(e.currentTarget, () => html`<${Timer} id=${id} onRestart=${() => cmd('restart')} />`, { width: 280, cls: 'sl-popover' }), zoom = (d) => settings.set('slides.notes', Math.max(14, Math.min(44, size + d)));
  return html`<div class=${cx('sl-sp', pane.size === 'narrow' && 'is-phone')}><header><button type="button" class=${cx('sl-time', over && 'is-over')} onClick=${timer} aria-label="時間設定"><b>${clock(gone)}</b><span>${target ? `／${clock(target)}` : '設定時間'}</span></button>${late !== 0 && html`<span class=${cx('sl-late', Math.abs(late) > 30000 && (late > 0 ? 'is-late' : 'is-early'))}>${Math.abs(late) < 15000 ? '剛好' : late > 0 ? `慢 ${clock(late)}` : `快 ${clock(-late)}`}</span>`}<time>${new Date(now).toTimeString().slice(0, 5)}</time></header>${target > 0 && html`<i class=${cx('sl-tbar', over && 'is-over')} style=${{ '--w': share }} />`}
    <section class="sl-sp-now"><h3>第 ${i + 1} 張，共 ${n} 張${scene.steps > 0 && html`<small>第 ${st.step}／${scene.steps} 步</small>`}</h3><div class=${cx('sl-sp-s', st.black && 'is-black')} style=${{ aspectRatio: `${scene.W}/${scene.H}` }} onPointerMove=${(e) => laser && link.current.send({ t: 'laser', ...frac(e) })} onPointerLeave=${() => laser && link.current.send({ t: 'laser', x: null })}><${Screen} deck=${deck} at=${{ ...st, i }} dim><${Ink} W=${scene.W} H=${scene.H} list=${ink[slide.id]} pen=${laser === 'pen' && '#e5484d'} onChange=${(list) => { setInk({ ...ink, [slide.id]: list }); link.current.send({ t: 'ink', sid: slide.id, list }); }} /></${Screen}></div></section>
    <section class="sl-sp-next"><h3>${nx < 0 ? '最後一張了' : '下一張'}</h3>${nx >= 0 && html`<button type="button" aria-label=${`跳到第 ${nx + 1} 張：${nameOf(deck.slides[nx], nx)}`} onClick=${() => cmd('go', { i: nx })}><${Thumb} deck=${deck} i=${nx} /></button>`}</section>
    <section class="sl-sp-notes"><h3>備註<span><${IconBtn} n="minus" size="s" label="字小一點" onClick=${() => zoom(-2)} /><${IconBtn} n="plus" size="s" label="字大一點" onClick=${() => zoom(2)} /></span></h3><div style=${{ fontSize: size + 'px' }}>${slide.notes ? slide.notes : html`<p>這一張沒有備註</p>`}</div></section>
    <footer>${live === false ? html`<${Btn} kind="primary" size="l" icon="play" onClick=${() => openPlay(id, i)}>打開投影的視窗</${Btn}>` : html`<${IconBtn} n="cursor-click" label="雷射點" on=${laser === 'dot'} onClick=${() => setLaser(laser === 'dot' ? false : 'dot')} /><${IconBtn} n="pen" label="畫筆" on=${laser === 'pen'} onClick=${() => setLaser(laser === 'pen' ? false : 'pen')} /><${IconBtn} n="moon" label="黑幕" on=${!!st.black} onClick=${() => cmd('black')} />`}<span /><${Btn} size="l" icon="caret-left" aria-label="上一步" onClick=${() => cmd('prev')} /><${Btn} size="l" kind=${live === false ? undefined : 'primary'} class="sl-go" onClick=${() => cmd('next')}>下一步<${Icon} n="caret-right" size=${18} /></${Btn}></footer></div>`;
}
function Timer({ id, onRestart }) { const deck = deckOf(id); return html`<div class="sl-pop"><${Field} label="預計講多久" hint=${deck.runs?.length ? '配速照你上次練習的節奏。' : '配速先平均分給每一張。練習一次之後，會照你的節奏。'}><${Stepper} value=${deck.target || 0} min=${0} max=${240} onChange=${(target) => store.update(id, { target }, { label: '預計時間', undo: false })} unit="分" /></${Field}><${Btn} block icon="arrow-counter-clockwise" onClick=${onRestart}>時間歸零</${Btn}></div>`; }
export { titleOf };
