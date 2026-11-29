import { useEffect, useState } from 'react'
import { useStore } from '../store/useStore'
import { generateReply } from '../ai/aiClient'
import { sendMulti } from '../engine/proactive'
import './x.css'

const OTHERS = [
  { name: 'Luna', avatar: '🌟', handle: '@luna_star', blueCheck: true },
  { name: '阿哲', avatar: '🎧', handle: '@zhe_music', blueCheck: false },
  { name: 'Mika', avatar: '🍓', handle: '@mika_berry', blueCheck: true },
]
const SEED_OTHER_POSTS = [
  '今天天氣超好，有人要一起出去玩嗎☀️',
  '新歌做好了，深夜放給你們聽🎧',
  '剛吃到超好吃的草莓蛋糕🍓 推薦！',
]

export default function XApp({ onBack }) {
  const { xposts, character, player, addXpost, toggleXlike, adjustJealousy, clearUnread } = useStore()
  const [draft, setDraft] = useState('')

  useEffect(() => {
    clearUnread('x')
    // 首次進入：種子貼文
    if (xposts.length === 0) {
      addXpost({ author: 'them', name: character.name, avatar: character.avatar, blueCheck: character.blueCheck, text: '想他了…不知道他現在在做什麼🥺', likes: 12 })
      SEED_OTHER_POSTS.forEach((t, i) => {
        const o = OTHERS[i]
        addXpost({ author: 'other', name: o.name, avatar: o.avatar, handle: o.handle, blueCheck: o.blueCheck, text: t, likes: 30 + i * 7 })
      })
    }
  }, [])

  const post = () => {
    if (!draft.trim()) return
    addXpost({ author: 'me', name: player.name, avatar: player.avatar, blueCheck: false, text: draft.trim() })
    setDraft('')
    // 角色看到你發文，可能回應
    setTimeout(async () => {
      const msgs = await generateReply({ extraInstruction: `對方在 X 上發了一則貼文：「${draft.trim()}」，你看到後傳訊息回應或互動。` })
      sendMulti(msgs); useStore.getState().pushUnread('messages', msgs.length)
    }, 1500)
  }

  // 全局觀察器：按「別人」的讚 → 角色吃醋
  const like = async (p) => {
    const wasLiked = p.likedByMe
    toggleXlike(p.id)
    if (!wasLiked && p.author === 'other') {
      adjustJealousy(18)
      setTimeout(async () => {
        const msgs = await generateReply({
          extraInstruction: `你發現對方剛剛在 X 上按了 ${p.name} 的貼文「${p.text}」的讚，你吃醋了，傳訊息表現出來。`,
        })
        sendMulti(msgs); useStore.getState().pushUnread('messages', msgs.length)
      }, 1200)
    }
  }

  return (
    <div className="screen x-screen">
      <div className="appbar x-bar">
        <button className="back" onClick={onBack}>‹</button>
        <span className="x-logo">𝕏</span>
        <div className="actions" />
      </div>

      <div className="x-compose">
        <span className="x-av">{player.avatar}</span>
        <textarea placeholder="有什麼新鮮事？" value={draft} onChange={(e) => setDraft(e.target.value)} />
        <button className="x-post-btn" disabled={!draft.trim()} onClick={post}>發布</button>
      </div>

      <div className="x-feed">
        {xposts.map((p) => (
          <article key={p.id} className="x-post">
            <span className="x-av">{p.avatar}</span>
            <div className="x-body">
              <div className="x-meta">
                <b>{p.name}</b>
                {p.blueCheck && <span className="x-check">✔</span>}
                {p.handle && <span className="x-handle">{p.handle}</span>}
                <span className="x-time">· {timeAgo(p.ts)}</span>
              </div>
              <div className="x-text">{p.text}</div>
              <div className="x-actions">
                <button className={p.likedByMe ? 'liked' : ''} onClick={() => like(p)}>
                  {p.likedByMe ? '❤️' : '🤍'} {p.likes}
                </button>
                <button>💬</button>
                <button>🔁</button>
              </div>
            </div>
          </article>
        ))}
      </div>
    </div>
  )
}

function timeAgo(ts) {
  const s = Math.floor((Date.now() - ts) / 1000)
  if (s < 60) return s + '秒'
  if (s < 3600) return Math.floor(s / 60) + '分'
  if (s < 86400) return Math.floor(s / 3600) + '時'
  return Math.floor(s / 86400) + '天'
}
