// 用到連線的步驟共用的檢查：選的連線還在不在、有沒有允許這一步要做的事。
// 存檔和啟用的時候就說清楚，不要等到半夜自己跑的時候才失敗。
import { connection } from '../../connect/connections.mjs';
import { LEVEL_NAMES } from '../../connect/registry.mjs';

/** 連線編號、要用到的權限（read、create、update、delete、external）→ 給 validate 的問題清單 */
export function connIssues(ref, need = [], field = 'connection') {
  const id = ref && typeof ref === 'object' ? ref.id : ref; if (!id || String(id).includes('{{')) return [];
  const c = connection(id); if (!c) return [{ field, text: '選的連線已經中斷了，請重新選一個' }];
  const lack = need.filter((level) => !c.allow?.includes(level));
  return lack.length ? [{ field, text: `「${c.name}」還沒允許「${lack.map((level) => LEVEL_NAMES[level]).join('、')}」，這一步會做不到`, open: { label: '去打開', path: `#/flow/connect/${c.id}` } }] : [];
}
