// 一個地點：現在怎麼樣、放了什麼、有哪些裝置、要放哪些。
import { html, useState } from './use.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { Page, Section, List, Row, Btn, Field, Chip, Select, Note, Empty, prompt, confirm, sheet, toast, useNow } from '../../core/ui.mjs';
import { connection } from '../../connect/index.mjs';
import { place, running, nameOf, setPlace, dropPlace, newPass, PARTS, ALL, SIZES, MB, waitingOf } from '../../sync/index.mjs';
import { ago, when, stateOfPlace, HOWS, facts } from './look.mjs';
import { Now, Going, Trouble, Switch, Fact, PassFields, passReady, connectTo, Oops } from './bits.mjs';
import { pressBackup } from './tools.mjs';

function NewPass({ p, close }) {
  const [pass, setPass] = useState(''), [again, setAgain] = useState(''), [tried, setTried] = useState(false), [busy, setBusy] = useState(false), [bad, setBad] = useState(null);
  const run = async () => { setTried(true); if (!passReady(pass, again)) return; setBusy(true); try { await newPass(p.id, pass); toast('換好了，復原碼還是原來那一組', { tone: 'ok' }); close(); } catch (e) { setBad(e); setBusy(false); } };
  return html`<div class="cz-form"><${PassFields} ...${{ pass, setPass, again, setAgain, tried, label: '新的通關密語' }} />${bad && html`<${Oops} e=${bad} />`}<${Btn} kind="primary" block busy=${busy} onClick=${run}>換掉</${Btn}></div>`;
}
async function remove(p, pane) { if (await confirm({ title: `不再放到「${nameOf(p)}」？`, text: '已經放在那裡的東西不會動，之後想用可以再加回來。', ok: '不再放', danger: true })) { await dropPlace(p.id); toast('拿掉了，那裡的檔案都還在'); pane.go('#/sync', { replace: true }); } }

