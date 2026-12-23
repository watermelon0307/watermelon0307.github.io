import { html, useEffect, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Seg, Empty, Spinner, loadCSS } from '../../core/ui.mjs';
import { usePlace } from '../../ai/context.mjs';
import { Home, formMenu } from './home.mjs';
import { rowsOf, formTitle, TYPE } from './model.mjs';
import { isInput } from './fill/logic.mjs';

loadCSS(new URL('./fill/player.css', import.meta.url).href);
// 三個分頁各自載入：只看回覆的人不用等編輯器
const PARTS = { edit: () => import('./edit.mjs').then((m) => m.Edit), share: () => import('./share.mjs').then((m) => m.Share), answers: () => import('./answers.mjs').then((m) => m.Answers) }, got = {};
function Part({ name, ...p }) { const [, tick] = useState(0); useEffect(() => { let on = true; if (!got[name]) PARTS[name]().then((C) => { got[name] = C; if (on) tick((n) => n + 1); }); return () => { on = false; }; }, [name]); const C = got[name]; return C ? html`<${C} ...${p} />` : html`<div class="fz-wait"><${Spinner} /></div>`; }

function One({ id, path, query, pane }) {
  const form = store.get(id), tab = path[1] === 'share' ? 'share' : path[1] === 'answers' ? 'answers' : 'edit', rows = form ? rowsOf(form) : [];
  useEffect(() => { if (tab === 'answers' && form?.lastAnswerAt) settings.set('forms.seen', { ...settings.peek('forms.seen', {}), [id]: new Date().toISOString() }); }, [tab, id, rows.length]);
  usePlace(form && !form.deletedAt ? { title: `表單《${formTitle(form)}》`, ids: [id], text: () => `表單編號：${id}\n目前在：${{ edit: '編輯題目', share: '給人填', answers: '看回覆' }[tab]}\n題目：\n${form.questions.map((q, i) => `${i + 1}. ${q.title || '（沒寫）'}（${TYPE.get(q.type)?.name}${q.required ? '，必填' : ''}）${q.options ? '：' + q.options.map((o) => o.name).join('、') : ''}`).join('\n')}\n已收到 ${rows.length} 份回覆` } : null);
  if (!form || form.deletedAt || form.kind !== 'form') return html`<${Page} title="表單" back="#/forms"><${Empty} icon="clipboard-list" title="找不到這份表單" text="可能已經刪掉了，垃圾桶裡會留 30 天。" action=${html`<${Btn} onClick=${() => pane.go('#/forms')}>回到表單</${Btn}>`} /></${Page}>`;
  const go = (t) => pane.go(`#/forms/${id}${t === 'edit' ? '' : '/' + t}`, { replace: true }), ready = form.questions.some(isInput);
  return html`<${Page} class="fz-page" title=${formTitle(form)} back=${() => pane.go('#/forms')} wide flush=${tab === 'edit'} more=${() => formMenu(form, pane)} actions=${tab === 'edit' && html`<${Btn} kind="plain" icon="eye" disabled=${!ready} onClick=${() => import('./edit.mjs').then((m) => m.openTry(form))}>試填</${Btn}>${pane.size !== 'narrow' && html`<${Btn} kind="primary" disabled=${!ready} onClick=${() => go('share')}>給人填</${Btn}>`}`}
    tabs=${html`<${Seg} value=${tab} onChange=${go} label="表單的分頁" options=${[{ v: 'edit', label: '題目' }, { v: 'share', label: '給人填' }, { v: 'answers', label: '回覆', count: rows.length || null }]} />`}><${Part} name=${tab} form=${form} rows=${rows} path=${path.slice(2)} query=${query} pane=${pane} /></${Page}>`;
}
export default function Forms({ path, query }) { const pane = usePane(); return path[0] ? html`<${One} key=${path[0]} id=${path[0]} path=${path} query=${query} pane=${pane} />` : html`<${Home} pane=${pane} />`; }
