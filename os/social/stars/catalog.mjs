import { workInfo } from './directory.mjs';
import { listing } from './interests-data.mjs';
import { names, tr } from './tag-language.mjs';
export { listing };
export const maxInterests = 50;
export const planets = [];
export const category = new Map(),
  tags = new Map();
export const levels = ['想入坑', '略有興趣', '偶爾接觸', '非常喜歡', '深度愛好', '核心興趣'];
export const phases = ['未設定', '正在入坑', '暫時退坑', '長期愛好', '想找同好', '願意教學'];
export const goals = ['慢慢認識', '交流作品', '找搭子', '一起自習', '分享日常', '聊聊音樂'];
export const methods = ['文字聊天', '語音聊天', '匿名信件', '一起活動', '都可以'];
export const styles = ['不指定', '慢熱', '健談', '喜歡傾聽', '想到就聊'];
export const symbols = [
  'moon',
  'cloud',
  'headphones',
  'orbit',
  'heart',
  'gamepad-2',
  'aperture',
  'radio',
  'sparkles',
  'bot',
  'star',
  'palette',
];
export const coverIds = ['sky', 'dusk', 'sea', 'rose', 'moss', 'sand'];
export const presetTags = [
  'acg/動漫',
  'gaming/音遊',
  'music/J-POP',
  'gaming/原神',
  'music/鋼琴',
  'art/插畫',
  'tech/AI 角色',
  'language/日語',
  'food/咖啡',
  'nature/貓咪',
  'daily/手帳',
  'together/共同創作',
];
export const popular = [
  'acg/動漫',
  'language/日語',
  'music/J-POP',
  'nature/貓咪',
  'art/插畫',
  'gaming/Minecraft',
  'daily/手帳',
  'acg/VOCALOID',
  'film/電影',
  'acg/VTuber',
  'art/攝影',
  'food/甜點',
  'books/閱讀',
  'tech/AI',
  'travel/旅行',
  'gaming/TRPG',
];
export const exampleInterests = [
  'acg/動漫',
  'language/日語',
  'music/J-POP',
  'acg/VOCALOID',
  'art/插畫',
  'gaming/遊戲',
];
// NFKC includes half-width kana. Fold katakana for kana input, keeping + / #
// significant so C, C++ and C# remain distinct interests.
export const tagKey = (value) =>
  String(value)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .replace(/[\s\-._／/·・，、:：!]+/g, '');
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
const primaryByName = new Map([...presetTags, ...popular].map((id) => [tagKey(id.split('/')[1]), id]));
const exact = new Map();
const searchKey = (s) =>
  tagKey(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .normalize('NFC');
const normalizeNames = (text) =>
  [...names(text).slice(0, 4), ...(names(text)[4] || '').split(' '), ...(synonyms[text] || '').split(' ')]
    .filter(Boolean)
    .map(searchKey);
let planet;
for (const row of listing.split('\n')) {
  if (row.startsWith('@')) {
    const [id, title, name, about, icon, topic, prompt, hue] = row.slice(1).split('|');
    planet = { id, title, name, about, icon, topic, prompt, hue: +hue, sections: [], tags: [] };
    planets.push(planet);
    category.set(id, planet);
    continue;
  }
  const [section, labels] = row.split('|');
  const collection = [];
  const context = [...normalizeNames(section), ...normalizeNames(planet.title), tagKey(planet.name)].join(
    '\0',
  );
  for (const label of labels.split('、')) {
    const id = planet.id + '/' + label;
    const key = tagKey(label);
    const aliases = [...new Set(normalizeNames(label))];
    const primary = primaryByName.get(key) === id;
    const q = aliases.join('\0') + '\0' + context;
    const tag = { id, label, group: planet.id, section, q, key, aliases, primary };
    collection.push(tag);
    planet.tags.push(tag);
    tags.set(id, tag);
    if (!exact.has(key) || primary) exact.set(key, tag);
  }
  planet.sections.push({ title: section, tags: collection });
}
const allTags = Array.from(tags.values());
// Canonical labels outrank translations, which outrank search aliases. In
// particular "drawing" selects 素描 while still finding 插畫 in the list.
const ordered = allTags.filter((t) => t.primary).concat(allTags);
for (const item of ordered) {
  for (const key of names(item.label).slice(0, 4).filter(Boolean).map(searchKey))
    if (!exact.has(key)) exact.set(key, item);
}
for (const item of ordered) {
  for (const key of item.aliases) if (!exact.has(key)) exact.set(key, item);
}
export const official = (label) => exact.get(searchKey(label));
export function searchTags(term, group = '') {
  const tokens = term.trim().split(/\s+/).map(searchKey).filter(Boolean);
  const source = group && category.has(group) ? category.get(group).tags : allTags;
  if (!tokens.length) return source;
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
export const titleOf = (id) =>
  tags.get(id)?.label ?? workInfo(id)?.label ?? (id.startsWith('custom/') ? id.slice(7) : id);
export function selectionKey(id) {
  const known = tags.get(id);
  const label = known?.label ?? titleOf(id);
  const key = known?.key || (id.startsWith('custom/') && official(label)?.key) || tagKey(label);
  return equivalent.get(key) || key;
}
export const publicGroup = (id) => tags.get(id)?.group ?? workInfo(id)?.group;
export const personal = (id) => !publicGroup(id) || publicGroup(id) === 'calm';
export const flags = ['show', 'match'];
export function selection(id) {
  return { id, level: 3, phase: 0, show: false, match: false };
}
export function emptyProfile() {
  return {
    version: 0,
    alias: '',
    intro: '',
    symbol: 0,
    cover: 0,
    goal: 0,
    method: 0,
    style: 0,
    mbti: '',
    lang: '',
    discoverable: false,
    requests: false,
    tags: [],
  };
}
export function preferred(profile) {
  const weights = new Map();
  for (const t of profile.tags) {
    const g = publicGroup(t.id);
    if (g && g !== 'calm' && t.phase !== 2 && t.match) weights.set(g, (weights.get(g) || 0) + t.level + 1);
  }
  return [...weights].sort((a, b) => b[1] - a[1]).map(([id]) => id);
}
export function suggestions(profile, joined = []) {
  const priority = [...preferred(profile), ...joined, 'music', 'daily', 'gaming', 'calm', 'art', 'acg'];
  return Array.from(new Set(priority))
    .map((k) => category.get(k))
    .filter(Boolean);
}
