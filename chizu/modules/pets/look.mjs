// Mofu World：像素分身的造型、衣服、小屋與商店。改了馬上看得到，不用另外存。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { usePane } from '../../core/router.mjs';
import { blobs } from '../../core/blobs.mjs';
import { saveImage } from '../../core/image.mjs';
import { leaves, owned, buy, entries } from '../../core/leaf.mjs';
import { complete } from '../../ai/agent.mjs';
import { Btn, Icon, Seg, Empty, Field, Img, sheet, confirm, toast, pickFiles, cx } from '../../core/ui.mjs';
import { SPECIES } from '../../pixel/kinds.mjs';
import { BREEDS } from '../../pixel/breeds.mjs';
import { HATS, WEARS, COLLARS } from '../../pixel/wear.mjs';
import { full, POSES } from '../../pixel/pet.mjs';
import { THEMES, FURNITURE, FREE } from '../../pixel/room.mjs';
import * as D from './data.mjs';
import { Frame, NoPet } from './ui.mjs';
import { PetBody, PetFace, RoomThumb, Stage } from './scene.mjs';

// 每個項目：[值, 名稱]。身體是別種型的動物，用不到的就不列
const PATTERN = [['solid', '純色'], ['tabby', '虎斑'], ['bicolor', '雙色'], ['calico', '三花'], ['patch', '塊狀'], ['points', '重點色'], ['mask', '臉白'], ['blaze', '鼻樑白'], ['half', '半邊'], ['stripe', '背線'], ['band', '深色帶'], ['spots', '斑點']], EGG = ['solid', 'blaze', 'half', 'stripe', 'bicolor', 'calico', 'patch'];
const EARS = [['point', '尖耳'], ['prick', '立耳'], ['fold', '摺耳'], ['round', '圓耳'], ['big', '大耳'], ['up', '長耳'], ['lop', '垂長耳'], ['flop', '垂耳'], ['button', '半垂'], ['leaf', '小葉'], ['none', '沒有']], TAIL = [['long', '長尾'], ['fluffy', '蓬鬆'], ['curl', '捲尾'], ['brush', '毛刷'], ['short', '短尾'], ['puff', '毛球'], ['nub', '小截'], ['none', '沒有']], EYES = [['round', '圓眼'], ['dot', '豆豆眼'], ['half', '想睡'], ['lash', '睫毛'], ['star', '亮晶晶']];
const FUR = ['#FFFBF4', '#F7E3C1', '#F2C48D', '#F0B878', '#E3A05C', '#C68F63', '#A66A45', '#7A5A4C', '#5D5766', '#8D95A8', '#A9B1C2', '#D3D5DE', '#BFB3AC', '#F6C9CF', '#C9B8E8', '#A9D5F5', '#A9D8A0', '#F4D27C'], IRIS = ['#5B4048', '#7A5A4C', '#C9A24C', '#E0A33E', '#8FBF7A', '#5FA76B', '#6FA9DE', '#7C9AD8', '#A58BD0', '#D27C7C'], CLOTH = ['#DE6B66', '#F29CA8', '#F0A868', '#FFD46A', '#8FBF8A', '#8FC4EA', '#7E9CC7', '#8D86C9', '#C98FC4', '#FFFFFF', '#7A5F55'];
export const PRICE = { 'hat:straw': 12, 'hat:beret': 12, 'hat:party': 8, 'hat:santa': 18, 'hat:crown': 30, 'hat:rain': 12, 'hat:glasses': 10, 'wear:sweater': 15, 'wear:overall': 18, 'wear:coat': 20, 'wear:cape': 30, 'collar:scarf': 10, 'collar:ribbon': 12 };
export const costOf = (id) => (id.startsWith('room:') ? FURNITURE[id.slice(5)]?.cost || 0 : PRICE[id] || 0);
export const has = (id) => !costOf(id) || owned(id);
export const room = () => settings.get('pets.room', null) || { theme: 'warm', items: FREE };
const setRoom = (x) => settings.set('pets.room', { ...room(), ...x });
export async function want(id, name) {
  if (has(id)) return true; const c = costOf(id), n = leaves(); if (n < c) { toast(`還差 ${c - n} 片葉子。完成照護會慢慢長出來。`, { icon: 'leaf' }); return false; }
  if (!(await confirm({ title: `用 ${c} 片葉子換「${name}」？`, text: `換完還有 ${n - c} 片。`, ok: '換' }))) return false; const ok = buy(id, c, name); if (ok) toast(`換到${name}了`, { undo: true, icon: 'leaf' }); return ok;
}
export const Leaf = () => { const pane = usePane(); return html`<button type="button" class="mf-leaf" onClick=${() => pane.go('#/pets/shop')} aria-label=${`有 ${leaves()} 片葉子，到商店`}><${Icon} n="leaf" />${leaves()}</button>`; };

