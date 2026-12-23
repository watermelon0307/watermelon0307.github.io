// 視圖引擎的入口。用法見 VIEWS.md。
import { loadCSS } from '../core/ui.mjs';
loadCSS(new URL('./views.css', import.meta.url).href);
export { DataView, ViewHost, BatchBar, exportMenu, copyItems, preload } from './host.mjs';
export { collectionSource, kindSource, listSource, defaultView, newRecord, writeRecord, viewId, live, TITLE } from './source.mjs';
export { applyView, sortItems, compileFilter, groupItems, seedValues, newRule, ruleReady, countRules, calc, calcText, calcsOf, opsOf, shift, shiftDay } from './filter.mjs';
export { defineView, viewTypes, viewInfo } from './registry.mjs';
export { FIELD_TYPES, typeInfo, fieldIcon, newField, newOption, newId, optionOf, textOf, parseValue, isEmpty, kindOf, isDate, isNumber, isLink, hasOptions, editable, numText, dateText, dayOf, timeIn, PALETTE } from './fields.mjs';
export { Cell, Show, Tag, Linked, editValue, saveFiles, fileOf, toneOf } from './cell.mjs';
export { FieldForm, FieldEditor, addField, editField, dropField, convertField, saveField, TypeList } from './form.mjs';
export { Card, Facts, GroupHead, colorOf, coverOf, doneField, isDone } from './card.mjs';
export { Toolbar, Chips, FilterBox, SortBox, GroupBox, FieldsBox, LayoutBox, pickField, groupables, ruleText } from './tools.mjs';
export { toCsv, toTsv, toJson, toMarkdown, readTable } from './export.mjs';
export { fieldsOf } from './kind-fields.mjs';
export const peek = (id) => import('./peek.mjs').then((m) => m.peek(id));
