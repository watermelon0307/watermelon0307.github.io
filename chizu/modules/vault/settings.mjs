// App 設定頁裡的一節：鎖著也能改的上鎖時間。其他要打開密碼箱才能改。
import { html } from '../../core/lib.mjs';
import { Btn } from '../../core/ui.mjs';
import { go } from '../../core/router.mjs';
import { LockRows } from './prefs.mjs';
export default () => html`<div class="cz-form"><${LockRows} /><div><${Btn} size="s" icon="vault" onClick=${() => go('#/vault/settings')}>主密碼、復原碼、匯出</${Btn}></div></div>`;
