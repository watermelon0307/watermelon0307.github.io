// 產生器用哪個模型、大概花多少。找不到能用的就回 null，畫面改走現成骨架，不丟錯。
import { providers, usable, pickProvider, isLocal } from '../../../ai/providers.mjs';

const online = (p) => !!p && (isLocal(p) || navigator.onLine !== false);
export const choices = () => providers().filter((p) => usable(p));
/** want：指定的連線 id；images：要看得懂圖片的。沒有能用的回 null */
export function modelFor(want, { images } = {}) {
  const own = want && choices().find((p) => p.id === want); if (online(own)) return own;
  try { const p = pickProvider(images ? 'vision' : 'code'); return online(p) ? p : null; } catch { return null; }
}
export const canSee = (p) => !!p && p.vision !== false;
/** 沒有看得懂圖的就算了，不拿別的頂替（按鈕要寫明白會不會把圖送出去） */
export const eyes = () => { const p = modelFor(null, { images: true }); return canSee(p) ? p : null; };

/** 叫一次模型，回讀好的 JSON。讀不懂會再要一次；兩次都不行丟 AIError('format') */
export async function askJSON({ system, prompt, images = [], maxTokens = 3000 }, { provider, signal, onUse, onText } = {}) {
  const { complete, parseJSON } = await import('../../../ai/agent.mjs'), go = (more = '') => complete({ system, prompt: prompt + more, images, maxTokens, use: images.length ? 'vision' : 'code', provider, signal, onUse, onText });
  try { return parseJSON(await go()); } catch (e) { if (e.code !== 'format') throw e; return parseJSON(await go('\n\n（上一次的回覆不是完整的 JSON。這次只輸出一個 JSON 物件，前後都不要有別的字。）')); }
}

// ---------- 大概花多少 ----------
// 每一種步驟大約讀進去、寫出來幾個 token。第一步做完之後改用真的數字修正
const PER = { plan: [2600, 900], data: [2600, 1600], page: [7200, 2300], logic: [3600, 900], fix: [3000, 1800], edit: [6500, 1200] };
const HIGH = 260;                                                                     // 官方模型一次最多大約幾虹幣；有實際數字就不用它
/** steps：['plan','data','page','page'] → { calls, tokens, coins:[少,多]|null, text } */
export function estimate(steps, provider, spent) {
  const calls = steps.length, tokens = steps.reduce((n, s) => n + (PER[s] || PER.page).reduce((a, b) => a + b, 0), 0), real = spent?.calls && spent.coins ? spent.coins / spent.calls : 0;
  if (!provider) return { calls: 0, tokens: 0, coins: null, text: '不連網，不花錢', short: '不花錢' }; if (isLocal(provider)) return { calls, tokens, coins: null, short: `${calls} 次，不花錢`, text: `會請這台裝置上的模型做 ${calls} 次，不花錢` };
  if (provider.type !== 'warmth') return { calls, tokens, coins: null, short: `模型做 ${calls} 次\n約 ${wan(tokens)} token`, text: `會請模型做 ${calls} 次，約 ${wan(tokens)} token，算在「${provider.name}」的帳上` };
  const hi = Math.ceil((real ? real * 1.4 : HIGH) * calls / 50) * 50; return { calls, tokens, coins: [0, hi], short: `模型做 ${calls} 次\n最多約 ${hi.toLocaleString('en-US')} 虹幣`, text: `會請模型做 ${calls} 次，先用每天的免費額度，最多約 ${hi.toLocaleString('en-US')} 虹幣` };
}
export const wan = (n) => (n >= 10000 ? `${(n / 10000).toFixed(n >= 100000 ? 0 : 1).replace(/\.0$/, '')} 萬` : Math.round(n).toLocaleString('en-US'));
export const spentText = (u) => (u?.calls ? [`${u.calls} 次`, u.in + u.out ? `${wan(u.in + u.out)} token` : '', u.coins ? `${u.coins.toLocaleString('en-US')} 虹幣` : ''].filter(Boolean).join('・') : '');
