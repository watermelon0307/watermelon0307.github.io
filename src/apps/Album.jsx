import { useStore } from '../store/useStore'

export default function Album({ onBack }) {
  const photos = useStore((s) => s.photos)
  return (
    <div className="screen" style={{ background: 'var(--bg-app)' }}>
      <div className="appbar">
        <button className="back" onClick={onBack}>‹</button>
        <span>相簿 ({photos.length})</span>
      </div>
      {photos.length === 0 ? (
        <div style={{ textAlign: 'center', color: 'var(--text-sub)', marginTop: 60 }}>
          還沒有照片<br /><small>到相機拍一張吧 📷</small>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 2, padding: 2 }}>
          {photos.map((p) => (
            <img key={p.id} src={p.src} alt="" style={{ width: '100%', aspectRatio: '1', objectFit: 'cover' }} />
          ))}
        </div>
      )}
    </div>
  )
}
