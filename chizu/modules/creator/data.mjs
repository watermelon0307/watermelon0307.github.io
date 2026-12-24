// 創作工坊的資料。作品是專案的一種（多一包 work），角色、世界設定、企劃書章節、委託都是資料庫裡的一筆，
// 所以搜尋、表格、同步、匯出、芝芝都認得同一份。
import { store } from '../../core/store.mjs';
import { shortId } from '../../core/id.mjs';
import { defineBook, field as F, option as O } from '../home/life/book.mjs';

const NONE = [];
export const uid = () => shortId(8);
const options = (list) => list.map((x) => O(x.id, x.name, x.color));

// ---------- 作品 ----------
export const WORK_TYPES = [
  { id: 'game', name: '遊戲', icon: 'gamepad-2' }, { id: 'comic', name: '漫畫', icon: 'book-image' }, { id: 'novel', name: '小說', icon: 'book-open-text' },
  { id: 'anime', name: '動畫', icon: 'clapperboard' }, { id: 'world', name: '世界觀', icon: 'globe' }, { id: 'vtuber', name: 'VTuber', icon: 'radio' }
];
export const typeOf = (w) => WORK_TYPES.find((t) => t.id === w?.work?.type) || { id: 'other', name: '創作', icon: 'palette' };
export const works = () => store.all('project', { archived: false }).filter((p) => p.work).sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
export const workOf = (id) => { const p = id ? store.get(id) : null; return p && p.work && !p.deletedAt ? p : null; };
export const newWork = ({ title, type = 'world', line = '', color = null, cover = null, ...rest }, opts) => store.create('project', { title, desc: line, icon: typeOf({ work: { type } }).icon, color, cover, work: { type, chapters: [], maps: [], now: null, era: '' }, ...rest }, { label: `新作品「${title}」`, ...opts });
/** 改作品自己的那一包；封面、名稱這種共用欄位直接 store.update */
export function saveWork(id, patch, opts = {}) { const w = store.peek(id); return w && store.update(id, { work: { ...w.work, ...patch } }, { label: `修改「${w.title}」`, ...opts }); }
export const chaptersOf = (w) => w?.work?.chapters || NONE;

const WORK = F('work', '作品', 'relation', { relation: { kind: 'project', many: false } });
export const inWork = (list, id) => (id ? list.filter((x) => x.work?.[0] === id) : list);

// ---------- 角色 ----------
export const ROLES = [{ id: 'lead', name: '主角', color: 'cheese' }, { id: 'ally', name: '夥伴', color: 'matcha' }, { id: 'rival', name: '對手', color: 'strawberry' }, { id: 'family', name: '家人', color: 'caramel' }, { id: 'side', name: '配角', color: 'taro' }, { id: 'extra', name: '路人', color: 'gray' }];
export const STATES = [{ id: 'draft', name: '草稿', color: 'gray' }, { id: 'talk', name: '討論中', color: 'sea' }, { id: 'final', name: '定稿', color: 'matcha' }];
export const roleName = (id) => ROLES.find((r) => r.id === id)?.name || '';
export const people = defineBook({
  system: 'creator', part: 'character', title: '角色', icon: 'user-round', color: 'strawberry', home: '#/creator/who',
  fields: [
    F('photo', '立繪', 'image'), F('reading', '讀音', 'text'), F('line', '一句話', 'text'), WORK, F('role', '定位', 'select', { options: options(ROLES) }),
    F('age', '年齡', 'number'), F('birth', '出生那年', 'number'), F('birthday', '生日', 'text'), F('sex', '性別', 'text'), F('height', '身高', 'text'), F('species', '種族', 'text'), F('job', '身分', 'text'),
    F('traits', '性格', 'tags'), F('aliases', '別名', 'tags'), F('persona', '個性與動機', 'longtext'), F('look', '外貌', 'longtext'), F('state', '進度', 'select', { options: options(STATES) })
  ]
});
/** 角色頁自己會畫的欄位；其他的是使用者在資料庫加的，列在「基本資料」最後 */
export const OWN_FIELDS = new Set(people.fields.map((f) => f.id));
export const castOf = (workId) => inWork(people.all(), workId);
/** 不同時期的同一個角色：平常的資料當底，把那個時期不一樣的地方疊上去 */
export function atStage(p, stageId) { const s = stageId && (p?.stages || NONE).find((x) => x.id === stageId); return s ? { ...p, ...s.patch, stageId, stageName: s.name } : p; }
// 名字、出生、經歷這些不會因為時期不同而變，看著哪個時期都改同一份
const ALWAYS = new Set(['title', 'work', 'role', 'story', 'birth', 'birthday', 'aliases', 'names', 'died', 'state', 'stages', 'tags', 'blocks', 'looks', 'color']);
export function saveWho(id, patch, { stage, ...opts } = {}) {
  const p = people.peek(id); if (!p) return null; const own = Object.keys(patch).filter((k) => stage && !ALWAYS.has(k)); if (!own.length) return people.save(id, patch, opts);
  const only = Object.fromEntries(own.map((k) => [k, patch[k]])), base = Object.fromEntries(Object.entries(patch).filter(([k]) => ALWAYS.has(k)));
  return people.save(id, { ...base, stages: (p.stages || NONE).map((s) => (s.id === stage ? { ...s, patch: { ...s.patch, ...only } } : s)) }, opts);
}
/** 清單裡的一筆：加、改、刪、換順序都走這裡 */
export const putIn = (list = NONE, item) => (item.id && list.some((x) => x.id === item.id) ? list.map((x) => (x.id === item.id ? { ...x, ...item } : x)) : [...list, { ...item, id: item.id || uid() }]);
export const dropFrom = (list = NONE, id) => list.filter((x) => x.id !== id);

