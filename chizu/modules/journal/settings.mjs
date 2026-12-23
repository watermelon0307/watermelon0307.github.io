// 設定頁的「手帳」一節。
import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { Field, Toggle, Select, Btn, Input, loadCSS } from '../../core/ui.mjs';
import { go } from '../../core/router.mjs';
import { faceOf, styleOf, wakeFonts, faceList } from './styles.mjs';
import { layoutOf } from './layouts.mjs';
import { books, mainBook } from './data.mjs';
import { pickNew } from './pick.mjs';
import { askBring } from './bring.mjs';
import { today } from '../../core/time.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export default function JournalSettings() {
  const bs = books().filter((b) => !b.report), own = settings.get('journal.layout'), lay = own && (layoutOf(own) || store.get(own)), font = settings.get('journal.font', null), remind = settings.get('journal.remind', { on: false, at: '21:30' }); if (font) wakeFonts([font]).catch(() => {});
  return html`<div class="cz-form">
    <${Field} row label="寫字用的字體" hint=${font ? html`<span style=${{ fontFamily: faceOf(font).stack, fontSize: '16px' }}>今天的風很舒服 Aa 12</span>` : '跟著每一頁的風格'}><${Select} size="s" label="寫字用的字體" value=${font || ''} options=${[{ v: '', label: '跟著風格' }, ...faceList().filter((x) => !x.en).map((x) => ({ v: x.id, label: x.name }))]} onChange=${(v) => settings.set('journal.font', v || null)} /></${Field}>
    <${Field} row label="用自己的字體" hint="放進字體庫以後，會出現在上面的清單"><${Btn} size="s" onClick=${() => go('#/fonts')}>打開字體庫</${Btn}></${Field}>
    <${Field} row label="新的一頁用什麼版型" hint=${lay ? `${lay.style ? styleOf(lay.style).name + '・' : ''}${lay.name || lay.title}` : '跟上一頁一樣'}><span class="jn-two">${own && html`<${Btn} size="s" kind="plain" onClick=${() => settings.set('journal.layout', null)}>跟上一頁一樣</${Btn}>`}<${Btn} size="s" onClick=${async () => { const id = await pickNew(today(), { title: '新的一頁用這個', use: 'day' }); if (id) settings.set('journal.layout', id); }}>選版型</${Btn}></span></${Field}>
    ${bs.length > 1 && html`<${Field} row label="寫在哪一本"><${Select} size="s" label="寫在哪一本" value=${mainBook()?.id} options=${bs.map((b) => ({ v: b.id, label: b.title }))} onChange=${(v) => settings.set('journal.book', v)} /></${Field}>`}
    <${Field} row label="問我一個問題" hint="不知道寫什麼的時候，頁面旁邊會有一句"><${Toggle} label="問我一個問題" on=${settings.get('journal.ask', true)} onChange=${(v) => settings.set('journal.ask', v)} /></${Field}>
    <${Field} row label="晚上提醒我寫" hint="當天已經寫過就不會響"><span class="jn-two">${remind.on && html`<${Input} type="time" aria-label="幾點提醒" value=${remind.at} onInput=${(v) => /^\d\d:\d\d$/.test(v) && settings.set('journal.remind', { ...remind, at: v })} />`}<${Toggle} label="晚上提醒我寫" on=${remind.on} onChange=${(on) => settings.set('journal.remind', { ...remind, on })} /></span></${Field}>
    <${Field} row label="從餘溫帶進來" hint="只讀這台裝置上的，那邊不會變"><${Btn} size="s" onClick=${askBring}>選要帶的</${Btn}></${Field}></div>`;
}
