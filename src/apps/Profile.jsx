import { useState } from 'react'
import { useStore } from '../store/useStore'
import { generateDiary } from '../ai/aiClient'
import './profile.css'

const ACHIEVEMENTS = [
  { id: 'first_chat', icon: '💬', name: '初次心動', desc: '和角色說第一句話' },
  { id: 'red_packet', icon: '🧧', name: '出手闊綽', desc: '發出第一個紅包' },
  { id: 'jealous', icon: '😤', name: '醋意大發', desc: '讓角色吃醋一次' },
  { id: 'affinity_60', icon: '💞', name: '兩情相悅', desc: '好感度達 60' },
  { id: 'affinity_100', icon: '💍', name: '非你不可', desc: '好感度達 100' },
  { id: 'photo', icon: '📷', name: '定格瞬間', desc: '拍下第一張照片' },
]

export default function Profile({ onBack }) {
  const { character, relationship, diary, addDiary, achievements, photos, messages, transactions } = useStore()
  const [loading, setLoading] = useState(false)

  const writeDiary = async () => {
    setLoading(true)
    const text = await generateDiary()
    addDiary({ text, mood: relationship.mood })
    setLoading(false)
  }

  // 即時推算成就
  const earned = new Set(achievements)
  if (messages.some((m) => m.from === 'me')) earned.add('first_chat')
  if (transactions.some((t) => t.kind === 'redpacket')) earned.add('red_packet')
  if (relationship.jealousy > 40) earned.add('jealous')
  if (relationship.affinity >= 60) earned.add('affinity_60')
  if (relationship.affinity >= 100) earned.add('affinity_100')
  if (photos.length > 0) earned.add('photo')

  const days = relationship.firstMet
    ? Math.max(1, Math.ceil((Date.now() - relationship.firstMet) / 86400000))
    : 1

  return (
    <div className="screen pf-screen">
      <div className="appbar pf-bar"><button className="back" onClick={onBack}>‹</button><span>資料卡</span></div>

      <div className="pf-hero">
        <div className="pf-avatar">{character.avatar}</div>
        <h2>{character.name} {character.blueCheck && <span className="x-check">✔</span>}</h2>
        <p>{character.persona}</p>
      </div>

      <div className="pf-stats">
        <Stat label="好感度" value={relationship.affinity} color="#ff6b9d" />
        <Stat label="吃醋值" value={relationship.jealousy} color="#ff8a3d" />
      </div>

      <div className="pf-section">
        <h3>📊 年度回顧</h3>
        <div className="pf-review">
          <div><b>{days}</b><small>相伴天數</small></div>
          <div><b>{messages.length}</b><small>訊息往來</small></div>
          <div><b>{transactions.length}</b><small>轉帳紅包</small></div>
          <div><b>{photos.length}</b><small>合照</small></div>
        </div>
      </div>

      <div className="pf-section">
        <div className="pf-sec-head">
          <h3>🌙 內心獨白 / 深夜日記</h3>
          <button className="btn-ghost" disabled={loading} onClick={writeDiary}>{loading ? '書寫中…' : '＋ 生成'}</button>
        </div>
        {diary.length === 0 && <p className="pf-hint">點「生成」看看 {character.name} 沒說出口的心事…</p>}
        {diary.map((d) => (
          <div key={d.id} className="pf-diary">
            <small>{new Date(d.ts).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</small>
            <p>{d.text}</p>
          </div>
        ))}
      </div>

      <div className="pf-section">
        <h3>🏆 成就徽章 ({earned.size}/{ACHIEVEMENTS.length})</h3>
        <div className="pf-badges">
          {ACHIEVEMENTS.map((a) => (
            <div key={a.id} className={`pf-badge ${earned.has(a.id) ? 'on' : ''}`}>
              <span>{earned.has(a.id) ? a.icon : '🔒'}</span>
              <b>{a.name}</b><small>{a.desc}</small>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}

function Stat({ label, value, color }) {
  return (
    <div className="pf-stat">
      <div className="pf-stat-top"><span>{label}</span><b>{value}</b></div>
      <div className="pf-stat-bar"><span style={{ width: value + '%', background: color }} /></div>
    </div>
  )
}
