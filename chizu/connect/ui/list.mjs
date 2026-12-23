// 應用連接首頁：已經連好的在最上面，下面照用途分組列出可以連的服務。
import { html, useState } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Section, Btn, IconBtn, Search, Seg, Icon, Empty, menu, toast } from '../../core/ui.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { GROUPS, LEVEL_NAMES, REACHES, serviceList, serviceOf, reachOf } from '../registry.mjs';
import { connections, testConnection, usesOf } from '../connections.mjs';
import { relayUrl, relayHost } from '../relay.mjs';
import { Mark, Reach, State } from './parts.mjs';
import { askDrop } from './drop.mjs';

const REACH_WORDS = { direct: '貼上網址或金鑰就能用。', setup: '對方要先開放，或要先申請一組自己的 ID。第一次多做幾步，之後就不用了。', mcp: '對方不讓網頁直接連，改用電腦上的 MCP。', folder: '直接讀寫電腦裡的資料夾，要用電腦版的 Chrome 或 Edge。' };
const FILTERS = [{ v: '', label: '全部' }, ...REACHES.map((r) => ({ v: r.id, label: r.label }))];
export async function retest(c, setBusy = () => {}) {
  setBusy(true); const r = await testConnection(c.id); setBusy(false);
  if (r.ok) toast(r.warn ? `連得上。${r.warn}` : `「${c.name}」正常`, { tone: r.warn ? 'warn' : 'ok' }); else toast(`「${c.name}」：${r.error.message}`, { tone: 'bad' });
  return r;
}
function One({ c, base }) {
  const pane = usePane(), s = serviceOf(c.service), flows = usesOf(c.id), [busy, setBusy] = useState(false), open = () => pane.go(`${base}/connect/${c.id}`);
  if (!s) return null;
  const facts = [`可以${c.allow.map((l) => LEVEL_NAMES[l]).join('、') || '……目前什麼都不行'}`, flows.length ? `${flows.length} 個流程在用` : '', c.usedAt ? `${fmtAgo(c.usedAt)}用過` : '還沒用過'].filter(Boolean);
  return html`<article class="cn-conn"><button type="button" class="cn-conn-main" onClick=${open}><${Mark} s=${s} /><span class="cn-conn-tx"><span><b>${c.name}</b><${State} c=${c} /></span>
    ${c.status?.ok === false ? html`<small class="is-bad">${c.status.message}</small>` : c.status?.warn ? html`<small>${c.status.warn}</small>` : c.status?.who && c.status.who !== c.name && html`<small>${c.status.who}</small>`}<small class="cn-facts">${facts.map((f, i) => html`<span key=${i}>${f}${i < facts.length - 1 ? '・' : ''}</span>`)}</small></span></button>
    <span class="cn-conn-end">${pane.size !== 'narrow' && html`<${Btn} size="s" busy=${busy} onClick=${() => retest(c, setBusy)}>測試</${Btn}>`}<${IconBtn} n="dots-three" label=${`「${c.name}」的選項`} onClick=${(e) => menu(e.currentTarget, [{ label: '打開', icon: 'arrow-right', run: open }, { label: '測試連線', icon: 'plugs-connected', run: () => retest(c, setBusy) }, { label: '再連一個帳號', icon: 'plus', run: () => pane.go(`${base}/connect/${s.id}`) }, '-', { label: '中斷連線', icon: 'unplug', danger: true, run: () => askDrop(c) }])} /></span></article>`;
}
const Service = ({ s, base, n, from }) => { const pane = usePane(); return html`<button type="button" class="cn-card" onClick=${() => pane.go(s.page ? `${base}/${s.page}` : `${base}/connect/${s.id}${from ? '?back=' + encodeURIComponent(from) : ''}`)}><${Mark} s=${s} /><span><span class="cn-card-top"><b>${s.name}</b>${n ? html`<span class="cn-tag t-ok"><${Icon} n="check-circle" />已連 ${n} 個</span>` : html`<${Reach} s=${s} />`}</span><small>${s.desc}</small></span></button>`; };
const hit = (s, q) => q.toLowerCase().split(/\s+/).every((w) => `${s.name} ${s.id} ${s.desc} ${s.keywords || ''} ${GROUPS.find((g) => g.id === s.group)?.name}`.toLowerCase().includes(w));

export function ConnectList({ base, up, from }) {
  const pane = usePane(), [q, setQ] = useState(''), [reach, setReach] = useState(''), mine = connections.value, host = relayUrl() && relayHost();
  const all = serviceList().filter((s) => (!q.trim() || hit(s, q.trim())) && (!reach || reachOf(s).id === reach)), count = (id) => mine.filter((c) => c.service === id).length;
  return html`<${Page} title="應用連接" back=${up} sub="連好一次，流程、備份和芝芝都能用。金鑰加密後只放在這台裝置。" class="cn">
    ${mine.length > 0 && html`<${Section} title="已連接" note=${`${mine.length} 個`}><div class="cn-conns">${mine.map((c) => html`<${One} key=${c.id} c=${c} base=${base} />`)}</div></${Section}>`}
    <${Section} title=${mine.length ? '再連一個' : '選一個開始'} class="cn-pick"><div class="cn-bar"><${Search} value=${q} onInput=${setQ} placeholder="找服務或用途，例如「備份」" /><${Seg} size="s" label="怎麼連" value=${reach} options=${FILTERS} onChange=${setReach} /></div>
      ${reach && html`<p class="cn-dim">${REACH_WORDS[reach]}</p>`}
      ${GROUPS.map((g) => { const list = all.filter((s) => s.group === g.id); return list.length > 0 && html`<div class="cn-group" key=${g.id}><h3>${g.name}</h3><div class="cn-grid">${list.map((s) => html`<${Service} key=${s.id} s=${s} base=${base} from=${from} n=${count(s.id)} />`)}</div></div>`; })}
      ${!all.length && html`<${Empty} small icon="search" title=${q.trim() ? `清單裡沒有「${q.trim()}」` : '這一類目前沒有'} text="有 API 的服務可以自己填網址和金鑰；也可以看看有沒有人做好它的 MCP。" action=${html`<${Btn} onClick=${() => pane.go(base + '/connect/http')}>自己填網址</${Btn}><${Btn} onClick=${() => pane.go(base + '/mcp')}>MCP 工具</${Btn}>`} />`}</${Section}>
    ${!q && html`<button type="button" class="cn-relay" onClick=${() => pane.go(base + '/connect/relay')}><${Icon} n="route" /><span><b>自己的轉接</b><small>${host ? `已經設定好：${host}` : '有些服務不讓網頁直接連。可以從你自己的 Cloudflare 帳號轉過去，不經過芝芝。'}</small></span><${Icon} n="caret-right" /></button>`}
  </${Page}>`;
}
