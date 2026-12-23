// 創作：寫到哪一章、離目標還多遠、今天寫了多少。
import { html, useEffect, useState } from '../../../core/lib.mjs';
import { Btn, prompt, cx } from '../../../core/ui.mjs';
import { today } from '../../../core/time.mjs';
import { statsOf, outlineOf } from '../../../editor/index.mjs';
import { infoOf } from './kit.mjs';

const countOf = (blocks) => statsOf(blocks || []).words;                         // 中文一個字算一個、英文一個詞算一個
export default function Creative({ note, save, api }) {
  const [info, set] = infoOf(note, save, '改創作資料'), total = countOf(note.blocks), parts = outlineOf(note.blocks || []), goal = info.goal || 0, [open, setOpen] = useState(false), day = info.day || {};
  // 今天寫了多少：記下今天第一次打開時的字數，之後相減（刪比寫多就當 0）
  useEffect(() => { if (day.date !== today()) set({ day: { date: today(), from: total } }); }, []);
  const wrote = day.date === today() ? Math.max(0, total - day.from) : 0, ask = async () => { const v = await prompt({ title: '想寫到幾個字', value: goal ? String(goal) : '', placeholder: '例如 3000', inputmode: 'numeric', validate: (x) => (/^\s*[\d,]*\s*$/.test(x) ? '' : '寫數字就好') }); if (v !== null) set({ goal: +String(v).replace(/[^\d]/g, '') || 0 }); };
  const at = (i) => { const from = (note.blocks || []).findIndex((b) => b.id === parts[i].id), to = parts[i + 1] ? note.blocks.findIndex((b) => b.id === parts[i + 1].id) : note.blocks.length; return countOf(note.blocks.slice(from + 1, to)); };
  return html`<div class="ntty-make"><p><b>${total.toLocaleString('zh-TW')}</b> 字${wrote > 0 && html`<span>・今天 +${wrote.toLocaleString('zh-TW')}</span>`}<button type="button" class="ntty-link" onClick=${ask}>${goal ? `目標 ${goal.toLocaleString('zh-TW')}` : '設目標'}</button>${parts.length > 0 && html`<${Btn} size="s" kind="plain" aria-expanded=${open} icon="list" onClick=${() => setOpen(!open)}>${parts.length} 章</${Btn}>`}</p>
    ${goal > 0 && html`<i class="ntty-bar" role="progressbar" aria-valuenow=${Math.round(Math.min(1, total / goal) * 100)} aria-valuemin="0" aria-valuemax="100" aria-label="離目標" style=${{ '--p': Math.min(1, total / goal) }} />`}
    ${open && html`<ol>${parts.map((h, i) => html`<li key=${h.id} class=${cx('is-' + (h.level || 1))}><button type="button" onClick=${() => api?.scrollTo?.(h.id)}><span>${h.text || '沒有標題'}</span><small>${at(i).toLocaleString('zh-TW')}</small></button></li>`)}</ol>`}</div>`;
}
