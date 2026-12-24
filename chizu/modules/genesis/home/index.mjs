// 造物的首頁：一句話開始。寬的畫面右邊放一支手機，邊打邊看得到大概的樣子。
import { html, useEffect, useRef, useState } from '../../../core/lib.mjs';
import { usePane } from '../../../core/router.mjs';
import { blobs } from '../../../core/blobs.mjs';
import { settings } from '../../../core/settings.mjs';
import { Page, Btn, IconBtn, Icon, Img, Area, Seg, Row, List, Chip, Spinner, useTalk, useFileDrop, useDebounced, pickFiles, sheet, toast, prompt, isPhone, cx, loadCSS } from '../../../core/ui.mjs';
import { usePlace } from '../../../ai/context.mjs';
import { modelFor, eyes } from '../generate/model.mjs';
import { job, loadJob, start, discard } from '../generate/job.mjs';
import { DEVICES, forDevice } from '../generate/device.mjs';
import { myApps } from '../apps/list.mjs';
import { AppIcon, Phone, LookPick, MODES, lookName } from './parts.mjs';

loadCSS(new URL('../style.css', import.meta.url).href);
// 靈感：按了填進輸入框，句子裡先把該想到的欄位講好
export const IDEAS = [['動漫收藏館', 'clapperboard', '動漫收藏館，記錄看過的作品、評分、進度和標籤'], ['OC 管理器', 'users-round', 'OC 管理器，放角色的設定、立繪、關係和故事'], ['日文學習 App', 'languages', '日文學習 App，背單字、看例句，記得哪些還不熟'], ['個人記帳', 'wallet', '個人記帳，記每天的花費和分類，看這個月花到哪裡'], ['遊戲圖鑑', 'gamepad-2', '遊戲圖鑑，記怪物、道具、出現的地點和收集到了沒'], ['虛擬桌寵', 'cat', '虛擬桌寵，可以餵牠、陪牠玩，看牠的心情'], ['專案管理', 'folder-kanban', '專案管理，看板、期限、負責的人和進度'], ['個人網站', 'globe', '個人網站，放自我介紹、作品和文章']];
const memo = { text: '', mode: null, look: null, device: 'all', images: [] };

/** 邊打邊挑一個最像的骨架來預覽；還沒打字就看收藏館 */
function useDraft(text, look, device, on) {
  const [spec, set] = useState(null), make = useDebounced(async (said, id, at) => { const { composeDraft, buildDraft } = await import('../generate/compose.mjs'), d = composeDraft(said || '動漫收藏館', { look: id, device: at }); set(buildDraft({ ...d, samples: true })); }, spec ? 420 : 0);
  useEffect(() => { if (on) make(text.trim(), look, device); }, [text, look, device, on]); return spec?.spec || null;
}
function Pending({ pane }) {
  const j = job.value; if (!j) return null; const name = j.name || j.plan?.name || j.draft?.name || '新的應用', say = { run: '正在做', wait: '等你點頭', ok: '做好了，還沒放進來', error: '卡住了' }[j.status] || '做到一半';
  return html`<div class="ge-left"><button type="button" onClick=${() => pane.go('#/genesis/make')}>${j.status === 'run' ? html`<${Spinner} size=${16} />` : html`<${Icon} n="history" />`}<b>${name}</b><span>${say}</span><${Icon} n="chevron-right" /></button><${IconBtn} n="x" size="s" label="不要了" onClick=${() => { const keep = job.peek(); discard(); toast('放下了', { undo: () => { job.value = { ...keep, status: keep.status === 'run' ? 'paused' : keep.status }; } }); }} /></div>`;
}
/** 從自己的應用裡挑一個 */
export const pickApp = (title) => sheet(({ close }) => html`<${List}>${myApps().map((a) => html`<${Row} key=${a.id} lead=${html`<${AppIcon} icon=${a.icon} color=${a.color} size=${40} />`} title=${a.title} sub=${a.desc} onClick=${() => close(a.id)} />`)}</${List}>`, { title, size: 's' }).done;

