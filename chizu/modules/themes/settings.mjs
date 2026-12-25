// 設定的「個人化」：左邊調整、旁邊即時預覽。更細的（自己配色、背景、圖示、CSS）在主題工坊。
import { html } from '../../core/lib.mjs';
import { StylePick, ThemePick, ModeSeg, LookForm, EaseForm, Preview, ResetBtn } from '../../core/ui/look.mjs';
import { Section, Row, List, Icon } from '../../core/ui.mjs';
import { go } from '../../core/router.mjs';
const more = [['swatch-book', '主題工坊', '自己配一套、匯入匯出', '#/themes'], ['wallpaper', '背景', '底紋、照片、會動的', '#/themes/back'], ['sliders-horizontal', '圖示、換頁與音效', '', '#/themes/ui']];
export default () => html`<div class="lk"><${Preview} /><div class="lk-b">
  <${Section} title="介面風格"><${StylePick} /></${Section}>
  <${Section} title="主題"><${ModeSeg} /><${ThemePick} /></${Section}>
  <${Section} title="外觀與佈局"><${LookForm} /></${Section}>
  <${Section} title="輔助使用"><${EaseForm} /></${Section}>
  <${Section} title="更多"><${List}>${more.map(([icon, title, sub, to]) => html`<${Row} key=${to} icon=${icon} title=${title} sub=${sub} onClick=${() => go(to)} end=${html`<${Icon} n="caret-right" />`} />`)}</${List}><${ResetBtn} /></${Section}></div></div>`;
