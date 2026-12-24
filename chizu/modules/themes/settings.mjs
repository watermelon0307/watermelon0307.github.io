// 設定頁裡的「外觀」：最常用的放這裡，其餘到主題工坊。
import { html } from '../../core/lib.mjs';
import { ModeSeg, ThemeGrid, LookForm } from '../../core/ui/look.mjs';
import { Row, List, Icon } from '../../core/ui.mjs';
import { go } from '../../core/router.mjs';
export default () => html`<div class="cz-look"><${ModeSeg} /><${ThemeGrid} /><${LookForm} /><${List}><${Row} icon="swatch-book" title="主題工坊" sub="配色、背景、圖示、音效" onClick=${() => go('#/themes')} end=${html`<${Icon} n="caret-right" />`} /></${List}></div>`;
