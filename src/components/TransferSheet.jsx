import { useState } from 'react'
import './sheet.css'

export default function TransferSheet({ kind, onClose, onConfirm }) {
  const [amount, setAmount] = useState('')
  const [note, setNote] = useState('')
  const isRed = kind === 'redpacket'
  const num = parseFloat(amount) || 0

  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className={`sheet ${isRed ? 'red' : ''}`} onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head">
          <span>{isRed ? '🧧 發紅包' : '💸 轉帳'}</span>
          <button onClick={onClose}>✕</button>
        </div>
        <div className="amount-input">
          <span>¥</span>
          <input type="number" inputMode="decimal" autoFocus placeholder="0.00"
            value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
        <input className="note-input" placeholder={isRed ? '恭喜發財，大吉大利' : '轉帳留言（選填）'}
          value={note} onChange={(e) => setNote(e.target.value)} />
        <div className="quick-amts">
          {[6.66, 52, 88, 520, 1314].map((a) => (
            <button key={a} onClick={() => setAmount(String(a))}>{a}</button>
          ))}
        </div>
        <button className="btn-primary" disabled={num <= 0}
          onClick={() => onConfirm(num, note)}>
          {isRed ? '塞進紅包' : '確認轉帳'} ¥{num || 0}
        </button>
      </div>
    </div>
  )
}
