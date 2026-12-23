// 牆的模板：只是先幫忙畫好幾個區域，貼什麼還是自己決定（純函式）。
import { today, addDays, startOfWeek, fmtShort } from '../../core/time.mjs';
import { newId } from '../../canvas/model.mjs';

const zone = (title, x, y, w, h, more = {}) => ({ id: newId('z'), type: 'zone', x, y, w, h, z: 0, rot: 0, style: {}, data: { title, tint: more.tint || '', ...(more.hint && { hint: more.hint }), ...(more.rule && { rule: more.rule }) } });
const DAYS = ['一', '二', '三', '四', '五', '六', '日'];
export const TEMPLATES = [
  { id: 'blank', name: '空白', icon: 'square-dashed', make: () => ({ zones: [] }) },
  { id: 'brain', name: '腦力激盪', icon: 'lightbulb', make: () => ({ zones: [zone('題目', -300, -130, 600, 260, { tint: '#FFD66B', hint: '把要想的事寫在這裡' }), zone('先收著', -1000, -420, 560, 840, { hint: '想到什麼都先貼' }), zone('可以試', 440, -420, 560, 400, { tint: '#B5CC95' }), zone('以後再說', 440, 20, 560, 400, { tint: '#CFCBC4' })] }) },
  { id: 'week', name: '週計畫', icon: 'calendar-days', make: (day = today()) => { const from = startOfWeek(day); return { zones: [...DAYS.map((d, i) => { const date = addDays(from, i); return zone(`週${d}　${fmtShort(date)}`, i * 276 - 966, -300, 256, 700, { tint: date === day ? '#FFD66B' : i > 4 ? '#A9CBE0' : '', rule: { due: date } }); }), zone('這星期想做，還沒排', -966, 424, 1912, 300, { rule: { due: '' } })] }; } },
  { id: 'retro', name: '回顧', icon: 'arrow-counter-clockwise', make: () => ({ zones: [zone('繼續', -780, -400, 500, 800, { tint: '#B5CC95', hint: '這樣做很好' }), zone('停止', -250, -400, 500, 800, { tint: '#F2B5BC', hint: '不想再這樣' }), zone('開始', 280, -400, 500, 800, { tint: '#A9CBE0', hint: '下次想試試' })] }) },
  { id: 'swot', name: 'SWOT', icon: 'grid-four', make: () => ({ zones: [zone('優勢', -620, -460, 600, 440, { tint: '#B5CC95', hint: '我們做得好的' }), zone('弱點', 20, -460, 600, 440, { tint: '#F2B5BC', hint: '還不夠好的' }), zone('機會', -620, 20, 600, 440, { tint: '#A9CBE0', hint: '外面有什麼可以用' }), zone('威脅', 20, 20, 600, 440, { tint: '#FFD66B', hint: '要小心什麼' })] }) },
  { id: 'mood', name: '心情', icon: 'smiley', make: () => ({ zones: [['開心的事', '#FFD66B'], ['謝謝', '#F2B5BC'], ['累的事', '#B8B0DF'], ['想放下的', '#CFCBC4']].map(([t, tint], i) => zone(t, i * 484 - 958, -320, 460, 640, { tint })) }) }
];
export const templateOf = (id) => TEMPLATES.find((t) => t.id === id) || TEMPLATES[0];
