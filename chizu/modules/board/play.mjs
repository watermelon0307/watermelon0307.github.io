// 播放：簡報（一張一張看）和姿勢練習（到時間自動換下一張）。
import { html, useRef, useState, useEffect } from '../../core/lib.mjs';
import { Btn, IconBtn, Field, Options, Stepper, Toggle, sheet, useSize, useLatest, reduced, toast, cx } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { fmtClock, nowISO } from '../../core/time.mjs';
import { play as sound } from '../../core/sound.mjs';
import { readingOrder } from '../canvas/doc.mjs';
import { thumbOf } from '../sticky/paper.mjs';
import { Shot } from './shot.mjs';

const TIMES = [{ v: 30, label: '30 秒' }, { v: 60, label: '1 分鐘' }, { v: 120, label: '2 分鐘' }, { v: 300, label: '5 分鐘' }, { v: 600, label: '10 分鐘' }, { v: 0, label: '自己訂' }];
const FIRST = { secs: 60, own: 45, many: 10, shuffle: true, gray: false, mirror: false };

/** 選了兩張以上就播選到的，不然整塊板子照看的順序 */
function chosen(s) {
  const some = s.picked(), all = s.pictures.filter((n) => n.data.blobId);
  return readingOrder(some.length > 1 ? all.filter((n) => some.includes(n.id)) : all);
}
function enough(list) { if (!list.length) toast('板子上還沒有圖', { icon: 'images' }); return list.length > 0; }
const full = (render, title) => sheet(render, { bare: true, size: 'full', title, cls: 'rb-full' }).done;

export function slides(s) {
  const list = chosen(s);
  if (!enough(list)) return null;
  const from = Math.max(0, list.findIndex((n) => n.id === s.picked()[0]));
  return full(({ close }) => html`<${Slides} list=${list} from=${from} gray=${!!s.obj?.gray} close=${close} />`, '簡報播放');
}
export async function practice(s) {
  const list = chosen(s);
  if (!enough(list)) return;
  const plan = await sheet(({ close }) => html`<${Setup} total=${list.length} close=${close} />`, { title: '姿勢練習', size: 's' }).done;
  if (plan) await full(({ close }) => html`<${Practice} list=${list} plan=${plan} board=${s.obj} close=${close} />`, '姿勢練習');
}

// ── 共用 ──
/** 練習和播放時螢幕不要自己關掉 */
function useAwake() {
  useEffect(() => {
    let lock = null, off = false;
    const ask = async () => { try { if (!off && document.visibilityState === 'visible') lock = await navigator.wakeLock?.request('screen'); } catch { /* 省電模式會拒絕，照常播 */ } };
    ask(); document.addEventListener('visibilitychange', ask);
    return () => { off = true; document.removeEventListener('visibilitychange', ask); lock?.release?.(); };
  }, []);
}
/** 閒著就把按鈕收起來 */
function useIdle() {
  const [quiet, set] = useState(false), timer = useRef(0);
  const wake = () => { set(false); clearTimeout(timer.current); timer.current = setTimeout(() => set(true), 2600); };
  useEffect(() => { wake(); return () => clearTimeout(timer.current); }, []);
  return [quiet, wake];
}
/** 焦點可能停在剛關掉的選單上，所以整個視窗都聽 */
function useKeys(keys) {
  const latest = useLatest(keys);
  useEffect(() => {
    const down = (e) => { const run = latest.current[e.key]; if (!run || e.metaKey || e.ctrlKey || (e.target.closest?.('.rb-full button') && [' ', 'Enter'].includes(e.key))) return; e.preventDefault(); e.stopPropagation(); run(); };
    addEventListener('keydown', down, true);
    return () => removeEventListener('keydown', down, true);
  }, []);
}
/** 左右滑：手指一次滑過去換一張 */
function swipe(go) {
  let from = null;
  return {
    onTouchStart: (e) => { from = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; },
    onTouchEnd: (e) => { const p = e.changedTouches[0]; if (!from || !p) return; const x = p.clientX - from.x, y = p.clientY - from.y; from = null; if (Math.abs(x) > 50 && Math.abs(x) > Math.abs(y) * 1.6) go(x < 0 ? 1 : -1); }
  };
}
const warm = (n) => n && blobs.url(n.data.blobId).then((u) => { if (u) new Image().src = u; });

