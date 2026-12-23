// 組流程用的工作台：加節點、記住下一步要接在誰後面、手上有哪些材料。分支用 fork 開一張小的，節點仍放在同一條流程裡。
import { nodeType, defaultsOf } from '../registry.mjs';

// 這些字在 {{…}} 裡有別的意思，不能拿來當節點的代號
const TAKEN = ['trigger', 'vars', 'item', 'index', 'user', 'env', 'list', 'count', 'first', 'last', 'text', 'time', 'date', 'json', 'limit', 'default', 'number', 'sort', 'sum', 'join', 'secret', 'error', 'unique', 'reverse', 'lower', 'upper', 'trim'];

export function bench(ctx) {
  const used = new Set(TAKEN), free = (id) => { let x = id, i = 2; while (used.has(x)) x = id + i++; used.add(x); return x; };
  const root = { ctx, nodes: [], notes: [], asks: [], hints: [], subject: null, answers: {} };
  return { ...table(root, []), root, free };
  function table(r, tail) {
    return {
      root: r, ctx, free, tail, parts: [], sections: [], ends: [], extra: [], made: null, title: '',
      /** 加一步；沒有這種節點（這台還做不到）時回 null。after 不寫就接在目前的後面 */
      add(type, { id, name, params = {}, after = this.tail, onError, parent = null } = {}) {
        const def = nodeType(type); if (!def) return null;
        const clean = Object.fromEntries(Object.entries(params).filter(([, v]) => v !== undefined && v !== null));
        const node = { id: free(id || type.split('.').pop().replace(/[^a-z0-9_]/g, '')), type, name: name || def.name, params: { ...defaultsOf(def), ...clean }, dependsOn: [...after], parent, onError: { mode: 'stop', retries: def.level === 'external' ? 1 : 0, ...onError } };
        r.nodes.push(node); return node.id;
      },
      /** 加一步，並讓後面的步驟接在它後面 */
      then(type, opt) { this.settle(); const id = this.add(type, opt); if (id) this.tail = [id]; return id; },
      /** 同一份原文可以同時拿去摘要、出題、找標籤：各自接在原文後面，互相不用等。next 是拿它的結果接著做的那一步 */
      aside(type, opt, next) { const id = this.add(type, { ...opt, after: this.tail }); if (!id) return null; this.ends.push(id); if (next) this.extra.push({ from: id, ...next(id) }); return id; },
      /** 後面的步驟要等前面分頭做的都好了 */
      settle() { if (this.ends.length) { this.tail = [...new Set(this.ends)]; this.ends = []; } return this.tail; },
      named(t) { if (!this.title) this.title = t; else if (!this.title.includes(t) && this.title.length + t.length < 12) this.title += '與' + t; },
      node: (id) => r.nodes.find((n) => n.id === id),
      note(text) { if (text && !r.notes.includes(text)) r.notes.push(text); },
      ask(q) { if (q && !r.asks.some((x) => x.id === q.id)) r.asks.push(q); },
      fork(from) { const t = table(r, [].concat(from)); t.parts = this.parts.slice(); return t; }
    };
  }
}

// ---------- 內容 ----------
/** 好幾份材料排在一起，每份前面寫是什麼；只有一份就不用標題 */
export const joinParts = (parts, mark = (l) => `【${l}】`) => (parts.length === 1 ? parts[0].text : parts.map((p) => `${mark(p.label)}\n${p.text}`).join('\n\n'));
export const joinSections = (list) => (list.length === 1 ? list[0].text : list.map((s) => `## ${s.title}\n${s.text}`).join('\n\n'));
/** 現在手上的內容：處理過就用處理的結果，沒有就是原本的材料；都沒有時用觸發器帶來的 */
export function contentOf(b) {
  if (b.sections.length) return joinSections(b.sections);
  if (b.parts.length) return joinParts(b.parts);
  return b.root.subject?.text || '';
}
