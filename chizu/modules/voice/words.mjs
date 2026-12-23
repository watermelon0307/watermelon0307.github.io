// 自訂詞庫：常被聽錯的字，之後每次說話都會自動換好。全芝芝的語音輸入都用同一份。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Btn, IconBtn, Input } from '../../core/ui.mjs';
export const addSwap = (from, to) => { const f = from.trim(), t = to.trim(); if (!f || !t || f === t) return false; settings.set('voice.words', (l = []) => [{ from: f, to: t }, ...l.filter((w) => w.from !== f)].slice(0, 300)); return true; };
export function Words({ from: first = '' }) {
  const list = settings.get('voice.words', []), [from, setFrom] = useState(first), [to, setTo] = useState(''), add = () => { if (addSwap(from, to)) { setFrom(''); setTo(''); } };
  return html`<div class="vc-words"><form onSubmit=${(e) => { e.preventDefault(); add(); }}><${Input} value=${from} onInput=${setFrom} placeholder="聽成" aria-label="聽成什麼" /><span>→</span><${Input} value=${to} onInput=${setTo} placeholder="應該是" aria-label="應該是什麼" /><${Btn} type="submit" kind="primary" disabled=${!from.trim() || !to.trim() || from.trim() === to.trim()}>加入</${Btn}></form>
    ${list.length ? html`<ul>${list.map((w) => html`<li key=${w.from}><span>${w.from}</span><i>→</i><b>${w.to}</b><${IconBtn} n="x" size="s" label=${`拿掉「${w.from}」`} onClick=${() => settings.set('voice.words', list.filter((x) => x.from !== w.from))} /></li>`)}</ul>` : html`<p class="vc-none">人名、店名、專有名詞常聽錯，加在這裡，之後說話會自動換好。</p>`}</div>`;
}
