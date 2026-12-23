// 桌寵說提醒：時間到了走過來，用泡泡說，按完成、延後 10 分、打開。
// 關掉泡泡只是關掉提醒，不算做完；沒有理牠就縮成一行小字，不會再催。泡泡不蓋主要按鈕和你正在打字的那一行。
import { html, useLayoutEffect, useRef, useState } from '../../core/lib.mjs';
import { dismiss, later, inQuiet, alerts } from '../../core/remind.mjs';
import { go } from '../../core/router.mjs';
import { hm } from '../../core/time.mjs';
import { Btn, IconBtn, toast, cx } from '../../core/ui.mjs';
import { choices } from './brain.mjs';

export const stay = { ms: 25000 };                                                 // 沒有人理的時候，多久縮成小字
const HOVER = matchMedia('(hover: hover)').matches, LIFT = 0.05, GAP = 6, REACH = 0.6, clock = (t) => { const d = new Date(t); return (d.toDateString() === new Date().toDateString() ? '' : `${d.getMonth() + 1}/${d.getDate()} `) + hm(d); };

/** 這一則桌寵說不說：各功能的提醒、專注的時間到、回來時補說的、指定給桌寵的。全螢幕鬧鐘自己有畫面；自動化選了「芝芝裡面」的照樣出卡片 */
export const speaks = (a) => a.channel !== 'alarm' && !!(a.source || a.list || a.channel === 'pet' || a.key === 'focus');

// 自動化說「桌寵說」時接過來；安靜時段不接，讓它安安靜靜出一張卡片
export function hear(e) {
  const d = e.detail || {}, title = d.title || d.text; if (!title || inQuiet()) return; e.preventDefault(); const web = /^https?:/i.test(d.open || '') ? d.open : '', key = 'say:' + title;
  alerts.value = [...alerts.peek().filter((a) => a.key !== key), { key, t: Date.now(), channel: 'pet', title, body: d.title ? d.body : '', icon: 'workflow', tone: 'cheese', brief: true, open: web ? null : d.open || null, actions: web ? [{ id: 'web', label: '打開網頁', run: () => window.open(web, '_blank', 'noopener') }] : [] }].slice(-6);
}

async function act(a, x) {
  if (x.id === 'open') { dismiss(a.key); return go(a.open); }
  try { await x.run(a); } catch (e) { toast(e.message, { tone: 'bad' }); return; } dismiss(a.key);
}
const snooze = (a) => { const undo = later(a); toast('10 分鐘後再提醒你', { undo }); };

function Card({ a, more }) {
  const l = choices(a, { later: snooze }), lead = l.find((x) => x.lead), rest = l.filter((x) => x !== lead), when = !a.list && !a.veiled && Date.now() - a.t > 120000 && clock(a.t);   // 準時說的不用再寫一次幾點
  return html`<header><div><b>${a.title}</b>${!a.veiled && a.body && html`<p>${a.body}</p>`}${(when || more > 0) && html`<small>${[when, more > 0 && `還有 ${more} 則`].filter(Boolean).join('・')}</small>`}</div><${IconBtn} n="x" size="s" label="關閉提醒" onClick=${() => dismiss(a.key)} /></header>
    ${a.list && html`<ul>${a.list.slice(0, 4).map((x) => html`<li key=${x.key}><button type="button" onClick=${() => { dismiss(a.key); if (x.open) go(x.open); }}><time>${clock(x.t)}</time><span>${x.title}</span></button></li>`)}${a.list.length > 4 && html`<li>還有 ${a.list.length - 4} 個</li>`}</ul>`}
    ${!!l.length && html`<footer>${lead && html`<${Btn} kind="primary" block onClick=${() => act(a, lead)}>${lead.label}</${Btn}>`}<div>${rest.map((x, i) => html`<${Btn} key=${x.id} kind=${!lead && !i && x.id !== 'later' && x.id !== 'open' ? 'primary' : 'soft'} onClick=${() => act(a, x)}>${x.label}</${Btn}>`)}</div></footer>`}`;
}

