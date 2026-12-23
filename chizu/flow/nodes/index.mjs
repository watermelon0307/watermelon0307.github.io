// 節點庫的總出口。載入它就會把全部觸發器與節點登錄進 flow/registry.mjs；畫面與引擎需要的函式也從這裡拿。
// 每一組一個檔案。用到比較多外部模組的那幾組分開載入，其中一組壞掉時只少那一組，其他的照常能用。
import './triggers.mjs';
import './data.mjs';
import './lists.mjs';
import './life.mjs';
import './extra.mjs';
import './web.mjs';
import './files.mjs';
import './action.mjs';
import './logic.mjs';
import './approval.mjs';
import './error.mjs';
import './code.mjs';
import './custom.mjs';

const optional = (name) => import(`./${name}.mjs`).catch((e) => { console.warn('有一組節點沒有載入：' + name, e); return {}; });
const [, , , , , , tools, backup] = await Promise.all(['ai', 'ai-crew', 'ai-media', 'notify', 'mail', 'media', 'tools', 'backup'].map(optional));
// 應用連接的每個服務也是節點（service.*）
await import('../../connect/index.mjs').catch((e) => console.warn('應用連接沒有載入', e));
// 網頁有變動（web.changed）由剪藏模組提供
await import('../../modules/clipper/watch.mjs').catch((e) => console.warn('網頁變動的觸發器沒有載入', e));

export { watching, describe as describeOf, keysText, GITHUB_EVENTS } from './triggers.mjs';
export { permInfo, hostOf } from './perms.mjs';
export { loopItems, runResult } from './logic.mjs';
export { blankNode, checkCustom, tryCustom, syncCustom, customType } from './custom.mjs';
export const { mcpFields, loadMCP } = tools;
export const { planBackup, restoreBackup, listSnapshots, createSnapshot, restoreSnapshot, compareSnapshot, dropSnapshot } = backup;
