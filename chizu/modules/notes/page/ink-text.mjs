// 把手寫與圖片裡的字讀出來，接在那一塊的後面。原本的圖和筆跡都留著；圖會送給你選的 AI 服務。
import { toast } from '../../../core/ui.mjs';
import { complete } from '../../../ai/agent.mjs';
import { aiReady, localOnly } from '../../../ai/providers.mjs';
import { mdToBlocks } from '../../../fmt/md.mjs';

const ASK = '把圖片裡的文字（包含手寫）完整抄下來，保留分段與順序，用 Markdown 寫：標題用 #、清單用 -、還沒做的事用 - [ ]。看不清楚的字用（？）標出來。只輸出文字，不要說明；沒有文字就只回「沒有文字」。';
// 筆跡 → 一張白底的圖。筆畫的點可能是 [x, y, 壓力] 或 { x, y }
function drawInk(b) {
  const at = (p) => (Array.isArray(p) ? p : [p.x, p.y]), lines = (b.strokes || []).map((s) => (s.pts || s.points || s.p || (Array.isArray(s) ? s : [])).map(at)).filter((l) => l.length);
  if (!lines.length) return null;
  const xs = lines.flat().map((p) => p[0]), ys = lines.flat().map((p) => p[1]), x0 = Math.min(...xs) - 20, y0 = Math.min(...ys) - 20, w = Math.max(...xs) - x0 + 20, h = Math.max(...ys) - y0 + 20, k = Math.min(3, 1600 / Math.max(w, h)), c = document.createElement('canvas');
  c.width = Math.ceil(w * k); c.height = Math.ceil(h * k);
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.scale(k, k); g.translate(-x0, -y0); g.strokeStyle = '#111'; g.lineWidth = 2.4; g.lineCap = g.lineJoin = 'round';
  for (const l of lines) { g.beginPath(); l.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (l.length === 1) g.lineTo(l[0][0] + 0.1, l[0][1]); g.stroke(); }
  return c.toDataURL('image/png');
}
export async function readImages(note, api) {
  if (localOnly()) return toast('現在是純本機模式，不會把圖送出去。要用的話先到「AI 中心」關掉。');
  if (!aiReady('vision')) return toast('要先有能看圖的 AI。到「AI 中心」連接一個，或登入使用官方芝芝 AI。', { tone: 'warn' });
  const todo = (note.blocks || []).filter((b) => (b.type === 'image' && b.blobId) || b.type === 'ink'), stop = toast(`正在讀 ${todo.length} 張…`, { ms: 120000 }); let got = 0;
  try {
    for (const b of todo) {
      const img = b.type === 'ink' ? drawInk(b) : b.blobId; if (!img) continue;
      const text = await complete({ use: 'vision', images: [img], prompt: ASK, system: '你負責讀出圖片與手寫裡的文字。' });
      if (!text || /^沒有文字/.test(text)) continue;
      api?.insert(mdToBlocks(text, { keepTitle: true }).blocks, b.id); got++;
    }
    stop(); toast(got ? `讀出 ${got} 張的文字了，放在圖的下面` : '沒有讀到文字', { undo: got > 0 });
  } catch (e) { stop(); toast(e.message, { tone: 'bad' }); }
}
