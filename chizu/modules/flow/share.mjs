// UI-022 分享與發布：左邊是對方會看到的樣子，右邊先檢查一遍，再選連結、檔案或存成自己的模板。
import { html, useState, useEffect, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Icon, Toggle, Empty, Input, copyText, download, toast, cx } from '../../core/ui.mjs';
import { fromJSON, neededPermissions, validate, nodeType } from '../../flow/index.mjs';
import { permInfo } from '../../flow/nodes/perms.mjs';
import { usePlace } from '../../ai/context.mjs';
import { flows, FlowIcon, triggerText, fileName, whole, modeInfo } from './parts.mjs';
import { cleanFlow } from './clean.mjs';
import { pack, linkOf, LINK_MAX } from './link.mjs';
import { Mini } from './mini.mjs';
import { Qr, QR_MAX } from './qr.mjs';

const uniq = (list) => [...new Set(list)], names = (list, n = 3) => { const a = uniq(list); return a.slice(0, n).join('、') + (a.length > n ? `等 ${a.length} 項` : ''); };

// ---------- 檢查 ----------
function checksOf(flow, clean) {
  const by = (why) => clean.removed.filter((r) => r.why === why), keys = by('key'), conns = by('conn'), own = by('own'), bad = validate(flow).filter((x) => x.level === 'error' && !['conn', 'connection'].includes(x.field)), at = (l) => names(l.map((r) => `「${r.where}」`));
  return [
    { id: 'key', ok: true, title: keys.length ? `拿掉了 ${keys.length} 個金鑰` : '沒有金鑰在裡面', text: keys.length ? `在${at(keys)}，對方要填自己的。` : '' },
    { id: 'conn', ok: true, title: conns.length ? `${conns.length} 個連線換成空位` : '沒有用到你的連線', text: conns.length ? `在${at(conns)}，對方匯入後選自己的帳號。` : '' },
    own.length && { id: 'own', ok: true, title: '清空了只有你這裡有的資料', text: `${names(own.map((r) => r.what))}，對方要自己選。` },
    { id: 'desc', ok: !!flow.desc?.trim(), title: flow.desc?.trim() ? '有說明' : '還沒有說明', text: flow.desc?.trim() ? '' : '寫一句它會幫忙做什麼，對方才知道要不要用。' },
    { id: 'bad', ok: !bad.length, title: bad.length ? `還有 ${bad.length} 個地方沒設定好` : '每一步都設定好了', text: bad.length ? names(bad.map((x) => { const n = flow.nodes.find((y) => y.id === x.node); return n ? `「${n.name}」${x.text}` : x.text; }), 2) : '' }
  ].filter(Boolean);
}
function Checks({ flow, clean, hide, setHide, pane }) {
  const [desc, setDesc] = useState(''), list = checksOf(flow, clean), save = () => { if (desc.trim()) store.update(flow.id, { desc: desc.trim() }, { label: '寫說明' }); }, found = useMemo(() => cleanFlow(flow).found, [flow]);
  return html`<section class="fs-check"><h2>送出去之前</h2><ul>${list.map((c) => html`<li key=${c.id} class=${c.ok ? 't-ok' : 't-warn'}><${Icon} n=${c.ok ? 'circle-check' : 'triangle-alert'} /><div><b>${c.title}</b>${c.text && html`<small>${c.text}</small>`}${c.id === 'desc' && !c.ok && html`<${Input} value=${desc} placeholder="例如：每天早上整理行程和待辦" onInput=${setDesc} onChange=${save} onEnter=${save} aria-label="流程的說明" />`}</div>${c.id === 'bad' && !c.ok && html`<${Btn} size="s" onClick=${() => pane.go('#/flow/edit/' + flow.id)}>去設定</${Btn}>`}</li>`)}
    ${found.map((f) => { const on = hide.includes(f.text); return html`<li key=${f.text} class=${on ? 't-ok' : 't-warn'}><${Icon} n=${on ? 'circle-check' : 'triangle-alert'} /><div><b>${on ? `${f.name}已經換掉` : `裡面有${f.name}`}</b><small>${f.text}（在「${f.where}」）</small></div><label class="fs-hide"><span>換掉</span><${Toggle} on=${on} label=${`把${f.name}換掉`} onChange=${() => setHide(on ? hide.filter((x) => x !== f.text) : [...hide, f.text])} /></label></li>`; })}</ul></section>`;
}

