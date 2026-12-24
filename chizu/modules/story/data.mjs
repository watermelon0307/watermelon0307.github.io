// 劇情、分鏡、動畫的存取。三種都是自己的物件，用 workId 連回作品。
import { store } from '../../core/store.mjs';
import { shortId } from '../../core/id.mjs';
import { applyPatches } from '../../canvas/model.mjs';
import { people, inWork } from '../creator/data.mjs';
import { emptyDoc } from './model.mjs';
import { stageName } from './stage.mjs';

export const uid = () => shortId(8);
export const KINDS = { story: { name: '分支劇情', part: 's', icon: 'split' }, shots: { name: '分鏡', part: 'b', icon: 'clapperboard' }, motion: { name: '動畫', part: 'm', icon: 'film' } };
export const urlOf = (o, more = '') => `#/story/${KINDS[o.kind]?.part || 's'}/${o.id}${more}`;
export const newShot = (d = {}) => ({ id: uid(), scene: '', pic: null, ink: null, size: '中景', move: '固定', act: '', who: '', line: '', sound: '', sec: 3, ...d });
export const newLayer = (d = {}) => ({ id: uid(), name: '圖層', type: 'pic', pic: null, color: null, shape: 'circle', w: 320, h: 320, keys: [], ...d });
const START = { story: () => ({ vars: [], doc: emptyDoc(), seen: [] }), shots: () => ({ ratio: '16:9', shots: [newShot()] }), motion: () => ({ w: 1280, h: 720, fps: 24, length: 3, bg: '#ffffff', layers: [] }) };
export const create = (kind, { title, workId = null, ...rest } = {}, opts) => store.create(kind, { title: title || KINDS[kind].name, workId, ...START[kind](), ...rest }, { label: `新的${KINDS[kind].name}`, ...opts });
export const list = (kind, workId) => store.all(kind, { archived: false }).filter((o) => !workId || o.workId === workId).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
export const get = (kind, id) => { const o = id ? store.get(id) : null; return o && o.kind === kind && !o.deletedAt ? o : null; };
export const save = (id, patch, label = '修改', merge) => store.update(id, patch, { label, merge });
/** 畫布的改動自己有復原，存檔時不佔用全站的復原 */
export const saveDoc = (id, patches, label) => { const o = store.peek(id); if (o) store.update(id, { doc: applyPatches(o.doc, patches) }, { label, undo: false }); };
/** 說話的人可以是誰：同一個作品的角色；沒有作品就是全部 */
export const castFor = (o) => inWork(people.all(), o?.workId);
export const castMap = (o) => new Map(people.all().filter((p) => !o?.workId || p.work?.[0] === o.workId || used(o).has(p.id)).map((p) => [p.id, p]));
const used = (o) => new Set((o?.doc?.nodes || []).flatMap((n) => (n.data?.lines || []).map((l) => l.who)));
/** 標鏡頭做到哪。ids 是分鏡的哪幾格，不給就是整份；動畫整支算一個鏡頭 */
export const setStage = (o, stage, ids) => save(o.id, o.kind === 'motion' ? { stage } : { shots: (store.peek(o.id).shots || []).map((s) => (!ids || ids.includes(s.id) ? { ...s, state: stage } : s)) }, `標成${stageName(stage)}`);
/** 換掉的縮圖：舊版本還用得到就留著，不然回到那一版會看不到畫面 */
export async function dropOld(id, blobId) { if (!blobId) return; const [{ versionsOf }, { blobs }] = await Promise.all([import('../../core/versions.mjs'), import('../../core/blobs.mjs')]); if (!(await versionsOf(id)).some((v) => JSON.stringify(v.data).includes(blobId))) await blobs.remove(blobId); }
export const secondsOf = (b) => (b?.shots || []).reduce((n, s) => n + (+s.sec || 0), 0);
export const clock = (sec) => `${Math.floor(sec / 60)}:${String(Math.round(sec % 60)).padStart(2, '0')}`;
