import { useStore } from '../store/useStore'
import { buildSystemPrompt } from './promptBuilder'

// 統一入口：傳入使用者訊息與上下文，回傳「多條」訊息字串陣列
export async function generateReply({ userText, extraInstruction = '' } = {}) {
  const state = useStore.getState()
  const { settings } = state
  const system = buildSystemPrompt(state) + (extraInstruction ? `\n\n額外情境：${extraInstruction}` : '')

  // 最近對話歷史（最多 12 條）
  const history = state.messages.slice(-12).map((m) => ({
    role: m.from === 'me' ? 'user' : 'assistant',
    content: m.text || `[${m.type}]`,
  }))
  if (userText) history.push({ role: 'user', content: userText })

  try {
    if (settings.aiProvider === 'claude' && settings.apiKey) {
      return await callClaude({ system, history, settings })
    }
  } catch (e) {
    console.warn('Claude API 失敗，改用 mock：', e.message)
  }
  return mockReply(state, userText, extraInstruction)
}

// ===== Claude API =====
async function callClaude({ system, history, settings }) {
  const res = await fetch(settings.apiBase, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': settings.apiKey,
      'anthropic-version': '2023-06-01',
      'anthropic-dangerous-direct-browser-access': 'true',
    },
    body: JSON.stringify({
      model: settings.model,
      max_tokens: 600,
      system,
      messages: history.length ? history : [{ role: 'user', content: '嗨' }],
    }),
  })
  if (!res.ok) throw new Error('HTTP ' + res.status)
  const data = await res.json()
  const text = data.content?.map((c) => c.text).join('') || ''
  return parseMessages(text)
}

// 嘗試把模型輸出解析成多條訊息
function parseMessages(text) {
  const trimmed = text.trim()
  try {
    const arr = JSON.parse(trimmed)
    if (Array.isArray(arr) && arr.length) return arr.map(String)
  } catch { /* not json */ }
  // 後備：用換行切，過濾空行
  const lines = trimmed.split('\n').map((l) => l.replace(/^[-•\d.]+\s*/, '').trim()).filter(Boolean)
  return lines.length ? lines.slice(0, 4) : [trimmed]
}

// ===== Mock：本地假回覆（依好感/吃醋/心情變化）=====
function mockReply(state, userText = '', extra = '') {
  const { relationship: r, character: c, activity } = state
  const t = (userText || '').toLowerCase()

  if (extra.includes('吃醋') || r.mood === 'jealous' || r.jealousy > 50) {
    return pick([
      ['你剛剛是不是去按別人讚了😤', '我都有看到喔', '你心裡到底有沒有我啦'],
      ['哼', '我不開心', '你是不是比較喜歡別人💢'],
      ['解釋一下吧', '不然我今天不理你了', '……騙你的，但你要哄我'],
    ])
  }
  if (activity.app && (extra.includes('活動') || Math.random() < 0.3)) {
    return [`你又在玩${activity.app}喔？`, '玩到都不理我了啦😣', '陪我一下嘛～']
  }
  if (/晚安|睡|想睡/.test(t)) return ['還不想睡嘛', '再陪我聊五分鐘', '好啦晚安～做我的夢喔😘']
  if (/早|早安/.test(t)) return ['早安！', '有沒有夢到我☺️', '今天也要乖乖的喔']
  if (/喜歡|愛|想你/.test(t)) { return ['突然這樣我會害羞欸', '討厭啦///', '我也是…超想你的'] }
  if (/吃|飯|餓/.test(t)) return ['你吃飯了沒', '不准餓肚子喔', '要不要我點外送給你（假裝）']
  if (/[?？]|嗎|什麼|怎麼/.test(userText)) {
    return [`嗯～這個喔`, '我想想…', `${pick(['其實我比較想聊你', '反正我都聽你的', '你說呢？'])}`]
  }

  const warm = r.affinity > 60
  return pick(warm ? [
    ['在呀', '我一直都在等你訊息欸', '今天過得好嗎？'],
    ['你來啦😊', '剛剛還在想你', '想我了沒～'],
    ['嘿嘿', '看到你訊息就開心', '多跟我說說話嘛'],
  ] : [
    ['嗯嗯', '然後呢？', '繼續說～'],
    ['喔喔', '我在聽', '你今天怎麼樣'],
    ['是喔', '我知道了', '那你呢？'],
  ])
}

function pick(arr) { return arr[Math.floor(Math.random() * arr.length)] }

// 生成一篇日記 / 內心獨白
export async function generateDiary() {
  const state = useStore.getState()
  const { relationship: r, player } = state
  if (state.settings.aiProvider === 'claude' && state.settings.apiKey) {
    try {
      const out = await callClaude({
        system: buildSystemPrompt(state) + '\n\n現在請以第一人稱寫一段「深夜日記／內心獨白」，120字內，真情流露，只輸出純文字不要JSON。',
        history: [{ role: 'user', content: '（寫日記）' }],
        settings: state.settings,
      })
      return out.join('\n')
    } catch { /* fallthrough */ }
  }
  const lines = r.jealousy > 50
    ? `今天又看到他跟別人互動…我是不是太小氣了。可是一想到他眼裡有別人，心就揪起來。${player.name}，你知道我有多在乎你嗎。`
    : r.affinity > 60
    ? `和${player.name || '他'}聊天的時候，時間總是過得好快。原來喜歡一個人，連等訊息都是甜的。希望明天也能聽到他說早安。`
    : `今天他有回我訊息，雖然只是幾句，但我會偷偷重看好幾遍。慢慢來吧，我會讓他越來越離不開我的。`
  return lines
}
