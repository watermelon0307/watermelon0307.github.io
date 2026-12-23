// 翻譯的共用小件：外框、選語言、還不能翻時的說明、念出來。
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { settings } from '../../core/settings.mjs';
import { runTool, tools } from '../../core/registry.mjs';
import { speak, stopSpeak, canSpeak, speaking } from '../../core/speech.mjs';
import { Page, Seg, Icon, IconBtn, Search, popover, toast, cx, loadCSS } from '../../core/ui.mjs';
import { LANGS, langOf, nameOfLang, isChinese } from './langs.mjs';
import { deviceQuiet } from './engine.mjs';
import { has } from '../../core/find.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const TABS = [{ v: '', label: '文字' }, { v: 'doc', label: '文件' }, { v: 'talk', label: '對話' }, { v: 'saved', label: '收藏' }, { v: 'terms', label: '固定譯名' }];
export function Shell({ tab, children, ...rest }) { const pane = usePane(); return html`<${Page} title="翻譯" class="tr" tabs=${html`<${Seg} label="翻什麼" value=${tab} options=${TABS} onChange=${(v) => pane.go('#/translate' + (v ? '/' + v : ''))} />`} ...${rest}>${children}</${Page}>`; }

function LangList({ value, auto, close }) {
  const [q, setQ] = useState(''), s = q.trim().toLowerCase(), hit = (l) => !s || has([l.name, l.own, l.kw, l.id], s), recent = settings.peek('translate.langs', []), list = LANGS.filter(hit).sort((a, b) => (s ? 0 : (recent.includes(b.id) ? 1 : 0) - (recent.includes(a.id) ? 1 : 0)));
  return html`<div class="tr-langs"><${Search} value=${q} onInput=${setQ} onEnter=${() => list[0] && close(list[0].id)} placeholder="找語言" /><ul>${auto && !s && html`<li><button type="button" class=${value === 'auto' ? 'is-on' : ''} onClick=${() => close('auto')}><b>自動偵測</b></button></li>`}${list.map((l) => html`<li key=${l.id}><button type="button" class=${value === l.id ? 'is-on' : ''} onClick=${() => close(l.id)}><b>${l.name}</b><small>${l.own === l.name ? '' : l.own}</small></button></li>`)}</ul>${!list.length && html`<p>沒有這個語言。</p>`}</div>`;
}
/** 語言按鈕：點了跳出清單。auto＝可以選「自動偵測」；found＝偵測到的 */
export function LangPick({ value, onChange, auto, found, label }) {
  const open = async (e) => { const id = await popover(e.currentTarget, ({ close }) => html`<${LangList} value=${value} auto=${auto} close=${close} />`, { width: 260 }).done; if (!id) return; if (id !== 'auto') settings.set('translate.langs', (l = []) => [id, ...l.filter((x) => x !== id)].slice(0, 5)); onChange(id); };
  return html`<button type="button" class="tr-pick" aria-label=${label} onClick=${open}><b>${value === 'auto' ? (found ? nameOfLang(found) : '自動偵測') : nameOfLang(value)}</b>${value === 'auto' && found && html`<small>偵測到的</small>`}<${Icon} n="chevron-down" /></button>`;
}
/** 沒有任何翻法時：說清楚，不要假裝翻好 */
export function Closed({ from, to }) {
  const [title, sub] = !globalThis.Translator ? ['用電腦版 Chrome 或 Edge 打開', '內建翻譯，不花錢、內容不離開電腦'] : deviceQuiet() ? ['這個瀏覽器的內建翻譯沒有回應', '更新瀏覽器再試，或改用上面那一種'] : ['瀏覽器內建的翻譯沒有這一對語言', '換一個語言試試'];
  return html`<div class="tr-closed"><b>${from && to ? `還不能把${nameOfLang(from)}翻成${nameOfLang(to)}` : '還不能翻譯'}</b><p>要先有一種翻法，選一個就好：</p><ul><li><${Icon} n="sparkles" /><div><a href="#/agents/models">接上你的模型</a><small>什麼語言都行，還有讀音和別種說法</small></div></li><li><${Icon} n="monitor-check" /><div><b>${title}</b><small>${sub}</small></div></li></ul><p>繁體和簡體互換現在就能用，不需要設定。</p></div>`;
}
export function SpeakBtn({ text, lang, id, size }) { const on = speaking.value?.id === id; return canSpeak() && html`<${IconBtn} n=${on ? 'square' : 'volume-2'} size=${size} label=${on ? '停' : '念出來'} disabled=${!text} onClick=${() => (on ? stopSpeak() : speak(text, { id, lang: langOf(lang)?.speech }).catch((e) => toast(e.message, { tone: 'warn' })))} />`; }
const DICT = { 'zh-Hant': 'zh', 'zh-Hans': 'zh' };
/** 加進詞庫。外文那一邊當單字，中文當意思 */
export async function addWord({ word, meaning, reading = '', lang }) { if (!tools.has('add_word')) return toast('背單字現在是關著的，到設定打開就能加', { tone: 'warn' }); try { const r = await runTool('add_word', { words: [{ word, meaning, reading, lang: DICT[lang] || lang }] }, { source: 'user' }); toast(r.message || '加進詞庫了', { undo: !!r.undoId }); } catch (e) { toast(e.message, { tone: 'bad' }); } }
/** 這組翻譯哪邊是要背的 */
export const wordOf = ({ text, result, from, to }) => (isChinese(to) || !from ? { word: text.trim(), meaning: result.trim(), lang: from } : { word: result.trim(), meaning: text.trim(), lang: to });
export const isWordy = (s) => s.trim().length > 0 && s.trim().length <= 40 && !/\n/.test(s.trim());
export const bySource = (by) => ({ table: '這台裝置換的，沒有連網', device: '瀏覽器內建翻譯，沒有連網', model: by?.name ? `${by.name}翻的` : '模型翻的' }[by?.way] || '');
export const Pair = ({ from, to }) => html`<span class="tr-pair">${nameOfLang(from) || '自動'}<${Icon} n="arrow-right" />${nameOfLang(to)}</span>`;
export { cx };
