import { html } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Field, Toggle, Select } from '../../core/ui.mjs';
import { LANGS } from './langs.mjs';
const langs = LANGS.map((l) => ({ v: l.id, label: l.name }));
export default function TranslateSettings() {
  return html`<div class="cz-form"><${Field} row label="平常翻成"><${Select} label="平常翻成" value=${settings.get('translate.to', 'zh-Hant')} options=${langs} onChange=${(v) => settings.set('translate.to', v)} /></${Field}><${Field} row label="自己的語言翻成"><${Select} label="自己的語言翻成" value=${settings.get('translate.second', 'en')} options=${langs} onChange=${(v) => settings.set('translate.second', v)} /></${Field}>
    <${Field} row label="先用哪一種" hint="內建翻譯不花錢、不離開這台裝置；模型翻得比較自然。"><${Select} label="先用哪一種" value=${settings.get('translate.way', 'auto')} options=${[{ v: 'auto', label: '內建的優先' }, { v: 'model', label: '我的模型優先' }]} onChange=${(v) => settings.set('translate.way', v)} /></${Field}>
    <${Field} row label="短句子一起給讀音和對照" hint="有模型的時候才會，會多問一次。"><${Toggle} label="短句子一起給讀音和對照" on=${settings.get('translate.detail', true)} onChange=${(v) => settings.set('translate.detail', v)} /></${Field}><${Field} row label="選到外文時出現翻譯鈕"><${Toggle} label="選到外文時出現翻譯鈕" on=${settings.get('translate.pill', true)} onChange=${(v) => settings.set('translate.pill', v)} /></${Field}></div>`;
}
