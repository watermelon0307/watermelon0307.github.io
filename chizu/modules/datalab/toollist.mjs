// 給芝芝、指令列和自動化用的工具。做事的程式在 tools.mjs，用到才載。
const load = () => import('./tools.mjs');
const data = { type: 'string', description: '資料分析、試算表或資料庫的 id 或名字；沒給就是現在打開的那一份' };
export const STEP_HELP = '步驟是物件的清單，照順序做，欄名要和資料一樣。可以用：{op:"filter",where:[{col,is:"is|not|has|>|<|>=|<=|between|empty|filled",value,to}]}、{op:"group",by:[{col,by:"day|week|month|quarter|year|weekday"}],values:[{col,fn:"sum|avg|count|distinct|max|min|median"}]}、{op:"sort",by:[{col,desc}]}、{op:"limit",n}、{op:"compute",name,formula:"{單價}*{數量}"}、{op:"trim"}、{op:"blank",words}、{op:"dedupe"}、{op:"type",col,to:"number|date|text"}、{op:"fill",col,how:"zero|mean|median|mode|prev|value",value}、{op:"unify",col,map:{"舊寫法":"新寫法"}}、{op:"split",col,by}、{op:"merge",cols,with,name}、{op:"rename",col,to}、{op:"drop",cols}、{op:"dropna",cols}、{op:"outlier",col,how:"drop|clip|blank"}';
export const labTools = [
  {
    name: 'analyze_data', title: '分析資料', perm: 'read', desc: `看懂一份資料並回答問題。不給 question 和 steps 就說有哪些欄、缺漏、重複、離群；question 用一句話問，例如「每個月的金額總和」；要算比較複雜的就給 steps。${STEP_HELP}。group 算出來的欄名像「金額（總和）」「日期（月）」`,
    params: { type: 'object', properties: { data, question: { type: 'string' }, steps: { type: 'array', items: { type: 'object' } }, limit: { type: 'number', description: '最多回幾列，預設 50' } } },
    run: async (a, ctx) => (await load()).analyze(a, ctx), brief: (a) => (a.question ? `分析資料：${a.question}` : '看懂一份資料')
  },
  {
    name: 'clean_data', title: '整理資料', perm: 'update', desc: `在資料實驗室加上整理步驟，原本的檔案不會變。auto:true 會把看得出來的問題一次整理好（重複、多的空白、寫法不一）；或給 steps 指定。${STEP_HELP}`,
    params: { type: 'object', properties: { data, auto: { type: 'boolean' }, steps: { type: 'array', items: { type: 'object' } } } },
    preview: async (a, ctx) => (await load()).cleanPreview(a, ctx), run: async (a, ctx) => (await load()).clean(a, ctx)
  }
];
