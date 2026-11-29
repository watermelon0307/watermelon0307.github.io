import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store/useStore'
import { generateReply } from '../ai/aiClient'
import { sendMulti } from '../engine/proactive'
import TransferSheet from '../components/TransferSheet'
import RecordPanel from '../components/RecordPanel'
import './messages.css'

export default function Messages({ onBack }) {
  const {
    messages, character, player, addMessage, clearUnread,
    adjustAffinity, relationship,
  } = useStore()
  const [text, setText] = useState('')
  const [typing, setTyping] = useState(false)
  const [sheet, setSheet] = useState(null) // 'transfer' | 'redpacket'
  const [showRecords, setShowRecords] = useState(false)
  const [search, setSearch] = useState('')
  const [searching, setSearching] = useState(false)
  const endRef = useRef(null)

  useEffect(() => { clearUnread('messages') }, [])
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }) }, [messages, typing])

  const send = async () => {
    const t = text.trim()
    if (!t) return
    addMessage({ from: 'me', type: 'text', text: t })
    setText('')
    adjustAffinity(1)
    await aiRespond(t)
  }

  const aiRespond = async (userText, extra) => {
    setTyping(true)
    const msgs = await generateReply({ userText, extraInstruction: extra })
    setTyping(false)
    sendMulti(msgs, false) // 在聊天頁內，不算未讀
  }

  const filtered = search
    ? messages.filter((m) => (m.text || '').includes(search))
    : messages

  return (
    <div className="screen msg-screen">
      <div className="appbar">
        <button className="back" onClick={onBack}>‹</button>
        <span>{character.name}</span>
        <div className="actions">
          <button onClick={() => setSearching((v) => !v)}>🔍</button>
          <button onClick={() => setShowRecords(true)}>💰</button>
        </div>
      </div>

      {searching && (
        <div className="msg-search">
          <input autoFocus placeholder="搜尋聊天紀錄" value={search} onChange={(e) => setSearch(e.target.value)} />
          {search && <button onClick={() => setSearch('')}>✕</button>}
        </div>
      )}

      <div className="msg-list">
        {filtered.length === 0 && (
          <div className="msg-empty">和 {character.name} 開始聊天吧 💬<br />
            <small>試著打聲招呼，TA 會連發好幾條回你～</small></div>
        )}
        {filtered.map((m) => <Bubble key={m.id} m={m} character={character} player={player} />)}
        {typing && <TypingBubble character={character} />}
        <div ref={endRef} />
      </div>

      <div className="msg-input">
        <button className="plus" onClick={() => setSheet(sheet ? null : 'menu')}>＋</button>
        <input
          value={text} placeholder="說點什麼…"
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && send()}
        />
        <button className="send" disabled={!text.trim()} onClick={send}>傳送</button>
      </div>

      {sheet === 'menu' && (
        <div className="io-menu pop-in">
          <button onClick={() => { setSheet('transfer') }}><span>💸</span>轉帳</button>
          <button onClick={() => { setSheet('redpacket') }}><span>🧧</span>紅包</button>
          <button onClick={() => { setSheet(null); requestImage(addMessage, aiRespond) }}><span>🖼️</span>圖片</button>
        </div>
      )}

      {(sheet === 'transfer' || sheet === 'redpacket') && (
        <TransferSheet
          kind={sheet}
          onClose={() => setSheet(null)}
          onConfirm={(amount, note) => handleSend(sheet, amount, note, { addMessage, adjustAffinity, aiRespond })}
        />
      )}

      {showRecords && <RecordPanel onClose={() => setShowRecords(false)} />}
    </div>
  )
}

function handleSend(kind, amount, note, { addMessage, adjustAffinity, aiRespond }) {
  const { addTransaction } = useStore.getState()
  addMessage({ from: 'me', type: kind, amount, text: note, status: 'sent' })
  addTransaction({ kind, dir: 'out', amount, note })
  adjustAffinity(Math.min(8, Math.ceil(amount / 50)))
  aiRespond('', kind === 'redpacket'
    ? `對方傳了一個 ${amount} 元的紅包給你，你很開心地收下並道謝。`
    : `對方轉帳 ${amount} 元給你，你又驚又喜，撒嬌道謝。`)
}

function requestImage(addMessage, aiRespond) {
  const input = document.createElement('input')
  input.type = 'file'; input.accept = 'image/*'
  input.onchange = () => {
    const f = input.files[0]; if (!f) return
    const reader = new FileReader()
    reader.onload = () => {
      addMessage({ from: 'me', type: 'image', text: reader.result })
      aiRespond('', '對方傳了一張照片給你，你好奇地回應。')
    }
    reader.readAsDataURL(f)
  }
  input.click()
}

function Bubble({ m, character, player }) {
  const mine = m.from === 'me'
  return (
    <div className={`bubble-row ${mine ? 'me' : 'them'}`}>
      {!mine && <span className="b-avatar">{character.avatar}</span>}
      <div className="b-body">
        {m.type === 'text' && <div className="bubble">{m.text}</div>}
        {m.type === 'image' && <img className="bubble-img" src={m.text} alt="" />}
        {(m.type === 'transfer' || m.type === 'redpacket') && (
          <div className={`pay-card ${m.type} ${m.status === 'opened' ? 'opened' : ''}`}
               onClick={() => m.type === 'redpacket' && !mine && useStore.getState().openRedpacket(m.id)}>
            <div className="pay-icon">{m.type === 'redpacket' ? '🧧' : '💸'}</div>
            <div className="pay-info">
              <b>¥{m.amount}</b>
              <small>{m.text || (m.type === 'redpacket' ? '恭喜發財' : '轉帳')}</small>
            </div>
            <div className="pay-tag">{m.type === 'redpacket' ? '微信紅包' : '微信轉帳'}</div>
          </div>
        )}
      </div>
      {mine && <span className="b-avatar">{player.avatar}</span>}
    </div>
  )
}

function TypingBubble({ character }) {
  return (
    <div className="bubble-row them">
      <span className="b-avatar">{character.avatar}</span>
      <div className="bubble typing"><i></i><i></i><i></i></div>
    </div>
  )
}
