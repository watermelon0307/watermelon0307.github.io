// 照實說：聽寫是瀏覽器做的，聲音可能會送到它的廠商。每個會用到麥克風辨識的畫面都用同一句。
import { settings } from '../../core/settings.mjs';
import { canListen, localReady } from '../../core/speech.mjs';
import { useAsync } from '../../core/ui.mjs';

const SAY = {
  none: ['這個瀏覽器沒有聽寫。用鍵盤上的麥克風，一樣可以說話打字。', ''],
  device: ['在這台裝置上辨識，聲音不會送出去。', '在這台裝置上辨識。'],
  shut: ['純本機模式開著，這個語言要連網才能聽寫，所以先停用。', ''],
  vendor: ['瀏覽器會把聲音送到它的廠商辨識，芝芝不會留下聲音。', '聲音會送到瀏覽器的廠商辨識。']
};
/** → { kind:'none'|'device'|'shut'|'vendor', text, short } */
export function useWhere(lang) {
  const l = lang || settings.get('voice.lang', 'zh-TW'), only = settings.get('ai.localOnly', false), [local] = useAsync(() => localReady(l), [l]), kind = !canListen() ? 'none' : local ? 'device' : only ? 'shut' : 'vendor';
  return { kind, text: SAY[kind][0], short: SAY[kind][1] };
}
