// 暫時的畫面（STUB）：還沒做好的模組 hidden，平常看不到，只有直接打網址才會到這裡；全部完成後刪掉。
import { html } from '../lib.mjs';
import { modules } from '../registry.mjs';
import { Page } from './layout.mjs';
import { Empty } from './base.mjs';
export default ({ hash }) => { const m = modules.get(hash.replace(/^#\/?/, '').split(/[/?]/)[0]); return html`<${Page} title=${m?.name || '芝芝'}><${Empty} icon=${m?.icon || 'cat'} title="這一塊還在熟成" text=${m?.desc} /></${Page}>`; };
