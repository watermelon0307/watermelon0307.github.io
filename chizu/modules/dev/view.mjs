// 開發者中心：寫外掛、試工具、看資料、看紀錄、接別的程式、文件。一頁只做一件，不把全部塞在一起。
import { html } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Seg, loadCSS } from '../../core/ui.mjs';
import { Drafts, Studio } from './make.mjs';
import { Play } from './play.mjs';
import { Data } from './data.mjs';
import { Logs } from './logs.mjs';
import { Link } from './link.mjs';
import { Docs } from './docs.mjs';

for (const p of ['../store/style.css', '../agents/style.css', '../../ext/ui.css']) loadCSS(new URL(p, import.meta.url).href);   // 預覽、程式框、參數表單借它們的樣子
const TABS = [['make', '寫外掛'], ['tools', '工具'], ['data', '資料'], ['logs', '紀錄'], ['link', '連接'], ['docs', '文件']];
export default function Dev({ path = [], query = {} }) {
  const pane = usePane(), at = TABS.some(([v]) => v === path[0]) ? path[0] : 'make'; if (at === 'make' && path[1]) return html`<${Studio} key=${path[1]} id=${path[1]} />`;
  const body = { make: () => html`<${Drafts} from=${query.from} />`, tools: () => html`<${Play} name=${path[1]} />`, data: () => html`<${Data} kind=${path[1]} />`, logs: () => html`<${Logs} />`, link: () => html`<${Link} />`, docs: () => html`<${Docs} at=${path[1]} />` }[at]();
  return html`<${Page} class=${'dv at-' + at} title="開發者中心" wide tabs=${html`<${Seg} label="開發者中心" value=${at} onChange=${(v) => pane.go(v === 'make' ? '#/dev' : '#/dev/' + v)} options=${TABS.map(([v, label]) => ({ v, label }))} />`}>${body}</${Page}>`;
}