// ---------- 對方會看到的樣子 ----------
function Preview({ flow, clean, size }) {
  const got = useMemo(() => { try { return whole(fromJSON(clean.json).flow); } catch { return whole(flow); } }, [clean, flow]), perms = neededPermissions(got).map(permInfo), blank = uniq(clean.removed.map((r) => (r.why === 'conn' ? `選「${r.where}」要用的帳號` : r.why === 'key' ? `填「${r.where}」的${r.what === r.where ? '金鑰' : r.what}` : `選「${r.where}」的${r.what}`)));
  return html`<section class="fs-seen"><h2>對方會看到</h2><article><header><${FlowIcon} flow=${got} size=${44} /><div><h3>${got.title}</h3><p>${got.desc || '（還沒有說明）'}</p></div></header>
    <${Mini} flow=${got} height=${size === 'narrow' ? 88 : 104} />
    <dl><div><dt>什麼時候</dt><dd>${triggerText(got)}</dd></div><div><dt>步驟</dt><dd>${got.nodes.filter((n) => !n.off).length} 步${got.nodes.some((n) => /^ai\./.test(n.type)) ? '，有用到 AI' : ''}</dd></div><div><dt>執行方式</dt><dd>${modeInfo(got.executionMode).name}</dd></div><div><dt>要允許</dt><dd>${perms.length ? names(perms.map((p) => p.name), 6) : '不需要任何權限'}</dd></div>${blank.length > 0 && html`<div><dt>要自己填</dt><dd>${names(blank, 5)}</dd></div>`}</dl></article>
    <p class="fs-hint">對方匯入之後先停用著，看過、允許權限才會開始跑。你的執行紀錄不會一起送出去。</p></section>`;
}

// ---------- 怎麼給 ----------
function Ways({ flow, clean, warn, pane }) {
  const [code, setCode] = useState(null), [qr, setQr] = useState(false), [tpl, setTpl] = useState(() => store.all('flowtpl').find((t) => t.from === flow.id)?.id || null), text = useMemo(() => JSON.stringify(clean.json, null, 2), [clean]);
  useEffect(() => { let on = true; pack(clean.json).then((c) => on && setCode(c), (e) => { console.warn('連結沒有做出來', e); if (on) setCode(''); }); return () => { on = false; }; }, [clean]);
  const link = code ? linkOf(code) : '', fits = link && link.length <= LINK_MAX, small = link && link.length <= QR_MAX, file = () => new File([text], fileName(flow), { type: 'application/json' }), canFile = useMemo(() => { try { return !!navigator.canShare?.({ files: [new File(['{}'], 'a.json', { type: 'application/json' })] }); } catch { return false; } }, []);
  const send = async () => { try { await navigator.share({ title: flow.title, text: flow.desc || flow.title, url: link }); } catch (e) { if (e.name !== 'AbortError') toast('沒有分享出去，可以改用複製連結', { tone: 'warn' }); } };
  const sendFile = async () => { try { await navigator.share({ files: [file()], title: flow.title }); } catch (e) { if (e.name !== 'AbortError') download(text, fileName(flow), 'application/json'); } };
  const keep = () => {
    const data = { title: flow.title, desc: flow.desc || '', icon: flow.icon || null, tags: flow.tags || [], flow: clean.json, from: flow.id }, old = tpl && store.get(tpl);
    const o = old && !old.deletedAt ? store.update(tpl, data, { label: `更新模板「${flow.title}」` }) : store.create('flowtpl', data, { label: `存成模板「${flow.title}」` }); setTpl(o.id);
    toast(old ? '模板更新好了' : '已放進「我的模板」', { tone: 'ok', action: { label: '看看', run: () => pane.go('#/flow/market/' + o.id) } });
  };
  const have = tpl && store.get(tpl) && !store.get(tpl).deletedAt;
  return html`<section class="fs-ways"><h2>用哪種方式給</h2>${warn > 0 && html`<p class="fs-hint">還有 ${warn} 個提醒沒處理，現在也可以先送。</p>`}
    <div><${Icon} n="link" /><span><b>連結</b><small>${code === null ? '正在做連結…' : fits ? '整條流程就在連結裡，不會放到任何伺服器。' : '這條流程比較大，放不進連結，請用檔案。'}</small></span>${fits && html`<footer><${Btn} kind="primary" size="s" icon="copy" onClick=${async () => toast(await copyText(link) ? '連結複製好了' : '複製沒有成功，請改用檔案')}>複製連結</${Btn}>${navigator.share && html`<${Btn} size="s" icon="share" onClick=${send}>傳給別人</${Btn}>`}${small && html`<${Btn} size="s" icon="qr-code" aria-expanded=${qr} onClick=${() => setQr(!qr)}>${qr ? '收起 QR' : 'QR'}</${Btn}>`}</footer>`}${qr && small && html`<${Qr} text=${link} label=${`「${flow.title}」的 QR`} />`}${fits && !small && html`<small class="fs-long">內容比較多，做成 QR 會太密掃不到。</small>`}</div>
    <div><${Icon} n="file-code" /><span><b>檔案</b><small>${fileName(flow)}，${text.length > 10240 ? `${Math.round(text.length / 1024)} KB` : `${(text.length / 1024).toFixed(1)} KB`}</small></span><footer><${Btn} size="s" icon="download" onClick=${() => { download(text, fileName(flow), 'application/json'); toast('檔案下載好了'); }}>下載</${Btn}>${canFile && html`<${Btn} size="s" icon="share" onClick=${sendFile}>傳檔案</${Btn}>`}</footer></div>
    <div><${Icon} n="bookmark" /><span><b>我的模板</b><small>${have ? '已經存過，流程改了可以再更新一次。' : '留給自己用，之後一鍵再做一條一樣的。'}</small></span><footer><${Btn} size="s" icon="bookmark" onClick=${keep}>${have ? '更新模板' : '存成模板'}</${Btn}>${have && html`<${Btn} size="s" kind="plain" onClick=${() => pane.go('#/flow/market/' + tpl)}>看模板</${Btn}>`}</footer></div></section>`;
}

