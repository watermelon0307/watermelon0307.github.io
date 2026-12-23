// 主畫面的「語音記一則」：按一下說，再按一下就放進收件箱。
import { html, useEffect, useRef, useState } from '../../core/lib.mjs';
import { runTool } from '../../core/registry.mjs';
import { settings } from '../../core/settings.mjs';
import { canListen, stopSpeak } from '../../core/speech.mjs';
import { Icon, cx, loadCSS, toast } from '../../core/ui.mjs';
import { openEar } from './ear.mjs';
import { takeMic } from './mic.mjs';
import { append, clean, finish } from './tidy.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);
export function Quick({ size, edit }) {
  const [text, setText] = useState(null), ear = useRef(null), can = canListen(); useEffect(() => () => ear.current?.stop(), []);
  const talk = async () => {
    if (edit) return; if (ear.current) return ear.current.stop(); stopSpeak(); const free = takeMic('dictate'), tidy = { tidy: settings.peek('voice.tidy', true) }; let said = '', used = 0, end = null; setText('');
    try { ear.current = await openEar({ who: 'voice', onChange: ({ segs, draft }) => { for (; used < segs.length; used++) { said = append(said, segs[used], end === null ? 9 : segs[used].t - end, tidy); end = segs[used].end; } setText([said, draft ? clean(draft, tidy) : ''].filter(Boolean).join('，').replace(/([。？！，])，/g, '$1')); } }); await ear.current.done; said = finish(said, tidy); if (!said) return toast('沒有聽到，再說一次'); const r = await runTool('add_inbox', { text: said, from: 'voice' }, { source: 'user' }); toast(r.message || '放進收件箱了', { undo: true }); } catch (e) { toast(e.message, { tone: 'warn' }); } finally { free(); ear.current = null; setText(null); }
  };
  const on = text !== null; return html`<div class=${cx('vc-w', 'is-' + size, on && 'is-hear')}><button type="button" class=${cx('vc-key', on && 'is-on')} aria-label=${on ? '說完了，放進收件箱' : '語音記一則'} aria-pressed=${on} disabled=${!can} onClick=${talk}><${Icon} n=${on ? 'square' : 'mic'} fill=${on} /></button><p>${on ? html`<b>${text || '正在聽'}</b>` : html`<b>說一則</b><small>${can ? '說完放進收件箱' : '這個瀏覽器沒有聽寫'}</small>`}</p></div>`;
}
