// 收到回覆時自動做事：回覆是資料庫的一筆，所以直接用 Flow 的「資料庫變動」觸發。這裡先把觸發設好，再交給流程編輯器。
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { toast } from '../../core/ui.mjs';
import { blankFlow, startMode } from '../../flow/index.mjs';
import { syncCollection, formTitle } from './model.mjs';
export function openFlow(form) {
  const col = syncCollection(store.peek(form.id)), old = store.all('flow').find((f) => f.trigger?.type === 'record.changed' && f.trigger.collectionId === col.id); if (old) { go('#/flow/edit/' + old.id); return; }
  // 和自動化首頁的空白流程一樣：照設定裡挑的預設；沒挑過就看之後放的步驟（只通知自己的不用每次按確認）
  try { const f = store.create('flow', blankFlow({ title: `《${formTitle(form)}》收到回覆時`, trigger: { type: 'record.changed', collectionId: col.id, on: 'create' }, ...startMode() }), { label: '新增自動化' }); go('#/flow/edit/' + f.id); toast('觸發已經設好，接著加要做的事'); } catch (e) { toast(e.message, { tone: 'bad' }); }
}
