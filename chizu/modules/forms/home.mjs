// 表單首頁：每一份都是它自己的樣子，下面寫收到幾份。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Page, Btn, menu, objectMenu, usePress, toast, cx } from '../../core/ui.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { usePlace } from '../../ai/context.mjs';
import { allForms } from './tools.mjs';
import { rowsOf, formTitle, isClosed, createForm } from './model.mjs';
import { isInput } from './fill/logic.mjs';
import { FormMini } from './mini.mjs';
import { Start, openNew } from './new.mjs';
import { openInbox } from './inbox.mjs';

/** 複製一份：題目、外觀都一樣，回覆不帶過去 */
export function copyForm(f) { const { id, kind, createdAt, updatedAt, collectionId, lastAnswerAt, back, sample, version, ...rest } = structuredClone(f); return createForm({ ...rest, title: formTitle(f) + '（副本）', back: { way: back?.way === 'mail' ? 'mail' : 'code', ...(back?.email && { email: back.email }) }, status: 'open', until: null }); }
export const formMenu = (f, pane) => objectMenu(f, { extra: [{ label: '給人填', icon: 'send', run: () => pane.go(`#/forms/${f.id}/share`) }, { label: '看回覆', icon: 'chart-column', run: () => pane.go(`#/forms/${f.id}/answers`) }, { label: '再做一份一樣的', icon: 'copy', run: () => { const n = copyForm(f); toast('複製好了，回覆沒有帶過來', { undo: true }); pane.go('#/forms/' + n.id); } }, { label: isClosed(f) ? '重新開放填寫' : '不再收回覆', icon: isClosed(f) ? 'lock-open' : 'lock', run: () => store.update(f.id, isClosed(f) ? { status: 'open', until: null } : { status: 'closed' }, { label: isClosed(f) ? '重新開放' : '關閉表單' }) }] });
function Card({ f, pane }) {
  const rows = rowsOf(f), seen = settings.get('forms.seen', {})[f.id] || '', fresh = rows.filter((r) => r.at > seen).length, press = usePress((at) => menu(at, formMenu(f, pane), { title: titleOf(f) })), n = f.questions.filter(isInput).length;
  const sub = isClosed(f) ? `已截止，${rows.length} 份` : rows.length ? `${rows.length} 份回覆${seen && fresh && fresh < rows.length ? `，新的 ${fresh} 份` : `，${fmtAgo(f.lastAnswerAt || rows[0].at)}`}` : n ? `${n} 題，還沒有人填` : '還沒有題目';
  return html`<a class=${cx('fz-card', isClosed(f) && 'is-closed')} href=${`#/forms/${f.id}${rows.length ? '/answers' : ''}`} ...${press}><${FormMini} form=${f} /><strong>${formTitle(f)}</strong><small>${sub}</small></a>`;
}
export function Home({ pane }) {
  const list = allForms(); usePlace({ title: '表單', ids: list.map((f) => f.id), text: () => list.map((f) => `${formTitle(f)}：${rowsOf(f).length} 份回覆`).join('\n') });
  if (!list.length) return html`<${Page} title="表單"><${Start} first /></${Page}>`;
  return html`<${Page} title="表單" wide actions=${html`<${Btn} kind="primary" icon="plus" onClick=${openNew}>新的表單</${Btn}>`} more=${[{ label: '收下回覆', icon: 'inbox', run: () => openInbox() }]}><div class="fz-shelf">${list.map((f) => html`<${Card} key=${f.id} f=${f} pane=${pane} />`)}</div></${Page}>`;
}
