import { estimate,receipts } from '../../ai/charges.mjs';
import { me } from '../../core/account.mjs';
import { isLocal } from '../../ai/providers.mjs';

export function modelCost(p,use='write'){
  if(!p)return '尚未設定可用模型。';
  if(isLocal(p))return '使用本機模型，不消耗虹幣。';
  if(p.type!=='warmth')return '使用自訂服務，依服務商計價。';
  const projection=estimate(receipts(me.value.id),p.id,use);
  if(!projection.charges)return '可能使用任務額度或虹幣，目前沒有同類扣款可供估算。';
  return `按近期 ${projection.charges} 筆紀錄，單次約 ${projection.coins} 虹幣。額度與實際費用依服務回覆為準。`;
}
