// 全部模組共用的畫面框架出口：Preact + htm + signals。模組只從這裡 import，不直接碰 vendor/。
import { h, render, Fragment, Component, createContext, createRef, cloneElement, toChildArray } from '../vendor/preact.mjs';
import { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback, useReducer, useContext, useErrorBoundary, useId } from '../vendor/hooks.mjs';
import { signal, computed, effect, batch, untracked, useSignal, useComputed, useSignalEffect, Signal } from '../vendor/signals.mjs';
import htm from '../vendor/htm.mjs';

import { active, wrapH } from './lang.mjs';

export const rawHtml = htm.bind(h);                       // 使用者寫的內容用這個，不換語言
export const html = active ? htm.bind(wrapH(h)) : rawHtml;
export {
  h, render, Fragment, Component, createContext, createRef, cloneElement, toChildArray,
  useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback, useReducer, useContext, useErrorBoundary, useId,
  signal, computed, effect, batch, untracked, useSignal, useComputed, useSignalEffect, Signal
};