function What({ p }) {
  const parts = p.parts || ALL, spaces = store.all('space'), set = (patch) => { setPlace(p.id, patch); }, secretHint = p.sealed ? '健康、上鎖的筆記、密碼箱。加密後才會離開這台' : '這個地點沒有加密，不能放。要放的話，另外加一個有加密的';
  const flip = (v) => { const next = parts.includes(v) ? parts.filter((x) => x !== v) : [...parts, v]; if (!next.some((x) => x !== 'files')) return toast('至少要放一種內容'); set({ parts: ALL.filter((x) => next.includes(x)) }); };
  return html`<${Section} title="放哪些"><div class="cz-form sy-set">
    ${p.how !== 'vault' && html`<${Field} label="內容"><div class="cz-chips">${PARTS.filter((x) => x.v !== 'files').map((x) => html`<${Chip} key=${x.v} icon=${x.icon} on=${parts.includes(x.v)} onClick=${() => flip(x.v)}>${x.label}</${Chip}>`)}</div></${Field}>`}
    ${spaces.length > 0 && html`<${Field} row label="空間"><${Select} label="空間" value=${!p.spaces ? 'all' : p.spaces.length === 1 ? p.spaces[0] : 'all'} onChange=${(v) => set({ spaces: v === 'all' ? null : [v] })} options=${[{ v: 'all', label: '全部空間' }, ...spaces.map((s) => ({ v: s.id, label: titleOf(s) }))]} /></${Field}>`}
    ${p.how === 'sync' && html`<${Field} row label="附件"><${Select} label="附件" value=${!parts.includes('files') ? 0 : p.maxFile ?? 50 * MB} onChange=${(v) => set({ maxFile: v, parts: v ? ALL.filter((x) => x === 'files' || parts.includes(x)) : parts.filter((x) => x !== 'files') })} options=${SIZES} /></${Field}><${Switch} label="私密的內容" hint=${secretHint} on=${!!p.secret && !!p.sealed} disabled=${!p.sealed} onChange=${(v) => set({ secret: v })} />`}
    ${p.how === 'files' && html`<${Switch} label="附件" on=${parts.includes('files')} onChange=${() => flip('files')} /><${Switch} label="這邊刪掉的，那邊也刪" hint=${p.prune ? '' : '現在會留著，要自己清'} on=${!!p.prune} onChange=${(v) => set({ prune: v })} />`}
    ${p.how === 'vault' && html`<${Switch} label="Obsidian 那邊改的也收進來" hint=${p.twoWay ? '兩邊改到同一則時，會讓你選' : '只從芝芝寫過去，那邊改過的不會蓋掉'} on=${!!p.twoWay} onChange=${(v) => set({ twoWay: v })} /><${Switch} label="日程也寫過去" hint="一件一個檔，放在「日程」資料夾" on=${p.events !== false} onChange=${(v) => set({ events: v })} />`}
    <${Switch} label="自動放" hint=${p.auto ? '芝芝開著的時候才會跑' : '要自己按「現在備份」'} on=${p.auto} onChange=${(v) => set({ auto: v })} /></div></${Section}>`;
}
const more = (l, n = 6) => l.slice(0, n).join('、') + (l.length > n ? ` 等 ${l.length} 個` : '');
export default function Place({ path }) {
  const pane = usePane(), p = place(path[0]); useNow(30000);
  if (!p) return html`<${Page} title="備份地點" class="sy" back=${() => pane.go('#/sync')}><${Empty} icon="cloud-off" title="沒有這個地方" text="可能在別的分頁拿掉了。" action=${html`<${Btn} onClick=${() => pane.go('#/sync')}>回同步與備份</${Btn}>`} /></${Page}>`;
  const run = running.value[p.id], s = p.status || {}, st = stateOfPlace(p, run), c = connection(p.connId), wait = waitingOf(p), title = run ? '正在備份' : s.error ? (s.error.code === 'offline' ? '現在沒有網路' : '備份停住了') : !s.at ? '還沒放過' : wait ? `${wait} 項還沒放` : '都放好了', sub = run ? run.text : s.error ? (s.at ? `上次成功是${ago(s.at)}` : '還沒有成功過') : s.at ? `${ago(s.at)}放的` : '';
  const menu = [{ label: '改名', icon: 'pencil-simple', run: async () => { const v = await prompt({ title: '叫什麼', value: nameOf(p) }); if (v !== null) setPlace(p.id, { name: v.trim() || undefined }); } }, c && { label: '連線設定', icon: 'plug', run: () => pane.go(connectTo(p.connId, '#/sync/place/' + p.id)) }, p.sealed && { label: '換通關密語', icon: 'key-round', run: () => sheet(({ close }) => html`<${NewPass} p=${p} close=${close} />`, { title: '換通關密語', size: 's' }) }, '-', { label: '不再放到這裡', icon: 'trash', danger: true, run: () => remove(p, pane) }];
  return html`<${Page} title=${nameOf(p)} note=${HOWS[p.how].name} class="sy" back=${() => pane.go('#/sync')} more=${menu}>
    <${Now} o=${{ ...st, title, sub, icon: run ? 'refresh-cw' : s.error || !s.at ? st.icon : 'shield-check' }}>${!run && html`<${Btn} kind="primary" size="l" icon="cloud-arrow-up" onClick=${() => pressBackup(p.id)}>現在備份</${Btn}>`}</${Now}>${run && html`<${Going} id=${p.id} run=${run} />`}
    <${Trouble} p=${p} go=${pane.go} />
    ${s.gap && !s.error && html`<${Note} tone="warn"><b>「${s.gap.device || '另一台'}」少了一個檔案</b><p>打開那一台的芝芝，連上網路，就會自己補上。</p></${Note}>`}
    ${s.notes?.edited?.length > 0 && html`<${Note} tone="warn" icon="file-pen-line"><b>${s.notes.edited.length} 則在 Obsidian 改過，沒有蓋掉</b><p>${more(s.notes.edited)}。想收進來，就打開下面的「也收進來」。</p></${Note}>`}
    ${s.notes?.taken?.length > 0 && html`<${Note} icon="info"><b>${s.notes.taken.length} 個檔名原本就有人用</b><p>${more(s.notes.taken)}。那些檔案沒有動，芝芝的放在旁邊。</p></${Note}>`}
    ${s.at && html`<dl class="sy-facts"><${Fact} name="放了">${facts(p) || '沒有東西'}</${Fact}>${s.files > 0 && html`<${Fact} name="附件">${s.files} 個</${Fact}>`}<${Fact} name="上次">${when(s.at)}</${Fact}>${s.pointAt > 0 && html`<${Fact} name="最近的還原點">${when(s.pointAt)}</${Fact}>`}${p.how === 'sync' && html`<${Fact} name="加密">${p.sealed ? '有' : '沒有'}</${Fact}>`}${s.skipped > 0 && html`<${Fact} name="太大沒放">${s.skipped} 個附件</${Fact}>`}</dl>`}
    <div class="sy-cols"><${What} p=${p} /><div>
      ${s.devices?.length > 0 && html`<${Section} title="裝置"><${List}>${s.devices.map((d) => html`<${Row} key=${d.name + d.at} icon=${/iPhone|手機/.test(d.name) ? 'smartphone' : /iPad|平板/.test(d.name) ? 'tablet' : 'laptop'} title=${d.name || '沒有名字的裝置'} sub=${d.me ? '這一台' : `${ago(d.at)}放過`} />`)}</${List}></${Section}>`}
      <${Section} title="找回"><${List}>${p.how === 'sync' && html`<${Row} icon="history" title="回到以前" sub="看這裡存過的每一份" href=${'#/sync/restore?at=' + p.id} />`}<${Row} icon="shield-check" title="檢查能不能還原" sub=${s.checked ? `${ago(s.checked.at)}檢查過，${s.checked.ok ? '都讀得回來' : `${s.checked.bad.length} 個讀不回來`}` : '還沒檢查過'} href=${'#/sync/check?at=' + p.id} /></${List}></${Section}></div></div>
    ${!c && !s.error && html`<${Oops} e=${{ message: '這個連線已經被移除了', steps: ['重新連接，或把這個地方拿掉'] }} />`}
  </${Page}>`;
}
