import { useState } from 'react'
import { useStore } from '../store/useStore'
import { generateReply } from '../ai/aiClient'
import { sendMulti } from '../engine/proactive'
import './sheet.css'

// 查看對方轉帳紀錄：需先向對方申請；同意後生成「對方視角」的往來紀錄
export default function RecordPanel({ onClose }) {
  const { transactions, recordAccess, recordRequestPending, setRecordPending, setRecordAccess, character, relationship } = useStore()
  const [search, setSearch] = useState('')

  const apply = async () => {
    setRecordPending(true)
    // 依好感度決定是否同意
    const approve = relationship.affinity >= 35 && Math.random() < (0.4 + relationship.affinity / 150)
    const msgs = await generateReply({
      extraInstruction: approve
        ? '對方申請查看你的轉帳往來紀錄，你雖然害羞但因為信任而同意了，回覆同意。'
        : '對方申請查看你的轉帳往來紀錄，你覺得害羞或還沒那麼熟，婉拒了。',
    })
    sendMulti(msgs)
    useStore.getState().pushUnread('messages', msgs.length)
    setTimeout(() => {
      if (approve) {
        seedPartnerRecords(character.name)
        setRecordAccess(true)
      } else {
        setRecordPending(false)
      }
    }, msgs.length * 900 + 400)
  }

  const list = transactions.filter((t) => !search || (t.note || '').includes(search) || String(t.amount).includes(search))
  const total = transactions.reduce((s, t) => s + (t.dir === 'out' ? t.amount : -t.amount), 0)

  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet tall" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head"><span>💰 轉帳往來紀錄</span><button onClick={onClose}>✕</button></div>

        <div className="rec-summary">
          <div><b>¥{Math.abs(total)}</b><small>{total >= 0 ? '你共給出' : '你共收到'}</small></div>
          <div><b>{transactions.length}</b><small>筆往來</small></div>
        </div>

        <div className="rec-search">
          <input placeholder="搜尋金額或留言" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>

        <div className="rec-list">
          {list.length === 0 && <div className="rec-empty">還沒有任何往來紀錄</div>}
          {list.map((t) => (
            <div key={t.id} className="rec-item">
              <span className="rec-ic">{t.kind === 'redpacket' ? '🧧' : '💸'}</span>
              <span className="rec-mid">
                <b>{t.dir === 'out' ? '我發出' : `${character.name} 發出`} · {t.kind === 'redpacket' ? '紅包' : '轉帳'}</b>
                <small>{t.note || '無留言'} · {new Date(t.ts).toLocaleString('zh-TW', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit' })}</small>
              </span>
              <span className={`rec-amt ${t.dir}`}>{t.dir === 'out' ? '-' : '+'}¥{t.amount}</span>
            </div>
          ))}
        </div>

        {!recordAccess && (
          <div className="rec-lock">
            <p>🔒 想看 {character.name} 的完整收支紀錄，需要先取得對方同意</p>
            <button className="btn-primary" disabled={recordRequestPending} onClick={apply}>
              {recordRequestPending ? '已送出申請，等待回覆…' : `向 ${character.name} 申請查看`}
            </button>
          </div>
        )}
        {recordAccess && <div className="rec-ok">✅ 已取得 {character.name} 的授權，往來紀錄已同步</div>}
      </div>
    </div>
  )
}

// 依角色性格生成對方視角的紀錄（同意後）
function seedPartnerRecords(name) {
  const { addTransaction } = useStore.getState()
  const samples = [
    { kind: 'redpacket', dir: 'in', amount: 52, note: '想你了' },
    { kind: 'transfer', dir: 'in', amount: 131.4, note: '一生一世，拿去買喜歡的東西' },
    { kind: 'redpacket', dir: 'in', amount: 6.66, note: '順順利利' },
    { kind: 'transfer', dir: 'in', amount: 520, note: '我愛你，別亂花😤' },
  ]
  samples.forEach((s, i) => setTimeout(() => addTransaction(s), i * 120))
}
