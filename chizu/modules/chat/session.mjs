// 目前這一段對話。側邊面板、手機浮層、全頁對話看到的是同一段。
import { signal } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { Session } from '../../ai/agent.mjs';

export const current = signal(null);
export const ask = signal('');                                                     // 從外面帶進來的一句話：放進輸入框，不會自己送出
export function session() { if (!current.peek()) { const id = settings.peek('ai.chat', null); current.value = new Session(id && store.peek(id) && !store.peek(id).deletedAt ? { id } : { persona: settings.peek('ai.persona', 'chizu'), spaceId: settings.peek('space', null) }); } return current.peek(); }
export function newChat(persona = settings.peek('ai.persona', 'chizu'), temporary = false) { const s = current.peek(); if (s?.busy.peek()) s.stop(); settings.set('ai.persona', persona); settings.set('ai.chat', null); current.value = new Session({ persona, temporary, spaceId: settings.peek('space', null) }); return current.peek(); }
export function openChat(id) { const o = store.peek(id); if (o?.kind !== 'chat' || o.deletedAt || o.secret || o.locked) return; if (current.peek()?.id === id) return current.peek(); current.peek()?.stop(); settings.set('ai.chat', id); current.value = new Session({ id }); return current.peek(); }
// 換助手：已經聊過就開新的一段，才不會把兩個助手的說明混在一起
export function setPersona(id) { const s = session(); if (!s.messages.peek().length) { s.persona.value = id; settings.set('ai.persona', id); return s; } return newChat(id, s.temporary); }
export const keepId = () => { const s = current.peek(); if (s?.id && settings.peek('ai.chat') !== s.id) settings.set('ai.chat', s.id); };
