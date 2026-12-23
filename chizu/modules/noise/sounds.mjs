// 有哪些聲音、內建的組合、怎麼從一句話找到它們。純資料，沒有聲音也沒有畫面，工具和測試也用這一份。
export const SOUNDS = [
  { id: 'rain', name: '小雨', icon: 'cloud-drizzle', words: '細雨 雨聲 毛毛雨 下雨' },
  { id: 'downpour', name: '大雨', icon: 'cloud-rain-wind', words: '暴雨 豪雨 傾盆' },
  { id: 'window', name: '雨打在窗上', icon: 'grid-2x2', words: '窗戶 窗邊 玻璃' },
  { id: 'waves', name: '海浪', icon: 'waves', words: '海邊 海聲 潮水 浪' },
  { id: 'stream', name: '溪流', icon: 'droplets', words: '流水 小溪 河 水聲' },
  { id: 'wind', name: '風', icon: 'wind', words: '風聲 微風' },
  { id: 'fire', name: '壁爐', icon: 'flame-kindling', words: '柴火 營火 火爐 篝火' },
  { id: 'night', name: '夜晚的蟲', icon: 'moon-star', words: '蟋蟀 蟲鳴 夏夜 蟲叫' },
  { id: 'cafe', name: '咖啡店', icon: 'coffee', words: '咖啡廳 咖啡館 人聲 餐廳' },
  { id: 'train', name: '火車', icon: 'train-front', words: '列車 鐵軌 車廂' },
  { id: 'keys', name: '鍵盤', icon: 'keyboard', words: '打字' },
  { id: 'clock', name: '時鐘', icon: 'clock', words: '滴答 鐘聲 秒針' },
  { id: 'purr', name: '貓的呼嚕', icon: 'cat', words: '貓咪 呼嚕聲 打呼' },
  { id: 'white', name: '白噪音', icon: 'audio-lines', words: 'white 沙沙聲' },
  { id: 'pink', name: '粉紅噪音', icon: 'audio-waveform', words: 'pink 粉噪' },
  { id: 'brown', name: '棕噪音', icon: 'activity', words: 'brown 褐噪音 低頻' }
];
export const PRESETS = [
  { id: 'rainy', name: '雨天窗邊', mix: { window: 0.7, downpour: 0.25 } },
  { id: 'sea', name: '海邊', mix: { waves: 0.75, wind: 0.25 } },
  { id: 'hearth', name: '壁爐旁', mix: { fire: 0.75, wind: 0.2 } },
  { id: 'summer', name: '夏天晚上', mix: { night: 0.6, stream: 0.3, wind: 0.15 } },
  { id: 'coffee', name: '咖啡店', mix: { cafe: 0.6, rain: 0.25, keys: 0.2 } },
  { id: 'railway', name: '夜車', mix: { train: 0.65, rain: 0.3 } },
  { id: 'study', name: '安靜讀書', mix: { brown: 0.45, rain: 0.25, clock: 0.15 } },
  { id: 'cat', name: '貓在旁邊', mix: { purr: 0.55, fire: 0.35 } },
  { id: 'sleep', name: '睡前', mix: { brown: 0.5, waves: 0.35 } }
];
const byId = new Map(SOUNDS.map((s) => [s.id, s]));
export const soundOf = (id) => byId.get(id) || null;
const clamp = (v) => Math.max(0, Math.min(1, Math.round((+v || 0) * 100) / 100));
// 只留認得的聲音、音量 0–1；是 0 的拿掉
export const cleanMix = (mix) => Object.fromEntries(Object.entries(mix || {}).map(([k, v]) => [k, clamp(v)]).filter(([k, v]) => byId.has(k) && v > 0));
export const sameMix = (a, b) => { const x = cleanMix(a), y = cleanMix(b), k = Object.keys(x); return k.length === Object.keys(y).length && k.every((i) => x[i] === y[i]); };
// 這個組合叫什麼：存過的用它的名字，不然念出最大聲的兩種
export function nameOfMix(mix, mine = []) { const m = cleanMix(mix), p = [...mine, ...PRESETS].find((x) => sameMix(x.mix, m)); if (p) return p.name; const l = Object.entries(m).sort((a, b) => b[1] - a[1]).map(([k]) => byId.get(k).name); return !l.length ? '' : l.length > 2 ? `${l[0]}、${l[1]}等 ${l.length} 種` : l.join('、'); }
// 'rainy'、'雨天窗邊'、'小雨'、'雨聲和壁爐'、{ rain: 0.5 } 都可以。找不到回 null
export function findMix(what, mine = []) {
  if (what && typeof what === 'object') { const m = cleanMix(what.mix || what); return Object.keys(m).length ? { name: what.name || nameOfMix(m, mine), mix: m } : null; }
  const q = String(what || '').trim(); if (!q) return null; const all = [...mine, ...PRESETS], hit = all.find((p) => p.id === q || p.name === q) || all.find((p) => q.includes(p.name)); if (hit) return { name: hit.name, mix: cleanMix(hit.mix) };
  const one = byId.get(q); if (one) return { name: one.name, mix: { [one.id]: 0.6 } };
  // 名字長的先比（「雨打在窗上」要比「雨」先認）；認到的字拿掉，免得同一段又算成別的
  let rest = q.toLowerCase(); const got = []; for (const [w, id] of SOUNDS.flatMap((s) => [s.name, ...s.words.split(' ')].map((w) => [w.toLowerCase(), s.id])).sort((a, b) => b[0].length - a[0].length)) if (rest.includes(w)) { rest = rest.replace(w, ' '); if (!got.includes(id)) got.push(id); }
  if (!got.length && /雨/.test(q)) got.push('rain'); if (!got.length) return null; const mix = Object.fromEntries(got.slice(0, 5).map((id) => [id, got.length > 1 ? 0.5 : 0.6])); return { name: nameOfMix(mix, mine), mix };
}
