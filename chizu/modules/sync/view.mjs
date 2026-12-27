// 同步與備份：存一份帶得走的檔案、讓幾台裝置的內容一樣、從別的地方搬進來。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { online } from '../../shell/state.mjs';
import { fmtAgo, fmtRelDay, dateOf, timeOf, nowISO } from '../../core/time.mjs';
import { routeOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Section, List, Row, Field, Toggle, Input, Btn, IconBtn, Icon, Note, Seg, Spinner, Progress, cx, sheet, toast, confirm, prompt, download, pickFiles, copyText } from '../../core/ui.mjs';
import { state, target, canFolder, sync, connect, disconnect, dropDevice, device, here, walletEnabled, setWallet } from './run.mjs';
import { makeBackup, readBackup, weigh, restoreBackup,hasWallet,includesMoney } from './backup.mjs';

const KIND = { folder: ['folder-sync', '資料夾'], dav: ['server', 'WebDAV'], s3: ['cloud', 'S3 空間'] }, S = (k, d) => settings.get(k, d);
const where = (t) => (t.type === 'folder' ? t.name : t.type === 'dav' ? new URL(t.url).host : `${t.bucket}・${new URL(t.endpoint).host}`);

export default function Sync() {
  const pane = usePane(), t = target(), last = S('backup.last', null);
  return html`<${Page} title="同步與備份"><div class="sy" onDragOver=${(e) => { if (e.dataTransfer?.types?.includes('Files')) e.preventDefault(); }} onDrop=${(e) => { const f = [...(e.dataTransfer?.files || [])].find((x) => /\.chizu$/i.test(x.name)); if (f) { e.preventDefault(); openRestore(f); } }}>
    <section class="sy-top"><div><h2>${last ? `上次備份：${fmtAgo(last.at)}` : '還沒有備份過'}</h2><p>${last ? `${last.count} 筆內容${last.files ? `、${last.files} 個檔案` : ''}` : '選擇備份內容，存成一個檔案。'}</p></div><div class="sy-act"><${Btn} kind="primary" icon="download" onClick=${openBackup}>備份成檔案</${Btn}><${Btn} icon="upload" onClick=${async () => { const f = (await pickFiles({ accept: '.chizu,application/zip,application/octet-stream' }))?.[0]; if (f) openRestore(f); }}>放回備份</${Btn}></div></section>
    ${t ? html`<${Linked} t=${t} />` : html`<${Section} title="讓幾台裝置的內容一樣" note="只經過你選的地方。錢包預設關閉，連接加密空間後可另行開啟。"><div class="sy-ways">${canFolder() && html`<${Way} k="folder" title="放在資料夾" text="選 iCloud、Google 雲端硬碟或 Dropbox 裡的資料夾，它們會幫你帶到別台電腦。" run=${pickDir} />`}<${Way} k="dav" title="WebDAV" text="Nextcloud、群暉、ownCloud 或其他支援 WebDAV 的空間。" run=${() => openForm('dav')} /><${Way} k="s3" title="S3 空間" text="Cloudflare R2、Backblaze B2、AWS、MinIO 都可以。" run=${() => openForm('s3')} /></div>${!canFolder() && html`<p class="cz-dim">這個瀏覽器不能直接讀寫資料夾，用電腦的 Chrome 或 Edge 可以多一個「放在資料夾」的選擇。</p>`}</${Section}>`}
    <${Section} title="搬進來、帶出去"><${List}><${Row} icon="folder-input" title="搬進筆記" sub="Obsidian 或 Notion 匯出的 zip、Word、Markdown，資料夾和連結都會保留" onClick=${async () => (await import('../notes/files.mjs')).openImport()} /><${Row} icon="folder-output" title="把筆記帶去 Obsidian" sub=${`${store.all('note').length} 篇，存成一包 Markdown`} onClick=${async () => { const F = await import('../notes/files.mjs'), l = store.all('note').filter((n) => !n.secret); if (!l.length) return toast('還沒有筆記'); download(new Blob([await F.vaultZip(l)], { type: 'application/zip' }), '芝芝筆記.zip'); }} /><${Row} icon="calendar" title="日程" sub="匯入或匯出 .ics，也能訂閱 Google、Apple 行事曆" onClick=${() => pane.go('#/calendar')} /></${List}></${Section}>
  </div></${Page}>`;
}
const Way = ({ k, title, text, run }) => html`<button type="button" class="sy-way" onClick=${run}><${Icon} n=${KIND[k][0]} /><b>${title}</b><span>${text}</span></button>`;

