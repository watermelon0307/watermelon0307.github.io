// 五個表情。形狀和顏色都不一樣，看不出顏色的人也分得開。
import { html } from '../../core/lib.mjs';
import { cx } from '../../core/ui.mjs';
import { levelOf, LEVELS } from './data.mjs';

const line = 'fill="none" stroke="var(--ti)" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"';
const SHAPES = {
  1: `<path d="M12 41c-5 0-8-3.400-8-7.600 0-4 2.800-7 6.600-7.500C12 17.500 20 11 31 11c12 0 20 6.500 21.500 15.500C57 27 60 30 60 34.300 60 38.500 56.500 41 52 41c-1 5-3.500 9-8 9-3.500 0-5-2-8-2s-5 3-9 3c-6 0-9-5-9.500-10z" fill="var(--tc)"/><path d="M21 29.500c2 1.800 4.500 1.800 6.500 0M37 29.500c2 1.800 4.500 1.800 6.500 0M28.500 39c2-1.700 5-1.700 7 0" ${line}/>`,
  2: `<path d="M32 8c7 0 11 6 15 13 4.500 8 8 14 8 20 0 9-9 14-23 14S9 50 9 41c0-6 3.500-12 8-20 4-7 8-13 15-13z" fill="var(--tc)"/><path d="M22.500 31.500v2.500M41.500 31.500v2.500M27 43.500c3-2.400 7-2.400 10 0M18.500 26l5-2M45.500 26l-5-2" ${line}/>`,
  3: `<rect x="8" y="10" width="48" height="45" rx="17" fill="var(--tc)"/><path d="M23 29.500v3M41 29.500v3M26 42h12" ${line}/>`,
  4: `<circle cx="32" cy="32.500" r="24" fill="var(--tc)"/><path d="M23 27.500v3M41 27.500v3M24 38.500c4.500 5 11.500 5 16 0" ${line}/>`,
  5: `<path d="M32 5c5 0 6.500 5 10.500 6.300C47 12.700 51.500 10.500 54 14c2.600 3.700-.600 7.600.5 12 1 3.800 5.500 5.500 5.500 10s-4.500 6-5.700 10c-1.200 4.300 1 8.500-2.500 11-3.600 2.500-7.300-.700-11.500.4-3.900 1-5 3.600-8.300 3.600s-4.400-2.600-8.300-3.600c-4.200-1.100-7.900 2.100-11.500-.4-3.500-2.500-1.300-6.700-2.500-11C8.500 42 4 40.500 4 36s4.500-6.200 5.500-10c1.100-4.400-2.100-8.300.5-12 2.500-3.500 7-1.300 11.500-2.700C25.500 10 27 5 32 5z" fill="var(--tc)"/><path d="M20 30.500c1.600-3 5-3 6.600 0M37.400 30.500c1.600-3 5-3 6.600 0" ${line}/><path d="M22.500 38.500h19c-.800 6-4.500 9-9.500 9s-8.700-3-9.500-9z" fill="var(--ti)"/>`
};
export const Face = ({ v, size, class: c }) => html`<svg class=${cx('mo-face', 't-' + levelOf(v).tone, c)} viewBox="0 0 64 64" width=${size} height=${size} aria-hidden="true" dangerouslySetInnerHTML=${{ __html: SHAPES[levelOf(v).v].replace(/(\d*\.\d*?[1-9])0+(?=\D)/g, '$1') }} />`;
export const Faces = ({ value, onPick, small }) => html`<div class=${cx('mo-faces', small && 'is-s')} role="group" aria-label="心情">${LEVELS.map((l) => html`<button type="button" key=${l.v} class=${cx(value === l.v && 'is-on', value && value !== l.v && 'is-off')} aria-pressed=${value === l.v} onClick=${() => onPick(l.v)}><${Face} v=${l.v} /><span>${l.name}</span></button>`)}</div>`;
