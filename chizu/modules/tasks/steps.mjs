// 待辦詳細頁上的手動拆解。對話工具不再轉送到另一個模型。
// 權限變動、改動待辦或切換服務時，捨棄舊回覆。
import { pickProvider } from '../../ai/providers.mjs';
import { readState, areaOf } from '../../core/privacy.mjs';
import { me } from '../../core/account.mjs';
import { confirm } from '../../core/ui/overlay.mjs';
import { effect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { enabled, visible } from '../../core/plan-access.mjs';
import { today } from '../../core/time.mjs';

const policy = () => readState(areaOf('plan'));
const recipient = p => p && JSON.stringify([p.id,p.type,p.base,p.model]);
export async function suggest(t,max) {
  const provider = pickProvider('write');
  if (!provider) return;
  const user = me.value.id, mode = policy(), to = recipient(provider), ctl = new AbortController();
  const valid = () => me.value.id === user && mode !== 'off' && mode === policy() &&
    store.get(t.id) === t && enabled('task',true) && visible(t,true) && recipient(pickProvider('write')) === to;
  const release = effect(() => { if (!valid()) ctl.abort(); });
  const canSend = () => !ctl.signal.aborted && valid();
  function check() { if (!canSend()) throw Error('資料或權限已變更，請重新拆解。'); }
  try {
    check();
    if (mode === 'ask') {
      const fields = ['名稱',t.note && '備註',t.due && '期限'].filter(Boolean).join('、');
      const ok = await confirm({title:'請芝芝拆解待辦？',ok:'同意這一次',cancel:'只用本機建議',
        text:'將這一項的'+fields+'提供給「'+(provider.name || provider.model)+'」，用來整理步驟。'});
      if (!ok) return;
    }
    check();
    const [{complete},{wrapData}] = await Promise.all([import('../../ai/agent.mjs'),import('../../ai/context.mjs')]);
    check();
    const data = { 名稱:t.title,備註:t.note || undefined,期限:t.due || undefined };
    const result = await complete({
      area:'plan',use:'write',provider,canSend,signal:ctl.signal,json:true,maxTokens:500,
      system:'把待辦拆成具體、做得到、照順序的小步驟。每一步是一個動作，15 個字以內，用台灣用語。第一步要小到五分鐘內能做完。只回 JSON 字串陣列。',
      prompt:'今天是 '+today()+'，拆成 3 到 '+max+' 步。\n'+wrapData('待辦',JSON.stringify(data))
    });
    check();
    const steps = Array.isArray(result) ? result : result?.steps;
    if (Array.isArray(steps)) return steps.map(x=>typeof x === 'string' ? x : x?.title || x?.step)
      .filter(x=>typeof x === 'string' && x.trim()).slice(0,max);
  } finally {
    release();
  }
}