const icon = (n = '') => (/iPhone|手機/.test(n) ? 'device-mobile' : /iPad|平板/.test(n) ? 'tablet' : 'laptop');
function WalletSync({t,last,go}){
  const on=walletEnabled(t,last),ready=last?.room&&last.mark===t.at;
  const toggle=async value=>{
    if(!value){
      try{await setWallet(false,t,last);toast('已停止錢包同步，既有檔案仍保留。');}
      catch(err){toast(err.message,{tone:'warn'});}
      return;
    }
    if(state.peek().busy)return toast('本次同步結束後再開啟。');
    if(!await confirm({title:'同步起司錢包？',text:`${where(t)} 會另外保存加密的帳本、帳戶、收據與卡面。其他裝置也要開啟這項設定。上鎖時暫停，關閉後保留已同步的資料。`,ok:'開啟並同步'}))return;
    try{
      const {canSync}=await import('../ledger/sync-data.mjs');
      if(!canSync())return toast('請先解鎖錢包和個別帳本。',{tone:'warn'});
      await setWallet(true,t,last);await go();
    }catch(err){toast(err.message,{tone:'warn'});}
  };
  const hint=!ready?'未啟用。請先連接有加密密碼的同步空間。':!on?'關閉中。錢包留在這台裝置。':
    state.value.error?.money?'錢包變更尚未同步。':last.wallet==='locked'?'已暫停。解鎖錢包和帳本後再同步。':last.wallet==='synced'?'已加密同步帳目和照片。':'已開啟，下次同步時會加入錢包。';
  return html`<${Field} row class="sy-auto" label="起司錢包同步" hint=${hint}>
    ${ready?html`<${Toggle} label="起司錢包同步" on=${on} onChange=${toggle}/>`:html`<${Icon} n="lock"/>`}
  </${Field}>`;
}
function Linked({ t }) {
  const s = state.value, l = S('sync.last', null), clash = S('sync.clash', []), pane = usePane(), me = here.value; if (!me) device();
  const go = async (o) => { try { const r = await sync({ ask: true, ...o }); if (r) toast(hasWallet()&&r.wallet!=='synced'?'一般資料已同步':r.got ? `拿到 ${r.got} 樣新的` : '兩邊一樣了', { tone: 'ok' }); } catch { /* 錯誤顯示在畫面上 */ } };
  const err = s.error?.money&&!walletEnabled(t,l)?null:s.error,review=!!(err?.notice||err?.many),limited=hasWallet()&&(!walletEnabled(t,l)||l?.wallet!=='synced');
  return html`<${Section} title="同步" note=${`${KIND[t.type][1]}・${where(t)}`} action=${html`<${IconBtn} n="dots-three" label="同步的更多動作" onClick=${async (e) => { const { menu } = await import('../../core/ui.mjs'); menu(e.currentTarget, [{ label: '改這台的名字', icon: 'pencil-simple', run: async () => { const n = await prompt({ title: '這台裝置叫什麼', value: me?.name || '' }); if (n?.trim()) { settings.set('sync.name', n.trim()); await device(); go(); } } }, t.type !== 'folder' && { label: '改連線資料', icon: 'server', run: () => openForm(t.type, t) }, { label: '不再同步', icon: 'unplug', danger: true, run: async () => { if (await confirm({ title: '不再同步？', text: '這台的東西都會留著，那邊的也不會刪，只是之後不再一起更新。', ok: '不再同步', danger: true })) { try{await disconnect();toast('不再同步了');}catch(err){toast(err.message,{tone:'warn'});} } } }]); }} />`}>
    <div class=${cx('sy-now', review?'is-review':err && 'is-bad')} role="status">${s.busy ? html`<${Spinner} />` : html`<${Icon} n=${review?'git-merge':err ? 'warning-circle' : 'check-circle'} />`}<div><b>${s.busy ? s.step : review?'等待確認':err ? '同步停住了' : l ? (limited?'一般資料已同步':'都一樣了') : '還沒同步過'}</b><small>${err && !s.busy ? err.text : l ? `上次同步：${fmtAgo(l.at)}${l.files ? `，傳了 ${l.files} 個檔案` : ''}` : ''}</small></div>${!s.busy && (err?.notice?html`<span class="sy-check"><${Btn} size="s" icon="arrows-clockwise" kind="plain" onClick=${()=>go()}>重新同步</${Btn}><${Btn} kind="primary" size="s"  onClick=${async()=>{
      try{
        const {compareWallet}=await import('./compare.mjs');
        const choice=await compareWallet(err.notice);
        if(choice){
          await (await import('../../core/checkpoint.mjs')).checkpoint('同步之前');
          await go({walletChoice:choice});
        }
      }catch(e){toast(e.message,{tone:'warn'});}
    }}>比對版本</${Btn}></span>`:err?.many ? html`<${Btn} size="s" onClick=${async () => { if (await confirm({ title: '照樣同步？', text: err.text + ' 之後可以從時光機找回來。', ok: '照樣同步', danger: true })) { await (await import('../../core/checkpoint.mjs')).checkpoint('同步之前'); go(err.money?{walletSure:err.proof,walletChoice:err.answer}:{sure:err.proof}); } }}>看怎麼辦</${Btn}>` : err?.pass || err?.auth ? html`<${Btn} size="s" onClick=${() => openForm(t.type, t)}>改連線資料</${Btn}>` : html`<${Btn} size="s" disabled=${!online.value && t.type !== 'folder'} onClick=${() => go()}>${err?.again ? '允許' : '現在同步'}</${Btn}>`)}</div>${err?.cors && !s.busy && html`<${Cors} type=${t.type} />`}
    <${List}><${Field} row class="sy-auto" label="自動同步" hint="打開時、停手一分鐘後、每十分鐘"><${Toggle} on=${S('sync.auto', true)} label="自動同步" onChange=${(v) => settings.set('sync.auto', v ? undefined : false)} /></${Field}><${WalletSync} t=${t} last=${l} go=${go}/><${Row} icon=${icon(me?.name)} title=${me?.name || '這台'} sub="這台裝置" />${(l?.devices || []).map((d) => html`<${Row} key=${d.id} icon=${icon(d.name)} title=${d.name} sub=${d.at ? `上次同步：${fmtAgo(d.at)}` : ''} end=${html`<${IconBtn} n="x" size="s" label=${`移除 ${d.name}`} onClick=${async () => { if (await confirm({ title: `移除「${d.name}」？`, text: '只是把它從清單拿掉。它再同步的時候會重新出現。', ok: '移除' })) { try { await dropDevice(d.id); } catch (e) { toast(e.message, { tone: 'bad' }); } } }} />`} />`)}</${List}>${l && !l.devices?.length && html`<p class="cz-dim">在另一台裝置打開芝芝，選同一個地方，就會合在一起。</p>`}</${Section}>
    ${clash.length > 0 && html`<${Section} title="兩台都改了同一個地方" action=${html`<${Btn} size="s" kind="plain" onClick=${() => settings.set('sync.clash', undefined)}>都看過了</${Btn}>`}><p class="cz-dim">能合的都合好了，同一句話改得不一樣的，另一份收在「之前的版本」。</p><${List}>${clash.map((c) => { const o = store.get(c.id); return html`<${Row} key=${c.id} icon="git-merge" title=${c.title} sub=${fmtAgo(c.at)} onClick=${async () => { settings.set('sync.clash', (x = []) => { const n = x.filter((y) => y.id !== c.id); return n.length ? n : undefined; }); if (o?.blocks) (await import('../../editor/versions.mjs')).openVersions(c.id); else pane.go(o && routeOf(o) ? routeOf(o) : '#/history/versions'); }} />`; })}</${List}></${Section}>`}`;
}
const CORS = () => JSON.stringify([{ AllowedOrigins: [location.origin], AllowedMethods: ['GET', 'PUT', 'DELETE', 'HEAD'], AllowedHeaders: ['*'], ExposeHeaders: ['ETag'], MaxAgeSeconds: 3600 }], null, 2);
const Cors = ({ type }) => html`<details class="sy-cors"><summary>怎麼讓它允許網頁連線</summary>${type === 's3' ? html`<p>到儲存桶的設定找到「CORS 規則」，貼上這一段：</p><pre>${CORS()}</pre><${Btn} size="s" icon="copy" onClick=${async () => { if (await copyText(CORS())) toast('已複製'); }}>複製</${Btn}>` : html`<p>在 WebDAV 伺服器或它前面的反向代理，對 <code>${location.origin}</code> 開放跨來源連線：方法要有 PROPFIND、MKCOL、GET、PUT、DELETE，標頭要有 Authorization、Depth、Content-Type。Nextcloud 可以裝 WebAppPassword 這個 App 來設定。沒辦法改伺服器的話，用資料夾或 S3 會比較省事。</p>`}</details>`;

