import { html, rawHtml, useState, useMemo, signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { Search, Chip, Icon, IconBtn, confirm, toast, useMore } from '../../core/ui.mjs';
import { current, openChat, openDraft } from './session.mjs';
import { compose, discardDraft, draftList } from './drafts.mjs';
import { historyKey, historyPages } from './search.mjs';
import { settings } from '../../core/settings.mjs';

export const jump = signal(null);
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

// 草稿不出現在一般搜尋結果。明確選了「草稿」才查尚未送出的文字。
function Pending({ d, close, query }) {
  const { text } = d.data.value;
  const chat = !d.id.startsWith('draft_') && store.get(d.id);
  const index = query ? historyKey(text).indexOf(query) : -1;
  const title = index >= 0 ? excerpt(text, index, query)
    : text.trim().split('\n', 1)[0].slice(0, 60) || '尚未送出的附件';
  const active = current.value && compose(current.value) === d;
  return html`<div class="ch-record" aria-current=${!!active}>
    <button type="button" onClick=${() => { if (!active) (chat ? openChat : openDraft)(d.id); close?.(); }}>
      <${Icon} n="note-pencil" />
      <span>${rawHtml`<b>${title}</b>`}<small><em class="ch-draft">草稿</em>${chat ? chat.title + ' · ' : ''}${fmtAgo(d.at)}</small></span>
    </button>
    <${IconBtn} n="trash" size="s" label="捨棄草稿" onClick=${async () => {
      const original = d.data.peek();
      if (await confirm({ title: '捨棄這份草稿？', text: '未送出的文字和附件將一併移除。', ok: '捨棄' })) {
        if (original !== d.data.peek()) return toast('草稿剛剛有更改，請重新確認。');
        discardDraft(d.id);
      }
    }} />
  </div>`;
}

function excerpt(value, index, text) {
  if (!text) return value.slice(0, 100);
  // 截要頭尾避免剛好切在一對 UTF-16 碼元中間。
  const cut = n => n > 0 && /[\udc00-\udfff]/.test(value[n]) ? n - 1 : n;
  const from = cut(Math.max(0, index - 7)), to = index + text.length;
  return rawHtml`${from ? '…' : ''}${value.slice(from, index)}<mark>${value.slice(index, to)}</mark>${value.slice(to, cut(to + 90))}`;
}

function Matches({ chats, text, saved, dirty, pending, open }) {
  const cur = current.value?.id;
  const read = useMemo(() => historyPages(chats, text, saved), [chats, text, saved]);
  const max = useMemo(() => text || saved ? chats.reduce((n, c) => n + (c.messages?.length || 1), 0) : chats.length, [read]);
  const [limit, more] = useMore(max);
  const page = read(limit);
  if (!page.rows.length && !pending) return html`<p class="cz-dim cz-pad">${text || saved ? '沒有符合的訊息' : '還沒有對話紀錄。'}</p>`;
  return html`${page.rows.map(({ c, m, value, index }) => html`<div class="ch-record" key=${c.id + ':' + (m?.id || '')} aria-current=${c.id === cur}>
    <button type="button" onClick=${() => open(c,m)}>
      <${Icon} n=${m?.saved ? 'bookmark' : c.parentId ? 'git-branch' : 'chat-circle-dots'} />
      <span>${rawHtml`<b>${!m && text ? excerpt(c.title, index, text) : c.title}</b>`}
        ${value ? rawHtml`<small class="ch-excerpt">${excerpt(value, index, text)}</small>`
          : html`<small>${dirty.has(c.id) && html`<em class="ch-draft">草稿</em>`}${fmtAgo(c.updatedAt)}</small>`}
      </span>
    </button>
    ${!m && html`<${IconBtn} n="trash" size="s" label="刪除這段對話" onClick=${() => {
      store.remove(c.id, { label: '刪除對話' });
      toast('對話已刪除', { undo: true });
    }} />`}
  </div>`)}
  ${page.more && more}`;
}

export function History({ close, onOpen }) {
  const [q, set] = useState(''), [filter, toggle] = useState('');
  const text = q.trim(), query = historyKey(text), saved = filter === 'saved';
  const list = store.all('chat'), space = settings.get('space', null);
  const chats = useMemo(() => list.filter(o => !o.locked && !o.secret).sort((a,b) => b.updatedAt.localeCompare(a.updatedAt)), [list]);
  const drafts = current.value?.temporary ? [] : draftList().filter(d => d.spaceId === space);
  const dirty = new Set(drafts.map(d => d.id));
  const writing = filter === 'drafts' && drafts.length > 0;
  const pending = drafts.filter(d => writing
    ? (!query || historyKey(d.data.value.text).includes(query) || historyKey(store.peek(d.id)?.title).includes(query))
    : !text && !saved && d.id.startsWith('draft_')).sort((a,b) => b.at.localeCompare(a.at));
  function open(c, m) {
    if (!openChat(c.id)) return;
    if (m) jump.value = { chat: c.id, id: m.id };
    onOpen?.(c.id);
    close?.();
  }
  return html`<div class="ch-history">
    <${Search} placeholder=${writing ? '搜尋草稿' : '搜尋歷史訊息'} value=${q} onInput=${set} />
    <div class="cz-chips">
      <${Chip} icon="bookmark" on=${saved} onClick=${() => toggle(saved ? '' : 'saved')}>收藏的回答</${Chip}>
      ${drafts.length > 0 && html`<${Chip} icon="note-pencil" on=${writing} onClick=${() => toggle(writing ? '' : 'drafts')}>草稿</${Chip}>`}
    </div>
    <div class="ch-history-list cz-scroll" key=${filter + ':' + text}>
      ${pending.map(d => html`<${Pending} key=${d.id} d=${d} query=${query} close=${close} />`)}
      ${writing ? !pending.length && html`<p class="cz-dim cz-pad">沒有符合的草稿</p>`
        : html`<${Matches} chats=${chats} text=${text} saved=${saved} dirty=${dirty} pending=${pending.length} open=${open} />`}
    </div>
  </div>`;
}
