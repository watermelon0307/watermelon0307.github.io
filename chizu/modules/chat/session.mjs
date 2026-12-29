// 目前這一段對話。側邊面板、手機浮層、全頁對話看到的是同一段。
import { signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { Session } from '../../ai/agent.mjs';
import { waitForTools } from '../../shell/state.mjs';
import { compose, keepDraft, pendingDraft, readable } from './drafts.mjs';
import { me } from '../../core/account.mjs';

// 聊天視窗可以先打字。使用者送出的原文會先顯示，工具到齊後才分辨是收支、手帳或其他指令。
function create(options) {
  const owner = me.peek().id;
  return new Session({ ...options, prepare: async (signal, direct, readName) => {
    const ready = direct || await waitForTools(signal, readName);
    return ready && owner === me.peek().id;
  } });
}

export const current = signal(null);
export const ask = signal('');                                                     // 從外面帶進來的一句話：放進輸入框，不會自己送出
function select(options, pendingId) {
  current.peek()?.stop();
  const s = create(options);
  compose(s, pendingId);
  current.value = s;
  return s;
}
export function session() {
  if (current.peek()) return current.peek();
  const id = settings.peek('ai.chat');
  if (id && readable(store.peek(id))) return select({ id });
  const draft = !id && pendingDraft();
  if (draft && draft.spaceId === settings.peek('space', null)) return select({ persona: draft.persona, spaceId: draft.spaceId }, draft.id);
  return select({ persona: settings.peek('ai.persona', 'chizu'), spaceId: settings.peek('space', null) });
}
// 從其他分頁、垃圾桶或搜尋結果移除目前對話時，也要立即停止，捨棄舊操作的權限。
store.on(() => {
  const s = current.peek();
  if (!s?.id || readable(store.peek(s.id))) return;
  s.stop();
  if (settings.peek('ai.chat') === s.id) settings.set('ai.chat', null);
  current.value = null;
});

let previous = null;
export function endTemporary() {
  const s = previous;
  previous = null;
  if (!current.peek()?.temporary) return current.peek();
  current.peek().stop();
  if (!s || (s.id && !readable(store.peek(s.id))) || s.spaceId !== settings.peek('space', null)) return newChat();
  current.value = s;
  return s;
}
export function newChat(persona = settings.peek('ai.persona', 'chizu'), temporary = false) {
  if (temporary && !current.peek()?.temporary) previous = current.peek();
  else if (!temporary) previous = null;
  // 臨時對話不更改重開時要回到的紀錄。
  if (!temporary) {
    settings.set('ai.persona', persona);
    settings.set('ai.chat', null);
  }
  return select({ persona, temporary, spaceId: settings.peek('space', null) });
}
export function openChat(id) {
  if (!readable(store.peek(id))) return;
  if (current.peek()?.id === id) return current.peek();
  settings.set('ai.chat', id);
  return select({ id });
}
export function openDraft(id) {
  const d = pendingDraft(id);
  if (!d || d.spaceId !== settings.peek('space', null)) return;
  settings.set('ai.chat', null);
  return select({ persona: d.persona, spaceId: d.spaceId }, d.id);
}
// 換助手：已經聊過就開新的一段，才不會把兩個助手的說明混在一起
export function setPersona(id) { const s = session(); if (!s.messages.peek().length) { s.persona.value = id; if (!s.temporary) settings.set('ai.persona', id); return s; } return newChat(id, s.temporary); }
export const keepId = () => {
  const s = current.peek();
  if (!s?.id || s.temporary) return;
  keepDraft(s);
  if (settings.peek('ai.chat') !== s.id) settings.set('ai.chat', s.id);
};
