import { similarity } from "./similarity";
import { useState, useEffect, useRef } from "react";
import { Mic, Square, Play, Pause, Check, RotateCcw } from "lucide-react";
const bars = Array.from(
  { length: 56 },
  (_, i) => 12 + Math.abs(Math.sin(i * 0.57) * Math.cos(i * 1.64)) * 80,
);
export function PlayerAudio({
  src,
  volume,
  auto = false,
  disc = false,
  max = Infinity,
  paused = false,
  ended,
}: {
  src: string;
  volume: number;
  auto?: boolean;
  disc?: boolean;
  max?: number;
  paused?: boolean;
  ended?: () => void;
}) {
  const a = useRef<HTMLAudioElement>(null);
  const [playing, play] = useState(false),
    [time, tick] = useState(0),
    [duration, set] = useState(0),
    [error, fail] = useState(false),
    [wave, shape] = useState(bars);
  const length = Math.min(duration, max);
  useEffect(() => {
    if (a.current) a.current.volume = volume;
  }, [volume]);
  useEffect(() => {
    const audio = a.current!;
    if (paused) {
      audio.pause();
      return;
    }
    if (auto) audio.play().catch(() => {});
    return () => audio.pause();
  }, [src, paused]);
  useEffect(() => {
    if (!disc && !src.startsWith("data:")) return;
    let live = true;
    fetch(src)
      .then((r) => r.arrayBuffer())
      .then((buf) => new OfflineAudioContext(1, 1, 22050).decodeAudioData(buf))
      .then((data) => {
        if (!live) return;
        set(data.duration);
        const c = data.getChannelData(0),
          step = Math.max(
            1,
            Math.floor(
              (Math.min(data.duration, max) * data.sampleRate) / bars.length,
            ),
          );
        shape(
          bars.map((_, i) => {
            let peak = 0;
            for (let n = 0; n < step; n += 4)
              peak = Math.max(peak, Math.abs(c[i * step + n] || 0));
            return 7 + Math.sqrt(peak) * 90;
          }),
        );
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, [src, max, disc]);
  function toggle() {
    let audio = a.current!;
    if (!audio.paused) audio.pause();
    else {
      if (audio.currentTime >= length - 0.02 || audio.ended)
        audio.currentTime = 0;
      audio.play().catch(() => fail(true));
    }
  }
  useEffect(() => {
    if (!playing) return;
    let frame = 0;
    function run() {
      const audio = a.current;
      if (!audio) return;
      tick(Math.min(max, audio.currentTime));
      if (audio.currentTime >= max) {
        audio.pause();
        ended?.();
        return;
      }
      frame = requestAnimationFrame(run);
    }
    run();
    return () => cancelAnimationFrame(frame);
  }, [playing, max]);
  return (
    <div className="player">
      <audio
        ref={a}
        src={src}
        preload="metadata"
        onDurationChange={(e) => {
          if (isFinite(e.currentTarget.duration)) set(e.currentTarget.duration);
        }}
        onPlay={() => play(true)}
        onPause={() => play(false)}
        onEnded={() => {
          play(false);
          ended?.();
        }}
        onError={() => fail(true)}
      />
      {disc && (
        <div className={"disc " + (playing ? "spin" : "")}>
          <div>VOX</div>
        </div>
      )}
      <div className="row">
        <button
          aria-label={playing ? "暫停播放" : "播放聲音"}
          className="round"
          disabled={paused}
          onClick={toggle}
        >
          {playing ? <Pause /> : <Play />}
        </button>
        <div className="waveform">
          {wave.map((h, i) => (
            <i
              key={i}
              style={{
                height: h + "%",
                background:
                  i / wave.length < time / length ? "var(--purple)" : "",
              }}
            />
          ))}
        </div>
        <small>
          {Math.floor(time)} / {Math.round(length) || "–"} s
        </small>
      </div>
      {error && <p>此裝置無法播放音訊。</p>}
    </div>
  );
}
export function Recorder({
  submit,
  volume,
  duration = 8,
  reference,
  studio,
  onRecord,
}: {
  studio?: boolean;
  onRecord?: (on: boolean) => void;
  reference?: string;
  submit?: (s: string) => void;
  volume: number;
  duration?: number;
}) {
  const [clip, set] = useState(""),
    [state, status] = useState(""),
    [error, fail] = useState(""),
    [time, tick] = useState(0);
  const [scores, score] = useState<Record<string, number>>({});
  const rec = useRef<MediaRecorder | null>(null),
    alive = useRef(true);
  useEffect(
    () => () => {
      alive.current = false;
      rec.current?.stream.getTracks().forEach((t) => t.stop());
    },
    [],
  );
  useEffect(() => {
    if (state !== "record") return;
    const start = performance.now(),
      timer = setInterval(() => {
        const seconds = (performance.now() - start) / 1000;
        tick(seconds);
        if (seconds >= duration && rec.current?.state === "recording")
          rec.current.stop();
      }, 50);
    return () => clearInterval(timer);
  }, [state]);
  async function begin() {
    score({});
    fail("");
    status("wait");
    tick(0);
    let stream: MediaStream | undefined;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!alive.current) {
        stream.getTracks().forEach((t) => t.stop());
        return;
      }
      const r = (rec.current = new MediaRecorder(stream, {
        audioBitsPerSecond: 96000,
      }));
      const blobs: Blob[] = [];
      r.ondataavailable = (e) => blobs.push(e.data);
      r.onstop = () => {
        r.stream.getTracks().forEach((t) => t.stop());
        if (!alive.current) return;
        onRecord?.(false);
        status("");
        const file = new Blob(blobs, { type: r.mimeType.split(";")[0] });
        if (!file.size || file.size > 1100000)
          return fail("錄音過短或檔案過大，請重新錄製。");
        const reader = new FileReader();
        reader.onload = () => set(String(reader.result));
        reader.readAsDataURL(file);
      };
      r.start();
      onRecord?.(true);
      status("record");
    } catch {
      stream?.getTracks().forEach((t) => t.stop());
      status("");
      fail("無法使用麥克風。請使用 HTTPS 或 localhost，允許麥克風權限後再試。");
    }
  }
  return (
    <div className="stack">
      {clip && <PlayerAudio src={clip} volume={volume} />}
      {state === "record" ? (
        <>
          <progress max={duration} value={time} />
          <button
            className="record"
            onClick={() =>
              rec.current?.state === "recording" && rec.current.stop()
            }
          >
            <Square />
            停止錄音 · {time.toFixed(1)} s
          </button>
        </>
      ) : (
        <button className="record" disabled={!!state} onClick={begin}>
          {clip ? <RotateCcw /> : <Mic />}
          {state ? "等待麥克風" : clip ? "重新錄製" : "開始錄音"} · {duration}{" "}
          秒
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {clip && reference && (
        <>
          <button
            disabled={!!state}
            onClick={() =>
              similarity(clip, reference)
                .then(score)
                .catch((e) => fail(e.message))
            }
          >
            本機聲音比對
          </button>
          {Object.keys(scores).length > 0 && (
            <div className="comparison">
              <h3>
                相似度{" "}
                {Math.round(
                  Object.values(scores).reduce((a, b) => a + b) /
                    Object.keys(scores).length,
                )}{" "}
                分
              </h3>
              {Object.entries(scores).map(([k, v]) => (
                <div key={k} className="between">
                  <b>{k}</b>
                  <progress value={v} max={100} />
                  {v}
                </div>
              ))}
              <p>依波形與音高估算，僅供練習，不影響投票。</p>
            </div>
          )}
        </>
      )}
      {clip && submit && (
        <>
          {!studio && <p>送出即同意將這段錄音分享給房內玩家。</p>}
          <button
            className="primary"
            onClick={() => submit(clip)}
            disabled={!!state}
          >
            <Check />
            {studio ? "套用至音軌" : "送出錄音"}
          </button>
        </>
      )}
    </div>
  );
}
export function Scene({
  script,
  role,
  improv = false,
  time,
}: {
  script: string[];
  role?: number;
  improv?: boolean;
  time: number;
}) {
  const [t, seek] = useState(0);
  useEffect(() => {
    const timer = setInterval(() => seek((n) => (n + 0.1) % (time * 2)), 100);
    return () => clearInterval(timer);
  }, [time]);
  const current = role ?? +(t >= time);
  return (
    <div className="scene">
      <div className="screen">
        <svg viewBox="0 0 480 196" aria-label="星際劇場">
          <circle cx="393" cy="35" r="29" fill="#fdd1aa" />
          <ellipse
            cx="393"
            cy="35"
            rx="50"
            ry="9"
            fill="none"
            stroke="#ffad97"
            strokeWidth="4"
            transform="rotate(-14 393 35)"
          />
          {bars.map((v, i) => (
            <circle
              key={i}
              cx={i * 11}
              cy={v * 1.6}
              r={i % 3 === 0 ? 1.7 : 0.7}
              fill="white"
            />
          ))}
          {[0, 1].map((i) => (
            <g
              key={i}
              transform={
                "translate(" +
                (135 + i * 206) +
                " " +
                (113 + (current === i ? Math.sin(t * 8) * 5 : 0)) +
                ")"
              }
              opacity={current === i ? 1 : 0.65}
            >
              <rect
                x="-51"
                y="35"
                width="102"
                height="82"
                rx="38"
                fill={i ? "#3bd5ee" : "#b991ff"}
              />
              <rect
                x="-71"
                y="-57"
                width="142"
                height="110"
                rx={i ? 28 : 55}
                fill={i ? "#8cefff" : "#e1cfff"}
              />
              <rect
                x="-57"
                y="-41"
                width="114"
                height="77"
                rx="34"
                fill="#211834"
              />
              {[-25, 25].map((x) => (
                <ellipse
                  key={x}
                  cx={x}
                  cy="-10"
                  rx="7"
                  ry={Math.sin(t * 3) > 0.98 ? 1 : 11}
                  fill="white"
                />
              ))}
              <ellipse
                cy="14"
                rx="10"
                ry={current === i ? 6 + Math.sin(17 * t) * 5 : 2}
                fill="#ff9db3"
              />
            </g>
          ))}
        </svg>
        <b>{improv ? script[current + 1] : script[current + 3]}</b>
      </div>
      <div className="timeline">
        {[0, 1].map((i) => (
          <span className={current === i ? "chosen" : ""} key={i}>
            {script[i + 1]} · {time}s
          </span>
        ))}
      </div>
    </div>
  );
}
