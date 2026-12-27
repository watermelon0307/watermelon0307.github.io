// 類別與狀態存固定代號，切換介面語言不會改動作品資料。
export const media = [
  ['book', '書籍', 'book-open', 'sea', '頁'],
  ['movie', '電影', 'film', 'strawberry', '分鐘'],
  ['anime', '動畫', 'monitor-play', 'taro', '集'],
  ['comic', '漫畫', 'book-bookmark', 'matcha', '話'],
  ['music', '音樂', 'music', 'caramel', '首'],
  ['game', '遊戲', 'gamepad-2', 'cocoa', '%'],
  ['series', '影集', 'popcorn', 'sea', '集']
].map(([v, label, icon, tone, unit]) => ({ v, label, icon, tone, unit }));
export const states = [
  { v: 'plan', label: '待開始', icon: 'bookmark' },
  { v: 'active', label: '進行中', icon: 'circle-play' },
  { v: 'paused', label: '暫停', icon: 'circle-pause' },
  { v: 'done', label: '已完成', icon: 'circle-check' }
];
export const typeOf = v => media.find(m => m.v === v) || media[0];
export const stateOf = v => states.find(s => s.v === v) || states[0];
const options = list => list.map(({ v, label, tone }) => ({ id: v, name: label, color: tone || 'sea', done: v === 'done' }));
export const fields = [
  { id: 'title', name: '作品名稱', type: 'text' },
  { id: 'media', name: '作品類型', type: 'select', options: options(media), default: 'book' },
  { id: 'status', name: '狀態', type: 'status', options: options(states) },
  { id: 'creator', name: '創作者', type: 'text' },
  { id: 'progress', name: '目前進度', type: 'number' },
  { id: 'total', name: '總數', type: 'number' },
  { id: 'rating', name: '評分', type: 'rating', max: 5 },
  { id: 'favorite', name: '最愛', type: 'check' },
  { id: 'finished', name: '完成日期', type: 'date' },
  { id: 'review', name: '心得', type: 'longtext' },
  { id: 'tags', name: '標籤', type: 'tags' }
];

function integer(value, max, error) {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 0 || n > max) throw new Error(error);
  return n;
}
export function normalize(old, patch, day) {
  const prev = old?.props || {}, input = { media: 'book', status: 'plan', ...prev, ...patch };
  const title = String(patch.title ?? old?.title ?? '').trim();
  if (!title) throw new Error('請先填寫作品名稱');
  const type = typeOf(input.media);
  if (type.v !== input.media || stateOf(input.status).v !== input.status) throw new Error('請重新選擇類型與狀態');
  const count = n => integer(n ?? 0, 9999999, '進度和總數請填 0 到 9999999 的整數');
  const total = type.v === 'game' ? 100 : count(input.total);
  let progress = count(input.progress), status = input.status;
  if (total && progress > total) throw new Error('目前進度不能超過總數');
  // 明確標成完成時補滿進度。編輯進度或補填總數時才自動換狀態。
  if (patch.status === 'done') {
    if (total) progress = total;
  } else if (patch.status === 'plan') {
    progress = 0;
  } else if (prev.status === 'done' && patch.status && total && progress === total) {
    progress = 0;
  } else if (total && progress === total) {
    status = 'done';
  } else if (!patch.status && (progress !== (prev.progress || 0) || total !== (prev.total || 0))) {
    if (status === 'done' || (status === 'plan' && progress)) status = 'active';
  }
  const tags = [...new Set((patch.tags ?? old?.tags ?? []).map(t => t.trim().replace(/^#/, '')).filter(Boolean))];
  const props = { ...prev, media: type.v, status, progress, total,
    creator: String(input.creator ?? '').trim(), review: String(input.review ?? '').trim(),
    rating: integer(input.rating ?? 0, 5, '評分請填 0 到 5 的整數'), favorite: !!input.favorite,
    finished: status === 'done' ? prev.finished || day : null };
  return { title, icon: type.icon, props, tags, cover: patch.cover === undefined ? old?.cover ?? null : patch.cover };
}

export function selectWorks(works, { query = '', media, status, favorite, sort } = {}) {
  const words = query.toLowerCase().trim().split(/\s+/);
  return works.filter(({ title, tags, props: p }) => {
    if ((media && p.media !== media) || (status && p.status !== status) || (favorite != null && !!p.favorite !== favorite)) return false;
    if (!words[0]) return true;
    const text = [title, p.creator, p.review, ...tags].join(' ').toLowerCase();
    return words.every(w => text.includes(w));
  }).sort((a, b) => {
    if (sort === 'title') return a.title.localeCompare(b.title);
    if (sort === 'rating' && a.props.rating !== b.props.rating) return (b.props.rating || 0) - (a.props.rating || 0);
    return b.updatedAt.localeCompare(a.updatedAt) || b.id.localeCompare(a.id);
  });
}
