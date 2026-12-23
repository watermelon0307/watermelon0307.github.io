// 找邊緣、拉正、去陰影都在背景算，拍下一頁才不會卡。
import { warp, turn, sizeOf } from './geometry.mjs';
import { findPaper } from './detect.mjs';
import { enhance, guessLook, LOOKS } from './enhance.mjs';

const copy = (i) => ({ w: i.w, h: i.h, data: new Uint8ClampedArray(i.data) });
const JOBS = {
  find: (img) => findPaper(img),
  make(img, { quad, look, deg = 0, max = 2400 }) {
    const s = sizeOf(quad, img.w, img.h, max),
      flat = warp(img, quad, s.w, s.h),
      use = look || guessLook(flat),
      out = turn(enhance(flat, use), deg);
    return { w: out.w, h: out.h, data: out.data.buffer, look: use };
  },
  looks(img, { quad, deg = 0, max = 200 }) {
    const s = sizeOf(quad, img.w, img.h, max),
      flat = turn(warp(img, quad, s.w, s.h), deg);
    return LOOKS.map(({ v }) => {
      const c = enhance(copy(flat), v);
      return { look: v, w: c.w, h: c.h, data: c.data.buffer };
    });
  },
};
onmessage = ({ data: { id, job, img, ...more } }) => {
  try {
    const ok = JOBS[job]({ w: img.w, h: img.h, data: new Uint8ClampedArray(img.data) }, more),
      move = []
        .concat(ok || [])
        .map((r) => r.data)
        .filter((d) => d instanceof ArrayBuffer);
    postMessage({ id, ok }, move);
  } catch (e) {
    postMessage({ id, bad: String(e?.message || e) });
  }
};
