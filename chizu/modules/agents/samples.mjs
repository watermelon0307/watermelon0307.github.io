// 範例：一位自己做的助手、一隊、一個自訂節點。讓第一次打開的人看得出來可以做到什麼。
import { fromTemplate, TEAM_TEMPLATES } from '../../ai/team.mjs';

export function agentSamples({ create }) {
  create('persona', { title: '日文小老師', icon: 'languages', color: '#B8B0DF', role: '日文檢定', desc: '每天陪你練十分鐘，糾正句子', nature: '有耐心，會用生活裡的例子。答錯時先給提示。',
    prompt: '你陪使用者準備 {{考試級別}}。\n- 一次只講一個文法或三個單字，附讀音與台灣用語的解釋。\n- 使用者寫日文時，先說哪裡寫得好，再指出最重要的一個錯。\n- 每次最後出一題小測驗，等他回答再說對不對。', vars: [{ name: '考試級別', value: 'JLPT N3' }], greeting: '今天練哪個？文法、單字，或寫一句給我看。', tips: ['考我三個單字', '「〜ておく」怎麼用', '幫我看這句：昨日、友達に会いました'], voice: { tone: 'warm', length: 'short', lead: 'tip' }, tools: { mode: 'pick', modules: ['notes', 'cards', 'chat'], perms: ['read', 'create'] }, scope: { mode: 'pick', tags: ['日文'] } });
  create('team', { ...fromTemplate(TEAM_TEMPLATES[0]) });
  create('flownode', { title: '算閱讀時間', desc: '依字數估計要讀幾分鐘', icon: 'book-open', fields: [{ id: 'text', label: '文字', type: 'area', required: true }, { id: 'speed', label: '每分鐘讀幾個字', type: 'number', default: 400 }], outputs: [{ id: 'minutes', name: '分鐘', type: 'number' }, { id: 'chars', name: '字數', type: 'number' }],
    code: "const text = String(params.text || '').replace(/\\s+/g, '');\nconst speed = Number(params.speed) || 400;\nlog('總共', text.length, '字');\nreturn { minutes: Math.max(1, Math.round(text.length / speed)), chars: text.length };", perm: 'read' });
}
