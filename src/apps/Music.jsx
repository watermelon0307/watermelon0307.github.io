import { useEffect, useRef, useState } from 'react'
import { useStore } from '../store/useStore'
import './music.css'

export default function Music({ onBack }) {
  const { tracks, addTrack, removeTrack } = useStore()
  const [current, setCurrent] = useState(null)
  const [playing, setPlaying] = useState(false)
  const [progress, setProgress] = useState(0)
  const [showAdd, setShowAdd] = useState(false)
  const audioRef = useRef(null)

  useEffect(() => {
    if (tracks.length === 0) {
      addTrack({ title: '示範：上傳你的歌', artist: '點右上＋加入音樂', kind: 'audio', src: '', cover: '🎵' })
    }
  }, [])

  const playTrack = (t) => {
    setCurrent(t)
    if (t.kind === 'audio' && t.src) {
      setTimeout(() => { audioRef.current?.play(); setPlaying(true) }, 50)
    } else {
      setPlaying(true)
    }
  }
  const toggle = () => {
    if (!current) return
    if (current.kind === 'audio') {
      if (playing) audioRef.current?.pause(); else audioRef.current?.play()
    }
    setPlaying((p) => !p)
  }

  return (
    <div className="screen mu-screen">
      <div className="appbar mu-bar">
        <button className="back" onClick={onBack}>‹</button>
        <span>音樂</span>
        <div className="actions"><button onClick={() => setShowAdd(true)}>＋</button></div>
      </div>

      {current && (current.kind === 'youtube' || current.kind === 'bilibili') && (
        <div className="mu-video">
          <iframe title="player" src={embedUrl(current)} allow="autoplay; encrypted-media; fullscreen"
            allowFullScreen frameBorder="0" />
        </div>
      )}

      {current && current.kind === 'audio' && (
        <div className="mu-now">
          <div className={`mu-disc ${playing ? 'spin' : ''}`}>{current.cover || '🎵'}</div>
          <h3>{current.title}</h3>
          <p>{current.artist}</p>
          <audio ref={audioRef} src={current.src}
            onTimeUpdate={(e) => setProgress(e.target.currentTime / (e.target.duration || 1) * 100)}
            onEnded={() => setPlaying(false)} />
          <div className="mu-bar-prog"><span style={{ width: progress + '%' }} /></div>
          <div className="mu-controls">
            <button>⏮</button>
            <button className="play" onClick={toggle}>{playing ? '⏸' : '▶️'}</button>
            <button>⏭</button>
          </div>
        </div>
      )}

      <div className="mu-list">
        <div className="mu-list-title">我的音樂庫</div>
        {tracks.map((t) => (
          <div key={t.id} className={`mu-item ${current?.id === t.id ? 'on' : ''}`}>
            <span className="mu-ic" onClick={() => playTrack(t)}>{kindIcon(t.kind)}</span>
            <span className="mu-meta" onClick={() => playTrack(t)}>
              <b>{t.title}</b><small>{t.artist} · {kindLabel(t.kind)}</small>
            </span>
            <button className="mu-del" onClick={() => removeTrack(t.id)}>🗑</button>
          </div>
        ))}
      </div>

      {showAdd && <AddTrack onClose={() => setShowAdd(false)} addTrack={addTrack} />}
    </div>
  )
}

function AddTrack({ onClose, addTrack }) {
  const [tab, setTab] = useState('file')
  const [link, setLink] = useState('')
  const [title, setTitle] = useState('')

  const onFile = () => {
    const input = document.createElement('input')
    input.type = 'file'; input.accept = 'audio/*'
    input.onchange = () => {
      const f = input.files[0]; if (!f) return
      const url = URL.createObjectURL(f)
      addTrack({ title: title || f.name.replace(/\.[^.]+$/, ''), artist: '本地上傳', kind: 'audio', src: url, cover: '🎧' })
      onClose()
    }
    input.click()
  }
  const onLink = () => {
    if (!link.trim()) return
    const kind = link.includes('bilibili') ? 'bilibili' : link.includes('youtu') ? 'youtube' : 'audio'
    addTrack({ title: title || (kind === 'audio' ? '外部音檔' : kind + ' 影片'), artist: '連結匯入', kind, src: link.trim(), cover: '🔗' })
    onClose()
  }

  return (
    <div className="sheet-overlay" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()}>
        <div className="sheet-head"><span>加入音樂</span><button onClick={onClose}>✕</button></div>
        <div className="mu-tabs">
          {[['file','📁 上傳檔案'],['link','🔗 貼連結']].map(([v,l]) => (
            <button key={v} className={tab === v ? 'on' : ''} onClick={() => setTab(v)}>{l}</button>
          ))}
        </div>
        <input className="note-input" placeholder="歌曲名稱（選填）" value={title} onChange={(e) => setTitle(e.target.value)} />
        {tab === 'file' ? (
          <button className="btn-primary" onClick={onFile}>選擇音檔上傳 🎵</button>
        ) : (
          <>
            <input className="note-input" placeholder="貼上 YouTube / Bilibili / 音檔網址"
              value={link} onChange={(e) => setLink(e.target.value)} />
            <button className="btn-primary" disabled={!link.trim()} onClick={onLink}>匯入並可播放畫面</button>
          </>
        )}
      </div>
    </div>
  )
}

function embedUrl(t) {
  if (t.kind === 'youtube') {
    const id = ytId(t.src)
    return `https://www.youtube.com/embed/${id}?autoplay=1`
  }
  if (t.kind === 'bilibili') {
    const bv = (t.src.match(/BV[\w]+/) || [])[0]
    return bv ? `https://player.bilibili.com/player.html?bvid=${bv}&autoplay=1` : t.src
  }
  return t.src
}
function ytId(url) {
  const m = url.match(/(?:v=|youtu\.be\/|embed\/)([\w-]{11})/)
  return m ? m[1] : url
}
function kindIcon(k) { return { audio: '🎵', youtube: '▶️', bilibili: '📺' }[k] || '🎵' }
function kindLabel(k) { return { audio: '音檔', youtube: 'YouTube', bilibili: 'Bilibili' }[k] || '音檔' }