const Colors = ({ value, list, onPick, label }) => html`<div class="mf-cols" role="radiogroup" aria-label=${label}>${list.map((c) => html`<button type="button" role="radio" key=${c} aria-checked=${value?.toUpperCase() === c} aria-label=${c} class=${value?.toUpperCase() === c ? 'is-on' : ''} style=${{ '--c': c }} onClick=${() => onPick(c)} />`)}<label class="is-any" aria-label=${label + '，自己調'}><${Icon} n="pipette" /><input type="color" value=${value} onChange=${(e) => onPick(e.currentTarget.value.toUpperCase())} /></label></div>`;
/** 一格一格都是牠自己的樣子，看得到換上去會怎樣 */
const Tiles = ({ look, k, list, onPick, value, none, group }) => html`<div class="mf-tl" role="radiogroup">${[...(none ? [['', none]] : []), ...list].map(([v, n]) => { const id = v && group ? `${group}:${v}` : '', c = id && !has(id) ? costOf(id) : 0, on = (value || '') === v; return html`<button type="button" role="radio" key=${v || 'x'} aria-checked=${on} aria-label=${n + (c ? `，${c} 片葉子` : '')} class=${cx(on && 'is-on', c && 'is-shop')} onClick=${() => onPick(v, n, id)}><${PetFace} look=${{ ...look, ...(k === 'wear' || k === 'collar' || k === 'tail' ? {} : {}), [k]: v || (k === 'hat' || k === 'wear' || k === 'collar' ? '' : 'none') }} size=${56} whole=${['wear', 'collar', 'tail'].includes(k)} /><span>${n}</span>${c > 0 && html`<em><${Icon} n="leaf" />${c}</em>`}</button>`; })}</div>`;

