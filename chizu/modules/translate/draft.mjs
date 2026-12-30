// 兩個工作分頁同時送件時各自收取，不會讀到另一份原稿。
import {handoff} from '../../core/handoff.mjs';
const {stage,take}=handoff('translate',['voice','media'],30000);
export function openText(pane,source,text,title){
  const token=stage(source,{text,title});
  if(token)pane.go('#/translate?draft='+token);
}
export const receive=token=>take(token);