// ---------- 關係：存在關聯裡，全站的圖譜也看得到 ----------
// { to, rel, back 從對面看過來的稱呼, feel:[{ ch 章節, v -100～100, rel 那時候的關係 }], note }
export const RELS = [['朋友', '朋友'], ['戀人', '戀人'], ['暗戀', '被暗戀'], ['對手', '對手'], ['仇人', '仇人'], ['姊姊', '妹妹'], ['哥哥', '弟弟'], ['母親', '孩子'], ['父親', '孩子'], ['師父', '徒弟'], ['主人', '隨從'], ['上司', '部下'], ['同伴', '同伴'], ['委託人', '受託人']];
export const backOf = (rel) => { const hit = RELS.find(([a, b]) => a === rel || b === rel); return hit ? (hit[0] === rel ? hit[1] : hit[0]) : rel; };
export function bondsOf(cast) {
  const ids = new Set(cast.map((p) => p.id)), out = [];
  for (const p of cast) for (const l of p.links) if (ids.has(l.to)) out.push({ ...l, from: p.id, key: `${p.id}>${l.to}>${l.rel}` });
  return out;
}
/** 這一章的好感與關係：沒寫就沿用前面最近的一章 */
export function bondAt(bond, chapterId, chapters) {
  const order = chapters.map((c) => c.id), end = chapterId ? order.indexOf(chapterId) : order.length - 1; let v = null, rel = bond.rel;
  for (const f of [...(bond.feel || NONE)].sort((a, b) => order.indexOf(a.ch) - order.indexOf(b.ch))) { const i = order.indexOf(f.ch); if (i > end) break; if (Number.isFinite(f.v)) v = f.v; if (f.rel) rel = f.rel; }
  return { v, rel };
}
export function saveBond(from, to, data, old = null) {
  const p = store.peek(from); if (!p || !store.peek(to) || from === to) return null;
  const same = (l) => l.to === to && l.rel === (old?.rel ?? data.rel), rest = (p.links || NONE).filter((l) => !same(l)), was = (p.links || NONE).find(same);
  return store.update(from, { links: [...rest, { ...was, to, ...data }] }, { label: `關係：${data.rel}` });
}
export const dropBond = (b) => { const p = store.peek(b.from); return p && store.update(b.from, { links: (p.links || NONE).filter((l) => !(l.to === b.to && l.rel === b.rel)) }, { label: '刪除關係' }); };

