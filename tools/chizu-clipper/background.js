// 芝芝剪藏的背景程式。內容先放在這個瀏覽器裡，等芝芝的頁面來拿；不會傳到任何伺服器。
// 芝芝的網址。從芝芝下載的 zip 會自動換成你在用的那個站
const HOME = 'https://watermelon0307.github.io/chizu/', ORIGIN = new URL(HOME).origin;
const MAX_QUEUE = 200, hot = chrome.storage.session, disk = chrome.storage.local, newKey = () => crypto.randomUUID().slice(0, 13);

const inject = async (tabId, file) => (await chrome.scripting.executeScript({ target: { tabId }, files: [file] }))[0]?.result;
/** 打不進去的頁面（瀏覽器自己的頁面、商店）說清楚 */
async function grab(tab) { try { const page = await inject(tab.id, 'grab.js'); if (page) return page; } catch (e) { console.warn(e); } throw new Error('這一頁不能剪。瀏覽器自己的頁面、擴充功能商店都不開放。'); }
const openHome = (path) => chrome.tabs.create({ url: `${HOME}#/clipper${path}${path.includes('?') ? '&' : '?'}ext=${chrome.runtime.id}` });

/** 把內容放在這裡，打開芝芝的「剪這一頁」來拿 */
async function hand(tab, page) { const key = newKey(); await dropOld(); await hot.set({ ['grab:' + key]: { ...page, tabId: tab.id, at: Date.now() } }); await openHome('/catch?key=' + key); }
async function dropOld() { const all = await hot.get(null), old = Object.keys(all).filter((k) => k.startsWith('grab:') && Date.now() - all[k].at > 600000); if (old.length) await hot.remove(old); }

// ---------- 稍後讀：先排隊，打開芝芝時一次收 ----------
const queue = async () => (await disk.get('queue')).queue || [];
async function badge() { const n = (await queue()).length; await chrome.action.setBadgeText({ text: n ? String(n) : '' }); await chrome.action.setBadgeBackgroundColor({ color: '#8a6a3a' }); }
async function addQueue(item) {
  const list = (await queue()).filter((x) => item.tabs || x.url !== item.url).slice(-(MAX_QUEUE - 1)), it = { id: newKey(), at: Date.now(), ...item };
  try { await disk.set({ queue: [...list, it] }); } catch { await disk.set({ queue: [...list, { ...it, html: '' }] }); }              // 放不下就只留網址
  await badge(); return list.length + 1;
}

// ---------- 截圖 ----------
async function shoot(windowId) { const png = await chrome.tabs.captureVisibleTab(windowId, { format: 'png' }); return png.length < 5e6 ? png : chrome.tabs.captureVisibleTab(windowId, { format: 'jpeg', quality: 92 }); }
async function crop(dataUrl, r) {
  const img = await createImageBitmap(await (await fetch(dataUrl)).blob()), k = img.width / r.vw, w = Math.max(1, Math.round(r.w * k)), h = Math.max(1, Math.round(r.h * k)), c = new OffscreenCanvas(w, h); c.getContext('2d').drawImage(img, Math.round(r.x * k), Math.round(r.y * k), w, h, 0, 0, w, h);
  const bytes = new Uint8Array(await (await c.convertToBlob({ type: 'image/png' })).arrayBuffer()); let s = ''; for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768)); return 'data:image/png;base64,' + btoa(s);
}
async function bestTab(id) { if (id) return chrome.tabs.get(id); const [t] = await chrome.tabs.query({ active: true, currentWindow: true }); return t; }

const DO = {
  async page(tab) { const p = await grab(tab); await hand(tab, { ...p, selection: '' }); },
  async part(tab) { const p = await grab(tab); if (!p.selection) throw new Error('還沒選取。先在頁面上選一段，再按一次。'); await hand(tab, p); },
  async later(tab) { const p = await grab(tab); return { count: await addQueue({ url: p.url, title: p.title, html: p.html.slice(0, 2e6) }) }; },
  async mark(tab) { await inject(tab.id, 'marker.js'); },
  async shot(tab) { const shot = await shoot(tab.windowId); await hand(tab, { url: tab.url, title: tab.title, shot }); },
  async crop(tab) { await inject(tab.id, 'crop.js'); },
  async tabs(tab) { const list = await chrome.tabs.query({ windowId: tab.windowId }), tabs = list.filter((t) => /^https?:/.test(t.url || '') && !t.url.startsWith(HOME)).map((t) => ({ url: t.url, title: t.title || '' })); if (!tabs.length) throw new Error('這個視窗沒有可以存的分頁。'); const d = new Date(); await addQueue({ tabs, title: `${d.getMonth() + 1} 月 ${d.getDate()} 日的分頁` }); await openHome('?pull=tabs'); },
  async open() { await openHome('?pull=1'); }
};
const answer = (fn, reply) => { fn().then((r) => reply(r || { ok: true }), (e) => reply({ error: e.message || '沒有做成，再試一次。' })); return true; };

// 自己人：小視窗、畫線與框選
chrome.runtime.onMessage.addListener((m, from, reply) => {
  if (m.type === 'do' && DO[m.what]) return answer(async () => DO[m.what](await bestTab(m.tabId)), reply);
  if (m.type === 'marks') return answer(async () => { const p = await grab(from.tab); await hand(from.tab, { ...p, selection: '', marks: m.marks }); }, reply);
  if (m.type === 'cropped') return answer(async () => { const shot = await crop(await shoot(from.tab.windowId), m.rect); await hand(from.tab, { url: m.url, title: m.title, shot }); }, reply);
  return false;
});
chrome.commands.onCommand.addListener(async (name, tab) => { if (name !== 'later' || !tab) return; try { await DO.later(tab); } catch { await chrome.action.setBadgeText({ text: '!', tabId: tab.id }); } });

// 芝芝的頁面：只回答自己那個網址來的
chrome.runtime.onMessageExternal.addListener((m, from, reply) => {
  let ok = false; try { ok = new URL(from.url || from.origin).origin === ORIGIN; } catch { /* 看不出是誰就不理 */ } if (!ok) { reply({ error: '不是芝芝的網頁' }); return false; }
  const kept = async () => { const v = (await hot.get('grab:' + m.key))['grab:' + m.key]; if (!v) throw new Error('放太久，已經清掉了。回到那一頁再剪一次。'); return v; };
  if (m.type === 'take') return answer(async () => { const { tabId, ...page } = await kept(); return page; }, reply);
  if (m.type === 'image') return answer(async () => { const v = await kept(); if (!(v.images || []).includes(m.url)) throw new Error('不是那一頁的圖'); const [r] = await chrome.scripting.executeScript({ target: { tabId: v.tabId }, args: [m.url], func: async (u) => { try { const b = await (await fetch(u)).blob(); return await new Promise((done) => { const f = new FileReader(); f.onload = () => done(f.result); f.onerror = () => done(''); f.readAsDataURL(b); }); } catch { return ''; } } }); return { data: r?.result || '' }; }, reply);
  if (m.type === 'count') return answer(async () => ({ count: (await queue()).length }), reply);
  if (m.type === 'queue') return answer(async () => ({ items: await queue() }), reply);
  if (m.type === 'clear') return answer(async () => { const gone = new Set(m.ids || []); await disk.set({ queue: (await queue()).filter((x) => !gone.has(x.id)) }); await badge(); return { ok: true }; }, reply);
  reply({ error: '看不懂這個要求' }); return false;
});
chrome.runtime.onInstalled.addListener(badge); chrome.runtime.onStartup.addListener(badge);
