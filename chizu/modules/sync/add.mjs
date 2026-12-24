// 加一個放備份的地方：選哪裡 → 怎麼放 → 要不要加密。連帳號的步驟在「應用連接」，連好會回到這裡。
import { html, useState, useEffect } from './use.mjs';
import { usePane } from '../../core/router.mjs';
import { store } from '../../core/store.mjs';
import { Page, Section, Btn, Field, Options, Radio, Input, Note, Spinner, toast, isPhone, cx } from '../../core/ui.mjs';
import { connectionsFor, connection, serviceList, serviceOf, canPickFolder } from '../../connect/index.mjs';
import { places, addPlace, lookAt, lacking, syncPlace } from '../../sync/index.mjs';
import { HOWS, when } from './look.mjs';
import { Mark, connectTo, PassFields, passReady, showCode, Switch, Oops } from './bits.mjs';

const ORDER = ['gdrive', 'webdav', 'folder', 'dropbox', 'onedrive', 's3', 'github', 'obsidian'], rank = (s) => { const i = ORDER.indexOf(s.id); return i < 0 ? 99 : i; };
const SAY = { gdrive: '放在「芝芝」資料夾', webdav: 'NAS、Nextcloud、堅果雲', folder: '這台電腦、外接硬碟、iCloud 資料夾', dropbox: '應用程式資料夾', onedrive: '應用程式資料夾', s3: 'Cloudflare R2、MinIO', github: '私人的 repo，每次是一個 commit', obsidian: '只放筆記' };
const services = () => serviceList().filter((s) => (s.can || []).includes('files') && !s.usable?.() && !(['folder', 'obsidian'].includes(s.id) && !canPickFolder())).sort((a, b) => rank(a) - rank(b));

