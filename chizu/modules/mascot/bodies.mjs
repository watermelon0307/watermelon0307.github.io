// 角色：芝芝、自己的圖片，或 Live2D、3D 模型。檔案只存在這台裝置。
import { html, useRef, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { Btn, IconBtn, Icon, Field, Seg, Slider, Row, List, Note, Spinner, menu, toast, prompt, pickFiles, useFileDrop, isTouch } from '../../core/ui.mjs';
import { ChizuFace } from '../../mascot/index.mjs';
import { bodies, bodyNow, put } from './pet.mjs';
import { PARTS, makePart, Frames, useHere } from './own.mjs';
import { LiveSet } from './live-set.mjs';
import { isLive } from './live-file.mjs';

// Live2D 的入口。官方把「使用者可以自己加模型」的作品歸在 Expandable Application，公開前要先向他們申請（見 THIRD_PARTY_NOTICES.md）。想先關掉就改成 false
const LIVE2D = true;

const PIC = 'image/png,image/gif,image/webp,image/jpeg,image/apng', base = (n) => n.replace(/\.[^.]+$/, '').slice(0, 12) || '我的桌寵', is3D = (f) => /\.(glb|vrm)$/i.test(f.name), isPic = (f) => /^image\//.test(f.type), BIG = 120e6;
async function addPic(files) { const part = await makePart(files), o = store.create('mascot', { type: 'body', form: 'pic', title: base(files[0].name), fps: 10, faces: 'r', parts: { idle: part } }, { label: '加入自己的角色' }); put('body', o.id); return o; }
async function addSolid(file) {
  if (file.size > BIG) throw new Error('這個模型超過 120 MB，手機會跑不動。先縮小貼圖再放進來。'); const { openModel } = await import('./model.mjs'), m = await openModel(file), info = m.info; m.T.VRMUtils.deepDispose(m.scene);
  const o = store.create('mascot', { type: 'body', form: '3d', title: (info.name || base(file.name)).slice(0, 16), author: info.author, turn: 0, zoom: 1, blob: await blobs.put(file) }, { label: '加入 3D 角色' }); put('body', o.id); return o;
}
// 先真的畫一次，畫不出來就不留
async function addLive(files) {
  const [{ readLive }, { tryLive }] = await Promise.all([import('./live-file.mjs'), import('./live.mjs')]), { bytes, lost, more, ...got } = await readLive(files), { thumb } = await tryLive(bytes, got.map);
  const o = store.create('mascot', { type: 'body', form: 'live2d', ...got, thumb, zoom: 1, x: 0, y: 0, blob: await blobs.put(new Blob([bytes], { type: 'application/zip' }), { name: got.title + '.zip' }) }, { label: '加入 Live2D 角色' }); put('body', o.id);
  if (lost || more) toast(more ? `裡面有 ${more + 1} 個模型，先放了「${o.title}」。` : `「${o.title}」有 ${lost} 個動作或表情的檔案找不到，先略過。`, { tone: 'warn', ms: 7000 }); return o;
}
export async function addBody(files) {
  const model = files.find(is3D), live = LIVE2D && !model && files.some(isLive); if (!model && !live && !files.some(isPic) && files.every((f) => !/\.\w+$/.test(f.name))) throw new Error(LIVE2D ? '資料夾要先壓成 zip，或按「Live2D」選整個資料夾。' : '這個檔案放不進來，換成圖片、GLB 或 VRM。');
  const o = await (model ? addSolid(model) : live ? addLive(files) : addPic(files)); toast(`換成「${o.title}」了`, { icon: 'check' }); return o;
}

const canFolder = () => !isTouch.peek() && 'webkitdirectory' in document.createElement('input');
export function Bodies({ now: play }) {
  const box = useRef(), list = bodies(), now = bodyNow(), [busy, setBusy] = useState(false), [err, setErr] = useState('');
  const add = async (files) => { if (!files?.length) return; setBusy(true); setErr(''); try { await addBody(files); } catch (e) { setErr(e.message || '這個檔案放不進來，換一個試試。'); } setBusy(false); };
  const zip = async () => add(await pickFiles({ accept: '.zip,application/zip,application/x-zip-compressed' })), pickLive = (e) => (canFolder() ? menu(e, [{ label: '選 zip 檔', icon: 'file-archive', run: zip }, { label: '選整個資料夾', icon: 'folder-open', run: async () => add(await pickFiles({ folder: true })) }], { title: 'Live2D' }) : zip());
  useFileDrop(box, ({ files }) => add(files)); const more = (e, o) => menu(e, [{ label: '改名字', icon: 'pencil', run: async () => { const t = await prompt({ title: '改名字', value: o.title, validate: (v) => (!v.trim() ? '名字不能空白' : [...v.trim()].length > 16 ? '最多 16 個字' : '') }); if (t?.trim()) store.update(o.id, { title: t.trim() }, { label: '改名字' }); } }, { label: '刪除', icon: 'trash-2', danger: true, run: () => { if (settings.peek('mascot.body') === o.id) put('body', null); store.remove(o.id, { label: `刪除角色「${o.title}」` }); toast('已移到垃圾桶', { undo: true }); } }], { title: o.title });
  return html`<div class="ms-drop" ref=${box}>
    <${List}><${Who} on=${!now} title="芝芝" lead=${html`<${ChizuFace} size=${36} animated=${false} />`} pick=${() => put('body', null)} />${list.map((o) => html`<${Own} key=${o.id} o=${o} on=${now?.id === o.id} more=${more} />`)}</${List}>
    <div class="ms-kinds"><${Btn} icon="plus" disabled=${busy} onClick=${async () => add(await pickFiles({ accept: PIC, multiple: true }))}>圖片</${Btn}>${LIVE2D && html`<${Btn} icon="plus" disabled=${busy} onClick=${pickLive}>Live2D</${Btn}>`}<${Btn} icon="plus" disabled=${busy} onClick=${async () => add(await pickFiles({ accept: '.glb,.vrm,model/gltf-binary' }))}>3D 模型</${Btn}></div>
    ${busy && html`<p class="ms-hint"><${Spinner} />正在讀檔案</p>`}${err && html`<${Note} tone="bad">${err}</${Note}>`}
    <p class="ms-hint">圖片可以是 GIF，或一次選好幾張 PNG。${LIVE2D && 'Live2D 放 zip，'}3D 放 GLB 或 VRM。請用你有權使用的檔案。</p>
    ${now && html`<${{ '3d': Solid, live2d: LiveSet }[now.form] || Pic} key=${now.id} o=${now} play=${play} setErr=${setErr} />`}</div>`;
}
const Who = ({ on, title, sub, lead, pick, end }) => html`<${Row} on=${on} title=${title} sub=${sub} lead=${html`<span class="ms-lead">${lead}</span>`} onClick=${pick} end=${html`${on && html`<${Icon} n="check" class="ms-tick" />`}${end}`} />`;
function Own({ o, on, more }) {
  const here = useHere(o), solid = o.form !== 'pic', sub = !here ? '檔案不在這台裝置，再放一次就好' : o.form === 'live2d' ? 'Live2D' : solid ? `3D 模型${o.author ? '・作者 ' + o.author : ''}` : '圖片';
  return html`<${Who} on=${on} title=${o.title} sub=${sub} pick=${() => put('body', o.id)} lead=${solid || !here ? html`<${FormFace} o=${o} size=${36} />` : html`<${Frames} body=${o} state="idle" size=${36} still />`} end=${html`<${IconBtn} n="ellipsis" size="s" label=${`「${o.title}」更多`} onClick=${(e) => more(e, o)} />`} />`;
}
// 模型不在清單上真的畫：Live2D 用放進來時拍的小圖，3D 用圖示
export const FormFace = ({ o, size }) => (o.thumb ? html`<img class="ms-face" src=${o.thumb} width=${size} height=${size} alt="" draggable=${false} />` : html`<${Icon} n=${{ '3d': 'box', live2d: 'layers' }[o.form] || 'image'} size=${Math.round(size * 0.64)} />`);
function Solid({ o }) {
  const set = (p) => store.update(o.id, p, { label: '調整角色', merge: 'body' + o.id });
  return html`<section class="cz-sec"><header><h2>調整</h2></header><div class="ms-form"><${Field} label="面向"><${Slider} label="面向" min=${-180} max=${180} step=${5} value=${o.turn || 0} onChange=${(v) => set({ turn: v })} format=${(v) => v + '°'} /></${Field}><${Field} label="大小"><${Slider} label="大小" min=${0.6} max=${1.4} step=${0.05} value=${o.zoom || 1} onChange=${(v) => set({ zoom: v })} format=${(v) => Math.round(v * 100) + '%'} /></${Field}></div></section>`;
}
function Part({ o, part, name, onClick }) { const here = useHere(part) && !!part; return html`<button type="button" class=${here ? 'is-in' : ''} onClick=${onClick}>${here ? html`<${Frames} body=${{ ...o, parts: { idle: part } }} state="idle" size=${64} />` : html`<${Icon} n="plus" size=${22} />`}<span>${name}</span></button>`; }
// 其他動作可以各放一組圖；沒放的就用「平常」
function Pic({ o, setErr }) {
  const change = async (k) => { const f = await pickFiles({ accept: PIC, multiple: true }); if (!f.length) return; try { const part = await makePart(f); store.update(o.id, { parts: { ...o.parts, [k]: part } }, { label: `換「${o.title}」的圖` }); setErr(''); } catch (e) { setErr(e.message); } };
  const tap = (e, k, name) => (o.parts[k] && k !== 'idle' ? menu(e, [{ label: '換一組圖', icon: 'image', run: () => change(k) }, { label: '拿掉', icon: 'x', run: () => { const parts = { ...o.parts }; delete parts[k]; store.update(o.id, { parts }, { label: `拿掉「${name}」的圖` }); } }], { title: name }) : change(k)), sheet = Object.values(o.parts).some((p) => p.kind === 'sheet');
  return html`<section class="cz-sec"><header><h2>各種動作的圖</h2></header><div class="ms-parts">${PARTS.map(([k, name]) => html`<${Part} key=${k} o=${o} part=${o.parts[k]} name=${name} onClick=${(e) => tap(e, k, name)} />`)}</div>
    <div class="ms-form"><${Field} label="圖裡的牠朝哪邊" row><${Seg} size="s" label="圖裡的牠朝哪邊" value=${o.faces || 'r'} options=${[{ v: 'l', label: '左' }, { v: 'r', label: '右' }]} onChange=${(v) => store.update(o.id, { faces: v }, { label: '調整角色' })} /></${Field}>${sheet && html`<${Field} label="播放速度"><${Slider} label="播放速度" min=${2} max=${30} value=${o.fps || 10} onChange=${(v) => store.update(o.id, { fps: v }, { label: '調整速度', merge: 'fps' + o.id })} format=${(v) => `每秒 ${v} 張`} /></${Field}>`}</div></section>`;
}