// ---------- 世界設定 ----------
export const LORE_TYPES = [
  { id: 'place', name: '地點', icon: 'map-pin', color: 'matcha', ask: '那裡第一眼看到什麼、聞到什麼' }, { id: 'nation', name: '國家', icon: 'flag', color: 'strawberry', ask: '誰在統治、人民最驕傲和最不滿的是什麼' },
  { id: 'civ', name: '文明', icon: 'castle', color: 'caramel', ask: '他們留下了什麼、為什麼興起或消失' }, { id: 'race', name: '種族', icon: 'dna', color: 'sea', ask: '和別人哪裡不一樣、活多久、住在哪裡' },
  { id: 'group', name: '組織', icon: 'landmark', color: 'taro', ask: '他們要什麼、怎麼認出自己人' },
  { id: 'event', name: '歷史', icon: 'hourglass', color: 'caramel', ask: '發生了什麼、誰因此改變' }, { id: 'item', name: '物品', icon: 'gem', color: 'cheese', ask: '做什麼用、代價是什麼' },
  { id: 'rule', name: '規則', icon: 'scale', color: 'sea', ask: '做得到什麼、做不到什麼、違反會怎樣' }, { id: 'tongue', name: '語言', icon: 'languages', color: 'strawberry', ask: '誰在用、打招呼怎麼說' }, { id: 'term', name: '名詞', icon: 'book-a', color: 'gray', ask: '一句話說給第一次聽到的人' }
];
export const loreType = (id) => LORE_TYPES.find((t) => t.id === id) || LORE_TYPES.at(-1);
export const lore = defineBook({
  system: 'creator', part: 'lore', title: '世界設定', icon: 'globe', color: 'matcha', home: '#/creator/lore',
  fields: [F('type', '種類', 'select', { options: options(LORE_TYPES) }), WORK, F('brief', '一句話', 'text'), F('aliases', '別名', 'tags'), F('when', '時間', 'text'), F('year', '哪一年', 'number'), F('until', '到哪一年', 'number'), F('photo', '圖片', 'image'), F('people', '有誰', 'relation', { relation: { kind: 'record', many: true } }), F('parent', '屬於', 'relation', { relation: { kind: 'record', many: false } }), F('state', '進度', 'select', { options: options(STATES) })]
});
export const loreOf = (workId, type) => inWork(lore.all(), workId).filter((l) => !type || l.type === type);
/** 「星曆 412 年春」→ 412：年表要排得出先後，看得懂的就自己抓 */
export const yearIn = (text) => { const m = /(前|公元前|-|−)?\s*(\d{1,6})\s*年?/.exec(String(text || '')); return m ? (m[1] ? -1 : 1) * +m[2] : null; };
export const addLore = (d, opts) => lore.add({ state: 'draft', ...d, year: d.year ?? yearIn(d.when) }, opts);
/** 作品裡所有有名字的東西：文章裡的名字自動變連結、寫作模組的人名提示都用這一份 */
export const namesOf = (workId) => [...castOf(workId), ...loreOf(workId)].map((x) => ({ id: x.id, title: x.title, aliases: x.aliases || NONE, type: x.type || 'who' }));

// ---------- 企劃書、委託 ----------
export const design = defineBook({ system: 'creator', part: 'design', title: '企劃書', icon: 'notebook-text', color: 'sea', home: '#/creator/design', fields: [F('type', '章節種類', 'text'), WORK, F('state', '進度', 'select', { options: options(STATES) })] });
export const designOf = (workId) => inWork(design.all(), workId).sort((a, b) => a.order - b.order);
export const USES = ['個人收藏', '社群頭貼', '直播使用', '印製販售', '遊戲或影片', '可以改作', '買斷'];
export const DEAL_STATES = [{ id: 'talk', name: '談條件', color: 'gray' }, { id: 'doing', name: '進行中', color: 'cheese' }, { id: 'fix', name: '修改中', color: 'sea' }, { id: 'done', name: '交稿了', color: 'matcha' }, { id: 'off', name: '取消', color: 'gray' }];
export const deals = defineBook({ system: 'creator', part: 'deal', title: '委託', icon: 'handshake', color: 'caramel', home: '#/creator/deals', fields: [F('dir', '方向', 'select', { options: [O('in', '別人委託我', 'matcha'), O('out', '我委託別人', 'taro')] }), F('who', '對方', 'text'), WORK, F('what', '內容', 'text'), F('price', '金額', 'currency'), F('state', '進度', 'select', { options: options(DEAL_STATES) }), F('start', '談定', 'date'), F('due', '交稿日', 'date'), F('uses', '可以怎麼用', 'multi', { options: USES.map((u) => O(u, u)) }), F('credit', '署名', 'text'), F('note', '條件', 'longtext')] });

// ---------- 一個作品底下的所有東西 ----------
const OWN_KINDS = ['story', 'shots', 'motion', 'stream', 'vidplan'];
export const mine = (kind, workId) => store.all(kind, { archived: false }).filter((o) => !workId || o.workId === workId);
export const assetsOf = (workId) => { const home = store.all('collection').find((c) => c.system === 'assets' && c.part === 'asset'); return home ? store.all('record', { archived: false }).filter((r) => r.collectionId === home.id && (!workId || (r.props?.works || NONE).includes(workId))) : NONE; };
export const tasksOf = (workId) => store.all('task', { archived: false }).filter((t) => t.projectId === workId && !t.parentId);
/** 最近改了什麼：這個作品相關的東西依時間排 */
export function touched(workId, limit = 8) {
  const list = [...castOf(workId), ...loreOf(workId), ...designOf(workId)].map((x) => x.raw).concat(OWN_KINDS.flatMap((k) => mine(k, workId)), assetsOf(workId), tasksOf(workId), store.linked(workId, 'note'));
  return [...new Map(list.map((o) => [o.id, o])).values()].sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || '')).slice(0, limit);
}
export const WORKSHOP = '#/creator';
export const workUrl = (id, tab) => `#/creator/w/${id}${tab ? '/' + tab : ''}`;
