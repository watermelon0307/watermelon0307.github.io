import { names, tr } from './tag-language.mjs';
import { planets, category, tags, tagKey, titleOf } from './planets.mjs';
export * from './planets.mjs';
export { tr };

const synonyms = {
  動漫: 'acg 二次元 动漫 动画 dongman fanju',
  音遊: '音游 音乐游戏 rhythmgame yinyou',
  'J-POP': '日音 日語流行',
  遊戲開發: '游戏开发 gamedev',
  角色創作: '角色创作 oc',
  OC: '原創角色 角色 oc创作 oc創作',
  Live2D: 'l2d',
  歌單分享: '歌单 playlist',
  貓咪: '猫咪 cat maomi',
  狗狗: 'dog gougou',
  做飯: '做饭 烹飪 cooking',
  遊戲搭子: '游戏搭子 組隊',
  '崩壞：星穹鐵道': '星鐵 星铁 崩坏星穹铁道 hsr',
  原神: 'genshin yuanshen',
  Minecraft: '我的世界 麥塊 mc',
  鳴潮: '鸣潮 wuwa wutheringwaves',
  星露谷物語: '星露谷物语 stardewvalley',
  動物森友會: '動物之森 动物森友会 animalcrossing',
  世界計畫: '世界计划 projectsekai colorfulstage プロセカ',
  Roblox: '機器磚塊 罗布乐思',
  '3D 建模': '三维建模 三維建模',
  'AI 角色': 'ai角色聊天',
  日語: '日语 日文 日本語 riyu japanese',
  心情信: 'star mail 寫信 写信',
  程式開發: '编程 programming',
  攝影: '摄影 sheying photo',
  插畫: '插画 illustration',
  鋼琴: '钢琴 piano',
  桌上遊戲: '桌游 桌遊',
  虛擬主播: '虚拟主播 vtuber',
  旅行: '旅游 旅遊 travel',
  日記: '日记 diary',
  手帳: '手帐 手账 journal',
};
// Both spellings have existing server IDs. Preserve the saved ID and
// permissions, but never spend two selection slots on the same concept.
const equivalent = new Map(
  [
    ['泰拉瑞亞', 'Terraria'],
    ['斯普拉遁', 'Splatoon'],
    ['崩壞3', '崩壞3rd'],
    ['太鼓達人', '太鼓之達人'],
    ['搖滾', 'Rock'],
    ['爵士', 'Jazz'],
    ['民謠', 'Folk'],
    ['靈魂樂', 'Soul'],
    ['餐桌佈置', '餐桌布置'],
    ['字卡', '閃卡'],
    ['侘寂風', '侘寂'],
    ['蒸氣波', 'Vaporwave'],
    ['羽毛球', '羽球'],
    ['太極', '太極拳'],
    ['後室', 'Backrooms'],
    ['蒸氣朋克', '蒸汽朋克'],
  ].map(([name, target]) => [tagKey(name), tagKey(target)]),
);
const exact = new Map();
const searchKey = (s) =>
  tagKey(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC');
const normalizeNames = (text) => {
  const words = names(text);
  return [...words.slice(0, 4), ...(words[4] || '').split(' '), ...(synonyms[text] || '').split(' ')]
    .filter(Boolean)
    .map(searchKey);
};
const allTags = Array.from(tags.values());
// Browsing a planet or editing a selection needs no multilingual search index.
// Index in small batches when the editor is idle. An early query finishes the
// same iterator synchronously, so rankings are independent of timing.
function* buildIndex() {
  for (const planet of planets) {
    const suffix = [...normalizeNames(planet.title), tagKey(planet.name)];
    for (const section of planet.sections) {
      const context = [...normalizeNames(section.title), ...suffix].join('\0');
      for (const item of section.tags) {
        item.aliases = [...new Set(normalizeNames(item.label))];
        item.q = item.aliases.join('\0') + '\0' + context;
        if (!exact.has(item.key) || item.primary) exact.set(item.key, item);
      }
      yield;
    }
  }
  // Canonical labels outrank translations, which outrank search aliases.
  // "drawing" selects 素描 while still finding 插畫 in the list.
  const ordered = allTags.filter((t) => t.primary).concat(allTags);
  let count = 0;
  for (const item of ordered) {
    for (const key of names(item.label).slice(0, 4).filter(Boolean).map(searchKey))
      if (!exact.has(key)) exact.set(key, item);
    if (++count % 128 === 0) yield;
  }
  for (const item of ordered) {
    for (const key of item.aliases) if (!exact.has(key)) exact.set(key, item);
  }
}
let index = buildIndex();
let scheduled = false;
function prepare(deadline) {
  while (index) {
    if (index.next().done) index = null;
    else if (deadline && deadline.timeRemaining() < 3) break;
  }
}
export function warmSearch() {
  if (!index || scheduled || typeof requestIdleCallback !== 'function') return;
  scheduled = true;
  requestIdleCallback((deadline) => {
    scheduled = false;
    prepare(deadline);
    warmSearch();
  });
}
export const official = (label) => {
  prepare();
  return exact.get(searchKey(label));
};
export function searchTags(term, group = '') {
  const tokens = term.trim().split(/\s+/).map(searchKey).filter(Boolean);
  const source = group && category.has(group) ? category.get(group).tags : allTags;
  if (!tokens.length) return source;
  prepare();
  const query = tokens.join('');
  const rank = [[], [], [], [], [], []];
  for (const t of source) {
    if (!tokens.every((k) => t.q.includes(k))) continue;
    const direct = t.aliases.includes(query);
    const hit = direct
      ? t === exact.get(query)
        ? 0
        : t.primary
          ? 1
          : 2
      : t.aliases.some((a) => a.startsWith(query))
        ? 3
        : t.aliases.some((a) => a.includes(query))
          ? 4
          : 5;
    rank[hit].push(t);
  }
  const seen = new Set();
  return rank.flat().filter((t) => {
    const key = selectionKey(t.id);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
export const displayTag = (id) => (tags.has(id) ? tr(tags.get(id).label) : titleOf(id));
export function selectionKey(id) {
  const known = tags.get(id);
  const label = known?.label ?? titleOf(id);
  const key = known?.key || (id.startsWith('custom/') && official(label)?.key) || tagKey(label);
  return equivalent.get(key) || key;
}
