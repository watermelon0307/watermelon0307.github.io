import { createSafeDocument, resolveTheme, compileTheme, validateDocument, safeClone } from './core.mjs';
export class ActivationError extends Error { constructor(code, message, cause) { super(message); this.name = 'ActivationError'; this.code = code; this.cause = cause; } }
const originalSkins = new WeakMap();
export function restoreSystemSkin(target = globalThis.document?.documentElement) {
  const restore=originalSkins.get(target);
  if (!restore) return;
  restore();
  originalSkins.delete(target);
}
globalThis.document?.addEventListener('yw:owner-leaving',()=>restoreSystemSkin(),{once:true});
export function applyCompiledTheme(compiled, target = globalThis.document?.documentElement, { themeId = null, mode = null } = {}) {
  if (!target?.style) throw new ActivationError('NO_TARGET', '沒有可套用主題的 DOM root');
  if (target.getAttribute) {
    if (!originalSkins.has(target)) originalSkins.set(target,captureSkin(target,compiled));
    else originalSkins.get(target).remember(compiled);
  }
  const previous = target.__warmthThemeVariables || [];
  for (const key of previous) if (!Object.hasOwn(compiled.variables, key)) target.style.removeProperty(key);
  for (const [key, value] of Object.entries(compiled.variables)) {
    if (target.style.getPropertyValue?.(key) !== String(value)) target.style.setProperty(key, value);
  }
  target.__warmthThemeVariables = Object.keys(compiled.variables);
  if (themeId && target.dataset.warmthTheme !== themeId) target.dataset.warmthTheme = themeId;
  if (mode && target.dataset.warmthMode !== mode) target.dataset.warmthMode = mode;
  return Object.keys(compiled.variables).length;
}
// Remember only the inline properties this activation can change. A failed
// first activation must also restore the original skin and unrelated styles.
function captureSkin(target, compiled) {
  const prior=target.__warmthThemeVariables;
  const styles=new Map();
  const remember=c=>{
    for(const k of [...(prior||[]), ...Object.keys(c.variables)]) {
      if (!styles.has(k)) styles.set(k,[target.style.getPropertyValue(k),target.style.getPropertyPriority(k)]);
    }
  };
  remember(compiled);
  const attrs=['data-warmth-theme','data-warmth-mode'].map(k=>[k,target.getAttribute(k)]);
  const restore = () => {
    for(const [key,[value,priority]] of styles) {
      if (value) target.style.setProperty(key,value,priority);
      else target.style.removeProperty(key);
    }
    for(const [key,value] of attrs) {
      if(value===null) target.removeAttribute(key); else target.setAttribute(key,value);
    }
    if (prior) target.__warmthThemeVariables=prior; else delete target.__warmthThemeVariables;
  };
  restore.remember=remember;
  return restore;
}
export class ActivationService {
  constructor(repository, { themes = {}, apply = applyCompiledTheme, healthCheck = null, context = { app: 'warmth' } } = {}) {
    this.repository = repository; this.themes = themes; this.apply = apply; this.healthCheck = healthCheck; this.context = context; this.queue = Promise.resolve(); this.controller = null; this.active = null;
  }
  async prepare(document, activationId, signal, mode = this.context.mode) {
    if (signal?.aborted) throw new ActivationError('ABORTED', '啟用已被較新的請求取代');
    const report = validateDocument(document, { themes: this.themes }); if (!report.valid) throw new ActivationError('VALIDATION', '主題驗證失敗');
    const resolved = resolveTheme(document, { ...this.context, mode, themeRevision: document.revision }, { themes: this.themes });
    if (resolved.diagnostics.some(item => item.severity === 'error')) throw new ActivationError('RESOLVE', '主題解析失敗');
    const compiled = compileTheme(resolved); if (signal?.aborted) throw new ActivationError('ABORTED', '啟用已取消');
    return { activationId, document: safeClone(document), resolved, compiled };
  }
  activate(document, { mode = this.context.mode } = {}) {
    this.controller?.abort(); const controller = new AbortController(); this.controller = controller;
    const activationId = crypto.randomUUID?.() || `activation-${Date.now()}-${Math.random()}`;
    const run = async () => {
      if (controller.signal.aborted) throw new ActivationError('ABORTED', '啟用已取消');
      const prepared = await this.prepare(document, activationId, controller.signal, mode);
      const previous = await this.repository.getSetting('active');
      if (controller.signal.aborted) throw new ActivationError('ABORTED', '啟用已取消');
      await this.repository.saveSetting('pending', { activationId, startedAt: new Date().toISOString() });
      let restore, appliedVariables;
      const target=globalThis.document?.documentElement;
      const hadSkin=target && originalSkins.has(target);
      try {
        if (controller.signal.aborted) throw new ActivationError('ABORTED', '啟用已取消');
        if (this.apply === applyCompiledTheme && globalThis.document?.documentElement)
          restore = captureSkin(globalThis.document.documentElement, prepared.compiled);
        const application = this.apply(prepared.compiled, undefined, { themeId: document.id, mode: prepared.resolved.mode });
        if (restore) appliedVariables = target.__warmthThemeVariables;
        await application;
        if (this.healthCheck && !await this.healthCheck(prepared)) throw new ActivationError('HEALTH_CHECK', '主題健康檢查失敗');
        if (controller.signal.aborted) throw new ActivationError('ABORTED', '啟用已取消');
        const active = { document: prepared.document, mode: prepared.resolved.mode, activationId, activatedAt: new Date().toISOString() };
        await this.repository.commitActivation({ activationId, active, lastKnownGood: active, signal: controller.signal });
        this.active = active;
        return active;
      } catch (error) {
        // The active record and its last-known-good copy commit atomically.
        // Rewriting them here would clobber a concurrent tab's success.
        try {
          if (restore) {
            // A storage event may already have applied the winning theme.
            // Only undo the exact set of variables owned by this request.
            if (!appliedVariables || appliedVariables === target.__warmthThemeVariables) {
              if (globalThis.YWIdn?.isCurrent?.() !== false) restore();
              if (!hadSkin) originalSkins.delete(target);
            }
          }
          else if (this.apply !== applyCompiledTheme) {
            const fallback = await this.prepare(previous?.document || createSafeDocument(), previous?.activationId, null, previous?.mode);
            await this.apply(fallback.compiled, undefined, { themeId: fallback.document.id, mode: fallback.resolved.mode });
          }
        } catch (rollbackError) {
          throw new ActivationError('ROLLBACK_FAILED', '啟用及還原均失敗：'+rollbackError.message, error);
        } finally {
          await this.repository.discardActivation?.(activationId);
        }
        throw error;
      }
    };
    this.queue = this.queue.then(run, run); return this.queue;
  }
  async recover({ onlySaved = false, current = () => true } = {}) {
    // Reading the last committed record never claims or clears an in-flight
    // activation in another window. A new attempt can replace an orphan marker.
    const lkg = await this.repository.getSetting('lastKnownGood');
    if (!lkg?.document && onlySaved) return null;
    const document = lkg?.document || createSafeDocument();
    const prepared = await this.prepare(document, lkg?.activationId || 'safe-recovery', null, lkg?.mode);
    if (!current(lkg?.activationId)) return null;
    await this.apply(prepared.compiled, undefined, { themeId: document.id, mode: prepared.resolved.mode });
    this.active = lkg || { document: prepared.document, mode: prepared.resolved.mode, activationId: 'safe-recovery', activatedAt: new Date().toISOString() };
    return this.active;
  }
}
