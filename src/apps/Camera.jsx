import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store/useStore'
import './camera.css'

export default function Camera({ onBack, go }) {
  const addPhoto = useStore((s) => s.addPhoto)
  const videoRef = useRef(null)
  const canvasRef = useRef(null)
  const [err, setErr] = useState('')
  const [shot, setShot] = useState(null)
  const [facing, setFacing] = useState('user')
  const streamRef = useRef(null)

  useEffect(() => { start(); return stop }, [facing])

  const start = async () => {
    stop()
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: facing }, audio: false })
      streamRef.current = stream
      if (videoRef.current) videoRef.current.srcObject = stream
      setErr('')
    } catch (e) {
      setErr('無法存取相機：' + e.message + '（請允許瀏覽器使用相機）')
    }
  }
  const stop = () => { streamRef.current?.getTracks().forEach((t) => t.stop()) }

  const capture = () => {
    const v = videoRef.current, c = canvasRef.current
    if (!v || !c) return
    c.width = v.videoWidth; c.height = v.videoHeight
    const ctx = c.getContext('2d')
    if (facing === 'user') { ctx.translate(c.width, 0); ctx.scale(-1, 1) }
    ctx.drawImage(v, 0, 0)
    setShot(c.toDataURL('image/jpeg', 0.85))
  }
  const save = () => { addPhoto(shot); setShot(null) }

  return (
    <div className="screen cam-screen">
      <div className="appbar cam-bar">
        <button className="back" onClick={onBack}>‹</button>
        <span>相機</span>
        <div className="actions"><button onClick={() => go('album')}>相簿</button></div>
      </div>

      <div className="cam-view">
        {err && <div className="cam-err">{err}</div>}
        {!shot && <video ref={videoRef} autoPlay playsInline muted
          style={{ transform: facing === 'user' ? 'scaleX(-1)' : 'none' }} />}
        {shot && <img className="cam-preview" src={shot} alt="拍攝結果" />}
        <canvas ref={canvasRef} style={{ display: 'none' }} />
      </div>

      <div className="cam-controls">
        {!shot ? (
          <>
            <button className="cam-flip" onClick={() => setFacing(facing === 'user' ? 'environment' : 'user')}>🔄</button>
            <button className="cam-shutter" onClick={capture} />
            <span style={{ width: 44 }} />
          </>
        ) : (
          <>
            <button className="cam-text" onClick={() => setShot(null)}>重拍</button>
            <button className="cam-shutter saved" onClick={save}>✓</button>
            <span style={{ width: 44 }} />
          </>
        )}
      </div>
    </div>
  )
}
