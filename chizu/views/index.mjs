// 資料視圖：任何一種資料（待辦、日程、筆記、專案、資料庫的每一筆…）都能用同一套視圖看。用法見 VIEWS.md。
import { loadCSS } from '../core/ui.mjs';
if (typeof document !== 'undefined') loadCSS(new URL('./views.css', import.meta.url).href);

export { DataView, loadView } from './dataview.mjs';
export { ViewHost } from './host.mjs';
export { collectionSource, kindSource, defaultView, shownFields } from './source.mjs';
export { defineView, viewInfo, viewList, viewTypes, NEEDS } from './registry.mjs';
export { applyView, groupsOf, regroupValue, sortItems, describeRule, opsFor, opInfo, countRules, ruleReady } from './filter.mjs';
export { TYPES, typeInfo, iconFor, newField, newOption, statusOptions, toText, toExport, fromText, inferType, guessType, isEmpty, isErr, isComputed, isReadonly, isDone, optionOf, normalize, convertColumn, statsFor, statOf, TONES, TONE_NAMES } from './fields.mjs';
export { Cell, Value, Opt, Meta, editValue, picsOf, keepFiles, toneProps } from './cell.mjs';
export { FieldForm, openRecord, recordMenu } from './form.mjs';
export { FieldEditor, editField, headMenu, relationTargets } from './fieldedit.mjs';
export { GroupHead, GroupName, NeedField, foldGroup, viewState, valuesFromFilter } from './parts.mjs';
export { exportView, readTable, importInto, ImportTable } from './io.mjs';
