// 等到條件成立（給真的 Realtime 測試環境用；訊息會晚一點到）
import {sleep} from './isolated.mjs';
export async function until(predicate,timeout=19000) {
  const stop=Date.now()+timeout;
  while(Date.now()<stop){
    if(await predicate())return;
    await sleep(80);
  }
  throw Error('state did not converge');
}
