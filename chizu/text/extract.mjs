// 從文章抽出三種東西，各自寫在一個檔案裡，這裡是對外的入口：
//   extractTasks(text, ctx)  → [{ title, due?, dueTime?, dueText?, assignee?, priority?, confidence, span }]
//   extractEvents(text, ctx) → Promise<Draft[]>（多一個 span；要用到 nl/，所以是非同步，nl/ 不在就是空陣列）
//   extractFacts(text)       → [{ term, definition, span, kind }]
export { extractTasks } from './tasks.mjs';
export { extractEvents } from './events.mjs';
export { extractFacts } from './facts.mjs';
