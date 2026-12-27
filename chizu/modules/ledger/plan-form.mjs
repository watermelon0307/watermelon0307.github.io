// 編輯時不把舊分頁裡尚未送出的數字當成新幣別，也不讓舊表單蓋掉後來的修改。
import { useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { toast } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { shut } from './lock.mjs';
import { base, rawPlan } from './data.mjs';

export function usePlanCheck(read){
  const [opened]=useState(()=>({unit:base(),fx:settings.get('ledger.planFX'),plan:rawPlan(read?.())}));
  return (...items)=>{
    if(shut())return false;
    if(base()!==opened.unit||settings.peek('ledger.planFX')!==opened.fx){
      toast('主要幣別已變更，請重新開啟再輸入金額。',{tone:'warn'});
      return false;
    }
    if(rawPlan(read?.())!==opened.plan||items.some(x=>x&&store.peek(x.id)!==rawPlan(x))){
      toast('這筆規劃已在別處更新，請重新開啟。',{tone:'warn'});
      return false;
    }
    return true;
  };
}
