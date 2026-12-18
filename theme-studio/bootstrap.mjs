let studio = null, pending = null, retryTimer = null, leaving = false;
function routeContainer() { return document.getElementById('theme-studio-route'); }
async function sync() {
  if (leaving) return;
  const active = location.hash.startsWith('#/studio');
  if (!active) { if (pending) pending.cancelled = true; if (studio) { const current = studio; studio = null; delete window.__warmthThemeStudio; await current.dispose(); } return; }
  if (studio || pending) return;
  const token = { cancelled: false }; pending = token;
  try {
    let container = routeContainer(), attempts = 0;
    while (!container && attempts++ < 90 && !token.cancelled) { await new Promise(requestAnimationFrame); container = routeContainer(); }
    if (token.cancelled) return;
    if (!container) throw new Error('找不到 /studio route；請重新整理後重試');
    const { mountThemeStudio } = await import('./studio.mjs');
    if (token.cancelled || !location.hash.startsWith('#/studio')) return;
    const instance = await mountThemeStudio(container); if (token.cancelled || !location.hash.startsWith('#/studio')) await instance.dispose(); else {
      studio = instance;
      window.__warmthThemeStudio = instance;
      if (location.hash==='#/studio?art=1') studio.root.querySelector('[data-action="artboards"]')?.click();
    }
  } catch (error) {
    if (token.cancelled) return;
    const container = routeContainer(); if (container) { container.innerHTML = `<section style="position:fixed;inset:0;z-index:9000;display:grid;place-items:center;background:#1e1e24;color:#e0e0e0;font:14px system-ui"><div style="max-width:440px;padding:24px"><h1>Theme Studio 無法啟動</h1><p style="color:#9a9aab">${String(error.message).replace(/[<>&]/g, '')}</p><button id="studio-retry" style="padding:9px 16px">重試</button><button id="studio-back" style="padding:9px 16px;margin-left:8px">返回</button></div></section>`; container.querySelector('#studio-retry').onclick = () => sync(); container.querySelector('#studio-back').onclick = () => { location.hash = '#/me'; }; }
  } finally { if (pending === token) pending = null; if (token.cancelled && location.hash.startsWith('#/studio')) queueMicrotask(sync); }
}
window.addEventListener('hashchange', () => { clearTimeout(retryTimer); retryTimer = setTimeout(sync, 0); });
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', sync, { once: true }); else sync();
export { sync as syncThemeStudioRoute };

// An account-scoped pointer is written only on explicit activation. No
// editor, texture or WebGL code is loaded when restoring an applied theme.
const appearanceKey = 'warmth.theme.active.v1';
let sequence = 0, skinRuntime;
function preference() {
  try { return localStorage.getItem(appearanceKey); } catch { return null; }
}
async function restoreAppearance() {
  const ticket = ++sequence, id = preference();
  const current = () => ticket === sequence && !leaving && globalThis.YWIdn?.isCurrent?.() !== false && id === preference();
  let repo;
  try {
    if (!id) {
      if (!skinRuntime && document.documentElement.hasAttribute('data-warmth-theme'))
        skinRuntime = await import('./runtime-bridge.mjs');
      if (current()) skinRuntime?.restoreSystemSkin();
      return;
    }
    const [runtime,{ThemeRepository},{createOfficialThemes},registry] = await Promise.all([
      import('./runtime-bridge.mjs'), import('./persistence.mjs'), import('./core.mjs'),
      fetch(new URL('../design-system/theme-index.json',import.meta.url)).then(response=>{
        if (!response.ok) throw new Error('registry unavailable');
        return response.json();
      })
    ]);
    if (!current()) return;
    skinRuntime = runtime;
    repo = new ThemeRepository({BroadcastChannel:null});
    const service = new runtime.ActivationService(repo,{themes:createOfficialThemes(registry)});
    await service.recover({onlySaved:true,current:saved=>saved===id && current()});
  } catch (error) {
    if (current()) console.warn('[Theme Studio] 本機主題未能載入，保留系統配色',error.name);
  } finally { repo?.dispose(); }
}
window.addEventListener('storage',e=>{
  if (e.key === appearanceKey || e.key === null) restoreAppearance();
});
window.addEventListener('warmth:skin-applied',()=>{ sequence++; });
document.addEventListener('yw:owner-leaving',()=>{
  leaving=true;
  sequence++;
  if (pending) pending.cancelled=true;
  if (studio) {
    const old=studio;
    studio=null;
    delete window.__warmthThemeStudio;
    old.dispose().catch(()=>{});
  }
  skinRuntime?.restoreSystemSkin();
},{once:true});
restoreAppearance();