function Where({ pick }) {
  const pane = usePane(), mine = connectionsFor({ can: 'files' }), used = new Set(places.value.map((p) => p.connId)), list = services(), noFolder = !canPickFolder();
  const Tile = ({ s, title, sub, on }) => html`<button type="button" class="sy-tile" onClick=${on}><${Mark} s=${s} /><span><b>${title}</b><small>${sub}</small></span></button>`;
  return html`${mine.length > 0 && html`<${Section} title="已經連好的"><div class="sy-tiles">${mine.map((c) => html`<${Tile} key=${c.id} s=${serviceOf(c.service)} title=${c.name} sub=${used.has(c.id) ? '已經在用，可以再加一種放法' : serviceOf(c.service).name} on=${() => pick(c.id)} />`)}</div></${Section}>`}
    <${Section} title=${mine.length ? '連一個新的' : ''}><div class="sy-tiles">${list.map((s) => html`<${Tile} key=${s.id} s=${s} title=${s.name} sub=${SAY[s.id] || s.desc} on=${() => pane.go(connectTo(s.id, '#/sync/add?new=' + s.id))} />`)}</div><p class="sy-quiet">${noFolder ? '電腦上用 Chrome 或 Edge 打開，還可以直接放進資料夾。' : ''}不想連任何帳號，也可以<a href="#/sync/export">存成一個檔</a>自己保管。</p></${Section}>`;
}
function How({ connId, again }) {
  const pane = usePane(), c = connection(connId), s = serviceOf(c.service), [how, setHow] = useState(c.service === 'obsidian' ? 'vault' : 'sync'), [there, setThere] = useState(null), [seal, setSeal] = useState(false), [pass, setPass] = useState(''), [again2, setAgain] = useState(''), [words, setWords] = useState(''), [tried, setTried] = useState(false), [twoWay, setTwoWay] = useState(false), [busy, setBusy] = useState(false), [error, setError] = useState(null), [bad, setBad] = useState(null), [n, retry] = useState(0);
  useEffect(() => { let on = true; setThere(null); setError(null); lookAt({ connId }).then((x) => on && setThere(x), (e) => on && setError(e)); return () => { on = false; }; }, [connId, n]);
  const locked = how === 'sync' && there?.locked, fresh = how === 'sync' && there && !there.exists, need = lacking(connId).filter((l) => l !== 'read'), taken = places.value.some((p) => p.connId === connId && p.how === how), count = store.everything().filter((o) => !o.sample).length;
  const start = async () => {
    setTried(true); setBad(null); if (fresh && seal && !passReady(pass, again2)) return; if (locked && !words.trim()) return; setBusy(true);
    try { const { place, code } = await addPlace({ connId, how, pass: fresh && seal ? pass : '', words, ...(how === 'vault' ? { twoWay } : {}) }); if (code) await showCode(code, c.name); syncPlace(place.id).then((r) => { if (!r.ok && !r.stopped) toast(r.error.message, { tone: 'bad' }); }); pane.go('#/sync/place/' + place.id, { replace: true }); } catch (e) { setBad(e); setBusy(false); }
  };
  if (error) return html`<${Oops} e=${error}><${Btn} size="s" onClick=${() => retry(n + 1)}>再試一次</${Btn}><${Btn} size="s" onClick=${() => pane.go(connectTo(connId, '#/sync/add?conn=' + connId))}>看連線設定</${Btn}></${Oops}>`;
  if (!there) return html`<div class="sy-wait"><${Spinner} /><p>看看「${c.name}」裡有沒有放過</p></div>`;
  const hows = ['sync', 'files', 'vault'].filter((h) => h !== 'vault' || ['obsidian', 'folder', 'webdav', 'gdrive', 'dropbox', 'onedrive', 'github'].includes(c.service));
  return html`<div class="cz-form sy-form"><button type="button" class="sy-picked" onClick=${again}><${Mark} s=${s} /><span><b>${c.name}</b><small>${s.name}</small></span><em>換一個</em></button>
    <${Field} label="怎麼放">${isPhone.value ? html`<${Radio} label="怎麼放" value=${how} onChange=${setHow} options=${hows.map((h) => ({ v: h, label: HOWS[h].name, sub: HOWS[h].text }))} />` : html`<${Options} label="怎麼放" cols=${hows.length} value=${how} onChange=${setHow} options=${hows.map((h) => ({ v: h, label: HOWS[h].name, icon: HOWS[h].icon, sub: HOWS[h].text }))} />`}</${Field}>
    ${how === 'sync' && there.exists && !taken && html`<${Note} icon="users"><b>這裡已經有一份</b><p>${there.devices} 台裝置在用，從${when(there.at)}開始。會和這台的 ${count} 項合在一起，兩邊都有的不會變兩份。</p></${Note}>`}
    ${locked && html`<${Field} label="通關密語或復原碼" error=${tried && !words.trim() ? '這一份有加密，要輸入才打得開' : ''}><${Input} type="password" value=${words} onInput=${setWords} onEnter=${start} autocomplete="current-password" aria-label="通關密語或復原碼" /></${Field}>`}
    ${fresh && html`<${Switch} label="加密" hint=${seal ? '' : '放在別人看得到的地方時，建議打開'} on=${seal} onChange=${setSeal} />`}
    ${fresh && seal && html`<${Note} tone="warn" icon="key-round"><b>忘記就真的打不開</b><p>內容和檔名都會加密，連芝芝也沒辦法幫你找回來。下一步會給你一組復原碼。</p></${Note}><${PassFields} ...${{ pass, setPass, again: again2, setAgain, tried }} />`}
    ${how === 'files' && html`<p class="sy-quiet">放在「芝芝備份」資料夾，只從這台寫過去，不加密。上鎖的筆記和健康紀錄不會放進去。</p>`}
    ${how === 'vault' && html`<${Switch} label="Obsidian 那邊改的也收進來" hint=${twoWay ? '兩邊改到同一則時，會讓你選' : '現在只從芝芝寫過去，那邊改過的不會蓋掉'} on=${twoWay} onChange=${setTwoWay} /><p class="sy-quiet">筆記和日程放在筆記庫裡的「芝芝」資料夾，其他檔案不會動。上鎖的不會寫過去。</p>`}
    ${bad && html`<${Oops} e=${bad} />`}
    <${Btn} kind="primary" size="l" block busy=${busy} disabled=${taken} onClick=${start}>${taken ? '這種放法已經有了' : there.exists && how === 'sync' ? '加進來' : '開始備份'}</${Btn}>
    ${need.length > 0 && !taken && html`<p class="sy-quiet sy-center"><span>會打開這個連線的「${need.map((l) => ({ update: '修改', delete: '刪除' })[l]).join('」「')}」權限，</span><span>只用來更新自己放的檔案。</span></p>`}</div>`;
}
export default function Add({ query }) {
  const pane = usePane(), fromNew = query.new && connectionsFor({ can: 'files' }).filter((c) => c.service === query.new).sort((a, b) => ((a.createdAt || '') < (b.createdAt || '') ? 1 : -1))[0], [picked, set] = useState(query.conn || (fromNew && Date.now() - Date.parse(fromNew.createdAt) < 600000 ? fromNew.id : '')), ok = picked && connection(picked);
  useEffect(() => { if (query.conn) set(query.conn); }, [query.conn]);
  return html`<${Page} title=${ok ? '怎麼放' : '選一個地方放'} class=${cx('sy', ok && 'sy-narrow')} back=${() => (ok ? set('') : pane.go('#/sync'))}>${ok ? html`<${How} key=${picked} connId=${picked} again=${() => set('')} />` : html`<${Where} pick=${set} />`}</${Page}>`;
}
