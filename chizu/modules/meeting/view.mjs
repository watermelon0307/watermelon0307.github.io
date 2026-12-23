// 會議：#/meeting 清單　#/meeting/decisions 決定　#/meeting/new 新會議（?event=行程 直接帶進來）　#/meeting/join 用這支手機加入（?c=連線資料，掃 QR 進來的）　#/meeting/<id> 一場會議
import { html, useEffect, useState } from '../../core/lib.mjs';
import { Page, Empty, Btn, useAsync } from '../../core/ui.mjs';
import { usePane } from '../../core/router.mjs';
import { Home } from './home.mjs';
import { New } from './new.mjs';
import { One } from './one.mjs';
import { fromEvent } from './data.mjs';

export default function View({ path = [], query = {} }) {
  const [a] = path;
  if (a === 'new') return query.event ? html`<${FromCalendar} key=${query.event} at=${query.event} />` : html`<${New} query=${query} />`;
  if (a === 'join') return html`<${Join} code=${query.c} />`;
  if (!a || a === 'decisions') return html`<${Home} tab=${a || 'list'} />`;
  return html`<${One} key=${a} id=${a} go=${query.go} />`;
}
/** 從行程一按進來：帶進來就直接換到那一頁，不多停一步 */
function FromCalendar({ at }) {
  const pane = usePane(), [bad, setBad] = useState('');
  useEffect(() => { try { pane.go('#/meeting/' + fromEvent(at).id, { replace: true }); } catch (e) { setBad(e.message); } }, []);
  return bad ? html`<${Page} title="會議" back=${() => pane.go('#/meeting')}><${Empty} icon="calendar-x" title=${bad} action=${html`<${Btn} onClick=${() => pane.go('#/meeting')}>回到會議</${Btn}>`} /></${Page}>` : null;
}
function Join({ code }) { const [m] = useAsync(() => import('./join.mjs'), []); return m ? html`<${m.Join} code=${code} />` : null; }
