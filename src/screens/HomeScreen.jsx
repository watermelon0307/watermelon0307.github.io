import { useStore } from '../store/useStore'
import './home.css'

const ICONS = [
  { key: 'messages', label: '訊息', emoji: '💬', bg: '#07c160', unread: 'messages' },
  { key: 'x', label: 'X', emoji: '𝕏', bg: '#111' },
  { key: 'moments', label: '朋友圈', emoji: '🌈', bg: '#ff8a3d' },
  { key: 'music', label: '音樂', emoji: '🎵', bg: '#fa2c56' },
  { key: 'camera', label: '相機', emoji: '📷', bg: '#5b6470' },
  { key: 'album', label: '相簿', emoji: '🖼️', bg: '#ff5e8a' },
  { key: 'profile', label: '資料卡', emoji: '💗', bg: '#a06bff' },
  { key: 'cocktail', label: '調酒', emoji: '🍸', bg: '#ff7c54' },
  { key: 'settings', label: '設定', emoji: '⚙️', bg: '#8a8a92' },
]

export default function HomeScreen({ onOpen }) {
  const { character, relationship, unread, activity, setActivity } = useStore()

  return (
    <div className="screen home fade-in">
      <div className="home-head">
        <div className="home-clock">{character.name}</div>
        <div className="home-sub">
          好感 {relationship.affinity} · {moodLabel(relationship.mood)}
          {relationship.jealousy > 30 && ` · 吃醋 ${relationship.jealousy}`}
        </div>
      </div>

      <ActivityChip activity={activity} setActivity={setActivity} />

      <div className="app-grid">
        {ICONS.map((a) => (
          <button key={a.key} className="app-icon" onClick={() => onOpen(a.key)}>
            <span className="icon-tile" style={{ background: a.bg }}>
              <span>{a.emoji}</span>
              {a.unread && unread[a.unread] > 0 && (
                <span className="badge">{unread[a.unread]}</span>
              )}
            </span>
            <span className="icon-label">{a.label}</span>
          </button>
        ))}
      </div>

      <div className="dock">
        <button className="app-icon" onClick={() => onOpen('messages')}>
          <span className="icon-tile" style={{ background: '#07c160' }}>💬</span>
        </button>
        <button className="app-icon" onClick={() => onOpen('music')}>
          <span className="icon-tile" style={{ background: '#fa2c56' }}>🎵</span>
        </button>
        <button className="app-icon" onClick={() => onOpen('profile')}>
          <span className="icon-tile" style={{ background: '#a06bff' }}>💗</span>
        </button>
      </div>
    </div>
  )
}

function ActivityChip({ activity, setActivity }) {
  return (
    <div className="activity-chip">
      <span>🎮 我正在：</span>
      <input
        value={activity.app}
        placeholder="例如 洛克王國 / 刷影片"
        onChange={(e) => setActivity({ ...activity, app: e.target.value })}
      />
      {activity.app && (
        <button onClick={() => setActivity({ app: '', detail: '' })}>✕</button>
      )}
    </div>
  )
}

function moodLabel(m) {
  return { happy: '😊 開心', normal: '😌 平穩', jealous: '😤 吃醋', sad: '🥺 低落', angry: '😠 生氣' }[m] || m
}