export function LookPage({ id, query }) {
  const pane = usePane(), p = store.get(id), [tab, setTab] = useState(query.tab || 'body'), [pose, setPose] = useState('idle'); if (!p) return html`<${Frame} title="造型"><${NoPet} /></${Frame}>`;
  const look = { species: p.species, ...p.look }, L = full(look), wide = pane.width >= 860, set = (x, label = '改造型') => store.update(p.id, { look: { ...p.look, ...x } }, { label, merge: 'look' }), F = (n, body) => html`<${Field} key=${n} label=${n}>${body}</${Field}>`;
  const pat = L.plan === 'mammal' ? PATTERN.filter(([v]) => v !== 'spots') : L.plan === 'egg' ? PATTERN.filter(([v]) => EGG.includes(v)) : L.plan === 'fish' ? PATTERN.filter(([v]) => ['solid', 'patch', 'stripe'].includes(v)) : PATTERN.filter(([v]) => ['solid', 'spots', 'band', 'stripe'].includes(v)), tails = L.plan === 'lizard' ? TAIL.filter(([v]) => v === 'long').concat([['fat', '胖尾']]) : TAIL;
  const pick = (k, g) => async (v, n, cid) => { if (cid && !(await want(cid, n))) return; set({ [k]: v || null }); void g; };
  const panels = {
    body: () => [F('毛色', html`<${Colors} label="毛色" value=${L.fur} list=${FUR} onPick=${(fur) => set({ fur })} />`), L.pattern !== 'solid' && F('花紋的顏色', html`<${Colors} label="花紋的顏色" value=${L.fur2} list=${FUR} onPick=${(fur2) => set({ fur2 })} />`), F('肚子', html`<${Colors} label="肚子" value=${L.belly} list=${FUR} onPick=${(belly) => set({ belly })} />`), F('花紋', html`<${Tiles} look=${look} k="pattern" list=${pat} value=${L.pattern} onPick=${pick('pattern')} />`), ['calico', 'patch'].includes(L.pattern) && html`<${Btn} size="s" icon="dices" onClick=${() => set({ seed: Math.random().toString(36).slice(2, 7) })}>換一種斑塊</${Btn}>`],
    face: () => [['mammal', 'egg'].includes(L.plan) && L.species !== 'hedgehog' && F('耳朵', html`<${Tiles} look=${look} k="ears" list=${EARS} value=${L.ears} onPick=${pick('ears')} />`), F('眼睛', html`<${Tiles} look=${look} k="eyes" list=${EYES} value=${L.eyes} onPick=${pick('eyes')} />`), F('眼睛的顏色', html`<${Colors} label="眼睛的顏色" value=${L.eye} list=${IRIS} onPick=${(eye) => set({ eye })} />`), ['mammal', 'egg', 'lizard'].includes(L.plan) && L.species !== 'hedgehog' && F('尾巴', html`<${Tiles} look=${look} k="tail" list=${tails} value=${L.tail} onPick=${pick('tail')} />`)],
    wear: () => L.plan === 'fish' ? html`<${Empty} small icon="fish" title="魚不用穿衣服" />` : [F('帽子', html`<${Tiles} look=${look} k="hat" group="hat" none="不戴" list=${Object.entries(HATS).map(([v, h]) => [v, h.name])} value=${p.look?.hat} onPick=${pick('hat')} />`), p.look?.hat && F('帽子的顏色', html`<${Colors} label="帽子的顏色" value=${p.look.hatColor || HATS[p.look.hat]?.color} list=${CLOTH} onPick=${(hatColor) => set({ hatColor })} />`), F('項圈', html`<${Tiles} look=${look} k="collar" group="collar" none="不戴" list=${Object.entries(COLLARS).map(([v, h]) => [v, h.name])} value=${p.look?.collar} onPick=${pick('collar')} />`), p.look?.collar && F('項圈的顏色', html`<${Colors} label="項圈的顏色" value=${p.look.collarColor || COLLARS[p.look.collar]?.color} list=${CLOTH} onPick=${(collarColor) => set({ collarColor })} />`), ['mammal', 'egg'].includes(L.plan) && F('衣服', html`<${Tiles} look=${look} k="wear" group="wear" none="不穿" list=${Object.entries(WEARS).map(([v, h]) => [v, h.name])} value=${p.look?.wear} onPick=${pick('wear')} />`), p.look?.wear && F('衣服的顏色', html`<${Colors} label="衣服的顏色" value=${p.look.wearColor || WEARS[p.look.wear]?.color} list=${CLOTH} onPick=${(wearColor) => set({ wearColor })} />`)],
    room: () => html`<${Room} />`
  };
  const MOVES = [['idle', '待機'], ['walk', '散步'], ['happy', '開心'], ['eat', '吃飯'], ['drink', '喝水'], ['play', '玩耍'], ['groom', '梳理'], ['curious', '好奇'], ['sleep', '睡覺']], br = BREEDS[p.species] || [];
  const stage = html`<div class="mf-lk-s">${tab === 'room' ? html`<${Stage} pets=${[p]} focus=${p.id} room=${room()} label="小屋預覽" />` : html`<div class="mf-lk-p"><${PetBody} look=${look} pose=${pose} scale=${wide ? 5 : 4} label=${`${D.nameOf(p)}的造型`} /></div><div class="mf-moves" role="radiogroup" aria-label="看看動作">${MOVES.map(([k, n]) => html`<button type="button" role="radio" key=${k} aria-checked=${pose === k} class=${pose === k ? 'is-on' : ''} onClick=${() => setPose(k)}>${n}</button>`)}</div>`}</div>`;
  return html`<${Frame} title=${query.new ? '幫牠打扮一下' : '造型與小屋'} en="MOFU WORLD" pick=${false} back=${() => pane.go(query.new ? '#/pets' : '#/pets/pet/' + p.id)} class="mf-lk" actions=${html`<${Leaf} />${query.new && html`<${Btn} kind="primary" onClick=${() => pane.go('#/pets', { replace: true })}>完成</${Btn}>`}`} more=${() => [{ label: '照照片做一個', icon: 'camera', run: () => fromPhoto(p) }, { label: '套用品種顏色', icon: 'palette', hidden: !br.length, run: () => breeds(p, br) }, { label: '恢復預設', icon: 'arrow-counter-clockwise', run: () => { store.update(p.id, { look: br.find((b) => b.name === p.breed)?.look || {} }, { label: '恢復預設造型' }); toast('恢復預設了', { undo: true }); } }]}>
    <div class=${cx('mf-lk-g', wide && 'is-wide')}>${stage}<div class="mf-lk-e"><${Seg} block label="改哪裡" value=${tab} options=${[{ v: 'body', label: '毛色' }, { v: 'face', label: '五官' }, { v: 'wear', label: '衣櫃' }, { v: 'room', label: '小屋' }]} onChange=${setTab} />${tab === 'body' && html`<button type="button" class="mf-photo" onClick=${() => fromPhoto(p)}><${Icon} n="camera" /><span><b>照照片做一個</b><small>AI 挑最接近的顏色與花紋</small></span></button>`}<div class="mf-form">${panels[tab]()}</div></div></div></${Frame}>`;
}
const breeds = (p, l) => sheet(({ close }) => html`<div class="mf-tl is-l">${l.map((b) => html`<button type="button" key=${b.name} onClick=${() => { store.update(p.id, { look: { ...b.look, hat: p.look?.hat, wear: p.look?.wear, collar: p.look?.collar } }, { label: '套用品種顏色' }); close(); toast(`套上${b.name}的顏色`, { undo: true }); }}><${PetFace} look=${{ species: p.species, ...b.look }} size=${56} /><span>${b.name}</span></button>`)}</div>`, { title: '品種顏色', icon: 'palette', size: 'm' });

