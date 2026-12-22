// Generated from supabase/functions/llm/link-book.mjs. Do not edit this copy.
// Source for both the Edge function and the offline browser module.
// Run node tools/link-test/shared.mjs --write after editing this file.
// All entries belong to a public group book. Matching minimizes context,
// it is never a permission check or a way to hide text from a member.
const count = (text) => Array.from(text).length
const normalize = (text) => text.normalize('NFKC').toLowerCase().replace(/\s+/gu, ' ').trim()
const word = (char) => !!char && /[a-z0-9_]/u.test(char)
const valid = (ok, message) => {
  if (!ok) throw new Error(message)
}

export function formatBook(base, topics) {
  return renderBook(base, topics, true)
}

// A database collation may fold a non-ASCII name differently than JS.
// Do not lock members out of reading or correcting those saved entries.
function renderBook(base, topics, writing) {
  valid(typeof base === 'string' && Array.isArray(topics), '請重新載入世界書。')
  valid(topics.length <= 8, '話題最多 8 組。')
  valid(base.length <= 3000, '整本含標題最多 1500 字。')
  const parts = base ? [base] : []
  for (const [i, card] of topics.entries()) {
    const label = '話題 ' + (i + 1) + ' '
    const keys = card?.keys
    valid(Array.isArray(keys) && keys.length && keys.length <= 6, label + '需要 1 至 6 個關鍵詞。')
    const seen = new Set()
    for (const key of keys) {
      valid(
        typeof key === 'string' &&
          key === key.trim() &&
          count(key) <= 24 &&
          !/[\u0000-\u001f\u007f-\u009f\u2028-\u202e\u2066-\u2069、，,]/u.test(key) &&
          normalize(key),
        label + '每個關鍵詞限 1 至 24 字，請用頓號分開。',
      )
      const token = normalize(key)
      valid(!writing || !seen.has(token), label + '有重複的關鍵詞。')
      seen.add(token)
    }
    valid(
      typeof card.body === 'string' && card.body.length <= 3000,
      label + '內容格式或長度有誤。整本最多 1500 字。',
    )
    valid(card.body.trim(), label + '需要一段背景。')
    parts.push('【話題｜' + keys.join('、') + '】\n' + card.body)
  }
  const display = parts.join('\n\n')
  valid(count(display) <= 1500, '整本含話題標題共 ' + count(display) + ' 字，請縮短至 1500 字內。')
  return display
}

export function readBook(scope) {
  const display = scope?.book || ''
  const original = scope?.book_parts ?? { base: display, topics: [] }
  const { base, topics } = original
  valid(renderBook(base, topics, false) === display, '世界書內容不一致，請關閉後重新載入。')
  return { base, topics }
}

// Literal match only. Keep Chinese substrings and avoid matching AI inside
// an unrelated English word like "chair". Never execute an authored pattern.
function includesTerm(line, term) {
  if (!term) return false
  let at = 0
  while ((at = line.indexOf(term, at)) !== -1) {
    if (!(word(term[0]) && word(line[at - 1])) && !(word(term.at(-1)) && word(line[at + term.length])))
      return true
    at++
  }
  return false
}

export function selectBook(scope, current, citation = '') {
  const { base, topics } = readBook(scope)
  const snippets = base ? [base] : []
  const matches = []
  if (topics.length) {
    const sample = (text, max) =>
      normalize(
        Array.from(
          String(text || '')
            .replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/gu, ' ')
            .trim()
            .slice(0, max * 2),
        )
          .slice(0, max)
          .join(''),
      )
    const focus = [sample(current, 300), sample(citation, 60)]
    const seen = new Set([base.trim()])
    for (const [i, { keys, body }] of topics.entries()) {
      const hit = keys.find((key) => focus.some((text) => includesTerm(text, normalize(key))))
      if (!hit) continue
      const repeated = seen.has(body.trim())
      matches.push({ index: i, key: hit, repeated })
      if (repeated) continue
      seen.add(body.trim())
      snippets.push('【' + hit + '】\n' + body)
    }
  }
  const text = snippets.join('\n\n')
  return { text, matches, used: count(text), total: count(scope?.book || '') }
}