// ── 簡報 ──
function Slides({ list, from, gray, close }) {
  const box = useRef(), size = useSize(box), [i, set] = useState(from), [auto, setAuto] = useState(false), [quiet, wake] = useIdle(), n = list[i];
  const go = (d) => { set((v) => Math.max(0, Math.min(list.length - 1, v + d))); wake(); };
  useAwake();
  useKeys({ ArrowRight: () => go(1), ArrowDown: () => go(1), ' ': () => go(1), Enter: () => go(1), ArrowLeft: () => go(-1), ArrowUp: () => go(-1), Escape: close });
  useEffect(() => { warm(list[i + 1]); }, [i]);
  useEffect(() => { if (!auto) return undefined; const t = setInterval(() => set((v) => (v + 1) % list.length), 5000); return () => clearInterval(t); }, [auto]);
  const words = [n.data.alt, n.data.author].filter(Boolean).join('・');
  return html`<div class=${cx('rb-play', quiet && 'is-quiet')} onPointerMove=${(e) => e.pointerType !== 'touch' && wake()} onPointerDown=${wake} ...${swipe(go)}>
    <div class="rb-stage" ref=${box}>${size.w > 0 && html`<${Shot} key=${n.id} n=${n} w=${size.w} h=${size.h} gray=${gray} />`}</div>
    <button type="button" class="rb-side is-l" aria-label="上一張" disabled=${!i} onClick=${() => go(-1)} /><button type="button" class="rb-side is-r" aria-label="下一張" disabled=${i === list.length - 1} onClick=${() => go(1)} />
    <div class="rb-ctl">${words && html`<p>${words}</p>`}<div class="rb-ctl-b">
      <${IconBtn} n="chevron-left" label="上一張" disabled=${!i} onClick=${() => go(-1)} /><span aria-live="polite">${i + 1}／${list.length}</span><${IconBtn} n="chevron-right" label="下一張" disabled=${i === list.length - 1} onClick=${() => go(1)} />
      <${IconBtn} n=${auto ? 'pause' : 'play'} label=${auto ? '停止自動換' : '每 5 秒自動換'} on=${auto} onClick=${() => setAuto(!auto)} /><${IconBtn} n="x" label="結束播放" onClick=${close} />
    </div></div>
  </div>`;
}

// ── 姿勢練習 ──
function Setup({ total, close }) {
  const [p, set] = useState(() => ({ ...FIRST, ...settings.peek('board.practice', {}) })), put = (v) => set({ ...p, ...v }), secs = p.secs || p.own, many = Math.min(p.many, total);
  const start = () => { settings.set('board.practice', p); close({ ...p, secs, many }); };
  return html`<div class="rb-setup">
    <${Field} label="每張畫多久"><${Options} cols=${3} label="每張畫多久" value=${p.secs} options=${TIMES} onChange=${(v) => put({ secs: v })} /></${Field}>
    ${!p.secs && html`<${Field} label="幾秒" row><${Stepper} value=${p.own} min=${5} max=${3600} step=${p.own >= 120 ? 30 : 5} label="幾秒" unit="秒" onChange=${(own) => put({ own })} /></${Field}>`}
    <${Field} label="畫幾張" row><${Stepper} value=${many} min=${1} max=${total} label="畫幾張" unit="張" onChange=${(v) => put({ many: v })} /></${Field}>
    <${Field} label="打亂順序" row><${Toggle} on=${p.shuffle} label="打亂順序" onChange=${(v) => put({ shuffle: v })} /></${Field}>
    <${Field} label="黑白" row><${Toggle} on=${p.gray} label="黑白" onChange=${(v) => put({ gray: v })} /></${Field}>
    <${Field} label="隨機左右翻轉" row><${Toggle} on=${p.mirror} label="隨機左右翻轉" onChange=${(v) => put({ mirror: v })} /></${Field}>
    <${Btn} kind="primary" size="l" block onClick=${start}>開始，約 ${fmtClock(secs * many)}</${Btn}>
  </div>`;
}
function deal(list, p) {
  const all = [...list];
  if (p.shuffle) for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
  return all.slice(0, p.many).map((n) => ({ n, mirror: p.mirror && Math.random() < 0.5 }));
}

