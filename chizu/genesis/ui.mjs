// 應用跟外面打交道的方式（瀏覽器版）：通知、確認、連網、檔案、AI。runtime.mjs 只認這一組函式。
import '../core/lib.mjs';
import { settings } from '../core/settings.mjs';
import { toast, confirm, prompt, copyText, download, pickFiles } from '../core/ui.mjs';
import { needName } from './runtime.mjs';

const safe = (u) => /^(https?:|mailto:|tel:)/i.test(u);
export function browserUI({ root } = {}) {
  return {
    toast, confirm: (o) => confirm({ cancel: '取消', ...o, ok: o.ok || '確定' }), ask: ({ title, value, placeholder }) => prompt({ title, value: String(value ?? ''), placeholder, ok: '確定' }),
    async push({ title, body }) { const n = await import('../core/notify.mjs'); if (n.permission.peek() !== 'granted' && (await n.askPermission()) !== 'granted') return toast(n.whyNot() || '沒有打開通知，所以只顯示在畫面上。', { tone: 'warn' }); return n.show({ title, body, tag: 'genesis' }); },
    allow: (id, app) => confirm({ title: `讓「${app.title}」${needName(id)}？`, text: id.startsWith('net:') ? '它會把這一步寫的內容送到那個網站。只會問這一次，到應用設定可以收回。' : id === 'ai' ? '會用你的 AI 額度，送出去的只有這一步寫的內容。' : '只會問這一次，到應用設定可以收回。', ok: '允許', cancel: '不要', icon: id.startsWith('net:') ? 'globe' : id === 'ai' ? 'sparkle' : 'shield-check' }),
    url(u) { const url = /^www\./.test(u) ? 'https://' + u : u; if (!safe(url)) return toast('這個網址打不開，要用 https:// 開頭。', { tone: 'warn' }); if (/^(mailto|tel):/i.test(url)) return void location.assign(url); window.open(url, '_blank', 'noopener,noreferrer'); },
    async copy(t) { toast((await copyText(t)) ? '已複製' : '複製不了，請自己選取後複製', {}); },
    async share({ text, url }) { if (navigator.share) { try { await navigator.share({ text, url }); } catch { /* 使用者取消 */ } return; } await copyText([text, url].filter(Boolean).join('\n')); toast('這個瀏覽器不能直接分享，已經複製起來了'); },
    async speak(t, own) { const m = await import('../core/speech.mjs'); if (!m.canSpeak()) return toast('這個瀏覽器不會念字'); m.speak(t, { id: 'genesis', ...(own?.voice ? { voice: own.voice } : null), ...(own?.rate ? { rate: own.rate } : null) }); }, async sound(name) { const m = await import('../core/sound.mjs'); m.play({ tap: 'tap', bell: 'remind' }[name] || 'done', { force: true }); },
    wait: (s) => new Promise((r) => setTimeout(r, s * 1000)), top: () => root?.current?.querySelector('.gn-body')?.scrollTo({ top: 0, behavior: 'smooth' }),
    async pick({ accept, text }) { const files = await pickFiles({ accept, multiple: !text }); if (!files.length) return []; if (text) return [await files[0].text()]; const { keepFiles } = await import('../views/cell.mjs'); return keepFiles(files); },
    save: (name, content) => download(content, name, 'text/plain;charset=utf-8'),
    async exportTable(source, format) { const m = await import('../views/io.mjs'), { defaultView } = await import('../views/source.mjs'); await m.exportView(source, defaultView(source, 'table'), format, { all: true }); }, async importTable(source) { const m = await import('../views/io.mjs'); await m.importInto(source); },
    async http({ url, method, headers, query, body, as, connection }) { const m = await import('../connect/index.mjs'); try { const r = connection ? await m.requestWith(connection, { url, method, headers, query, json: body, as }) : await m.request(url, { method, headers: body === undefined ? headers : { 'content-type': 'application/json', ...headers }, query, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body), as }); return r.data; } catch (e) { throw new Error([e.message, ...(e.steps || []).slice(0, 1)].filter(Boolean).join(' ')); } },
    async ai({ prompt: text, json, system, images, onText, own }) { const [m, b] = await Promise.all([import('../ai/agent.mjs'), import('./brain.mjs')]), use = json ? 'extract' : 'write', { provider, heat, trouble } = b.modelFor(own, { use, text, images }); if (!provider && b.modeOf(own) === 'pick') throw new Error(`${trouble}到應用設定的「助手」換一個。`); try { const r = await m.complete({ prompt: json ? `${text}\n\n只回傳這個格式的 JSON，不要別的字：\n${JSON.stringify(json)}` : text, system: system || '用繁體中文（台灣）回答，直接給結果，不要客套話。', use, json: !!json, images, onText, provider, heat }); return r; } catch (e) { throw new Error(e.code === 'none' ? '還沒有設定 AI。到「設定 → AI」接好之後就能用。' : e.message); } },
    async flow(id, data) { const m = await import('../flow/index.mjs'); return m.runFlow(id, { mode: 'normal', source: 'app', data }); },
    async code(code, input) { const { runSandboxed } = await import('../core/sandbox.mjs'), r = await runSandboxed(code, { input, timeout: 5000 }); if (!r.ok) throw new Error(`程式出錯：${r.error.message}${r.error.line ? `（第 ${r.error.line} 行）` : ''}`); return r.value; }
  };
}
export const userName = () => settings.get('me.name', '') || '你';
