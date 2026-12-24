// 一格分鏡：上面畫，下面寫。畫面可以手繪或放圖；左右鍵換格。
import { html, useEffect, useMemo, useRef, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { Area, Btn, Field, IconBtn, Img, Input, Seg, Select, Spinner, Stepper, pickFiles, sheet, toast } from '../../core/ui.mjs';
import { attempt } from '../home/life/kit.mjs';
import { savePhoto } from '../home/life/photo.mjs';
import { castMap, dropOld, newShot } from './data.mjs';
import { STAGES } from './stage.mjs';
import { ANGLES, MOVES, SIZES, TRANS, ratioOf } from './camera.mjs';
import { editShot, setShots } from './board.mjs';

let Pad = null;
/** 手繪區。離開或停筆後存一張縮圖，格子和播放才看得到 */
function Draw({ id, s, ratio }) {
  const [P, set] = useState(() => Pad), last = useRef(null), timer = useRef(0); useEffect(() => { if (!P) import('../ink/pad.mjs').then((m) => { Pad = m.InkPad; set(() => Pad); }); }, []);
  const bake = async () => { const ink = last.current; if (!ink) return; last.current = null; clearTimeout(timer.current); const { toImage } = await import('../ink/export.mjs'), h = Math.round(1000 / ratioOf(ratio)), blob = ink.strokes?.length ? await toImage({ ...ink, h, paper: '' }, { width: 960, tone: 'white' }) : null, old = store.peek(id)?.shots.find((x) => x.id === s.id)?.thumb, thumb = blob ? await blobs.put(blob, { name: '分鏡.png' }) : null; editShot(id, s.id, { thumb }, '畫分鏡', 'ink' + s.id); dropOld(id, old).catch(() => {}); };
  useEffect(() => () => { bake(); }, [s.id]);
  return html`<div class="ju-draw" style=${{ aspectRatio: ratio.replace(':', '/') }}>${P ? html`<${P} key=${s.id} value=${s.ink || { strokes: [], h: Math.round(1000 / ratioOf(ratio)) }} paper="" tone="white" tools="full" height="fill" label="畫這一格" onChange=${(ink) => { last.current = ink; editShot(id, s.id, { ink }, '畫分鏡', 'ink' + s.id); clearTimeout(timer.current); timer.current = setTimeout(bake, 1500); }} />` : html`<${Spinner} />`}</div>`;
}
function Shot({ id, sid, close }) {
  const b = store.get(id), [at, setAt] = useState(sid), list = b?.shots || [], i = list.findIndex((x) => x.id === at), s = list[i], cast = useMemo(() => castMap(b), [b?.workId]), [tab, setTab] = useState(() => (list.find((x) => x.id === sid)?.pic ? 'pic' : 'ink')); useEffect(() => { if (s) setTab(s.pic ? 'pic' : 'ink'); }, [at]); if (!s) return null;
  const put = (patch, key) => editShot(id, s.id, patch, '改分鏡', key && key + s.id), go = (d) => { const n = list[i + d]; if (n) setAt(n.id); }, pic = async () => { const [f] = await pickFiles({ accept: 'image/*' }) || []; if (f) await attempt(async () => put({ pic: await savePhoto(f, { max: 1600 }) })); };
  const key = (e) => { if (e.target.closest('input, textarea, canvas')) return; if (e.key === 'ArrowRight') go(1); if (e.key === 'ArrowLeft') go(-1); }, who = [...cast.values()].map((p) => ({ v: p.id, label: p.title }));
  return html`<div class="ju-shot" onKeyDown=${key}><div class="ju-shot-p"><${Seg} size="s" label="畫面" value=${tab} onChange=${setTab} options=${[{ v: 'ink', label: '手繪', icon: 'pencil' }, { v: 'pic', label: '圖片', icon: 'image' }]} />
      ${tab === 'ink' ? html`<${Draw} key=${s.id} id=${id} s=${s} ratio=${b.ratio} />${s.pic && html`<p class="ju-tip">這一格有放圖片，播放時會先用圖片。</p>`}` : html`<button type="button" class="ju-pick" style=${{ aspectRatio: b.ratio.replace(':', '/') }} onClick=${pic}>${s.pic ? html`<${Img} id=${s.pic.blobId || s.pic.url} alt="" />` : html`<span>選一張圖</span>`}</button>${s.pic && html`<${Btn} size="s" kind="plain" icon="x" onClick=${() => put({ pic: null })}>拿掉圖片</${Btn}>`}`}</div>
    <div class="ju-shot-f"><div class="ju-four">${[['size', '景別', SIZES], ['move', '鏡頭', MOVES], ['angle', '角度', ANGLES], ['trans', '轉場', TRANS]].map(([k, label, opts]) => html`<${Field} key=${k} label=${label}><${Select} label=${label} value=${s[k] || opts[0]} onChange=${(v) => put({ [k]: v })} options=${opts} /></${Field}>`)}</div>
      <${Field} label="場景"><${Input} value=${s.scene || ''} placeholder="退潮的海灘，清晨" aria-label="場景" onInput=${(scene) => put({ scene }, 'scene')} /></${Field}><${Field} label="動作"><${Area} value=${s.act || ''} rows=${2} placeholder="沈渡踩著石板往前跑" aria-label="動作" onInput=${(act) => put({ act }, 'act')} /></${Field}>
      <${Field} label="台詞"><div class="ju-line"><${Select} label="誰說的" value=${s.who || ''} onChange=${(v) => put({ who: v })} options=${[{ v: '', label: '旁白' }, ...who, ...(s.who && !cast.has(s.who) ? [{ v: s.who, label: s.who }] : [])]} /><${Area} value=${s.line || ''} rows=${1} placeholder="千萬不要遲到。" aria-label="台詞" onInput=${(line) => put({ line }, 'line')} /></div></${Field}>
      <${Field} label="音效、音樂"><${Input} value=${s.sound || ''} placeholder="遠遠的潮聲" aria-label="音效" onInput=${(sound) => put({ sound }, 'sound')} /></${Field}><${Field} label="秒數" row><${Stepper} value=${+s.sec || 0} min=${0.5} max=${120} step=${0.5} label="秒數" onChange=${(sec) => put({ sec }, 'sec')} /></${Field}><${Field} label="做到哪了"><${Seg} size="s" block label="做到哪了" value=${s.state || ''} onChange=${(state) => put({ state })} options=${STAGES.map(([v, label]) => ({ v, label }))} /></${Field}></div>
    <footer class="ju-shot-n"><${IconBtn} n="chevron-left" label="上一格" disabled=${!i} onClick=${() => go(-1)} /><span>第 ${i + 1} 格，共 ${list.length} 格</span><${IconBtn} n="chevron-right" label="下一格" disabled=${i === list.length - 1} onClick=${() => go(1)} /><span class="sp" /><${IconBtn} n="trash-2" label="刪除這一格" onClick=${() => { const next = list[i + 1] || list[i - 1]; setShots(id, (l) => l.filter((x) => x.id !== s.id), '刪除一格'); toast('刪掉一格', { undo: true }); if (next) setAt(next.id); else close(); }} /><${Btn} icon="plus" onClick=${() => { const n = newShot({ scene: s.scene, size: s.size }); setShots(id, (l) => [...l.slice(0, i + 1), n, ...l.slice(i + 1)], '加一格'); setAt(n.id); }}>接著一格</${Btn}></footer></div>`;
}
export const openShot = (id, sid) => sheet(({ close }) => html`<${Shot} id=${id} sid=${sid} close=${close} />`, { title: '這一格', size: 'l', cls: 'ju ju-shot-w' });
