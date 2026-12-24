// UI-022 分享：先把金鑰、連線和只有你有的資料拿掉，看過才給出去。檔案、連結、QR 三種。
import { html, useState, useMemo, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane } from '../../core/router.mjs';
import { Page, Btn, Icon, Check, Empty, Note, Seg, toast, copyText, download } from '../../core/ui.mjs';
import { fromJSON } from '../../flow/index.mjs';
import { Up } from './studio.mjs';
import { Mini } from './mini.mjs';
import { cleanFlow, WHY } from './clean.mjs';
import { pack, linkOf, LINK_MAX } from './link.mjs';
import { fileName, triggerText } from './parts.mjs';

function QR({ text }) {
  const [svg, set] = useState(null);
  useEffect(() => { let on = true; import('../../core/qr.mjs').then((m) => on && set(m.qrPath(text)), () => on && set(false)); return () => { on = false; }; }, [text]);
  return svg ? html`<svg class="fs-qr" viewBox=${`0 0 ${svg.n + 8} ${svg.n + 8}`} role="img" aria-label="分享連結的 QR Code"><rect width="100%" height="100%" fill="#fff" /><path d=${svg.d} transform="translate(4 4)" fill="#000" /></svg>` : svg === false ? html`<p class="fs-inn">QR 沒有載入成功，用連結也一樣。</p>` : null;
}
export default function Share({ route }) {
  const id = route.path[1], pane = usePane(), flow = store.get(id), [hide, setHide] = useState([]), [how, setHow] = useState('link'), [url, setUrl] = useState(null);
  const raw = useMemo(() => (flow ? cleanFlow(flow) : null), [flow]), safe = useMemo(() => (flow ? cleanFlow(flow, { hide }) : null), [flow, hide.join('\n')]);
  useEffect(() => { let on = true; if (safe) pack(safe.json).then((c) => on && setUrl(linkOf(c)), (e) => { console.warn(e); if (on) setUrl(''); }); return () => { on = false; }; }, [safe]);
  const back = html`<${Up} to=${flow ? '#/flow/edit/' + id : '#/flow/list'} label="回到流程" /><h1>分享</h1>`;
  if (!flow) return html`<${Page} title=${back}><${Empty} icon="workflow" title="這條流程不在了" text="可能已經刪掉。" action=${html`<${Btn} onClick=${() => pane.go('#/flow/list')}>看我的工作流</${Btn}>`} /></${Page}>`;
  const look = fromJSON(safe.json), long = url && url.length > LINK_MAX, canShare = !!navigator.share, by = new Map(); for (const r of raw.removed) { if (!by.has(r.why)) by.set(r.why, []); by.get(r.why).push(`${r.where}的${r.what}`); }
  const file = () => download(JSON.stringify(safe.json, null, 2), fileName(flow), 'application/json');
  return html`<${Page} class="fs-share" title=${back} sub=${flow.title}>
    <div class="fs-stage fs-box"><${Mini} flow=${look.flow} /></div><p class="fs-inn">${triggerText(look.flow)}・${look.flow.nodes.length} 個步驟。對方拿到的是停用的，也沒有任何權限。</p>
    <section><h2>已經幫你拿掉</h2>${by.size ? html`<ul class="fs-gone">${[...by].map(([w, l]) => html`<li key=${w}><${Icon} n=${{ key: 'key-round', conn: 'plug', own: 'folder' }[w]} /><span><b>${WHY[w]}</b><small>${[...new Set(l)].join('、')}</small></span></li>`)}</ul>` : html`<p class="fs-inn">這條流程裡沒有金鑰、連線或你自己的資料。</p>`}</section>
    ${raw.found.length > 0 && html`<section><h2>這些要給對方看到嗎</h2><ul class="fs-inl">${raw.found.map((f) => { const off = hide.includes(f.text), flip = () => setHide(off ? hide.filter((x) => x !== f.text) : [...hide, f.text]); return html`<li key=${f.text}><${Check} on=${!off} label=${`分享時留著${f.text}`} onChange=${flip} /><button type="button" onClick=${flip}><b>${f.text}</b><small>${f.name}・在「${f.where}」${off ? '・會換成（自己填）' : ''}</small></button></li>`; })}</ul></section>`}
    <section><h2>怎麼給</h2><${Seg} label="怎麼給" value=${how} onChange=${setHow} options=${[{ v: 'link', label: '連結' }, { v: 'qr', label: 'QR' }, { v: 'file', label: '檔案' }]} />
      ${how === 'file' ? html`<p class="fs-inn">對方在「我的工作流」按匯入就能打開。</p><div class="fs-doc-a"><${Btn} kind="primary" icon="download" onClick=${file}>下載流程檔</${Btn}><${Btn} icon="copy" onClick=${() => { copyText(JSON.stringify(safe.json, null, 2)); toast('已複製內容'); }}>複製內容</${Btn}></div>`
        : long ? html`<${Note} tone="warn" action=${html`<${Btn} size="s" onClick=${file}>下載流程檔</${Btn}>`}>這條流程太長，放不進連結，改用檔案給。</${Note}>` : !url ? html`<p class="fs-inn">正在準備連結…</p>`
          : how === 'qr' ? (url.length > 2300 ? html`<${Note} tone="warn">內容太多，QR 會密到掃不出來，用連結給比較好。</${Note}>` : html`<${QR} text=${url} />`) : html`<p class="fs-inn">整條流程都放在連結裡，不會上傳到任何地方。</p><div class="fs-link"><code>${url}</code></div><div class="fs-doc-a"><${Btn} kind="primary" icon="copy" onClick=${() => { copyText(url); toast('連結已複製'); }}>複製連結</${Btn}>${canShare && html`<${Btn} icon="share-2" onClick=${() => navigator.share({ title: flow.title, url }).catch(() => {})}>傳給別人</${Btn}>`}</div>`}</section></${Page}>`;
}
