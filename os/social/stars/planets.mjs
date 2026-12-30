import { workInfo } from './directory.mjs';
import { listing } from './interests-data.mjs';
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
// Plain Latin letters and common Han labels need neither compatibility
// folding nor kana conversion. Keep all other scripts on the full path.
export function tagKey(value) {
  const text = String(value);
  if (/^[A-Za-z0-9\u4e00-\u9fff]+$/.test(text)) return text.toLowerCase();
  return text
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[ァ-ヶ]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0x60))
    .replace(/[\s\-._／/·・，、:：!]+/g, '');
}
const primaryByName = new Map([...presetTags, ...popular].map((id) => [tagKey(id.split('/')[1]), id]));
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
  for (const label of labels.split('、')) {
    const id = planet.id + '/' + label;
    const key = tagKey(label);
    const primary = primaryByName.get(key) === id;
    const tag = { id, label, group: planet.id, section, key, primary };
    collection.push(tag);
    planet.tags.push(tag);
    tags.set(id, tag);
  }
  planet.sections.push({ title: section, tags: collection });
}
export const titleOf = (id) =>
  tags.get(id)?.label ?? workInfo(id)?.label ?? (id.startsWith('custom/') ? id.slice(7) : id);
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
