// UI-014 第三方應用連接。Flow 工作室（#/flow/connect）和 AI 中心（#/agents/connect）共用這一頁；內容都在 connect/ui。
//   /connect 清單　/connect/<服務 id> 照步驟連接　/connect/conn_… 一個連線　/connect/relay 自己的轉接
//   加上 ?back=<網址>：連好之後回到那一頁（流程編輯器的「連接一個新的」用）
import { html, useState, useEffect } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Empty, Btn, Skeleton } from '../../core/ui.mjs';
import { serviceOf, takeReturn } from '../../connect/index.mjs';
import { ConnectList } from '../../connect/ui/list.mjs';
import { Setup } from '../../connect/ui/setup.mjs';
import { Detail } from '../../connect/ui/detail.mjs';
import { RelayPage } from '../../connect/ui/relay.mjs';

const hasReturn = () => { try { return !!sessionStorage.getItem('chizu.oauth.back'); } catch { return false; } };
export default function ConnectPage({ route, base = '#/flow' }) {
  const pane = usePane(), from = /^#\//.test(route?.query?.back || '') ? route.query.back : '', id = route?.path?.[1] || '', s = serviceOf(id), [back, setBack] = useState(null), [wait, setWait] = useState(hasReturn);
  // 整頁過去授權再回來的：先把結果收好，再打開原本那一頁
  useEffect(() => { if (wait) takeReturn().then(setBack, () => {}).finally(() => setWait(false)); }, []);
  if (wait) return html`<${Page} title=" " class="cn"><${Skeleton} lines=${6} /></${Page}>`;
  if (!id) return html`<${ConnectList} base=${base} from=${from} up=${from || base === '#/agents' ? () => pane.go(from || base) : pane.size === 'narrow' ? () => pane.go(base + '/settings') : undefined} />`;
  if (id === 'relay') return html`<${RelayPage} base=${base} />`;
  if (id.startsWith('conn_')) return html`<${Detail} key=${id} id=${id} base=${base} back=${back} from=${from} />`;
  if (s && !s.page) return html`<${Setup} key=${id} s=${s} base=${base} back=${back} from=${from} need=${String(route.query?.need || '').split(',').filter(Boolean)} done=${(c) => pane.go(from || `${base}/connect/${c.id}`)} />`;
  return html`<${Page} title="應用連接" class="cn" back=${() => pane.go(base + '/connect')}><${Empty} icon="question" title=${s ? `${s.name} 有自己的一頁` : '沒有這個服務'} text=${s ? '到那裡新增與管理。' : '網址可能打錯了。'} action=${html`<${Btn} onClick=${() => pane.go(s ? `${base}/${s.page}` : `${base}/connect`)}>${s ? '打開' : '回應用連接'}</${Btn}>`} /></${Page}>`;
}
