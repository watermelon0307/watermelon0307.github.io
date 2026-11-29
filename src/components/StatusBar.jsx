import { useEffect, useState } from 'react'

export default function StatusBar() {
  const [time, setTime] = useState(nowStr())
  useEffect(() => {
    const t = setInterval(() => setTime(nowStr()), 10000)
    return () => clearInterval(t)
  }, [])
  return (
    <div className="statusbar">
      <span>{time}</span>
      <span className="right">
        <span>📶</span><span>📡</span><span>🔋</span>
      </span>
    </div>
  )
}

function nowStr() {
  const d = new Date()
  return d.getHours().toString().padStart(2, '0') + ':' + d.getMinutes().toString().padStart(2, '0')
}