async function pickDir() { let dir; try { dir = await showDirectoryPicker({ id: 'chizu', mode: 'readwrite' }); } catch { return; } const go = async (pass) => connect({ type: 'folder', name: dir.name }, { dir, pass }); sheet(({ close }) => html`<${PassForm} go=${go} close=${close} name=${dir.name} />`, { title: `同步到「${dir.name}」`, size: 's', center: true }); }
const useGo = (close) => { const [busy, set] = useState(false), [err, setErr] = useState(null); return { busy, err, run: async (fn) => { set(true); setErr(null); try { const r = await fn(); close(); toast(r?.got ? `接好了，拿到 ${r.got} 樣` : '接好了，這台的內容已經放上去', { tone: 'ok' }); } catch (e) { setErr(e); } finally { set(false); } } }; };
const PassField = ({ v, set }) => html`<${Field} label="加密密碼" hint="每台裝置填相同密碼。忘記就無法還原。留空可同步一般內容，錢包需另行開啟並使用加密空間。"><${Input} type="password" value=${v} onInput=${set} aria-label="加密密碼" autocomplete="new-password" /></${Field}>`;
const Foot = ({ g, type }) => html`${g.err && html`<${Note} tone="bad">${g.err.message}</${Note}>${g.err.cors && html`<${Cors} type=${type} />`}`}<${Btn} type="submit" kind="primary" block busy=${g.busy} disabled=${g.busy}>${g.busy ? state.value.step || '連線中' : '接上並同步'}</${Btn}>`;
function PassForm({ go, close }) { const [p, set] = useState(''), g = useGo(close); return html`<form class="cz-form" onSubmit=${(e) => { e.preventDefault(); g.run(() => go(p)); }}><${PassField} v=${p} set=${set} /><${Foot} g=${g} type="folder" /></form>`; }
const openForm = (type, old) => sheet(({ close }) => html`<${RemoteForm} type=${type} old=${old} close=${close} />`, { title: type === 'dav' ? '接 WebDAV' : '接 S3 空間', size: 's', center: true });
const clean = (u) => { const s = u.trim(); return !s ? '' : /^https?:\/\//.test(s) ? s : 'https://' + s; }, okUrl = (u) => { try { const x = new URL(clean(u)); return x.protocol === 'https:' || ['localhost', '127.0.0.1'].includes(x.hostname); } catch { return false; } };
function RemoteForm({ type, old, close }) {
  const [v, set] = useState(() => old || { type }), [secret, setSecret] = useState(''), [pass, setPass] = useState(''), g = useGo(close), F = (k, label, ph, hint) => html`<${Field} label=${label} hint=${hint}><${Input} value=${v[k] || ''} onInput=${(x) => set((o) => ({ ...o, [k]: x }))} placeholder=${ph} aria-label=${label} autocapitalize="off" autocorrect="off" spellcheck="false" /></${Field}>`, dav = type === 'dav', full = dav ? okUrl(v.url || '') && v.user : okUrl(v.endpoint || '') && v.bucket && v.id;
  return html`<form class="cz-form" autocomplete="off" onSubmit=${(e) => { e.preventDefault(); if (!full || (!secret && !old)) return; const to = { type }; for (const k of dav ? ['url', 'user'] : ['endpoint', 'bucket', 'region', 'prefix', 'id']) if (v[k]?.trim()) to[k] = ['url', 'endpoint'].includes(k) ? clean(v[k]) : v[k].trim(); g.run(() => connect(to, { secret: secret || undefined, pass: old && !pass ? undefined : pass })); }}>${dav ? html`${F('url', '網址', 'https://cloud.example.com/remote.php/dav/files/me/chizu', '最後面是要放芝芝的資料夾')}${F('user', '帳號')}` : html`${F('endpoint', '端點', 'https://<帳號>.r2.cloudflarestorage.com')}${F('bucket', '儲存桶')}<${Region} v=${v} F=${F} />${F('id', 'Access Key ID')}`}<${Field} label=${dav ? '密碼' : 'Secret Access Key'} hint=${old ? '留空就用原本的' : dav ? '建議用「應用程式密碼」，不要用登入密碼' : ''}><${Input} type="password" value=${secret} onInput=${setSecret} aria-label=${dav ? '密碼' : 'Secret Access Key'} autocomplete="new-password" /></${Field}><${PassField} v=${pass} set=${setPass} /><${Foot} g=${g} type=${type} /></form>`;
}
const Region = ({ F }) => html`<div class="sy-two">${F('region', '區域', 'auto')}${F('prefix', '資料夾', 'chizu')}</div>`;

// ---------- 備份檔 ----------
const openBackup = () => sheet(({ close }) => html`<${Backup} close=${close} />`, { title: '備份成檔案', size: 's', center: true });
function Backup({ close }) {
  const [wallet,include]=useState(false),present=hasWallet();
  const [files, setF] = useState(true), [pass, setP] = useState(''), [busy, setB] = useState(false), [err, setE] = useState('');
  const run = async (e) => { e.preventDefault();
    if(wallet&&present&&!pass&&!(await confirm({title:'儲存未加密的錢包資料？',text:'取得檔案的人能讀取你的帳目。你也可以返回填寫密碼。',ok:'仍要儲存',danger:true})))return;
    setB(true); setE(''); try { const r = await makeBackup({files,pass,wallet:wallet&&present}); download(r.blob, r.name); settings.set('backup.last', { at: nowISO(), count: r.count, files: r.files }); close(); toast('備份好了，收進「下載」裡', { tone: 'ok', scene: 'stored', ms: 5000 }); } catch (x) { console.warn(x); setE(/memory|allocation/i.test(x.message) ? '檔案太大，這台裝不下。先不要包含圖片和錄音試試。' : '沒有備份成功：' + x.message); setB(false); } };
  return html`<form class="cz-form" onSubmit=${run}>
    ${present&&html`<${Field} row label="包含起司錢包" hint="選擇後會備份帳本、帳戶與收支，建議加密。">
      <${Toggle} label="包含起司錢包" on=${wallet} onChange=${include}/>
    </${Field}>`}
    <${Field} row label="包含圖片和錄音" hint="檔案會大很多，但搬到新裝置才完整"><${Toggle} on=${files} onChange=${setF} label="包含圖片和錄音" /></${Field}><${Field} label="密碼" hint="可以留空。填了要記好，忘記就打不開。"><${Input} type="password" value=${pass} onInput=${setP} aria-label="密碼" autocomplete="new-password" /></${Field}><p class="cz-dim">金鑰和密碼不會放進備份。</p>${err && html`<${Note} tone="bad">${err}</${Note}>`}<${Btn} type="submit" kind="primary" block busy=${busy} disabled=${busy}>${busy ? '打包中' : '存成檔案'}</${Btn}></form>`;
}
export const openRestore = (file) => sheet(({ close }) => html`<${Restore} file=${file} close=${close} />`, { title: '放回備份', size: 's', center: true });
function Restore({ file, close }) {
  const [r, set] = useState(null), [err, setE] = useState(''), [pass, setP] = useState(''), [way, setW] = useState('add'), [busy, setB] = useState(false), read = async (p) => { setB(true); setE(''); try { set(await readBackup(file, p)); } catch (e) { setE(e.message); } finally { setB(false); } }; useState(() => { read(); });
  if (!r || r.locked) return html`<form class="cz-form" onSubmit=${(e) => { e.preventDefault(); read(pass); }}>${r?.locked ? html`<${Field} label="這份備份的密碼"><${Input} type="password" value=${pass} onInput=${setP} aria-label="這份備份的密碼" auto /></${Field}>${err && html`<${Note} tone="bad">${err}</${Note}>`}<${Btn} type="submit" kind="primary" block disabled=${!pass || busy} busy=${busy}>打開</${Btn}>` : err ? html`<${Note} tone="bad">${err}</${Note}>` : html`<${Progress} label="讀取備份" />`}</form>`;
  const w = weigh(r), n = way === 'add' ? w.fresh + w.newer : r.objects.length;
  const run = async () => { if (way === 'swap' && !(await confirm({ title: '整個換成備份裡的樣子？', text: `現在的 ${w.here} 筆裡，備份沒有的會移到垃圾桶。現在的樣子會先留一份在時光機。`, ok: '整個換掉', danger: true }))) return; setB(true); try { const c = await restoreBackup(r, way); close(); toast(c ? `放回了 ${c} 筆` : '這台已經有備份裡的全部東西', { tone: 'ok' }); } catch (e) { setE(e.message); setB(false); } };
  return html`<div class="cz-form"><p class="sy-file"><b>${r.about.at ? `${fmtRelDay(dateOf(r.about.at))} ${timeOf(r.about.at)} 的備份` : file.name}</b><span>${r.objects.length} 筆內容${r.files.length ? `、${r.files.length} 個檔案` : ''}</span></p>
    ${(hasWallet()||includesMoney(r))&&html`<p class="cz-dim">${includesMoney(r)?'這份備份包含錢包資料。':'這份備份不含錢包，現有帳目會保留。'}</p>`}
    <${Seg} block label="怎麼放回"  value=${way} onChange=${setW} options=${[{ v: 'add', label: '加進來' }, { v: 'swap', label: '整個換掉' }]} /><p class="cz-dim">${way === 'add' ? (n ? `補上這台沒有的 ${w.fresh} 筆，更新比較舊的 ${w.newer} 筆。其他不動。` : '這台已經有備份裡的全部東西。') : '內容和設定都變回備份那時候。'}</p>${err && html`<${Note} tone="bad">${err}</${Note}>`}<${Btn} kind="primary" block disabled=${!n || busy} busy=${busy} onClick=${run}>${way === 'add' ? `放回 ${n} 筆` : '整個換掉'}</${Btn}></div>`;
}