export default function Home({ query }) {
  const pane = usePane(), wide = pane.size === 'wide', apps = myApps(), [text, setText] = useState(memo.text || query?.say || ''), [mode, setModeRaw] = useState(memo.mode || settings.peek('genesis.mode', 'smart')), [look, setLookRaw] = useState(memo.look), [device, setDevice] = useState(memo.device), [images, setImages] = useState(memo.images), [busy, setBusy] = useState(false), [seen, setSeen] = useState(null), drop = useRef(), area = useRef();
  Object.assign(memo, { text, mode, look, device, images }); const setMode = (m) => { settings.set('genesis.mode', m); setModeRaw(m); }, talk = useTalk({ value: text, set: setText, who: 'genesis', sep: '，' }), model = modelFor(), seer = images.length > 0 ? eyes() : null, draft = useDraft(text, look, device, wide), empty = !text.trim() && !images.length;
  useEffect(() => { loadJob(); }, []); usePlace({ title: '造物：做一個新的應用', ids: [] });

  const addImages = async (files) => { const pics = files.filter((f) => f.type.startsWith('image/')).slice(0, 4); if (!pics.length) return; const ids = await Promise.all(pics.map((f) => blobs.put(f))); setImages((l) => [...l, ...ids].slice(0, 4)); area.current?.focus(); };
  const fromFiles = async (files) => { const spec = files.find((f) => /json$/i.test(f.name) || f.type.includes('json')); if (spec) { const { takeFile } = await import('../publish/import.mjs'); if (await takeFile(spec)) pane.go('#/genesis/import'); return; } addImages(files); };
  useFileDrop(drop, ({ files }) => files.length && fromFiles(files));
  const begin = async () => {
    const said = (await talk.done()).trim(); if ((!said && !images.length) || busy) return area.current?.focus();
    if (images.length && !seer) return readHere(said);
    setBusy(true); try { await start({ said, mode, look, device, images }); memo.text = ''; memo.images = []; pane.go('#/genesis/make'); } catch (e) { console.error(e); toast(e.message, { tone: 'bad' }); setBusy(false); }
  };
  // 圖不離開這台裝置：讀出字和框，照位置拼第一版
  const readHere = async (words) => {
    if (busy) return; const said = words ?? (await talk.done()).trim(), ctl = new AbortController(); setBusy(true); setSeen({ k: 0, stop: () => ctl.abort() });
    try { const { readPicture, sketchDraft } = await import('../generate/sketch.mjs'), got = []; for (const [i, id] of images.entries()) { got.push(await readPicture(id, { signal: ctl.signal, onProgress: (k) => setSeen((s) => s && { ...s, k: (i + k) / images.length }) })); ctl.signal.throwIfAborted?.(); } await start({ said, mode, look, device, images, sketch: { ...sketchDraft(got, { said, look }), device: device === 'all' ? null : device } }); memo.text = ''; memo.images = []; pane.go('#/genesis/make'); }
    catch (e) { if (e.name !== 'AbortError') { if (!/[\u4e00-\u9fff]/.test(e.message || '')) console.error(e); toast(/[\u4e00-\u9fff]/.test(e.message || '') ? e.message : '這張圖讀不了。換一張，或直接用說的。', { tone: 'warn', ms: 8000 }); } setBusy(false); } finally { setSeen(null); }
  };
  const blank = async () => { const name = await prompt({ title: '從零開始', text: '先取個名字，之後還能改。', placeholder: '例如：我的小書房', ok: '打開編輯器', validate: (v) => (v.trim() ? '' : '取個名字才找得到它') }); if (!name) return; const [{ installApp }, { blankApp }] = await Promise.all([import('../../../genesis/install.mjs'), import('../../../genesis/spec.mjs')]); const app = installApp(forDevice({ ...blankApp(), name: name.trim(), theme: { id: look || 'auto' } }, device)); pane.go('#/genesis/build/' + app.id); };
  const remake = async () => { if (!apps.length) return toast('還沒有應用可以改。先做一個，之後想改哪裡說一聲就好。'); const id = apps.length === 1 ? apps[0].id : await pickApp('要改哪一個'); if (id) pane.go('#/genesis/edit/' + id); };
  const sketch = async () => addImages(await pickFiles({ accept: 'image/*', multiple: true }));
  const how = MODES.find((m) => m.v === mode), where = DEVICES.find((d) => d.v === device), offline = mode !== 'quick' && !model;

  return html`<${Page} class="ge-home" title=${html`<span class="ge-brand">造物</span>`} actions=${html`<${Btn} kind="plain" icon="layout-grid" onClick=${() => pane.go('#/genesis/apps')}>我的應用${apps.length ? html`<small class="ge-n">${apps.length}</small>` : ''}</${Btn}>`} more=${[{ label: '匯入應用', icon: 'import', hint: '朋友給的檔案', run: () => pane.go('#/genesis/import') }, { label: '模型與額度', icon: 'cpu', run: () => pane.go('#/agents/models') }]}>
    <div class=${cx('ge-invite', wide && 'is-two', draft?.device && draft.device !== 'phone' && 'is-big')} ref=${drop}>
      <div class="ge-main">
        <${Pending} pane=${pane} />
        <h1>今天想創造什麼？</h1><p class="ge-sub">說出想法，做成每天用得到的小軟體。</p>
        <form class=${cx('ge-say', talk.on && 'is-hearing')} onSubmit=${(e) => { e.preventDefault(); begin(); }}>
          <${Area} areaRef=${area} rows=${3} max=${240} value=${text} onInput=${setText} onEnter=${begin} auto=${!isPhone.peek() && !text} aria-label="想做什麼" placeholder="例如：記錄看過的動畫，有評分、標籤和觀看進度，還想看年度回顧" />
          ${images.length > 0 && html`<div class="ge-pics">${images.map((id) => html`<span key=${id}><${Img} id=${id} alt="參考圖" /><${IconBtn} n="x" size="s" label="拿掉這張圖" onClick=${() => setImages((l) => l.filter((x) => x !== id))} /></span>`)}</div>`}
          <footer><${IconBtn} n="image-plus" label="放圖片或手繪稿" onClick=${sketch} />${talk.can && html`<${IconBtn} n=${talk.on ? 'square' : 'mic'} label=${talk.on ? '說完了' : '用說的'} on=${talk.on} onClick=${talk.toggle} />`}<span class="sp" /><${Btn} kind="primary" type="submit" busy=${busy} disabled=${empty} iconEnd="arrow-right">${!images.length ? '開始創造' : seer ? '送出圖片，開始創造' : '讀圖上的字，開始創造'}</${Btn}></footer></form>
        ${images.length > 0 && html`<div class="ge-look">${seen ? html`<p role="status"><${Spinner} size=${16} />正在這台裝置上讀圖 ${Math.round(seen.k * 100)}%</p><button type="button" class="cz-link" onClick=${seen.stop}>停下來</button>` : seer ? html`<p>圖片會送給「${seer.name}」看。</p><button type="button" class="cz-link" disabled=${busy} onClick=${() => readHere()}>不送出去，只讀圖上的字</button>` : html`<p>圖片留在這台裝置，只讀上面的字和框，看不懂圖案。</p><a class="cz-link" href="#/agents/models">接上看得懂圖的模型</a>`}</div>`}
        <div class="ge-ideas" role="group" aria-label="靈感">${IDEAS.map(([name, icon, said]) => html`<${Chip} key=${name} icon=${icon} on=${text === said} onClick=${() => { setText(text === said ? '' : said); area.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }}>${name}</${Chip}>`)}</div>
        <section class="ge-pick"><h2>怎麼做</h2><${Seg} block label="怎麼做" value=${mode} onChange=${setMode} options=${MODES.map(({ v, label, icon }) => ({ v, label, icon }))} /><p>${how.sub}${offline ? html`。還沒接上模型，會先用現成骨架拼。<a href="#/agents/models">接上模型</a>` : ''}</p></section>
        <section class="ge-pick"><h2>給哪裡用</h2><${Seg} block label="給哪裡用" value=${device} onChange=${setDevice} options=${DEVICES.map(({ v, label, icon }) => ({ v, label, ...(pane.size === 'narrow' ? null : { icon }) }))} /><p>${where.say}</p></section>
        <section class="ge-pick"><h2>長什麼樣子<small>${look ? lookName(look) : '不選就照內容配'}</small></h2><${LookPick} value=${look} onChange=${setLookRaw} /></section>
        <nav class="ge-doors" aria-label="其他開始的方式">${[['square-dashed', '從零開始', '一張空白的，自己放元件', blank], ['layout-template', '挑一個現成的', '現成的骨架，拿來就能用', () => pane.go('#/genesis/templates')], ['file-text', '從筆記開始', '挑一則，照裡面的內容做', async (e) => { const el = e.currentTarget, { pickNote } = await import('./from-note.mjs'); pickNote(el); }], ['wand-sparkles', '改造現有的', '說想改哪裡，資料留著', remake], ['scan-line', '圖片或手繪稿', '照著畫好的樣子做', sketch]].map(([icon, title, sub, run]) => html`<button type="button" key=${title} onClick=${run}><${Icon} n=${icon} /><span><b>${title}</b><small>${sub}</small></span></button>`)}</nav>
      </div>
      ${wide && html`<aside class="ge-see">${draft ? html`<${Phone} spec=${draft} label="大概的樣子" /><p>${text.trim() ? '大概會像這樣，內容是範例' : '像這樣的收藏館，可以按按看'}</p>` : html`<div class="ge-phone is-wait" />`}</aside>`}
    </div></${Page}>`;
}
