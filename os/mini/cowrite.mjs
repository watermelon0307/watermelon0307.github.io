// 共同創作：五種東西一起寫（接力小說、小誌、設定集、角色、劇本）。桌面在 cowrite/desk.mjs，每一種一個檔。
import { css } from '../social/kit.mjs';
import { home } from './cowrite/desk.mjs';
import { typeOf, status } from './cowrite/book.mjs';

const PAGES = { novel: () => import('./cowrite/novel.mjs'), free: () => import('./cowrite/free.mjs'), world: () => import('./cowrite/world.mjs'), oc: () => import('./cowrite/oc.mjs'), script: () => import('./cowrite/script.mjs') };
/** 一段、一條詞、一則註記 → 它是哪一本的。{ work, part: 要停在哪裡 } */
function findWork(s, id) { let x = s.get(id), part = null; for (let i = 0; x && x.kind !== 'work' && i < 4; i++) { if (x.kind === 'part' || x.kind === 'entry') part = x.id; else if (x.kind === 'leaf') part = x.slot; x = s.get(x.parent); } return x?.kind === 'work' ? { work: x, part } : null; }

export default {
  async open(app, item) {
    await css(import.meta.url, './cowrite.css'); const open = app.run(async (id, part) => { const w = app.store.get(id); if (!w) return; const t = typeOf(w), m = await PAGES[t](); m[t](app, id, { part }); });
    home(app, { open }); if (!item) return; const f = findWork(app.store, item); if (f) await open(f.work.id, f.part); else app.toast('這一本已經被刪掉了');
  },
  brief(app) { const l = app.store.list('work').filter((w) => w.state !== 'done'); if (!l.length) return ''; const mine = l.map((w) => [w, status(app, w)]).find((x) => x[1].me); return mine ? (mine[0].title ? '《' + mine[0].title + '》' : '') + mine[1].say : l.length + ' 本在寫'; }
};
