// 芝芝 CHIZU：戴著起司帽的奶油小貓，整個 App 的臉。純 SVG 手寫路徑，帽子、衣服、毛色可以自由搭配。
//   <Chizu state size hat outfit coat look={{ x, y }} speed animated label onPoke class />   站著、坐著的整隻
//     state：idle rest read work cheese music create remind think happy oops wave run done fail wait（外加 walk 散步、hang 被拎起來、peek 從下緣探頭）
//     沒給 hat／outfit／coat 就用使用者在桌寵工坊選的那一套（節日會自動換帽子）；look 的 x、y 是 -1～1，眼睛會看過去；label 給 '' 表示只是裝飾
//   <ChizuFace size mood />     小頭像，16px 也認得出來。mood：idle happy think work oops sleep wave listen read remind done fail wait
//   <ChizuLoader size label />  載入中：尾巴繞著芝芝轉一圈
//   <Prop name size />          小插圖 45 種，名稱見 PROP_NAMES
//   chizuSVG({ state, size, hat, outfit, coat, face, prop }) → 靜態 SVG 字串（不需要瀏覽器時從 ./svg.mjs 拿）
// 空狀態用法：html`<${Empty} art=${html`<${Chizu} state="read" size=${132} label="" />`} …/>`
import { html, useEffect, useMemo, useRef, useState } from '../core/lib.mjs';
import { loadCSS } from '../core/ui/hooks.mjs';
import { draw } from './poses.mjs';
import { drawFace, drawLoader, FACE_BOX, LOADER_BOX } from './small.mjs';
import { drawProp, PROPS } from './props.mjs';
import { BOX, thick, newId } from './svg.mjs';
import { lookNow, checkHoliday } from './look.mjs';
loadCSS(new URL('./mascot.css', import.meta.url).href);
if (typeof window !== 'undefined') { (window.requestIdleCallback || ((f) => setTimeout(f, 800)))(() => checkHoliday()); setInterval(() => checkHoliday(), 1800000); }

// 離開畫面就暫停：全部的芝芝共用一個觀察器
let io = null; const seen = new WeakMap();
function useOffscreen(ref, on) {
  useEffect(() => {
    const el = ref.current; if (!on || !el || typeof IntersectionObserver === 'undefined') return;
    io ||= new IntersectionObserver((l) => l.forEach((e) => e.target.classList.toggle('is-off', !e.isIntersecting)), { rootMargin: '80px' });
    seen.set(el, 1); io.observe(el); return () => io.unobserve(el);
  }, [on]);
}
const useId = () => { const r = useRef(''); return r.current ||= newId(); };
const cls = (...a) => a.filter(Boolean).join(' ');

export function Chizu({ state = 'idle', size = 160, hat, outfit, coat, look, speed = 1, animated = true, label = '芝芝', onPoke, class: c = '', style }) {
  const id = useId(), ref = useRef(), mine = lookNow(), h = hat || mine.hat, o = outfit || mine.outfit, f = coat || mine.coat, [poke, setPoke] = useState(0);
  const body = useMemo(() => `<g class="m-in" data-s="${state}">${draw({ state, hat: h, outfit: o, coat: f, id, k: thick(size) })}</g>`, [state, h, o, f, thick(size)]);
  useOffscreen(ref, animated);
  useEffect(() => { if (!poke) return; const t = setTimeout(() => setPoke(0), 460); return () => clearTimeout(t); }, [poke]);
  const vars = { '--spd': speed !== 1 ? speed : undefined, '--lx': look ? Math.max(-1, Math.min(1, look.x || 0)) : undefined, '--ly': look ? Math.max(-1, Math.min(1, look.y || 0)) : undefined, ...style };
  const svg = html`<svg ref=${ref} xmlns="http://www.w3.org/2000/svg" class=${cls('czm', 'is-' + state, !animated && 'is-still', poke && 'is-poke', !onPoke && c)} width=${size} height=${size} viewBox=${BOX} style=${vars} role=${label && !onPoke ? 'img' : undefined} aria-label=${label && !onPoke ? label : undefined} aria-hidden=${label && !onPoke ? undefined : 'true'} dangerouslySetInnerHTML=${{ __html: body }} />`;
  return onPoke ? html`<button type="button" class=${cls('czm-b', c)} aria-label=${label || '芝芝'} onClick=${(e) => { setPoke((n) => n + 1); onPoke(e); }}>${svg}</button>` : svg;
}
export function ChizuFace({ size = 40, mood = 'idle', hat, coat, animated, label = '', class: c = '' }) {
  const id = useId(), ref = useRef(), mine = lookNow(false), h = hat || mine.hat, f = coat || mine.coat, live = animated ?? size >= 24, lod = size < 19 ? 16 : size < 26 ? 22 : size < 40 ? 32 : 48;
  const body = useMemo(() => drawFace({ size: lod, mood, hat: h, coat: f, id }), [lod, mood, h, f]); useOffscreen(ref, live);
  return html`<svg ref=${ref} xmlns="http://www.w3.org/2000/svg" class=${cls('czm is-face', 'is-' + mood, !live && 'is-still', c)} width=${size} height=${size} viewBox=${FACE_BOX} role=${label ? 'img' : undefined} aria-label=${label || undefined} aria-hidden=${label ? undefined : 'true'} dangerouslySetInnerHTML=${{ __html: body }} />`;
}
export function ChizuLoader({ size = 88, label = '載入中', class: c = '' }) {
  const id = useId(), mine = lookNow(false), body = useMemo(() => drawLoader({ size, hat: mine.hat, coat: mine.coat, id }), [size, mine.hat, mine.coat]);
  return html`<span class=${cls('czm-load', c)} role="status"><svg xmlns="http://www.w3.org/2000/svg" class="czm is-load" width=${size} height=${size} viewBox=${LOADER_BOX} aria-hidden="true" dangerouslySetInnerHTML=${{ __html: body }} />${label && html`<span>${label}</span>`}</span>`;
}
export function Prop({ name, size = 72, label = '', class: c = '' }) {
  const body = useMemo(() => drawProp(name, thick(size, 72)), [name, thick(size, 72)]);
  return html`<svg xmlns="http://www.w3.org/2000/svg" class=${cls('czm-prop', c)} width=${size} height=${size} viewBox="0 0 96 96" role=${label ? 'img' : undefined} aria-label=${label ? (label === true ? PROPS[name] : label) : undefined} aria-hidden=${label ? undefined : 'true'} dangerouslySetInnerHTML=${{ __html: body }} />`;
}
export { chizuSVG, STATES, STATE_NAMES, HAT_NAMES, OUTFIT_NAMES, COAT_NAMES, PROP_NAMES, MOOD_LIST } from './svg.mjs';
export { lookNow, holiday, holidayOn, checkHoliday, skipHoliday, festiveNow } from './look.mjs';