const above = (mv, w) => { const r = mv.room(), c = mv.x + mv.size / 2, left = Math.max(10, Math.min(r.W - w - 10, c - w / 2)); return { left: left + 'px', bottom: Math.max(8, r.H - mv.y + mv.size * LIFT) + 'px', '--tip': Math.max(20, Math.min(w - 20, c - left)) + 'px' }; };
const beside = (mv, edge, h, reach) => { const r = mv.room(), c = mv.y + mv.size / 2, top = Math.max(8, Math.min(r.bottom - h - 8, c - h / 2)); return { top: top + 'px', [edge === 'l' ? 'left' : 'right']: (edge === 'l' ? r.left : r.W - r.right) + reach + 'px', '--tip': Math.max(18, Math.min(h - 18, c - top)) + 'px' }; };
const came = new Set();                                                            // 已經走過來說過的：放手、換頁之後不再自己走回中間

/**
 * 泡泡本身。edge：'l'｜'r'＝在邊邊說（牠探頭，泡泡在旁邊），null＝站在地上說（泡泡在頭上）。
 * small：只留一行小字，按了再打開；asked：使用者自己打開的，擋到東西也不收。roam：可不可以為了說話走幾步。sit(y)：在邊邊換高度
 */
export function Tell({ mv, a, more, edge, small, asked, roam, sit, fold, unfold }) {
  const ref = useRef(), [at, setAt] = useState(null), reach = Math.round(mv.size * REACH) + GAP;
  useLayoutEffect(() => {
    const n = ref.current; let live = true, left = stay.ms; const fit = () => live && setAt(edge ? beside(mv, edge, n.offsetHeight, reach) : above(mv, n.offsetWidth));
    const place = async (first) => {
      if (first && !small) await new Promise((ok) => setTimeout(ok, 140));          // 等牠放下手邊的事（原本在散步的會先停下來）
      if (!edge && !mv.floor) await mv.settle(); if (!live) return; const come = first && !small && roam && !came.has(a.key), s = edge ? mv.edgeSpot(edge, n.offsetWidth, n.offsetHeight, reach, first) : mv.tellSpot(n.offsetWidth, n.offsetHeight, LIFT, come);
      if (s.go) { if (edge) sit(s.y); else await mv.walkTo(s.x, 3.2); } if (!live) return; came.add(a.key); if (s.n >= 100 && !small && !asked) return fold(); fit();
    };
    place(true).then(() => { if (live) mv.watch = fit; });
    // 換頁、捲動之後按鈕可能跑到泡泡底下；滑鼠停在上面、正在用鍵盤選的時候不倒數
    let beat = 0; const t = setInterval(() => { if (document.hidden) return; if (!mv.done && (!small || ++beat % 5 === 0)) place(false); if (small || n.matches(HOVER ? ':hover, :focus-within' : ':focus-within')) return; left -= 1000; if (left <= 0) (a.brief ? dismiss(a.key) : fold()); }, 1000);
    return () => { live = false; clearInterval(t); if (mv.watch === fit) mv.watch = null; };
  }, [edge, small, a.key]);
  const style = { ...(at || { opacity: 0, pointerEvents: 'none' }), ...(edge && { '--room': reach + 'px' }) }, cls = edge && 'at-' + edge;
  if (small) return html`<button type="button" class=${cx('mp-say is-tell', cls)} ref=${ref} style=${style} aria-label=${`提醒：${a.title}。按一下打開`} onClick=${unfold}><span>${a.title}</span>${more > 0 && html`<i>${more + 1}</i>`}</button>`;
  return html`<section class=${cx('mp-tell', cls)} ref=${ref} style=${style} role="group" aria-label="提醒"><${Card} a=${a} more=${more} /></section>`;
}