function Practice({ list, plan, board, close }) {
  const [round, setRound] = useState(0), [cards, setCards] = useState(() => deal(list, plan)), [i, setI] = useState(0), [left, setLeft] = useState(plan.secs), [paused, pause] = useState(false), [done, finish] = useState(null);
  const box = useRef(), size = useSize(box), [quiet, wake] = useIdle(), spent = useRef(0), clock = useRef({ left: plan.secs, at: 0 }), startAt = useRef(nowISO());
  const seen = useRef(new Set());
  const show = (k) => { if (k >= cards.length) { sound('done'); finish({ count: seen.current.size, secs: Math.round(spent.current) }); return; } clock.current.left = plan.secs; setLeft(plan.secs); setI(Math.max(0, k)); };
  useAwake();
  useEffect(() => { seen.current.add(i); warm(cards[i + 1]?.n); }, [i, round]);
  useEffect(() => {
    if (paused || done) return undefined;
    let at = performance.now();
    const tick = () => {
      const now = performance.now(), gone = Math.min(1, (now - at) / 1000); at = now;
      spent.current += gone; clock.current.left -= gone;
      if (clock.current.left <= 0) { sound('check'); show(i + 1); } else setLeft(clock.current.left);
    };
    const t = setInterval(tick, 200);
    return () => clearInterval(t);
  }, [paused, done, i, round]);
  // 切到別的 App 時先停住，回來再繼續，不會漏看
  useEffect(() => { const hide = () => { if (document.visibilityState === 'hidden') pause(true); }; document.addEventListener('visibilitychange', hide); return () => document.removeEventListener('visibilitychange', hide); }, []);
  const toggle = () => { pause((v) => !v); wake(); }, go = (d) => { show(i + d); wake(); };
  const end = () => (seen.current.size > 1 || spent.current > 20 ? finish({ count: seen.current.size, secs: Math.round(spent.current) }) : close());
  useKeys(done ? { Escape: close } : { ' ': toggle, ArrowRight: () => go(1), ArrowLeft: () => go(-1), Escape: end });
  const again = () => { seen.current = new Set(); spent.current = 0; startAt.current = nowISO(); clock.current.left = plan.secs; setCards(deal(list, plan)); setLeft(plan.secs); setI(0); pause(false); finish(null); setRound((v) => v + 1); };
  if (done) return html`<${Finished} done=${done} cards=${cards} plan=${plan} board=${board} startAt=${startAt.current} again=${again} close=${close} />`;
  const now = cards[i];
  return html`<div class=${cx('rb-play is-practice', quiet && !paused && 'is-quiet')} onPointerMove=${(e) => e.pointerType !== 'touch' && wake()} onPointerDown=${wake} ...${swipe(go)}>
    <div class="rb-stage" ref=${box}>${size.w > 0 && html`<${Shot} key=${i + '-' + round} n=${now.n} w=${size.w} h=${size.h} gray=${plan.gray} mirror=${now.mirror} />`}</div>
    <div class="rb-ctl"><div class="rb-ctl-b"><${IconBtn} n="chevron-left" label="上一張" disabled=${!i} onClick=${() => go(-1)} /><${IconBtn} n=${paused ? 'play' : 'pause'} label=${paused ? '繼續' : '暫停'} onClick=${toggle} /><${IconBtn} n="chevron-right" label="下一張" onClick=${() => go(1)} /><${IconBtn} n="x" label="結束練習" onClick=${end} /></div></div>
    <div class="rb-time" role="timer"><b class=${left <= 5.05 ? 'is-soon' : ''}>${fmtClock(Math.max(0, Math.ceil(left)))}</b><span>${paused ? '暫停' : `${i + 1}／${cards.length}`}</span></div>
    <i class=${cx('rb-left', !reduced.value && 'is-smooth')} style=${{ transform: `scaleX(${Math.max(0, left / plan.secs)})` }} />
  </div>`;
}

const Small = ({ n }) => { const [src, set] = useState(null); useEffect(() => { thumbOf(n.data.blobId, 320).then(set, () => {}); }, []); return src ? html`<${Shot} n=${n} w=${96} h=${96} src=${src} />` : html`<div class="rb-shot" />`; };
function Finished({ done, cards, plan, board, startAt, again, close }) {
  const [kept, keep] = useState(false), minutes = Math.max(1, Math.round(done.secs / 60));
  const save = () => { store.create('session', { type: 'focus', title: '姿勢練習', startAt, endAt: nowISO(), minutes, category: 'create', note: `${board ? titleOf(board) + '，' : ''}畫了 ${done.count} 張` }, { label: '記下姿勢練習' }); keep(true); toast('記進時間紀錄了', { undo: true, icon: 'check' }); };
  return html`<div class="rb-play is-end"><div>
    <h2>畫了 ${done.count} 張，${fmtClock(done.secs)}</h2>
    <div class="rb-shots">${cards.slice(0, done.count).slice(0, 24).map((c) => html`<${Small} key=${c.n.id} n=${c.n} />`)}</div>
    <div class="rb-ends"><${Btn} kind="primary" size="l" onClick=${again}>再畫一輪</${Btn}><${Btn} size="l" disabled=${kept} icon=${kept ? 'check' : 'timer'} onClick=${save}>${kept ? '記好了' : '記進時間紀錄'}</${Btn}><${Btn} size="l" kind="plain" onClick=${close}>回到板子</${Btn}></div>
  </div></div>`;
}
