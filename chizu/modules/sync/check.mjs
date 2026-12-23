// 檢查備份：真的整份下載回來，解密、核對雜湊、和這台比，才說它能還原。
import { html, useState } from './use.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Icon, Progress, Empty, Note, cx } from '../../core/ui.mjs';
import { places, checkPlace, repairPlace, nameOf, sizeText } from '../../sync/index.mjs';
import { when } from './look.mjs';
import { PlaceMark, Steps } from './bits.mjs';

function Result({ p, job, fix }) {
  const c = p.status?.checked;
  if (job?.run) return html`<div class="sy-chk-r"><p>${job.run.text || '讀回內容'}</p><${Progress} value=${job.run.at || 0} label="檢查進度" /></div>`;
  if (job?.error) return html`<div class="sy-chk-r t-bad"><p><${Icon} n="circle-alert" />${job.error.message}</p><${Steps} list=${job.error.steps} /></div>`;
  if (!c) return html`<div class="sy-chk-r"><p>${p.status?.at ? '還沒檢查過' : '還沒放過東西'}</p></div>`;
  return html`<div class=${cx('sy-chk-r', c.ok ? 't-ok' : 't-bad')}><p><${Icon} n=${c.ok ? 'circle-check' : 'circle-alert'} />${c.ok ? `${p.how === 'sync' ? `${c.objects} 項${c.files ? `、${c.files} 個附件` : ''}` : `${c.objects} 個檔案`}都讀得回來` : `有 ${c.bad.length} 個讀不回來`}</p>
    ${!c.ok && html`<ul class="sy-steps">${c.bad.slice(0, 8).map((b, i) => html`<li key=${i}>${b.name}：${b.why}</li>`)}</ul><${Btn} size="s" busy=${job?.fixing} onClick=${fix}>從這台補上去</${Btn}>`}<small>${when(c.at)}${c.bytes ? `・下載了 ${sizeText(c.bytes)}` : ''}${c.behind ? `・這台有 ${c.behind} 項比較新，下次備份會放上去` : ''}</small></div>`;
}
export default function CheckPage({ query }) {
  const pane = usePane(), list = places.value.filter((p) => !query.at || p.id === query.at), [jobs, setJobs] = useState({}), set = (id, j) => setJobs((x) => ({ ...x, [id]: j })), busy = Object.values(jobs).some((j) => j?.run || j?.fixing), some = list.filter((p) => p.status?.at);
  const one = async (p) => { set(p.id, { run: { text: '連線中', at: 0.02 } }); try { await checkPlace(p.id, { report: (run) => set(p.id, { run }) }); set(p.id, null); } catch (e) { set(p.id, { error: e }); } }, all = async () => { for (const p of some) await one(p); };
  const fix = (p) => async () => { set(p.id, { fixing: true }); const r = await repairPlace(p.id).catch((e) => ({ ok: false, error: e })); if (!r.ok) return set(p.id, { error: r.error }); await one(p); };
  return html`<${Page} title="檢查備份" class="sy sy-mid" back=${() => pane.go(query.at ? '#/sync/place/' + query.at : '#/sync')}>
    ${!list.length ? html`<${Empty} icon="shield-check" title="還沒有備份可以檢查" text="先選一個地方放。" action=${html`<${Btn} onClick=${() => pane.go('#/sync/add')}>選一個地方放</${Btn}>`} />` : html`<p class="sy-say">整份下載回來，一個一個核對。不會動到任何內容。</p>
    <div class="sy-chks">${list.map((p) => html`<article key=${p.id}><header><${PlaceMark} p=${p} /><b>${nameOf(p)}</b></header><${Result} p=${p} job=${jobs[p.id]} fix=${fix(p)} /></article>`)}</div><${Btn} kind="primary" size="l" block busy=${busy} disabled=${!some.length} onClick=${all}>${busy ? '檢查中' : '開始檢查'}</${Btn}>${!some.length && html`<${Note} icon="info">先備份一次，才有東西可以檢查。</${Note}>`}`}
  </${Page}>`;
}
