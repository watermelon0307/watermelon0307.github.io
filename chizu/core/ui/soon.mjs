// 暫時的畫面（STUB）：模組完成後就不會再用到，收尾時要刪掉。
import { html } from '../lib.mjs';
import { modules } from '../registry.mjs';
import { Page } from './layout.mjs';
import { Empty } from './base.mjs';
export default ({ hash }) => { const m = modules.get(hash.replace(/^#\/?/, '').split(/[/?]/)[0]); return html`<${Page} title=${m?.name || '芝芝'}><${Empty} icon=${m?.icon || 'cat'} title="這一塊還在熟成" text=${m?.desc} /></${Page}>`; };
