// 今日頁的小工具：快到的生日和好久沒聯絡的人。
import { html } from '../../core/lib.mjs';
import { Empty, loadCSS } from '../../core/ui.mjs';
import { neglected, upcomingBirthdays } from './data.mjs';
import { NearRow, birthdayText, spanText } from './near.mjs';

void loadCSS(new URL('./style.css', import.meta.url).href);
const ROOM = { s: 2, m: 4, l: 6 };
export default function NearWidget({ size }) {
  const born = upcomingBirthdays(21).map(({ p, b }) => ({ p, text: birthdayText(b) })), quiet = neglected().filter((x) => !born.some((y) => y.p.id === x.p.id)).map((x) => ({ p: x.p, text: `${spanText(x.days)}沒聯絡` })), list = [...born, ...quiet].slice(0, ROOM[size] || 4);
  return list.length ? html`<div class="ct-w">${list.map((x) => html`<${NearRow} key=${x.p.id} ...${x} />`)}</div>` : html`<${Empty} small icon="address-book" title="最近沒有要記得的事" />`;
}
