// 範例：一張手畫的小城草圖
import { newPage, withPages } from './data.mjs';
import { townSketch } from './sketch.mjs';

export function addInkSample({ create, at, ids }) {
  const from = at ? new Date(at(-2, '20:15')).getTime() : Date.now() - 2 * 864e5, note = { title: '小城草圖', type: 'ink', tags: ['遊戲'], ...(ids?.game && { links: [{ to: ids.game, rel: '相關' }] }) };
  return create('note', { ...note, ...withPages({ blocks: [] }, [newPage({ paper: 'dot', shape: 'a4', strokes: townSketch(Number.isFinite(from) ? from : Date.now()) })]) });
}
