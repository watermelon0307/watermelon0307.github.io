// 芝芝造物的執行環境。格式與用法見 GENESIS.md。外面只從這裡 import。
import { defineKind } from '../core/registry.mjs';
import { store } from '../core/store.mjs';
import { collectionSource, kindSource } from '../views/source.mjs';
import { APP_KIND } from './kinds.mjs';
import { Runtime } from './runtime.mjs';
import { specOf } from './install.mjs';
import { normalizeApp } from './normalize.mjs';
import { browserUI } from './ui.mjs';

defineKind(APP_KIND); Runtime.sources = { collection: (id) => (id ? collectionSource(id) : null), kind: (k, def) => kindSource(k, def?.filter ? { filter: def.filter } : {}) };

/** 不用畫面也能跑。app：物件、id 或規格。memory:true 時資料只在記憶體，也不會真的連網 */
export function runApp(app, { memory = false, rows, ui, page, params } = {}) { const obj = typeof app === 'string' ? store.peek(app) : app?.kind === 'app' ? app : null, spec = obj ? specOf(obj) : normalizeApp(app).spec; if (!spec) throw new Error('找不到這個應用。'); const rt = new Runtime({ spec, app: obj, memory: memory || !obj, rows, ui: ui || browserUI() }); if (page) rt.show(page, params || {}, { replace: true }); return rt.start(); }

export { APP_KIND };
export { AppRunner } from './runner.mjs';
export { AppScreen } from './screen.mjs';
export { validateApp, checkSpec, errorsOf, itemTables } from './validate.mjs';
export { normalizeApp, readField, readOptions } from './normalize.mjs';
export { installApp, saveSpec, specOf, appTables, exportApp, importApp, dropApp, needsOf, syncTables } from './install.mjs';
export * from './spec.mjs';
export { kit, compOf, propsOf, defaultsOf, makeNode, KIT_GROUPS, TONES, SAMPLE_OPTIONS } from './catalog.mjs';
export { steps, stepOf, makeStep, describeStep, sayCond, STEP_GROUPS } from './steps.mjs';
export { Runtime, quietUI, createForm, needName } from './runtime.mjs';
export { rowView, rowInfo, toPlain, queryRows, toFilter, fieldOf } from './scope.mjs';
export { fakeRows } from './tables.mjs';
export { THEMES, FONT_NAMES, themeAttrs } from './theme.mjs';
export { guide } from './guide.mjs';
export { testsOf, runTest, runTests, checkAccess, canMeasureTouch } from './check.mjs';
export { default as animeApp } from './samples/anime.mjs';
