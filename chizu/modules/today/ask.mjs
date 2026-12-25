// 首頁最上面那一塊：芝芝趴在輸入列上，跟芝芝說一句話，或直接按常用的幾件事。
import { html, useRef, useEffect } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { quickList } from '../../core/registry.mjs';
import { today } from '../../core/time.mjs';
import { Icon, cx } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { Art, mascotOn } from '../../core/ui/face.mjs';
import { isDark } from '../../core/theme.mjs';
import { AskLine, asking } from '../../shell/ask.mjs';
import { startQuick } from '../../shell/capture.mjs';
import { callAI, ownCat } from '../../shell/state.mjs';

const KEYS = ['task', 'event', 'note', 'health'], wish = (h) => (h >= 21 || h < 4 ? '今天過得怎麼樣？' : h >= 18 ? '還想做點什麼？' : '今天想做點什麼？');
export const keysAble = () => quickList().filter((q) => q.act), keysOn = () => { const can = keysAble(); return settings.get('today.keys', KEYS).map((id) => can.find((q) => q.id === id)).filter(Boolean); };
export const flipKey = (id) => { const l = keysOn().map((q) => q.id); settings.set('today.keys', l.includes(id) ? l.filter((x) => x !== id) : [...l, id]); };
export function AskCard({ text, busy, hour }) {
  const list = keysOn(), late = hour >= 22 || hour < 5, night = late && isDark.value, mood = asking.value || (busy ? 'work' : late ? 'sleep' : 'idle');
  const box = useRef(); useEffect(() => { const io = new IntersectionObserver(([e]) => { ownCat.value = e.isIntersecting ? 1 : 0; }, { threshold: 0.35 }); io.observe(box.current); return () => { io.disconnect(); ownCat.value = 0; }; }, []);
  return html`<section class="td-ask" ref=${box}><div class="td-ask-t"><h2>${wish(hour)}</h2><p class=${busy ? 'is-busy' : ''} aria-live="polite">${text || '交給芝芝幫你整理。'}</p></div>${mascotOn() && html`<button type="button" class=${cx('td-cat', night && 'is-night')} aria-label="和芝芝說話" onClick=${() => callAI()}>${night && !asking.value && !busy ? html`<${Art} scene="night" size=${118} />` : html`<${Chizu} pose="peek" mood=${mood} size=${132} />`}</button>`}<${AskLine} bare />
    ${list.length > 0 && html`<div class=${cx('td-keys', list.length < 5 && 'is-few')}>${list.map((q) => html`<button type="button" key=${q.id} class="td-key" onClick=${() => startQuick(q.id, { date: today() })}><${Icon} n=${q.icon} />${q.act}</button>`)}</div>`}</section>`;
}
