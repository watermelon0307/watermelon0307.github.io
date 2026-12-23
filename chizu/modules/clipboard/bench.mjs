// 改一下再複製：合併幾段、去掉多餘的空白、換大小寫、換全形半形。原本那一筆不會動。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { Btn, Area, Field, Seg, Chip, Icon, sheet, menu, copyText, toast } from '../../core/ui.mjs';
import { ACTIONS, actionOf, countText } from '../toolbox/logic/cases.mjs';
import { keep } from './data.mjs';
import { openPhrase } from './phrase-edit.mjs';

const GAPS = [{ v: '\n', label: '換行' }, { v: '\n\n', label: '空一行' }, { v: ' ', label: '空格' }, { v: '、', label: '頓號' }, { v: '', label: '直接接' }];
const OFTEN = ['blank', 'join', 'half', 'full', 'upper', 'lower'];
const SAY = { blank: '去掉空白行', join: '接成一段', half: '換半形', full: '換全形', upper: '大寫', lower: '小寫' };

function Bench({ texts, close }) {
  const [gap, setGap] = useState('\n'), start = useMemo(() => texts.map((t) => t.trim()).join(gap), [texts, gap]), [text, setText] = useState(start), [past, setPast] = useState([]), n = countText(text);
  const put = (t) => { if (t === text) return; setPast([...past, text].slice(-40)); setText(t); };
  const regap = (g) => { setGap(g); setPast([]); setText(texts.map((t) => t.trim()).join(g)); };
  const act = (id) => { const t = actionOf(id).run(text); if (t === text) toast('這段文字不用改'); else put(t); };
  const more = (e) => menu(e.currentTarget, ACTIONS.flatMap((g, i) => [i > 0 && '-', ...g.items.filter((a) => !OFTEN.includes(a.id)).map((a) => ({ label: a.label, run: () => act(a.id) }))]).filter(Boolean), { title: '還可以' });
  const copy = async () => { if (!await copyText(text)) { toast('瀏覽器不讓複製，請自己選起來複製', { tone: 'warn' }); return; } keep(text, { from: '剪貼簿', force: true }); close(); toast('複製好了', { icon: 'check' }); };
  return html`<div class="cz-form cb-b">
    ${texts.length > 1 && html`<${Field} label="中間隔什麼"><${Seg} block label="中間隔什麼" value=${gap} options=${GAPS} onChange=${regap} /></${Field}>`}
    <${Area} class="cb-b-t" value=${text} rows=${7} onInput=${setText} aria-label="要複製的文字" />
    <div class="cb-b-n"><span>${n.words} 字・${n.lines} 行</span>${(past.length > 0 || text !== start) && html`<${Btn} size="s" kind="plain" icon="undo-2" onClick=${() => { setText(past.at(-1) ?? start); setPast(past.slice(0, -1)); }}>${past.length ? '退一步' : '改回原樣'}</${Btn}>`}</div>
    <div class="cz-chips">${OFTEN.map((id) => html`<${Chip} key=${id} onClick=${() => act(id)}>${SAY[id]}</${Chip}>`)}<button type="button" class="cz-chip is-ghost" onClick=${more}><span>更多</span><${Icon} n="chevron-down" /></button></div>
    <div class="cb-b-f"><${Btn} icon="message-square-plus" disabled=${!text.trim()} onClick=${() => { close(); openPhrase({ text }); }}>存成片語</${Btn}><${Btn} kind="primary" icon="copy" disabled=${!text.trim()} onClick=${copy}>複製</${Btn}></div></div>`;
}
/** texts：一段或好幾段文字，照順序 */
export const openBench = (texts) => sheet(({ close }) => html`<${Bench} texts=${texts} close=${close} />`, { title: texts.length > 1 ? `合併 ${texts.length} 段` : '改一下再複製', size: 'm', center: true }).done;
