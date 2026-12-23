// 年度小冊的畫面：翻、選要放哪幾頁、收進書架、存成 PDF。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { Page, Empty, Btn, Field, Toggle, sheet, toast } from '../../core/ui.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { Reader } from './read.mjs';
import { Cover } from './cover.mjs';
import { books } from './data.mjs';
import { reportPages, keepReport, yearBook } from './report.mjs';
import { yearsOf } from './shelf.mjs';
import { saveBook } from './share.mjs';

function Which({ year, all }) { const off = settings.get('journal.report', {})[year] || [], set = (k, on) => settings.set('journal.report', { ...settings.peek('journal.report', {}), [year]: on ? off.filter((x) => x !== k) : [...off, k] }); return html`<div>${all.filter((p) => p.key !== 'open').map((p) => html`<${Field} key=${p.key} row label=${p.name}><${Toggle} label=${p.name} on=${!off.includes(p.key)} onChange=${(on) => set(p.key, on)} /></${Field}>`)}</div>`; }
export default function Report({ year }) {
  const pane = usePane(), y = /^\d{4}$/.test(year || '') ? year : today().slice(0, 4), [seen] = useState(() => new Date().toISOString()), all = useMemo(() => reportPages(y), [y, seen]), off = settings.get('journal.report', {})[y] || [], pages = all.filter((p) => !off.includes(p.key)), book = useMemo(() => yearBook(y), [y]), kept = books().find((b) => b.report === y), years = yearsOf().map((x) => x[0]).filter((x) => x !== y);
  if (!all.length) return html`<${Page} title=${y + ' 年度小冊'} back><${Empty} icon="book-heart" title="這一年還沒有寫過" text="寫了幾頁以後，這裡會整理成一本小冊子。" action=${html`<${Btn} onClick=${() => pane.go('#/journal')}>寫今天這一頁</${Btn}>`} /></${Page}>`;
  const keep = () => { const b = keepReport(y, pages); toast('放上書架了', { undo: true, action: { label: '打開', run: () => pane.go('#/journal/book/' + b.id) } }); };
  return html`<${Reader} title=${y + ' 年度小冊'} pages=${pages} cover=${(w) => html`<${Cover} book=${book} w=${w} />`}
    more=${() => [{ icon: 'book-marked', label: kept ? '再放一本到書架' : '放上書架', run: keep }, kept && { icon: 'book-open', label: '打開書架上那一本', run: () => pane.go('#/journal/book/' + kept.id) }, { icon: 'file-down', label: '存成 PDF', run: () => saveBook(book, pages, y + ' 年度小冊') }, { icon: 'list-checks', label: '選要放的頁', run: () => sheet(() => html`<${Which} year=${y} all=${all} />`, { title: '要放哪幾頁', size: 's' }) }, ...years.map((x) => ({ icon: 'calendar-blank', label: `看 ${x} 年`, run: () => pane.go('#/journal/report/' + x, { replace: true }) }))]} />`;
}
