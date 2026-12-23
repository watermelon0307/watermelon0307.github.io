// 七個模組的 module.mjs 共用的小幫手：工具的參數怎麼寫、動作用到才載入。開機就會載入，所以只有幾行。
export const S = (title, extra) => ({ type: 'string', title, ...extra });
export const N = (title, extra) => ({ type: 'number', title, ...extra });
export const B = (title, extra) => ({ type: 'boolean', title, ...extra });
export const L = (title, items, extra) => ({ type: 'array', title, items, ...extra });
export const P = (properties, required) => ({ type: 'object', properties, ...(required && { required }) });
export const T = (name, title, perm, icon, desc, params, more) => ({ name, title, perm, icon, desc, params, ...more });
/** kit(() => import('./tools.mjs'), () => import('./say.mjs')) → { run('函式名'), say('函式名'), inbox('函式名', 標籤, 圖示) } */
export function kit(actions, words) {
  const say = (name) => async (text, ctx) => (await words())[name](text, ctx);
  return {
    say, run: (name) => async (args, ctx) => (await actions())[name](args, ctx),
    inbox: (name, label, icon) => ({ label, icon, match: async (item, text) => { const m = await say(name)(text || ''); return m && { score: m.score, args: m.args, why: m.why, brief: m.brief }; } })
  };
}
