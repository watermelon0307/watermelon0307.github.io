// 設定頁「個人化」裡的桌寵；換裝在芝芝的小屋。
import { html } from '../../core/lib.mjs';
import { go } from '../../core/router.mjs';
import { Section, List, Row, Icon } from '../../core/ui.mjs';
import { PetFields } from './view.mjs';
export default () => html`<${Section} title="桌寵"><${List}><${PetFields} /><${Row} icon="house-heart" title="芝芝的小屋" sub="換裝、動作、房間" onClick=${() => go('#/mascot')} end=${html`<${Icon} n="caret-right" />`} /></${List}></${Section}>`;
