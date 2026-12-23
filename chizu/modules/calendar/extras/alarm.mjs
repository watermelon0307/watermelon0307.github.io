// 選了「唸出來」或「全螢幕鬧鐘」的提醒。兩種都要芝芝開著；聲音要先在頁面上點過一下，瀏覽器才肯播。
import { html, useState, useEffect } from '../../../core/lib.mjs';
import { sheet, Btn, Icon, useNow, loadCSS } from '../../../core/ui.mjs';
import { speak, canSpeak } from '../../../core/speech.mjs';
import { dismiss } from '../../../core/remind.mjs';
import { hm } from '../../../core/time.mjs';

loadCSS(new URL('../make.css', import.meta.url).href);
// 柔和的兩個音，每兩秒一次，最多響兩分鐘
function ring() {
  let ctx, t, n = 0; try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch { return { ok: () => false, stop() {} }; }
  const beep = () => { if (++n > 60) return clearInterval(t); [784, 988].forEach((f, i) => { const o = ctx.createOscillator(), g = ctx.createGain(), at = ctx.currentTime + i * 0.22; o.frequency.value = f; g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(0.16, at + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, at + 0.9); o.connect(g).connect(ctx.destination); o.start(at); o.stop(at + 1); }); };
  beep(); t = setInterval(beep, 2000); return { ok: () => ctx.state === 'running', wake: () => ctx.resume(), stop() { clearInterval(t); ctx.close().catch(() => {}); } };
}
function Alarm({ a, close }) {
  const now = useNow(1000), [r] = useState(ring), [quiet, setQuiet] = useState(false); useEffect(() => { const t = setTimeout(() => setQuiet(!r.ok()), 400); return () => { clearTimeout(t); r.stop(); }; }, []);
  const act = (x) => { x?.run(); dismiss(a.key); close(); };
  return html`<div class="cm-alarm" onPointerDown=${() => { r.wake?.(); setQuiet(false); }}><time>${hm(now)}</time><h2>${a.title}</h2><p>${a.body}</p>${quiet && html`<small><${Icon} n="volume-x" />點一下畫面才會有聲音</small>`}<footer><${Btn} kind="primary" size="l" onClick=${() => act(a.actions.find((x) => x.id === 'start'))}>${a.actions.some((x) => x.id === 'start') ? '開始執行' : '知道了'}</${Btn}>${a.actions.filter((x) => ['nap', 'd10'].includes(x.id)).map((x) => html`<${Btn} size="l" onClick=${() => act(x)}>10 分鐘後再響</${Btn}>`)}<${Btn} kind="plain" onClick=${() => act()}>關掉</${Btn}></footer></div>`;
}
export function sound(a) {
  if (a.channel === 'alarm') return sheet(({ close }) => html`<${Alarm} a=${a} close=${close} />`, { bare: true, size: 'full', sticky: true, title: a.title, cls: 'cm-alarm-w' });
  if (a.channel === 'voice' && canSpeak()) speak(`${a.title}。${a.body || ''}`, { id: a.key }).catch(() => {});
}
