// 全部模組共用的畫面框架出口：Preact + htm + signals。模組只從這裡 import，不直接碰 vendor/。
import { h, render, Fragment, Component, createContext, createRef, cloneElement, toChildArray } from '../vendor/preact.mjs';
import { useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback, useReducer, useContext, useErrorBoundary, useId } from '../vendor/hooks.mjs';
import { signal, computed, effect, batch, untracked, useSignal, useComputed, useSignalEffect, Signal } from '../vendor/signals.mjs';
import htm from '../vendor/htm.mjs';

export const html = htm.bind(h);
export {
  h, render, Fragment, Component, createContext, createRef, cloneElement, toChildArray,
  useState, useEffect, useLayoutEffect, useRef, useMemo, useCallback, useReducer, useContext, useErrorBoundary, useId,
  signal, computed, effect, batch, untracked, useSignal, useComputed, useSignalEffect, Signal
};
