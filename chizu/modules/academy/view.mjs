// 學院的入口：依網址決定哪一頁。常看的先載入，考卷、教材、對話要用到才載入。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { Btn, Empty, Skeleton } from '../../core/ui.mjs';
import Home from './home.mjs';
import Timetable from './timetable.mjs';
import { Sub } from './bits.mjs';
import { go } from '../../core/router.mjs';

const LATER = {
  course: () => import('./course.mjs'), check: () => import('./check.mjs'), work: () => import('./work.mjs'), exams: () => import('./exams.mjs'), exam: () => import('./exam.mjs'), mistakes: () => import('./mistakes.mjs'), paper: () => import('./paper.mjs'),
  lang: () => import('./lang.mjs'), read: () => import('./read.mjs'), talk: () => import('./talk.mjs'), report: () => import('./report.mjs')
};
const ready = new Map();
function Later({ name, ...p }) {
  const [, again] = useState(0), [err, setErr] = useState(null), View = ready.get(name);
  useEffect(() => { if (View) return; let on = true; LATER[name]().then((m) => { ready.set(name, m.default); if (on) again((n) => n + 1); }, (e) => { console.error(e); if (on) setErr(e); }); return () => { on = false; }; }, [name, err]);
  if (err && !View) return html`<${Sub} title="學院"><${Empty} icon="cloud-off" title="這一頁沒有載入成功" text="可能是網路斷了一下。" action=${html`<${Btn} onClick=${() => setErr(null)}>再試一次</${Btn}>`} /></${Sub}>`;
  return View ? html`<${View} ...${p} />` : html`<${Sub} title=""><${Skeleton} lines=${6} /></${Sub}>`;
}
export default function Academy({ path = [], query = {} }) {
  const [page, id, ...rest] = path;
  if (!page) return html`<${Home} />`; if (page === 'timetable') return html`<${Timetable} key=${query.d} query=${query} />`;
  if (LATER[page]) return html`<${Later} key=${page + '/' + (id || '')} name=${page} id=${id} rest=${rest} query=${query} />`;
  return html`<${Sub} title="學院"><${Empty} icon="compass" title="沒有這一頁" text="網址可能打錯，或這個功能已經移走了。" action=${html`<${Btn} onClick=${() => go('#/academy')}>回學院</${Btn}>`} /></${Sub}>`;
}
