import { html, rawHtml, useState, signal, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { Search, Chip, Icon, IconBtn, toast, useMore } from '../../core/ui.mjs';
import { current, newChat, openChat } from './session.mjs';

const jump = signal(null);
const body = m => m.text || (m.parts || []).map(p => p.text || p.message || '').join(' ');
export function useJump(s, box, stick) {
  const target = jump.value;
  useEffect(() => {
    if (!target || target.chat !== s.id) return;
    const el = [...box.current.querySelectorAll('[data-msg]')].find(n => n.dataset.msg === target.id);
    jump.value = null;
    if (!el) return;
    stick.current = false;
    el.scrollIntoView({ block: 'center' });
    el.classList.add('ch-hit');
    setTimeout(() => el.classList.remove('ch-hit'), 2000);
  }, [target, s]);
}
export function mark(s, m) {
  if (!s.id || !s.save) return;
  const messages = s.messages.peek().map(x => x.id === m.id ? { ...x, saved: !x.saved } : x);
  s.messages.value = messages;
  store.update(s.id, { messages }, { undo: false });
}
export function fork(s, m) {
  const index = s.messages.peek().findIndex(x => x.id === m.id);
  if (index < 0 || !s.save || s.busy.peek()) return;
  const parent = store.peek(s.id);
  if (!parent || parent.deletedAt) return;
  // 只複製已發生的內容，不移交工具的復原權限、核准卡或重試指令。
  const messages = s.messages.peek().slice(0, index + 1).map(({ calls, saved, parts, ...x }) => ({
    ...x, ...(parts && { parts: parts.map(({ undoId, args, preview, ...p }) => p) })
  }));
  const child = store.create('chat', { title: '分支・' + parent.title, parentId: s.id, forkAt: m.id, messages,
    persona: s.persona.peek(), spaceId: s.spaceId }, { undo: false });
  openChat(child.id);
  toast('已建立對話分支');
}

export function History({ close, onOpen }) {
  const [q, set] = useState(''), [saved, toggle] = useState(false);
  const text = q.trim().toLowerCase(), cur = current.value?.id;
  const chats = store.all('chat').filter(o => !o.locked && !o.secret).sort((a,b) => b.updatedAt.localeCompare(a.updatedAt));
  const results = chats.flatMap(c => {
    if (!text && !saved) return [{ c }];
    const matches = (c.messages || []).filter(m => (!saved || m.saved) && body(m).toLowerCase().includes(text));
    if (!saved && !matches.length && c.title.toLowerCase().includes(text)) return [{ c }];
    return matches.map(m => {
      const value = body(m), at = Math.max(0, value.toLowerCase().indexOf(text) - 28);
      return { c, m, snippet: (at ? '…' : '') + value.slice(at, at + 140) };
    });
  });
  const [limit, more] = useMore(results.length);
  function open(c, m) {
    openChat(c.id);
    if (m) jump.value = { chat: c.id, id: m.id };
    onOpen?.(c.id);
    close?.();
  }
  return html`<div class="ch-history">
    <${Search} placeholder="搜尋歷史訊息" value=${q} onInput=${set} />
    <${Chip} icon="bookmark" on=${saved} onClick=${() => toggle(!saved)}>收藏的回答</${Chip}>
    ${!results.length && html`<p class="cz-dim cz-pad">${text || saved ? '沒有符合的訊息' : '還沒有對話紀錄。'}</p>`}
    ${results.slice(0,limit).map(({ c, m, snippet }) => html`<div class="ch-record" key=${c.id + (m?.id || '')} aria-current=${c.id === cur}>
      <button type="button" onClick=${() => open(c,m)}>
        <${Icon} n=${m?.saved ? 'bookmark' : c.parentId ? 'git-branch' : 'chat-circle-dots'} />
        <span>${rawHtml`<b>${c.title}</b>`}${snippet ? rawHtml`<small>${snippet}</small>` : html`<small>${fmtAgo(c.updatedAt)}</small>`}</span>
      </button>
      ${!m && html`<${IconBtn} n="trash" size="s" label="刪除這段對話" onClick=${() => {
        store.remove(c.id, { label: '刪除對話' });
        if (c.id === cur) newChat();
        toast('對話已刪除', { undo: true });
      }} />`}
    </div>`)}
    ${more}
  </div>`;
}
