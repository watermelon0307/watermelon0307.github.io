import { html } from '../../core/lib.mjs';
import { HATS } from './ways.mjs';
// 一頂帽子，換顏色
export const Hat = ({ hat, size = 56 }) => html`<svg class=${'th-hat is-' + hat} width=${size} viewBox="0 0 64 44" role="img" aria-label=${HATS[hat] + '的帽子'}><path class="a" d="M15 30C15 16 18 6 26 6c3 0 4 2 6 2s3-2 6-2c8 0 11 10 11 24z" /><path class="b" d="M15.5 24.5c10 3.600 23 3.600 33 0L49 31H15z" /><path class="a" d="M3 31c0-3 5-4 12-4 0 5 34 5 34 0 7 0 12 1 12 4 0 5-12 9-29 9S3 36 3 31z" /></svg>`;
