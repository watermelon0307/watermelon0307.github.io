import { useEffect, useState } from 'react'
import { useStore } from '../store/useStore'
import { generateReply } from '../ai/aiClient'
import { sendMulti } from '../engine/proactive'
import './call.css'

export default function IncomingCall() {
  const { incomingCall, character, setIncomingCall, adjustAffinity, adjustJealousy } = useStore()
  const [state, setState] = useState('ringing') // ringing / talking
  const [secs, setSecs] = useState(0)

  useEffect(() => {
    if (state !== 'talking') return
    const t = setInterval(() => setSecs((x) => x + 1), 1000)
    return () => clearInterval(t)
  }, [state])

  const reasonText = {
    jealous: '想確認你心裡有沒有別人…',
    activity: '你又只顧著玩，TA 來電了',
    miss: '突然好想你',
  }[incomingCall?.reason] || '來電'

  const accept = () => { setState('talking'); adjustAffinity(3); adjustJealousy(-15) }
  const decline = async () => {
    adjustJealousy(10); adjustAffinity(-2)
    const msgs = await generateReply({ extraInstruction: '對方拒接了你的電話，你有點受傷又有點生氣，傳訊息表達。' })
    sendMulti(msgs)
    useStore.getState().pushUnread('messages', msgs.length)
    setIncomingCall(null)
  }
  const hangup = () => setIncomingCall(null)

  return (
    <div className="call-overlay fade-in">
      <div className="call-top">
        <div className="call-avatar">{character.avatar}</div>
        <h2>{character.name}</h2>
        <p>{state === 'ringing' ? reasonText : fmt(secs)}</p>
      </div>

      {state === 'ringing' ? (
        <div className="call-actions">
          <button className="call-btn decline" onClick={decline}>✕<span>拒接</span></button>
          <button className="call-btn accept" onClick={accept}>📞<span>接聽</span></button>
        </div>
      ) : (
        <div className="call-actions one">
          <button className="call-btn decline" onClick={hangup}>📵<span>掛斷</span></button>
        </div>
      )}
    </div>
  )
}

function fmt(s) {
  return `通話中 ${String(Math.floor(s / 60)).padStart(2,'0')}:${String(s % 60).padStart(2,'0')}`
}
