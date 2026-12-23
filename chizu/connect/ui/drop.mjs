// 中斷連線：一定先說清楚哪些流程會受影響、對方那邊的金鑰還在不在。
import { html } from '../../core/lib.mjs';
import { confirm, toast, Icon } from '../../core/ui.mjs';
import { serviceOf } from '../registry.mjs';
import { snug } from '../errors.mjs';
import { dropConnection, usesOf } from '../connections.mjs';

// 這些服務的金鑰要到對方那邊才能真正作廢；芝芝只能刪掉自己存的這一份
const WHERE = { github: 'GitHub 的權杖設定', memos: 'Memos 的設定', homeassistant: 'Home Assistant 的個人頁面', telegram: 'Telegram 的 @BotFather', discord: '頻道設定的「整合」', webdav: '伺服器的應用程式密碼', caldav: '帳號的應用程式密碼', s3: '儲存空間的後台', notion: 'Notion 的整合設定' };
function Affected({ list }) {
  const on = list.filter((f) => f.enabled).length;
  return html`<div class="cn-hit"><p>${`${list.length} 個流程會停在用到它的那一步${on ? `，其中 ${on} 個正開著` : ''}：`}</p><ul>${list.slice(0, 6).map((f) => html`<li key=${f.id}><${Icon} n=${f.icon || 'workflow'} /><span><b>${f.title || '未命名的流程'}</b>${f.steps?.length > 0 && html`<small>${f.steps.join('、')}</small>`}</span></li>`)}</ul>${list.length > 6 && html`<p>還有 ${list.length - 6} 個</p>`}</div>`;
}
export async function askDrop(c) {
  const s = serviceOf(c.service), list = usesOf(c.id), where = WHERE[c.service], keys = Object.keys(c.secrets || {}).length;
  const text = [keys ? '會一起刪掉這台裝置上的金鑰。' : c.service === 'folder' ? '資料夾裡的檔案不會動到。' : '', !list.length ? '目前沒有流程在用它。' : '', s?.revoke ? snug(`也會通知 ${s.name} 作廢這次的授權。`) : where && keys ? snug(`要徹底作廢，記得到 ${where}也刪掉那一組。`) : ''].filter(Boolean).join('');
  if (!await confirm({ title: `中斷「${c.name}」？`, text, body: list.length ? html`<${Affected} list=${list} />` : null, ok: '中斷連線', danger: true, icon: 'unplug' })) return false;
  const { revoked } = await dropConnection(c.id);
  toast(revoked === false ? `已中斷「${c.name}」，但沒有聯絡上 ${s.name}，授權可能還在那邊` : `已中斷「${c.name}」`, { tone: revoked === false ? 'warn' : undefined, ms: revoked === false ? 6000 : 2600 });
  return true;
}