/** 房間：主題與家具 */
export function Room() {
  const r = room(), items = r.items || FREE, flip = async (k) => { const f = FURNITURE[k]; if (items.includes(k)) { setRoom({ items: items.filter((x) => x !== k) }); return; } if (!(await want('room:' + k, f.name))) return; const same = f.over || k; setRoom({ items: [...items.filter((x) => (FURNITURE[x].over || x) !== same || x === f.over), k] }); };
  return html`<${Field} label="主題"><div class="mf-rooms" role="radiogroup" aria-label="主題">${Object.entries(THEMES).map(([k, t]) => html`<button type="button" role="radio" key=${k} aria-checked=${r.theme === k} class=${r.theme === k ? 'is-on' : ''} onClick=${() => setRoom({ theme: k })}><${RoomThumb} theme=${k} items=${items} w=${150} /><span>${t.name}</span></button>`)}</div></${Field}><${Field} label="家具"><div class="mf-goods">${Object.entries(FURNITURE).map(([k, f]) => { const on = items.includes(k), c = has('room:' + k) ? 0 : f.cost; return html`<button type="button" key=${k} aria-pressed=${on} class=${cx(on && 'is-on')} onClick=${() => flip(k)}><span>${f.name}</span>${c ? html`<em><${Icon} n="leaf" />${c}</em>` : on ? html`<${Icon} n="check" />` : null}</button>`; })}</div></${Field}>`;
}

// ── 商店 ──
export function Shop() {
  const pane = usePane(), p = D.current(), base = p ? { species: p.species, ...p.look } : { species: 'cat' }, l = entries().slice(0, 12), ids = Object.keys(PRICE).map((id) => { const [g, k] = id.split(':'); return { id, g, k, name: { hat: HATS, wear: WEARS, collar: COLLARS }[g][k].name }; }), get = async (x) => { if (has(x.id)) { if (p) pane.go(`#/pets/look/${p.id}?tab=${x.g === 'room' ? 'room' : 'wear'}`); return; } if (await want(x.id, x.name) && x.g === 'room') setRoom({ items: [...(room().items || FREE).filter((y) => (FURNITURE[y].over || y) !== (FURNITURE[x.k].over || x.k) || y === FURNITURE[x.k].over), x.k] }); };
  const Good = ({ x, children }) => { const own = has(x.id); return html`<button type="button" class=${cx('mf-good', own && 'is-own')} onClick=${() => get(x)}>${children}<b>${x.name}</b><em>${own ? '已擁有' : html`<${Icon} n="leaf" />${costOf(x.id)}`}</em></button>`; };
  return html`<${Frame} title="小屋商店" en="MOFU SHOP" pick=${false} actions=${html`<span class="mf-leaf"><${Icon} n="leaf" />${leaves()}</span>`}><p class="mf-lead">葉子在完成照護時長出來，只能在芝芝裡換東西，不用花錢。</p>
    <section class="mf-box"><header><h3>服裝</h3></header><div class="mf-shelf">${ids.map((x) => html`<${Good} key=${x.id} x=${x}><${PetFace} look=${{ ...base, hat: '', wear: '', collar: '', [x.g]: x.k }} size=${72} whole=${x.g !== 'hat'} /></${Good}>`)}</div></section>
    <section class="mf-box"><header><h3>家具</h3></header><div class="mf-shelf is-room">${Object.entries(FURNITURE).filter(([, f]) => f.cost).map(([k, f]) => html`<${Good} key=${k} x=${{ id: 'room:' + k, g: 'room', k, name: f.name }}><${RoomThumb} theme=${room().theme} items=${['rug', k]} w=${170} /></${Good}>`)}</div></section>
    <section class="mf-box"><header><h3>葉子紀錄</h3></header>${l.length ? html`<ul class="mf-list is-flat">${l.map((x) => html`<li key=${x.id}><span><b>${x.title}</b><small>${x.date}</small></span><em>${x.n > 0 ? '+' : ''}${x.n}</em></li>`)}</ul>` : html`<p class="mf-quiet">還沒有葉子。完成一件照護，就會長出一片。</p>`}</section></${Frame}>`;
}

