// 看行事曆、切日期或手動修改時間，都不用等自然語言引擎。
// 快速新增和寫入工具共用載入結果，避免重試成功後，儲存又去拿失敗的網址。

export let currentDraft;
let job, failures = 0;
export function loadDraft() {
  if (job) return job;
  const url = new URL('./draft.mjs', import.meta.url);
  if (failures) url.searchParams.set('retry', failures);
  job = import(url.href).then(mod => {
    currentDraft = mod;
    return mod;
  }).catch(err => {
    job = null;
    failures++;
    throw err;
  });
  return job;
}
