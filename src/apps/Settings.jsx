import { useStore } from '../store/useStore'
import './settings.css'

const THEMES = [
  { v: 'default', l: '粉夢', c: '#ff6b9d' },
  { v: 'night', l: '暗夜', c: '#7c83ff' },
  { v: 'forest', l: '森林', c: '#3fae6f' },
  { v: 'ocean', l: '海洋', c: '#1e9bd7' },
]

export default function Settings({ onBack }) {
  const { settings, setSettings, character, player, resetAll } = useStore()
  const updateChar = (patch) => useStore.setState((s) => ({ character: { ...s.character, ...patch } }))

  return (
    <div className="screen set-screen">
      <div className="appbar set-bar"><button className="back" onClick={onBack}>‹</button><span>設定</span></div>

      <Group title="🎨 主題風格">
        <div className="theme-row">
          {THEMES.map((t) => (
            <button key={t.v} className={`theme-dot ${settings.theme === t.v ? 'on' : ''}`}
              style={{ background: t.c }} onClick={() => setSettings({ theme: t.v })}>
              {settings.theme === t.v && '✓'}
              <small>{t.l}</small>
            </button>
          ))}
        </div>
      </Group>

      <Group title="🤖 AI 接口">
        <Row label="生成方式">
          <select value={settings.aiProvider} onChange={(e) => setSettings({ aiProvider: e.target.value })}>
            <option value="mock">本地 Mock（免 key，立即可玩）</option>
            <option value="claude">Claude API（真 AI）</option>
          </select>
        </Row>
        {settings.aiProvider === 'claude' && (
          <>
            <Row label="API Key">
              <input type="password" placeholder="sk-ant-..." value={settings.apiKey}
                onChange={(e) => setSettings({ apiKey: e.target.value })} />
            </Row>
            <Row label="模型">
              <input value={settings.model} onChange={(e) => setSettings({ model: e.target.value })} />
            </Row>
            <p className="set-hint">⚠️ 瀏覽器直連 Claude API 需要 CORS 允許；正式上線建議用後端代理轉發，別把 key 放前端。</p>
          </>
        )}
      </Group>

      <Group title="💞 角色設定">
        <Row label="角色名稱">
          <input value={character.name} onChange={(e) => updateChar({ name: e.target.value })} />
        </Row>
        <Row label="人設">
          <input value={character.persona} onChange={(e) => updateChar({ persona: e.target.value })} />
        </Row>
        <Row label="藍勾認證">
          <input type="checkbox" checked={character.blueCheck} onChange={(e) => updateChar({ blueCheck: e.target.checked })} />
        </Row>
      </Group>

      <Group title="🔔 互動">
        <Row label="允許角色主動找你（訊息／來電）">
          <input type="checkbox" checked={settings.proactive} onChange={(e) => setSettings({ proactive: e.target.checked })} />
        </Row>
      </Group>

      <Group title="ℹ️ 帳號">
        <div className="set-info">玩家：{player.name} · {player.mbti} · {player.age}歲</div>
        <button className="set-danger" onClick={() => { if (confirm('確定要清除所有資料、重新開始嗎？')) resetAll() }}>
          清除資料並重新開局
        </button>
      </Group>
    </div>
  )
}

function Group({ title, children }) {
  return <div className="set-group"><div className="set-title">{title}</div>{children}</div>
}
function Row({ label, children }) {
  return <div className="set-row"><span>{label}</span>{children}</div>
}
