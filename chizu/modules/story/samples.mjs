// 劇情、分鏡、動畫的範例跟著《晚潮郵局》這個作品一起放（creator/samples.mjs），這裡不重複放一份。
// 創作工坊被關掉的時候才自己放，試玩和分鏡才有東西可以看。
import { isOn } from '../../core/registry.mjs';
export const samples = async (ctx) => { if (!isOn('creator')) (await import('../creator/samples.mjs')).samples(ctx); };
