// 設定頁裡的「外觀」：最常用的放這裡，其餘到主題工坊。
import { html } from '../../core/lib.mjs';
import { ModeSeg, ThemeGrid, LookForm } from '../../core/ui/look.mjs';
import { Row } from '../../core/ui.mjs';
import { go } from '../../core/router.mjs';
export default () => html`<div class="cz-look"><${ModeSeg} /><${ThemeGrid} /><${LookForm} /><${Row} icon="palette" title="主題工坊" sub="自己配色、背景、圖示、音效、CSS" onClick=${() => go('#/themes')} /></div>`;
