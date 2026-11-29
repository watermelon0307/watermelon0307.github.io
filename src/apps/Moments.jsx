import { useEffect, useState } from 'react'
import { useStore } from '../store/useStore'
import { generateReply } from '../ai/aiClient'
import './moments.css'

export default function Moments({ onBack }) {
  const { moments, character, player, addMoment, likeMoment, commentMoment, clearUnread } = useStore()
  const [draft, setDraft] = useState('')
  const [composing, setComposing] = useState(false)
  const [commentingId, setCommentingId] = useState(null)
  const [commentText, setCommentText] = useState('')

  useEffect(() => {
    clearUnread('moments')
    if (moments.length === 0) {
      addMoment({ author: 'them', name: character.name, avatar: character.avatar,
        text: '今天的天空很像你笑起來的樣子☁️ 想分享給你看。', likes: [], comments: [] })
    }
  }, [])

  const publish = () => {
    if (!draft.trim()) return
    addMoment({ author: 'me', name: player.name, avatar: player.avatar, text: draft.trim() })
    setDraft(''); setComposing(false)
    // 角色來按讚 + 評論
    setTimeout(async () => {
      const s = useStore.getState()
      const newest = s.moments[0]
      if (newest) s.likeMoment(newest.id, character.name)
      const msgs = await generateReply({ extraInstruction: `對方在朋友圈發了「${draft.trim()}」，你留一句溫暖或吃醋的評論（只要一句短評論）。` })
      if (newest) s.commentMoment(newest.id, { name: character.name, text: msgs[0] || '❤️' })
    }, 1800)
  }

  const submitComment = (id) => {
    if (!commentText.trim()) return
    commentMoment(id, { name: player.name, text: commentText.trim() })
    setCommentText(''); setCommentingId(null)
  }

  return (
    <div className="screen mo-screen">
      <div className="appbar mo-bar-float">
        <button className="back" onClick={onBack}>‹</button>
        <div className="actions"><button onClick={() => setComposing(true)}>📷</button></div>
      </div>

      <div className="mo-cover">
        <div className="mo-cover-name">
          <span>{player.name} {player.avatar}</span>
        </div>
      </div>

      <div className="mo-list">
        {moments.map((m) => (
          <div key={m.id} className="mo-item">
            <span className="mo-av">{m.avatar}</span>
            <div className="mo-body">
              <b className="mo-name">{m.name}</b>
              <div className="mo-text">{m.text}</div>
              {m.image && <img className="mo-img" src={m.image} alt="" />}
              <div className="mo-foot">
                <small>{timeAgo(m.ts)}</small>
                <div className="mo-ops">
                  <button onClick={() => likeMoment(m.id, player.name)}>
                    {m.likes.includes(player.name) ? '❤️' : '🤍'}
                  </button>
                  <button onClick={() => setCommentingId(commentingId === m.id ? null : m.id)}>💬</button>
                </div>
              </div>
              {m.likes.length > 0 && (
                <div className="mo-likes">❤️ {m.likes.join('、')}</div>
              )}
              {m.comments.length > 0 && (
                <div className="mo-comments">
                  {m.comments.map((c, i) => (
                    <div key={i}><b>{c.name}：</b>{c.text}</div>
                  ))}
                </div>
              )}
              {commentingId === m.id && (
                <div className="mo-comment-box">
                  <input autoFocus placeholder="留言…" value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && submitComment(m.id)} />
                  <button onClick={() => submitComment(m.id)}>送出</button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {composing && (
        <div className="sheet-overlay" onClick={() => setComposing(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <div className="sheet-head"><span>發表朋友圈</span><button onClick={() => setComposing(false)}>✕</button></div>
            <textarea className="mo-compose" autoFocus placeholder="這一刻的想法…"
              value={draft} onChange={(e) => setDraft(e.target.value)} />
            <button className="btn-primary" disabled={!draft.trim()} onClick={publish}>發表</button>
          </div>
        </div>
      )}
    </div>
  )
}

function timeAgo(ts) {
  const s = Math.floor((Date.now() - ts) / 1000)
  if (s < 60) return '剛剛'
  if (s < 3600) return Math.floor(s / 60) + '分鐘前'
  if (s < 86400) return Math.floor(s / 3600) + '小時前'
  return Math.floor(s / 86400) + '天前'
}
