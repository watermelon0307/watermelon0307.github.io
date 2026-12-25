// Mofutopia 的入口：照網址決定哪一頁。每一頁打開才載入，首頁保持輕。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
import { store } from '../../core/store.mjs';
import * as D from './data.mjs';
import { Frame, withPet } from './ui.mjs';
import { Home } from './home.mjs';

const lazy = (load, pick) => { let C = null; return (props) => { const [, set] = useState(0); useEffect(() => { if (!C) load().then((m) => { C = pick(m); set(1); }); }, []); return C ? html`<${C} ...${props} />` : html`<${Frame} title="" pick=${false} />`; }; };
const care = lazy(() => import('./care.mjs'), (m) => withPet(m.Care)), rec = lazy(() => import('./record.mjs'), (m) => withPet(m.Records)), PG = {
  care, meds: care, reports: care, log: rec, food: rec, walk: rec, report: lazy(() => import('./reports.mjs'), (m) => withPet(m.ReportPage)), plan: lazy(() => import('./record.mjs'), (m) => withPet(m.PlanPage)),
  pet: lazy(() => import('./profile.mjs'), (m) => m.PetPage), new: lazy(() => import('./profile.mjs'), (m) => m.NewPet), manage: lazy(() => import('./profile.mjs'), (m) => m.Manage), look: lazy(() => import('./look.mjs'), (m) => m.LookPage), shop: lazy(() => import('./look.mjs'), (m) => m.Shop),
  diary: lazy(() => import('./diary.mjs'), (m) => withPet(m.Diary)), moment: lazy(() => import('./diary.mjs'), (m) => withPet(m.MomentPage)), weekly: lazy(() => import('./weekly.mjs'), (m) => withPet(m.Weekly)),
  wallet: lazy(() => import('./wallet.mjs'), (m) => withPet(m.Wallet)), family: lazy(() => import('./family.mjs'), (m) => m.Family), connect: lazy(() => import('./connect.mjs'), (m) => m.Connect)
};
export default function Pets({ path = [], query = {} }) {
  const [a = '', b] = path, V = PG[a]; useEffect(() => { loadCSS(new URL('./style.css', import.meta.url).href); }, []); void store; void D;
  return V ? html`<${V} key=${a + (b || '')} tab=${a} id=${b} at=${query.at} query=${query} />` : html`<${Home} />`;
}
