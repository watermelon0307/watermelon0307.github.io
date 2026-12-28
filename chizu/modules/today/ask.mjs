// 首頁最上面那一塊：芝芝趴在輸入列上，跟芝芝說一句話，或直接按常用的幾件事。
import { html, useRef, useLayoutEffect } from '../../core/lib.mjs';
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
// 同時開兩欄時，卸下其中一張輸入卡不能讓另一張旁邊又冒出懸浮按鈕。
const visibleCards=new Set();
export function AskCard({ text, busy, hour, compact = false }) {
  const list = compact ? [] : keysOn(), late = hour >= 22 || hour < 5, night = late && isDark.value, mood = asking.value || (busy ? 'work' : late ? 'sleep' : 'idle');
  const box=useRef();
  useLayoutEffect(()=>{
    if(compact)return;
    const node=box.current;
    let active=true;
    const show=visible=>{
      if(visible)visibleCards.add(node);else visibleCards.delete(node);
      ownCat.value=visibleCards.size;
    };
    // 初次繪製先看一次，不等非同步的觀察通知才收起重複的入口。
    const r=node.getBoundingClientRect();
    show(r.width>0&&r.height>0&&r.right>0&&r.left<innerWidth&&r.top<innerHeight&&r.bottom>0);
    const io=new IntersectionObserver(es=>{
      if(active)show(es.at(-1).isIntersecting);
    },{threshold:[0,.35]});
    io.observe(node);
    return ()=>{active=false;io.disconnect();show(false);};
  },[compact]);
  // 轉向、縮放或鍵盤收起時保留同一個輸入列，避免中斷已開啟的交易核對。
  return html`<section class=${compact?'td-ask-line':'td-ask'} ref=${box}>
    ${!compact && html`<div class="td-ask-t"><h2>${wish(hour)}</h2><p class=${busy ? 'is-busy' : ''} aria-live="polite">${text || '交給芝芝幫你整理。'}</p></div>`}
    ${!compact && mascotOn() && html`<button type="button" class=${cx('td-cat', night && 'is-night')} aria-label="和芝芝說話" onClick=${() => callAI()}>${night && !asking.value && !busy ? html`<${Art} scene="night" size=${118} />` : html`<${Chizu} pose="peek" mood=${mood} size=${132} />`}</button>`}
    <${AskLine} key="line" bare />
    ${list.length > 0 && html`<div class=${cx('td-keys', list.length < 5 && 'is-few')}>${list.map((q) => html`<button type="button" key=${q.id} class="td-key" onClick=${() => startQuick(q.id, { date: today() })}><${Icon} n=${q.icon} />${q.act}</button>`)}</div>`}</section>`;
}
