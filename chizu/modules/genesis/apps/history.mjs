// 以前的版本。每次改造之前都會留一份，回到以前的版本也會先留現在這份，所以永遠回得來。
import { html, useEffect, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { fmtAgo } from '../../../core/time.mjs';
import { Btn, Skeleton, confirm, toast } from '../../../core/ui.mjs';
import { specOf } from '../../../genesis/install.mjs';
import { diffSpec, diffLine } from '../generate/diff.mjs';
import { historyOf, restore } from './change.mjs';

export async function goBackTo(id, v) { if (!(await confirm({ title: `回到 V${v.version}？`, text: '畫面和欄位會變回那時候的樣子，已經記的資料會留著。現在這一版也會留一份。', ok: '回到這一版', icon: 'history' }))) return false; try { await restore(id, v); toast(`回到 V${v.version} 了`, { tone: 'ok' }); return true; } catch (e) { toast(e.message, { tone: 'bad' }); return false; } }
export function History({ id, close, max = 30 }) {
  const app = store.get(id), [list, set] = useState(null), now = specOf(app); useEffect(() => { let on = true; historyOf(id).then((l) => on && set(l), () => on && set([])); return () => { on = false; }; }, [id, app?.updatedAt]);
  if (!list) return html`<${Skeleton} lines=${3} />`; const old = list.filter((v) => JSON.stringify(v.data.spec) !== JSON.stringify(app.spec)).slice(0, max);
  return html`<ul class="ge-vers"><li class="is-now"><div><b>V${now.version || '1.0.0'}</b><small>現在這一版</small></div></li>${old.map((v) => html`<li key=${v.key}><div><b>V${v.version}</b><small>${[fmtAgo(v.at), v.why].filter(Boolean).join('・')}</small><small>和現在比：${diffLine(diffSpec(v.data.spec, now))}</small></div><${Btn} size="s" onClick=${async () => { if (await goBackTo(id, v)) close?.(); }}>回到這一版</${Btn}></li>`)}</ul>${!old.length && html`<p class="ge-hmm">還沒有改過。之後每次改造都會先留一份。</p>`}`;
}
