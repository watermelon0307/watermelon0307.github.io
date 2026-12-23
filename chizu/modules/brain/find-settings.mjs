// 設定頁的「搜尋」一節：背景要看哪些東西、索引現在怎樣、記不記找過的字。
import { html, useEffect, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { openSearch, rebuildSearch, searchSig } from '../../core/search.mjs';
import { canReadHere, quietSig, startQuiet } from '../../core/search/quiet.mjs';
import { dropSearch, forgetQueries, recentQueries, savedSearches } from '../../core/search/saved.mjs';
import { Btn, Field, IconBtn, Toggle, toast } from '../../core/ui.mjs';

export default function FindSettings() {
  const s = searchSig.value, q = quietSig.value, [lang, setLang] = useState(true), [busy, setBusy] = useState(false), saved = savedSearches(), past = recentQueries();
  const look = () => canReadHere().then(setLang); useEffect(() => { look(); openSearch().catch(() => {}); }, []);
  const On = (k, label, hint) => html`<${Field} row label=${label} hint=${hint}><${Toggle} label=${label} on=${settings.get('find.' + k, true)} onChange=${(v) => { settings.set('find.' + k, v); if (v && k !== 'history') startQuiet(); }} /></${Field}>`;
  const fetchLang = async () => { const { openReadSetup } = await import('../../ocr/setup.mjs'), l = openReadSetup(); await (l?.done || l); await look(); startQuiet(); }, again = async () => { setBusy(true); try { await rebuildSearch(); toast('整理好了'); } catch (e) { toast(`沒有整理完：${e.message}`, { tone: 'bad' }); } setBusy(false); };
  return html`<div class="cz-form">${On('files', '附件裡的字也找得到', 'PDF、文件、簡報的內文')}${On('ocr', '圖片裡的字也找得到', lang ? '閒的時候慢慢讀，讀過就記著' : '要先下載辨識用的語言資料')}${!lang && settings.get('find.ocr', true) && html`<div class="cz-field is-row"><span /><${Btn} size="s" icon="download-simple" onClick=${fetchLang}>選語言</${Btn}></div>`}${On('tint', '用顏色找圖片', '例如「紫色的照片」')}${On('history', '記住找過的字')}
    ${past.length > 0 && html`<${Field} row label="最近找過" hint=${past.slice(0, 5).join('、')}><${Btn} size="s" onClick=${() => { forgetQueries(); toast('清掉了'); }}>清掉</${Btn}></${Field}>`}
    ${saved.map((x) => html`<${Field} key=${x.id} row label=${`「${x.text}」`} hint="存起來的搜尋"><${IconBtn} n="trash" label=${`不留「${x.text}」`} onClick=${() => dropSearch(x.id)} /></${Field}>`)}
    <${Field} row label="索引" hint=${q ? `${q.what === 'tint' ? '正在看圖片的顏色' : '正在讀圖片裡的字'}，${q.done}／${q.total}` : s.ready ? `整理好 ${s.total || s.done || 0} 筆` : `正在整理 ${s.done}／${s.total}`}><${Btn} size="s" busy=${busy || !s.ready} onClick=${again}>重新整理</${Btn}></${Field}></div>`;
}