// ── 照片 → 造型：AI 只從現有的選項裡挑，結果先給你看 ──
async function fromPhoto(p) {
  const f = (await pickFiles({ accept: 'image/*' }))[0]; if (!f) return; const { blobId } = await saveImage(f, 1024);
  return sheet(({ close }) => {
    const [r, set] = useState(null), [busy, setBusy] = useState(false), [err, setErr] = useState(''), L = { species: p.species, ...p.look };
    const go = async () => { setBusy(true); setErr(''); try { const img = await blobs.blob(blobId), j = await complete({ area: 'pets', use: 'vision', json: true, images: [img], system: '你看寵物照片，從給定的選項裡挑最接近的外觀，用來做像素分身。只描述外觀，不判斷品種純度、年齡或健康。', prompt: `這是一隻${SPECIES[p.species]?.name}。回傳 JSON：{"fur":"主要毛色 #RRGGBB","fur2":"花紋顏色 #RRGGBB","fur3":"第三種顏色 #RRGGBB","belly":"肚子 #RRGGBB","pattern":${JSON.stringify(PATTERN.map((x) => x.join('=')))} 其中一個代號,"ears":${JSON.stringify(EARS.map((x) => x.join('=')))} 其中一個代號,"tail":${JSON.stringify(TAIL.map((x) => x.join('=')))} 其中一個代號,看不到就空字串,"eye":"眼睛 #RRGGBB"}` }), c = {}; for (const k of ['fur', 'fur2', 'fur3', 'belly', 'eye']) if (/^#[0-9a-f]{6}$/i.test(j?.[k])) c[k] = j[k].toUpperCase(); for (const [k, l] of [['pattern', PATTERN], ['ears', EARS], ['tail', TAIL]]) if (l.some(([v]) => v === j?.[k])) c[k] = j[k]; if (!c.fur) throw new Error('這張看不清楚，換一張正面的試試'); set(c); } catch (e) { setErr(e.message || '現在沒辦法辨識'); } setBusy(false); };
    return html`<div class="mf-form"><div class="mf-from"><${Img} id=${blobId} alt="你選的照片" /><${Icon} n="arrow-right" /><${PetBody} look=${r ? { ...L, ...r } : L} scale=${2} /></div>${err && html`<p class="mf-hint"><${Icon} n="info" />${err}</p>`}<p class="mf-foot">${r ? '套上去之後，每一項都還能自己改。' : '照片會傳給你設定的 AI 服務，挑最接近的顏色與花紋。'}</p><footer class="mf-form-f"><span class="sp" />${r && html`<${Btn} kind="plain" busy=${busy} onClick=${go}>再試一次</${Btn}>`}<${Btn} kind="primary" icon=${r ? 'check' : 'sparkle'} busy=${busy && !r} onClick=${r ? () => { store.update(p.id, { look: { ...p.look, ...r }, photo: p.photo || blobId }, { label: '照照片做造型' }); toast('換上新造型了', { undo: true, icon: 'check' }); close(); } : go}>${r ? '套用' : '開始辨識'}</${Btn}></footer></div>`;
  }, { title: '照照片做一個', sub: D.nameOf(p), icon: 'camera', size: 's' }).done;
}
export { POSES };
