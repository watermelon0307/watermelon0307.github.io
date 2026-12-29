import { useState, useRef, useEffect } from "react";
import { FileVideo, Play, Pause, Download } from "lucide-react";
import { Recorder, Scene } from "./media";
import type { Custom } from "./data";

// The source video and recordings stay in memory until this editor closes.
export function Studio({ draft, volume }: { draft: Custom; volume: number }) {
  const script = draft.script!,
    time = draft.timing!,
    length = 2 * time;
  const [url, setUrl] = useState(""),
    [duration, durationTo] = useState(0),
    [offset, trim] = useState(0),
    [pos, seek] = useState(0),
    [playing, setPlay] = useState(false),
    [role, choose] = useState(0),
    [tracks, record] = useState(["", ""]),
    [error, fail] = useState(""),
    [busy, lock] = useState(false);
  const v = useRef<HTMLVideoElement>(null),
    audio = useRef<HTMLAudioElement | null>(null);
  const start = useRef(0),
    frame = useRef(0),
    track = useRef(-1);
  const current = +(pos >= time);
  function stop() {
    cancelAnimationFrame(frame.current);
    v.current?.pause();
    audio.current?.pause();
    track.current = -1;
    setPlay(false);
  }
  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      audio.current?.pause();
      if (url) URL.revokeObjectURL(url);
    },
    [url],
  );
  useEffect(() => {
    stop();
    lock(false);
    seek(0);
    trim(0);
    if (v.current) v.current.currentTime = 0;
  }, [time, url]);
  function jump(n: number) {
    stop();
    seek(n);
    if (v.current) v.current.currentTime = n + offset;
  }
  function run(begin: number, recording = false) {
    stop();
    fail("");
    start.current = performance.now() - begin * 1000;
    const end = recording ? begin + time : length;
    const video = v.current;
    if (video) {
      video.currentTime = offset + begin;
      video
        .play()
        .catch(() => fail("無法播放這個影片格式，請改用瀏覽器支援的短片。"));
    }
    setPlay(true);
    function loop() {
      const t = (performance.now() - start.current) / 1000;
      seek(Math.min(t, end));
      if (t >= end) {
        stop();
        return;
      }
      const part = +(t >= time);
      if (!recording && track.current !== part) {
        audio.current?.pause();
        track.current = part;
        if (tracks[part]) {
          const a = (audio.current = new Audio(tracks[part]));
          a.volume = volume;
          if (t - part * time > 0.1) a.currentTime = t - part * time;
          a.play().catch(() => fail("這個瀏覽器無法播放該錄音。"));
        }
      }
      frame.current = requestAnimationFrame(loop);
    }
    loop();
  }
  const tooShort = !!url && duration < length;
  return (
    <section className="studio stack">
      <div className="between">
        <h3>短片試錄</h3>
        <label className="upload">
          <FileVideo size={18} />
          載入短片
          <input
            type="file"
            accept="video/*"
            disabled={busy}
            onChange={(e) => {
              const file = e.target.files?.[0];
              if (file) {
                durationTo(0);
                setUrl(URL.createObjectURL(file));
                fail("");
              }
            }}
          />
        </label>
      </div>
      <p>
        請選擇你有權使用的影片。影片和試錄只在這次編輯中保留，儲存劇本會保留角色、字幕及每段長度。
      </p>
      {url ? (
        <>
          <div className="screen">
            <video
              ref={v}
              src={url}
              preload="auto"
              playsInline
              muted
              onLoadedMetadata={(e) => durationTo(e.currentTarget.duration)}
              onError={() => fail("無法讀取影片，請選其他格式。")}
            />
            <b>{script[current + 3]}</b>
          </div>
          {tooShort ? (
            <p>請縮短每段長度或載入至少 {length} 秒的影片。</p>
          ) : (
            <label>
              影片起點 · {offset.toFixed(1)} s
              <input
                type="range"
                min="0"
                max={Math.max(duration - length, 0)}
                step=".1"
                value={offset}
                disabled={busy}
                onChange={(e) => {
                  stop();
                  trim(+e.target.value);
                  seek(0);
                  if (v.current) v.current.currentTime = +e.target.value;
                }}
              />
            </label>
          )}
        </>
      ) : (
        <Scene script={script} time={time} role={current} />
      )}
      <div className="row">
        <button
          className="round"
          disabled={tooShort || busy}
          aria-label={playing ? "暫停預覽" : "預覽合音"}
          onClick={() => (playing ? stop() : run(pos >= length ? 0 : pos))}
        >
          {playing ? <Pause /> : <Play />}
        </button>
        <input
          aria-label="預覽時間軸"
          type="range"
          min="0"
          max={length}
          value={pos}
          step=".05"
          disabled={busy}
          onChange={(e) => jump(+e.target.value)}
        />
        <small>{pos.toFixed(1)}s</small>
      </div>
      <div className="lanes">
        {[0, 1].map((i) => (
          <button
            className={role === i ? "chosen" : ""}
            key={i}
            disabled={busy}
            onClick={() => {
              choose(i);
              jump(i * time);
            }}
          >
            {script[i + 1]} · {tracks[i] ? "已錄製" : time + "s"}
          </button>
        ))}
        <span style={{ left: (pos / length) * 100 + "%" }} />
      </div>
      <b>
        {script[role + 1]}「{script[role + 3]}」
      </b>
      {!tooShort && (
        <Recorder
          key={role + "-" + time}
          duration={time}
          volume={volume}
          onRecord={(on) => {
            lock(on);
            if (on) run(role * time, true);
            else stop();
          }}
          studio
          submit={(clip) => {
            record(tracks.map((s, i) => (i === role ? clip : s)));
            choose(1 - role);
            jump((1 - role) * time);
          }}
        />
      )}
      {tracks.map((s, i) =>
        s ? (
          <a
            key={i}
            href={s}
            download={
              "VOX-" + (i + 1) + (s.includes("audio/mp4") ? ".m4a" : ".webm")
            }
          >
            <Download size={16} /> 下載音軌 {i + 1} · {script[i + 1]}
          </a>
        ) : null,
      )}
      {error && <p role="alert">{error}</p>}
    </section>
  );
}