// ---------- 整頁 ----------
function Pick({ pane }) {
  const list = flows();
  return html`<${Page} title="分享" back=${() => pane.go('#/flow/list')}>${list.length ? html`<p class="fs-hint">要分享哪一條？</p><div class="fs-going">${list.map((f) => html`<button type="button" key=${f.id} onClick=${() => pane.go('#/flow/share/' + f.id)}><${FlowIcon} flow=${f} size=${36} /><span><b>${f.title}</b><small>${triggerText(f)}</small></span><${Icon} n="caret-right" /></button>`)}</div>` : html`<${Empty} icon="share-2" title="還沒有可以分享的流程" action=${html`<${Btn} onClick=${() => pane.go('#/flow/new')}>建立自動化</${Btn}>`} />`}</${Page}>`;
}
export default function SharePage({ route }) {
  const pane = usePane(), id = route.path[1], raw = store.get(id), [hide, setHide] = useState([]), flow = useMemo(() => (raw ? whole(raw) : null), [raw]), clean = useMemo(() => flow && cleanFlow(flow, { hide }), [flow, hide]);
  usePlace({ title: flow ? `分享「${flow.title}」` : '分享', ids: flow ? [flow.id] : [], text: () => flow?.desc || '' });
  if (!id) return html`<${Pick} pane=${pane} />`;
  if (!flow || raw.deletedAt) return html`<${Page} title="分享" back=${() => pane.go('#/flow/list')}><${Empty} icon="share-2" title="找不到這條流程" text="它可能已經刪掉了，可以到垃圾桶放回來。" action=${html`<${Btn} onClick=${() => pane.go('#/flow/list')}>看我的工作流</${Btn}>`} /></${Page}>`;
  const warn = checksOf(flow, clean).filter((c) => !c.ok).length + cleanFlow(flow).found.filter((f) => !hide.includes(f.text)).length, own = flow.nodes.filter((n) => !nodeType(n.type)).length;
  return html`<${Page} class="fs-share" title="分享" sub=${flow.title} back=${pane.back}><div class=${cx('fs-scols')}><${Preview} flow=${flow} clean=${clean} size=${pane.size} /><div><${Checks} flow=${flow} clean=${clean} hide=${hide} setHide=${setHide} pane=${pane} />${own > 0 && html`<p class="fs-hint">有 ${own} 個步驟用的是這裡認不得的節點，對方可能也沒有。</p>`}<${Ways} flow=${flow} clean=${clean} warn=${warn} pane=${pane} /></div></div></${Page}>`;
}
