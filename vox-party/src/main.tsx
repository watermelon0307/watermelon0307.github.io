import { connectHosted, deploymentEndpoint, type HostedRoom } from "./hosted";
import { Studio } from "./studio";
import React, { useState, useRef, useEffect } from "react";
import { createRoot } from "react-dom/client";
import {
  Gamepad2,
  Users,
  Trophy,
  Blocks,
  Settings,
  Bell,
  ChevronDown,
  Plus,
  LogIn,
  Shuffle,
  Clock3,
  X,
  Heart,
  Check,
  ArrowRight,
  Play,
  ListMusic,
  UserRound,
  DoorOpen,
  Monitor,
  Headphones,
  Mic,
  Copy,
  Crown,
  ChevronRight,
  Music2,
  Trash2,
  Pencil,
  Star,
  Film,
  QrCode,
  Maximize,
  Minus,
  Radio,
} from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { action, view, roomFor } from "./engine.js";
import {
  base,
  games,
  tracks,
  read,
  save,
  scripts,
  colors,
  type Custom,
  type Config,
  type Room,
  type Player,
} from "./data";
import "@fontsource/montserrat/latin-900-italic.css";
import "@fontsource/montserrat/latin-800.css";
import "./style.css";
import { Recorder, PlayerAudio, Scene } from "./media";
type Result = { title: string; score: number; date: string; name: string };
const minutes = [5, 10, 5, 5, 5, 10];
function randomPlan(total: number) {
  const out: number[] = [];
  while (total > 0) {
    const choices = minutes
      .map((_, i) => i)
      .filter((i) => minutes[i] <= total && i !== out.at(-1));
    const id = choices[Math.floor(Math.random() * choices.length)];
    out.push(id);
    total -= minutes[id];
  }
  return out;
}
const nav = ["遊戲大廳", "派對房間", "排行榜", "創意工坊", "我的"];
const icons = [Gamepad2, Users, Trophy, Blocks, UserRound];
const standalone = (window as Window & { voxAssets?: Record<string, string> })
  .voxAssets;
const asset = (file: string) => standalone?.[file] || "public/" + file;
const inviteKey = new URLSearchParams(location.hash.slice(1)).get("host") || "";
const invited = new URLSearchParams(location.search).get("room") || "";
function Wave() {
  return (
    <span className="wave" aria-hidden>
      {[11, 23, 35, 20, 11].map((v, i) => (
        <i key={i} style={{ height: v, animationDelay: i * -0.29 + "s" }} />
      ))}
    </span>
  );
}
function Modal({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: React.ReactNode;
}) {
  const d = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    d.current?.showModal();
    return () => d.current?.close();
  }, []);
  return (
    <dialog
      ref={d}
      onCancel={close}
      onClick={(e) => {
        if (e.target === d.current) close();
      }}
    >
      <div className="stack">
        <div className="between">
          <h2>{title}</h2>
          <button aria-label="關閉" className="icon" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
function GameCards({
  pick,
  fav,
}: {
  pick: (n: number) => void;
  fav?: number[];
}) {
  return (
    <div className="cards">
      {games.map(([title, en, num, time, color], i) =>
        fav && !fav.includes(i) ? null : (
          <button key={title} className="card" onClick={() => pick(i)}>
            <img src={asset(i + ".webp")} alt="" />
            <div className="cardText">
              <strong>{title}</strong>
              <small style={{ color }}>{en}</small>
              <div className="meta">
                <Users />
                {num} 人<span />
                <Clock3 />
                {time} 分鐘
              </div>
            </div>
          </button>
        ),
      )}
    </div>
  );
}
function Name({ name, set }: { name: string; set: (s: string) => void }) {
  return (
    <label>
      玩家暱稱
      <input
        maxLength={12}
        value={name}
        onChange={(e) => set(e.target.value)}
        placeholder="輸入暱稱"
      />
    </label>
  );
}
function App() {
  const [remember, rememberHistory] = useState(() =>
    read("historyEnabled", true),
  );
  const [page, setPage] = useState(0),
    [modal, open] = useState(invited ? "加入房間" : ""),
    [name, setName] = useState(() => read("name", "小宇")),
    [config, set] = useState<Config>(base),
    [fav, favorite] = useState<number[]>(() => read("fav", [])),
    [results, historySet] = useState<Result[]>(() => read("results", [])),
    [works, update] = useState<Custom[]>(() => read("works", [])),
    [code, enter] = useState(invited.replace(/\D/g, "").slice(0, 6)),
    [toast, tell] = useState(""),
    [room, render] = useState<Room | null>(null),
    [id, identify] = useState("me"),
    [online, connect] = useState(false),
    [volume, vol] = useState(() => read("volume", 0.7)),
    [motion, animate] = useState(() => read("motion", true)),
    [seen, mark] = useState(() => read("seen", false)),
    [busy, wait] = useState(false);
  const [endpoint, setEndpoint] = useState("");
  const hosted = useRef<HostedRoom | null>(null);
  const [checking, setChecking] = useState(!standalone);
  const local = useRef<ReturnType<typeof roomFor> | null>(null),
    socket = useRef<WebSocket | null>(null),
    timer = useRef<number>(0);
  const [plan, arrange] = useState([0, 2, 1, 4, 0]),
    [draft, edit] = useState<Custom>({ title: "" }),
    [editing, selectWork] = useState(-1);
  const notify = (s: string) => {
    tell(s);
    clearTimeout(timer.current);
    timer.current = window.setTimeout(() => tell(""), 3200);
  };
  useEffect(() => {
    if (!standalone)
      fetch("./api/status")
        .then((r) => r.text())
        .then(async (t) => {
          if (t === "vox") return connect(true);
          if (t.trim() !== "local") return;
          const url = await deploymentEndpoint();
          setEndpoint(url);
          connect(Boolean(url));
        })
        .catch(() => {})
        .finally(() => setChecking(false));
    if (invited) window.history.replaceState({}, "", location.pathname);
  }, []);
  useEffect(() => {
    document.body.classList.toggle("still", !motion);
    save("motion", motion);
    save("volume", volume);
    save("name", name);
    save("fav", fav);
    if (!save("works", works)) notify("瀏覽器無法儲存，這次變更只在本頁有效。");
    save("results", results);
    save("seen", seen);
  }, [motion, volume, name, fav, works, results, seen]);
  const me = room?.players.find((t) => t.id === id),
    host = room?.host === id;
  useEffect(() => {
    if (
      remember &&
      room?.phase === "results" &&
      me &&
      room.round + 1 >= room.plan.length
    )
      historySet((prev) =>
        [
          {
            title: room.plan.length
              ? "混合派對"
              : room.custom?.title || games[room.game][0],
            name: me.name,
            date: new Date().toLocaleString("zh-TW"),
            score: me.score,
          },
          ...prev,
        ].slice(0, 100),
      );
  }, [room?.phase]);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page, room?.phase]);
  function send(type: string, value?: unknown) {
    if (hosted.current) {
      hosted.current.send({ type, value });
      return;
    }
    if (local.current) {
      if (action(local.current, "me", { type, value }))
        render(view(local.current, "me") as Room);
      else notify("請確認所有玩家都已準備");
      return;
    }
    if (socket.current?.readyState === 1)
      socket.current.send(JSON.stringify({ type, value }));
  }
  function start(c: Config, join = false, solo = false) {
    if (busy) return;
    if (!solo && checking) return notify("正在檢查多人連線，請稍候。");
    if (!name.trim()) {
      open("個人資料");
      notify("請先設定暱稱");
      return;
    }
    if (solo || (!online && !join)) {
      const r = roomFor(
        { ...c, local: true },
        "me",
        name,
        String(Math.floor(Math.random() * 900000 + 100000)),
      );
      local.current = r;
      identify("me");
      if (solo && ![1, 5].includes(c.game))
        action(r, "me", { type: "start", value: null });
      render(view(r, "me") as Room);
      open("");
      return;
    }
    if (!online) return notify("此靜態版本僅支援本機遊玩，請使用連線版加入");
    wait(true);
    if (endpoint) {
      try {
        hosted.current = connectHosted({
          endpoint,
          config: c,
          name: name.trim(),
          joinCode: join ? code : "",
          pinnedHost: join && code === invited ? inviteKey : "",
          update: (playerId, nextRoom) => {
            identify(playerId);
            render(nextRoom);
            wait(false);
            open((m) =>
              ["建立房間", "加入房間", "混合派對", "遊戲設定"].includes(m)
                ? ""
                : m,
            );
          },
          error: notify,
          disconnected: (reason) => {
            hosted.current = null;
            wait(false);
            render(null);
            notify(reason);
          },
        });
      } catch {
        wait(false);
        notify("無法啟動好友房，請確認網路。");
      }
      return;
    }
    const s: WebSocket & { datasetRoom?: boolean } = new WebSocket(
      (location.protocol === "https:" ? "wss://" : "ws://") +
        location.host +
        "/party",
    );
    socket.current = s;
    s.onopen = () =>
      s.send(
        JSON.stringify({
          type: join ? "join" : "create",
          name,
          value: join ? code : c,
        }),
      );
    s.onmessage = (e) => {
      if (socket.current !== s) return;
      const data = JSON.parse(e.data);
      wait(false);
      if (data.error) {
        notify(data.error);
        if (!data.room && !s.datasetRoom) {
          socket.current = null;
          s.close();
        }
        return;
      }
      s.datasetRoom = true;
      identify(data.id);
      render(data.room);
      open((m) =>
        ["建立房間", "加入房間", "混合派對", "遊戲設定"].includes(m) ? "" : m,
      );
    };
    s.onclose = () => {
      if (socket.current === s) {
        socket.current = null;
        render(null);
        wait(false);
        open("");
        notify("連線已中斷，請重新加入房間");
      }
    };
  }
  function leave() {
    hosted.current?.close();
    hosted.current = null;
    local.current = null;
    socket.current?.close();
    socket.current = null;
    render(null);
    open("");
    setPage(0);
  }
  const navTo = (n: number) => {
    if (room) return open("離開房間");
    setPage(n);
    open("");
  };
  const pick = (game: number) => {
    set({ ...base, game, count: game === 3 ? 6 : 10 });
    open("遊戲設定");
  };
  const create = () => {
    set(base);
    open("建立房間");
  };
  const join = () => {
    enter("");
    open("加入房間");
  };
  const settings = (v: Partial<Config>) => set({ ...config, ...v });
  const actions = (
    <div className="row actions">
      <button className="primary" onClick={create}>
        <Plus />
        建立房間
      </button>
      <button className="outline" onClick={join}>
        <LogIn />
        加入房間
      </button>
    </div>
  );
  const library = (
    <>
      <div className="between heading">
        <h2>
          <Gamepad2 />
          選擇遊戲
        </h2>
        <button
          className="shuffle"
          onClick={() => pick(Math.floor(Math.random() * 6))}
        >
          <Shuffle />
          隨機遊玩
        </button>
      </div>
      <GameCards pick={pick} />
    </>
  );
  const profile = (
    <button
      aria-label="我的個人中心"
      className="profile"
      onClick={() => navTo(4)}
    >
      <span className="avatar">
        <img alt="" src={asset("avatar.webp")} />
      </span>
      <b>{name || "玩家"}</b>
      <ChevronDown />
    </button>
  );
  function work(c: Custom) {
    if (c.plan) {
      arrange(c.plan);
      open("混合派對");
    } else
      start(
        {
          ...base,
          custom: c,
          game: c.script ? 1 : 3,
          count: c.questions?.length || 1,
        },
        false,
        true,
      );
  }
  const saveWork = (d: Custom) => {
    if (!d.title.trim()) return notify("請輸入作品名稱");
    update(
      editing === -1
        ? [d, ...works]
        : works.map((w, i) => (i === editing ? d : w)),
    );
    open("");
    notify("已儲存至創意工坊");
  };
  const game = config.game,
    quiz = game === 0 || game === 3;
  return (
    <>
      <header>
        <div className="shell bar">
          <button
            aria-label="VOX PARTY 首頁"
            className="brand"
            onClick={() => navTo(0)}
          >
            <Wave />
            <span>
              VOX <em>PARTY</em>
            </span>
          </button>
          {!room && (
            <nav>
              {nav.map((label, i) => {
                const Icon = icons[i];
                return (
                  <button
                    key={label}
                    className={page === i ? "active" : ""}
                    onClick={() => navTo(i)}
                  >
                    <Icon />
                    <span>{label}</span>
                  </button>
                );
              })}
            </nav>
          )}
          <div className="tools">
            {!room && (
              <button
                className="icon"
                aria-label="通知"
                onClick={() => {
                  open("通知");
                  mark(true);
                }}
              >
                <Bell />
                {!seen && <i />}
              </button>
            )}
            <button
              className="icon"
              aria-label="設定"
              onClick={() => open("設定")}
            >
              <Settings />
            </button>
            {room ? (
              <button className="ghost" onClick={() => open("離開房間")}>
                <DoorOpen />
                離開
              </button>
            ) : (
              profile
            )}
          </div>
        </div>
      </header>
      <main
        className={"shell " + (room ? "inroom" : "")}
        key={room ? "room" : page}
      >
        {room && me ? (
          <PlayRoom
            {...{ room, me, host, send, open, leave, notify, volume }}
          />
        ) : page === 0 ? (
          <>
            <section className="hero">
              <div>
                <div className="kicker">
                  <Wave />
                  PARTY ROOM
                </div>
                <h1>
                  今晚玩什麼<span>？</span>
                </h1>
                <p>建立派對房間，和朋友一起玩。</p>
                {actions}
              </div>
            </section>
            {library}
          </>
        ) : (
          <>
            <div className="between heading">
              <h2>
                {React.createElement(icons[page])}
                {nav[page]}
              </h2>
              {page === 4 && (
                <button onClick={() => open("個人資料")}>
                  <Pencil />
                  編輯資料
                </button>
              )}
            </div>
            {page === 1 && (
              <>
                <section className="panel stack">
                  <h2>
                    <Radio />
                    {online ? "多人連線已就緒" : "本機遊玩"}
                  </h2>
                  {actions}
                </section>
                <div className="tiles">
                  {[
                    ["混合派對", "自由安排今晚的遊戲順序", ListMusic],
                    ["主持人模式", "大螢幕出題，手機同步作答", Monitor],
                    ["麥克風測試", "試錄並聽聽自己的聲音", Mic],
                  ].map(([a, b, I]: any) => (
                    <button
                      key={a}
                      onClick={() => {
                        if (a === "主持人模式") {
                          set({ ...base, limit: endpoint ? 8 : 30 });
                          open("建立房間");
                        } else open(a);
                      }}
                    >
                      <I />
                      <div>
                        <h3>{a}</h3>
                        <p>{b}</p>
                      </div>
                      <ChevronRight />
                    </button>
                  ))}
                </div>
                {library}
              </>
            )}
            {page === 2 && (
              <div className="panel stack">
                <h3>本機最佳戰績</h3>
                {results.length === 0 && <Empty play={() => pick(0)} />}{" "}
                {[...results]
                  .sort((a, b) => b.score - a.score)
                  .slice(0, 20)
                  .map((r, i) => (
                    <div className="line" key={i}>
                      <b>#{i + 1}</b>
                      <div>
                        {r.name}
                        <p>
                          {r.title} · {r.date}
                        </p>
                      </div>
                      <strong>{r.score} 分</strong>
                    </div>
                  ))}
              </div>
            )}
            {page === 3 && (
              <>
                <div className="tiles">
                  {["題庫工坊", "配音工坊", "派對工坊"].map((t, i) => (
                    <button
                      key={t}
                      onClick={() => {
                        selectWork(-1);
                        edit(
                          i === 0
                            ? {
                                title: "",
                                questions: [
                                  { q: "", choices: ["", "", "", ""] },
                                ],
                              }
                            : i === 1
                              ? { title: "", script: scripts[0], timing: 4 }
                              : { title: "", plan },
                        );
                        open(t);
                      }}
                    >
                      {React.createElement([Music2, Film, ListMusic][i])}
                      <div>
                        <h3>{t}</h3>
                        <p>
                          {
                            [
                              "自訂四選一題目",
                              "編輯角色、字幕與時間軸",
                              "製作混合派對模板",
                            ][i]
                          }
                        </p>
                      </div>
                      <Plus />
                    </button>
                  ))}
                </div>
                <h2>我的作品</h2>
                {!works.length && (
                  <p className="empty">還沒有作品，從上方選擇工坊開始創作。</p>
                )}
                {works.map((w, i) => (
                  <div className="line" key={i}>
                    <h3>{w.title}</h3>
                    <button
                      className="icon"
                      title="編輯"
                      onClick={() => {
                        selectWork(i);
                        edit(structuredClone(w));
                        if (w.plan) arrange(w.plan);
                        open(
                          w.plan
                            ? "派對工坊"
                            : w.script
                              ? "配音工坊"
                              : "題庫工坊",
                        );
                      }}
                    >
                      <Pencil />
                    </button>
                    <button
                      className="icon"
                      title="刪除"
                      onClick={() => {
                        selectWork(i);
                        open("刪除作品");
                      }}
                    >
                      <Trash2 />
                    </button>
                    {online && !w.plan && (
                      <button
                        title="開多人房"
                        className="icon"
                        onClick={() =>
                          start({
                            ...base,
                            game: w.script ? 1 : 3,
                            custom: w,
                            count: w.questions?.length || 1,
                          })
                        }
                      >
                        <Users />
                      </button>
                    )}
                    <button onClick={() => work(w)}>
                      <Play />
                      遊玩
                    </button>
                  </div>
                ))}
                <div className="heading">
                  <h2>
                    <Headphones />
                    原創音樂試聽
                  </h2>
                </div>
                <div className="tiles">
                  {tracks.slice(0, 10).map((t, i) => (
                    <div key={t} className="panel stack">
                      <b>{t}</b>
                      <PlayerAudio
                        src={asset("s" + i + ".mp3")}
                        volume={volume}
                      />
                    </div>
                  ))}
                </div>
              </>
            )}
            {page === 4 && (
              <>
                <section className="panel line">
                  <img
                    width="72"
                    style={{ borderRadius: "50%" }}
                    src={asset("avatar.webp")}
                  />
                  <div>
                    <h2>{name || "玩家"}</h2>
                    <p>
                      已完成 {results.length} 場 · {fav.length} 個收藏 ·{" "}
                      {works.length} 件作品
                    </p>
                  </div>
                </section>
                <h2 className="heading">
                  <Star />
                  我的成就
                </h2>
                <div className="tiles">
                  {[
                    ["初次登台", results.length > 0, "完成一場遊戲"],
                    [
                      "千分挑戰",
                      results.some((x) => x.score >= 1000),
                      "單場取得 1,000 分",
                    ],
                    ["聲音製作人", works.length > 0, "儲存第一件工坊作品"],
                  ].map(([title, on, desc]) => (
                    <div
                      key={String(title)}
                      className="panel row"
                      style={{ opacity: on ? 1 : 0.6 }}
                    >
                      <Trophy color={on ? "#ffcf76" : "#aaa"} />
                      <div>
                        <h3>{title}</h3>
                        <p>
                          {on ? "已達成 · " : ""}
                          {desc}
                        </p>
                      </div>
                    </div>
                  ))}
                </div>
                <h2 className="heading">
                  <Heart />
                  收藏遊戲
                </h2>
                {fav.length ? (
                  <GameCards pick={pick} fav={fav} />
                ) : (
                  <p>在遊戲設定中按下愛心，就能收藏喜歡的遊戲。</p>
                )}
                <h2 className="heading">
                  <Trophy />
                  遊戲紀錄
                </h2>
                {results.length === 0 ? (
                  <Empty play={() => navTo(0)} />
                ) : (
                  results.map((r, i) => (
                    <div key={i} className="line">
                      <div>
                        {r.title}
                        <p>{r.date}</p>
                      </div>
                      <strong>{r.score} 分</strong>
                    </div>
                  ))
                )}
              </>
            )}
          </>
        )}
        <footer>
          WARMTH PLAY <span>×</span> VOX PARTY　·　聲音遊樂場
        </footer>
      </main>
      {modal && (
        <Modal title={modal} close={() => open("")}>
          {["建立房間", "遊戲設定"].includes(modal) && (
            <>
              <div className="between">
                <h2>{games[game][0]}</h2>
                <button
                  className="icon"
                  aria-label="收藏"
                  aria-pressed={fav.includes(game)}
                  onClick={() =>
                    favorite(
                      fav.includes(game)
                        ? fav.filter((t) => t !== game)
                        : [...fav, game],
                    )
                  }
                >
                  <Heart fill={fav.includes(game) ? "#ffb4bd" : "none"} />
                </button>
              </div>
              <p>{games[game][5]}</p>
              {modal === "建立房間" && (
                <>
                  <Name name={name} set={setName} />
                  <label>
                    遊戲
                    <select
                      value={game}
                      onChange={(e) =>
                        set({
                          ...base,
                          game: +e.target.value,
                          count: +e.target.value === 3 ? 6 : 10,
                          limit: [0, 3].includes(+e.target.value)
                            ? config.limit
                            : 8,
                        })
                      }
                    >
                      {games.map(([t], i) => (
                        <option key={t} value={i}>
                          {t}
                        </option>
                      ))}
                    </select>
                  </label>
                </>
              )}
              {quiz ? (
                <div className="row fields">
                  <label>
                    模式
                    <select
                      value={config.mode}
                      onChange={(e) => settings({ mode: e.target.value })}
                    >
                      {[
                        "經典模式",
                        "一秒挑戰",
                        "前奏挑戰",
                        "生存模式",
                        "極速搶答",
                        "每日挑戰",
                        "紅藍對抗",
                      ].map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    題數
                    <select
                      value={config.count}
                      onChange={(e) => settings({ count: +e.target.value })}
                    >
                      {(game === 3 ? [3, 6] : [3, 5, 10, 20, 30, 50]).map(
                        (n) => (
                          <option key={n} value={n}>
                            {n} 題
                          </option>
                        ),
                      )}
                    </select>
                  </label>
                </div>
              ) : game !== 2 && game !== 4 ? (
                <label>
                  演出場景
                  <select
                    value={config.scene}
                    onChange={(e) => settings({ scene: +e.target.value })}
                  >
                    {scripts.map(([t], i) => (
                      <option key={t} value={i}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label>
                  挑戰題目
                  <select
                    value={config.scene}
                    onChange={(e) => settings({ scene: +e.target.value })}
                  >
                    {(game === 2
                      ? tracks.slice(10)
                      : scripts.map((t) => t[0])
                    ).map((t, i) => (
                      <option key={t} value={i}>
                        {t}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              {
                {
                  每日挑戰: <p>每日 UTC 00:00 更新題目順序。</p>,
                  極速搶答: (
                    <p>最快答對得 200 分，之後依序遞減 25 分，最低 100 分。</p>
                  ),
                  生存模式: <p>每人 3 顆愛心，答錯扣 1 顆，全員出局即結算。</p>,
                  紅藍對抗: <p>在準備室選擇隊伍，依全隊總分決勝。</p>,
                }[config.mode]
              }
              {checking ? (
                <p>正在檢查多人連線…</p>
              ) : endpoint ? (
                <p>
                  線上好友房 · 最多 8
                  人。房主請保持頁面開啟，離開即關房。請只將房號分享給信任的朋友。
                </p>
              ) : online ? (
                <label>
                  房間人數上限
                  <select
                    value={config.limit}
                    onChange={(e) => settings({ limit: +e.target.value })}
                  >
                    <option value={8}>好友房間 · 8 人</option>
                    {quiz && <option value={30}>小型聚會 · 30 人</option>}
                    {quiz && (
                      <option value={100}>大型主持活動 · 100 人（測試）</option>
                    )}
                  </select>
                </label>
              ) : (
                <p>本機模式 · 多人連線需啟動房間伺服器</p>
              )}
              {game === 0 && (
                <p>
                  內含 10 首原創示範曲，超過 10 題會重新洗牌。可到創意工坊試聽。
                </p>
              )}
              <button
                disabled={busy}
                className="primary"
                onClick={() => start(config)}
              >
                <Plus />
                {busy || checking
                  ? "連線中…"
                  : online
                    ? "建立房間"
                    : "建立本機房間"}
              </button>
              {modal === "遊戲設定" && (
                <button onClick={() => start(config, false, true)}>
                  <Play />
                  {quiz ? "單人遊玩" : "單人練習"}
                </button>
              )}
            </>
          )}
          {modal === "加入房間" && checking && <p>正在檢查多人連線…</p>}
          {modal === "加入房間" && !checking && !online && (
            <>
              <p>
                本機版可直接單人遊玩。加入好友的房間需要透過多人伺服器開啟遊戲。
              </p>
              <button
                onClick={() => {
                  open("");
                  navTo(0);
                }}
              >
                回到遊戲大廳
              </button>
            </>
          )}
          {modal === "加入房間" && online && (
            <form
              className="stack"
              onSubmit={(e) => {
                e.preventDefault();
                if (code.length === 6) start(base, true);
              }}
            >
              <Name name={name} set={setName} />
              <label>
                六位數房間代碼
                <input
                  autoFocus
                  className="code"
                  inputMode="numeric"
                  value={code}
                  placeholder="000 000"
                  onChange={(e) =>
                    enter(e.target.value.replace(/\D/g, "").slice(0, 6))
                  }
                />
              </label>
              {endpoint && (
                <p>
                  請確認房主身分，只加入信任的好友房。錄音送出後會經房主的裝置分享給房內玩家。
                </p>
              )}
              <button className="primary" disabled={code.length !== 6 || busy}>
                <LogIn />
                加入房間
              </button>
            </form>
          )}
          {modal === "離開房間" && (
            <>
              <p>
                {host && room && room.players.length > 1
                  ? room.hosted
                    ? "離開後將關閉好友房，所有玩家會回到大廳。"
                    : "房主會轉交給下一位玩家。"
                  : "離開後將結束目前的遊戲進度。"}
              </p>
              <button className="primary" onClick={leave}>
                確認離開
              </button>
            </>
          )}
          {modal === "通知" && (
            <>
              <h3>聲音遊樂場開放試玩！</h3>
              <p>先到創意工坊聽聽 10 首原創曲，再和朋友挑戰猜歌。</p>
              <button onClick={() => navTo(3)}>
                前往工坊
                <ArrowRight />
              </button>
            </>
          )}
          {modal === "個人資料" && (
            <>
              <Name name={name} set={setName} />
              <button
                className="primary"
                disabled={!name.trim()}
                onClick={() => open("")}
              >
                完成
              </button>
            </>
          )}
          {modal === "設定" && (
            <>
              <label>
                播放音量 · {Math.round(volume * 100)}%
                <input
                  type="range"
                  min={0}
                  max={1}
                  step=".01"
                  value={volume}
                  onChange={(e) => vol(+e.target.value)}
                />
              </label>
              <label className="between">
                動態效果
                <input
                  type="checkbox"
                  checked={motion}
                  onChange={() => animate(!motion)}
                />
              </label>
              <button onClick={() => open("麥克風測試")}>
                <Mic />
                麥克風測試
              </button>
              <label className="between">
                在此裝置儲存戰績
                <input
                  type="checkbox"
                  checked={remember}
                  onChange={() => {
                    save("historyEnabled", !remember);
                    rememberHistory(!remember);
                  }}
                />
              </label>
              {results.length > 0 && (
                <button onClick={() => open("清除戰績")}>清除本機戰績</button>
              )}
              <p>語言 · 繁體中文</p>
              <p>
                暱稱、戰績與工坊作品儲存於此瀏覽器。錄音只有在你送出後才會分享給房內玩家。
                {endpoint
                  ? "線上好友房透過 Supabase Realtime 轉送加密資料，由房主的裝置處理遊戲與錄音。關房後不會保留房間紀錄。"
                  : "房間伺服器不會將錄音寫入磁碟。"}
              </p>
            </>
          )}
          {modal === "麥克風測試" && (
            <>
              <p>試錄最長 8 秒，聲音只會留在這台裝置。</p>
              <Recorder volume={volume} />
            </>
          )}
          {modal === "清除戰績" && (
            <>
              <p>確定刪除此裝置的 {results.length} 筆戰績？</p>
              <button
                onClick={() => {
                  historySet([]);
                  open("設定");
                }}
              >
                確認清除
              </button>
            </>
          )}
          {modal === "刪除作品" && (
            <>
              <p>確定刪除「{works[editing]?.title}」？</p>
              <button
                onClick={() => {
                  update(works.filter((_, i) => i !== editing));
                  open("");
                }}
              >
                確認刪除
              </button>
            </>
          )}
          {modal.endsWith("工坊") && (
            <label>
              作品名稱
              <input
                value={draft.title}
                maxLength={28}
                onChange={(e) => edit({ ...draft, title: e.target.value })}
              />
            </label>
          )}
          {["混合派對", "派對工坊"].includes(modal) && (
            <>
              <div className="row">
                {[15, 30, 60].map((m) => (
                  <button key={m} onClick={() => arrange(randomPlan(m))}>
                    <Shuffle />
                    {m} 分
                  </button>
                ))}
              </div>
              <p>
                含頒獎 2 分鐘 · 預計共{" "}
                {plan.reduce((sum, id) => sum + minutes[id], 2)} 分鐘
              </p>
              {plan.length > 1 && plan.at(-1) === 0 && (
                <p>最後一輪猜歌採用一秒挑戰。</p>
              )}
              {plan.map((n, i) => (
                <div className="row" key={i}>
                  <b>{i + 1}</b>
                  <select
                    aria-label={"第 " + (i + 1) + " 輪"}
                    value={n}
                    onChange={(e) =>
                      arrange(
                        plan.map((v, j) => (i === j ? +e.target.value : v)),
                      )
                    }
                  >
                    {games.map(([t], k) => (
                      <option key={t} value={k}>
                        {t}
                      </option>
                    ))}
                  </select>
                  <small style={{ whiteSpace: "nowrap" }}>
                    {minutes[n]} 分
                  </small>
                  <button
                    aria-label="移除"
                    className="icon"
                    disabled={plan.length === 1}
                    onClick={() => arrange(plan.filter((_, j) => j !== i))}
                  >
                    <Trash2 />
                  </button>
                </div>
              ))}
              <button
                disabled={plan.length >= 15}
                onClick={() => arrange([...plan, 0])}
              >
                <Plus />
                加入一輪
              </button>
              {modal === "混合派對" ? (
                <>
                  <button
                    className="primary"
                    onClick={() => start({ ...base, plan, count: 3 })}
                  >
                    建立混合派對
                  </button>
                  <button
                    onClick={() => {
                      selectWork(-1);
                      edit({ title: "", plan });
                      open("派對工坊");
                    }}
                  >
                    另存模板
                  </button>
                </>
              ) : (
                <button
                  className="primary"
                  onClick={() => saveWork({ ...draft, plan })}
                >
                  儲存模板
                </button>
              )}
            </>
          )}
          {modal === "配音工坊" && draft.script && (
            <>
              {draft.script.map((v, i) => (
                <label key={i}>
                  {["片場", "角色 A", "角色 B", "字幕 A", "字幕 B"][i]}
                  <input
                    value={v}
                    onChange={(e) =>
                      edit({
                        ...draft,
                        script: draft.script!.map((s, k) =>
                          k === i ? e.target.value : s,
                        ),
                      })
                    }
                  />
                </label>
              ))}
              <label>
                每段長度 · {draft.timing} 秒
                <input
                  type="range"
                  min="2"
                  max="8"
                  value={draft.timing}
                  onChange={(e) => edit({ ...draft, timing: +e.target.value })}
                />
              </label>
              <Studio draft={draft} volume={volume} />
              <button
                className="primary"
                disabled={draft.script.some((t) => !t.trim())}
                onClick={() => saveWork(draft)}
              >
                儲存劇本
              </button>
            </>
          )}
          {modal === "題庫工坊" && draft.questions && (
            <>
              {draft.questions.map((q, i) => (
                <div className="stack" key={i}>
                  <label>
                    第 {i + 1} 題
                    <input
                      placeholder="輸入題目"
                      value={q.q}
                      onChange={(e) => {
                        q.q = e.target.value;
                        edit({ ...draft });
                      }}
                    />
                  </label>
                  {q.choices.map((t, k) => (
                    <input
                      key={k}
                      value={t}
                      placeholder={k ? "干擾選項 " + k : "正確答案"}
                      onChange={(e) => {
                        q.choices[k] = e.target.value;
                        edit({ ...draft });
                      }}
                    />
                  ))}
                  <button
                    disabled={draft.questions!.length < 2}
                    onClick={() =>
                      edit({
                        ...draft,
                        questions: draft.questions!.filter((_, j) => i !== j),
                      })
                    }
                  >
                    移除這題
                  </button>
                </div>
              ))}
              <button
                onClick={() =>
                  edit({
                    ...draft,
                    questions: [
                      ...draft.questions!,
                      { q: "", choices: ["", "", "", ""] },
                    ],
                  })
                }
              >
                新增題目
              </button>
              <button
                className="primary"
                disabled={draft.questions.some(
                  (q) =>
                    !q.q.trim() ||
                    q.choices.some((t) => !t.trim()) ||
                    new Set(q.choices).size < 4,
                )}
                onClick={() => saveWork(draft)}
              >
                儲存題庫
              </button>
            </>
          )}
          {toast && <div className="toast">{toast}</div>}
        </Modal>
      )}
      {toast && !modal && (
        <div role="status" className="toast">
          {toast}
        </div>
      )}
    </>
  );
}
function Empty({ play }: { play: () => void }) {
  return (
    <div className="empty">
      <p>完成第一場遊戲，留下你的戰績。</p>
      <button className="primary" onClick={play}>
        開始遊玩
      </button>
    </div>
  );
}
function PlayRoom({
  room: r,
  me,
  host,
  send,
  open,
  leave,
  notify,
  volume,
}: {
  room: Room;
  me: Player;
  host: boolean;
  send: (t: string, v?: any) => void;
  open: (s: string) => void;
  leave: () => void;
  notify: (s: string) => void;
  volume: number;
}) {
  const { game, phase, players, custom } = r;
  const [qr, showQR] = useState(false),
    [manage, managing] = useState(false);
  async function copyText(text: string, done: string) {
    try {
      await navigator.clipboard.writeText(text);
      notify(done);
    } catch {
      notify("瀏覽器無法自動複製，請手動選取。");
    }
  }
  const link =
    location.origin +
    location.pathname +
    "?room=" +
    r.code +
    (r.hosted ? "#host=" + encodeURIComponent(r.host) : "");
  const script = custom?.script || scripts[r.scene];
  const title = custom?.title || games[game][0],
    correct = custom?.questions ? 0 : r.question;
  const q = custom?.questions?.[r.question],
    key = game === 2 ? Math.min(5, r.scene) + 10 : r.question;
  const answer = (i: number) => (q ? q.choices[i] : tracks[i]);
  const ranked = [...players].sort((a, b) => b.score - a.score);
  const clips = players.filter((t) => t.clip);
  const prev = players[players.indexOf(me) - 1];
  const last = r.round + 1 >= r.plan.length;
  const team = r.mode === "紅藍對抗";
  const end = r.index + 1 === r.count || players.every((p) => !p.lives);
  const totals = [0, 1].map((i) =>
    players.filter((p) => p.role === i).reduce((s, p) => s + p.score, 0),
  );
  const teamScore = team && (
    <div className="between">
      <b style={{ color: "#ffb4bd" }}>紅隊 {totals[0]} 分</b>
      <b style={{ color: "#a9d8ff" }}>藍隊 {totals[1]} 分</b>
    </div>
  );
  const options =
    phase === "quiz" ? (
      <div className="stack center">
        <div className="between">
          <b>
            第 {String(r.index + 1).padStart(2, "0")} / {r.count} 題
          </b>
          <b>
            {r.mode === "生存模式" ? "♥".repeat(me.lives) + " " : ""}
            {me.score} 分
          </b>
        </div>
        <h2>{q?.q || (game === 0 ? "這是哪一首歌？" : "這是什麼聲音？")}</h2>
        {!q && (
          <PlayerAudio
            disc
            auto
            key={r.serial}
            paused={r.paused}
            src={asset("s" + key + ".mp3")}
            volume={volume}
            max={
              r.mode === "一秒挑戰" || (r.plan.length > 1 && last && game === 0)
                ? 1
                : r.mode === "前奏挑戰"
                  ? 4
                  : 15
            }
          />
        )}
        <div className="answers">
          {r.options.map((i, n) => (
            <button
              key={i}
              className={
                r.reveal && i === correct
                  ? "right"
                  : me.answer === i
                    ? r.reveal
                      ? "wrong"
                      : "chosen"
                    : ""
              }
              disabled={
                !me.lives || me.answer !== undefined || r.reveal || r.paused
              }
              onClick={() => send("answer", i)}
            >
              <b>{"ABCD"[n]}</b>
              {answer(i)}
            </button>
          ))}
        </div>
        {r.reveal ? (
          <h3>
            {me.answer === correct
              ? "答對了！ +" + me.gain
              : "正解是「" + answer(correct) + "」"}
          </h3>
        ) : (
          <p>
            {!me.lives
              ? "已出局，觀戰中"
              : r.paused
                ? "主持人已暫停"
                : me.answer === undefined
                  ? "選擇一個答案"
                  : "已送出，等待其他玩家"}{" "}
            · {players.filter((t) => t.lives && t.answer !== undefined).length}/
            {players.filter((t) => t.lives).length}
          </p>
        )}
        {host &&
          (r.reveal ? (
            <button className="primary" onClick={() => send("next")}>
              {end ? "查看排名" : "下一題"}
              <ArrowRight />
            </button>
          ) : (
            !r.local && (
              <div className="row wrap">
                <button onClick={() => send("pause")}>
                  {r.paused ? "繼續" : "暫停"}
                </button>
                <button onClick={() => send("replay")}>重播</button>
                <button onClick={() => send("reveal")}>公布答案</button>
                <button onClick={() => send("next")}>跳題</button>
              </div>
            )
          ))}
      </div>
    ) : null;
  return (
    <>
      <div className="between heading">
        <h2>
          {r.plan.length ? "第 " + (r.round + 1) + " 輪 · " : ""}
          {title}
        </h2>
        <button
          className="icon"
          title="全螢幕"
          onClick={() => {
            if (document.fullscreenElement) document.exitFullscreen();
            else
              document.documentElement
                .requestFullscreen?.()
                .catch(() => notify("裝置不支援全螢幕"));
          }}
        >
          <Maximize />
        </button>
      </div>
      <div className="roomGrid">
        <div className="panel stack stage" key={phase}>
          {phase === "ready" && (
            <>
              <img className="cover" src={asset(game + ".webp")} alt="" />
              <h2>遊戲準備室</h2>
              <p>{custom?.questions ? "完成工坊自訂題庫。" : games[game][5]}</p>
              {r.plan.length > 0 && (
                <p>{r.plan.map((n) => games[n][0]).join(" → ")}</p>
              )}
              {game === 0 || game === 3 ? (
                <h3>
                  {r.mode} · {r.count} 題
                </h3>
              ) : (
                <>
                  {(game === 1 || game === 5) && (
                    <label>
                      選擇角色
                      <select
                        value={me.role}
                        onChange={(e) => send("role", +e.target.value)}
                      >
                        <option value={0}>{script[1]}</option>
                        <option value={1}>{script[2]}</option>
                      </select>
                    </label>
                  )}
                  <button onClick={() => open("麥克風測試")}>
                    <Mic />
                    麥克風測試
                  </button>
                </>
              )}
              {team && (
                <label>
                  選擇隊伍
                  <select
                    value={me.role}
                    onChange={(e) => send("role", +e.target.value)}
                  >
                    <option value={0}>紅隊</option>
                    <option value={1}>藍隊</option>
                  </select>
                </label>
              )}
              {host ? (
                <button
                  className="primary"
                  disabled={players.some((t) => t !== me && !t.ready)}
                  onClick={() => send("start")}
                >
                  <Play />
                  {players.some((t) => t !== me && !t.ready)
                    ? "等待玩家準備"
                    : "開始遊戲"}
                </button>
              ) : (
                <button className="primary" onClick={() => send("ready")}>
                  {me.ready ? "取消準備" : "準備好了"}
                </button>
              )}
            </>
          )}
          {options}
          {phase === "record" && (
            <>
              {game === 2 ? (
                <>
                  <h2>模仿「{tracks[key]}」</h2>
                  <PlayerAudio
                    src={asset("s" + key + ".mp3")}
                    volume={volume}
                  />
                </>
              ) : game === 4 ? (
                <>
                  <h2>第 {players.indexOf(me) + 1} 棒</h2>
                  {!prev ? (
                    <h3>{script[3]}</h3>
                  ) : prev.clip ? (
                    <PlayerAudio src={prev.clip} volume={volume} />
                  ) : (
                    <p>等待上一棒傳來聲音…</p>
                  )}
                </>
              ) : (
                <>
                  <h3>
                    {script[0]} · {script[me.role + 1]}
                  </h3>
                  <Scene
                    script={script}
                    role={me.role}
                    improv={game === 5}
                    time={custom?.timing || 4}
                  />
                  {game === 5 && (
                    <p>即興發揮，以「{script[0]}」為主題演出一段台詞。</p>
                  )}
                </>
              )}
              {me.clip ? (
                <h3>
                  <Check /> 錄音已送出
                </h3>
              ) : (
                (!prev || prev.clip || game !== 4) && (
                  <Recorder
                    reference={
                      game === 2 ? asset("s" + key + ".mp3") : undefined
                    }
                    volume={volume}
                    duration={custom?.timing || 8}
                    submit={(s) => send("clip", s)}
                  />
                )
              )}
              <p>
                {clips.length} / {players.length} 位已完成錄音
              </p>
              {host && (
                <button
                  className="primary"
                  disabled={!clips.length}
                  onClick={() => send("show")}
                >
                  <Film />
                  {clips.length === players.length
                    ? "進入首映影院"
                    : "只播放已完成的錄音"}
                </button>
              )}
            </>
          )}
          {phase === "show" && (
            <Premiere {...{ volume, clips, send, host, game, script }} />
          )}
          {phase === "vote" && (
            <>
              <h2>
                <Star />
                票選
                {["", "最佳演技", "最佳模仿", "", "最佳傳聲", "最佳即興"][game]}
              </h2>
              {clips.map((p) => (
                <button
                  key={p.id}
                  className={me.vote === p.id ? "chosen" : ""}
                  disabled={!!me.vote}
                  onClick={() => send("pick", p.id)}
                >
                  {p.name}
                  {me.vote === p.id && <Check />}
                </button>
              ))}
              <p>
                {players.filter((p) => p.vote).length} / {players.length}{" "}
                位已投票 · 每票 100 分
              </p>
              {host && (
                <button className="primary" onClick={() => send("finish")}>
                  公布結果
                </button>
              )}
            </>
          )}
          {phase === "results" && (
            <div className="stack center">
              <Trophy className="trophy" />
              <h2>{last ? "派對結算" : "本輪排名"}</h2>
              {teamScore}
              {ranked.map((p) => (
                <div className="line" key={p.id}>
                  <b>#{ranked.findIndex((t) => t.score === p.score) + 1}</b>
                  <div>{p.name}</div>
                  <strong>{p.score} 分</strong>
                </div>
              ))}
              <a
                download="VOX-PARTY-戰報.txt"
                href={
                  "data:text/plain;charset=utf-8," +
                  encodeURIComponent(
                    [
                      "VOX PARTY｜" + (r.plan.length ? "混合派對" : title),
                      new Date().toLocaleDateString("zh-TW"),
                      r.plan.map((n) => games[n][0]).join(" → "),
                      ...ranked.map(
                        (p) =>
                          "#" +
                          (ranked.findIndex((t) => t.score === p.score) + 1) +
                          "　" +
                          p.name +
                          "　" +
                          p.score +
                          " 分",
                      ),
                    ].join("\n"),
                  )
                }
              >
                下載本場戰報
              </a>
              {me.clip && (
                <a href={me.clip} download="vox-recording">
                  下載我的錄音
                </a>
              )}
              {host && (
                <button
                  className="primary"
                  onClick={() => send(last ? "lobby" : "continue")}
                >
                  {last
                    ? "再玩一次"
                    : "下一輪 · " + games[r.plan[r.round + 1]][0]}
                </button>
              )}
              <button onClick={leave}>返回大廳</button>
            </div>
          )}
        </div>
        <aside className="panel stack">
          {r.local ? (
            <h3>本機遊玩</h3>
          ) : (
            <>
              <h3>房間代碼</h3>
              {r.hosted && (
                <p>
                  {host
                    ? "請保持頁面開啟，離開會關房。"
                    : "本場由房主的裝置主持。"}
                </p>
              )}
              <div className="between">
                <strong className="code">
                  {r.code.slice(0, 3)} {r.code.slice(3)}
                </strong>
                <button
                  className="icon"
                  title="複製房號"
                  onClick={() => copyText(r.code, "已複製房號")}
                >
                  <Copy />
                </button>
              </div>
              {host && phase === "quiz" && (
                <label className="between">
                  允許中途加入
                  <input
                    type="checkbox"
                    checked={!!r.allowJoin}
                    onChange={() => send("admission")}
                  />
                </label>
              )}
              {(phase === "ready" || (phase === "quiz" && r.allowJoin)) && (
                <>
                  <button onClick={() => showQR(!qr)}>
                    <QrCode />
                    邀請好友
                  </button>
                  {qr && (
                    <>
                      <QRCodeSVG
                        style={{ margin: "auto", maxWidth: "100%" }}
                        value={link}
                        marginSize={3}
                      />
                      <input
                        aria-label="邀請連結"
                        value={link}
                        readOnly
                        onFocus={(e) => e.target.select()}
                      />
                      <button onClick={() => copyText(link, "已複製連結")}>
                        複製邀請連結
                      </button>
                    </>
                  )}
                </>
              )}
            </>
          )}
          <div className="between">
            <h3>
              玩家 {players.length}/{r.limit}
            </h3>
            {host && phase !== "ready" && !r.local && (
              <button onClick={() => managing(!manage)}>
                {manage ? "完成" : "調分"}
              </button>
            )}
          </div>
          {teamScore}
          {players.map((p, i) => (
            <div className="between" key={p.id}>
              <b style={{ color: colors[i % 5] }}>
                {p.id === r.host && <Crown size={16} />}{" "}
                {team ? (p.role ? "藍 · " : "紅 · ") : ""}
                {p.name}
                {p.id === me.id ? "（我）" : ""}
              </b>
              {phase === "ready" ? (
                <p>
                  {p.id === r.host ? "房主" : p.ready ? "已準備" : "準備中"}
                </p>
              ) : (
                <div className="row">
                  {manage && host && (
                    <button
                      className="icon"
                      onClick={() => send("adjust", { id: p.id, amount: -100 })}
                    >
                      <Minus />
                    </button>
                  )}
                  {p.score}
                  {manage && host && (
                    <button
                      className="icon"
                      onClick={() => send("adjust", { id: p.id, amount: 100 })}
                    >
                      <Plus />
                    </button>
                  )}
                </div>
              )}
            </div>
          ))}
        </aside>
      </div>
    </>
  );
}
function Premiere({
  clips,
  volume,
  host,
  send,
  game,
  script,
}: {
  clips: Player[];
  volume: number;
  host: boolean;
  send: (s: string) => void;
  game: number;
  script: string[];
}) {
  const [n, go] = useState(0);
  const list = game === 1 ? [...clips].sort((a, b) => a.role - b.role) : clips;
  const p = list[n];
  return (
    <>
      <h2>
        <Film />
        首映影院
      </h2>
      {p ? (
        <>
          <h3>
            {n + 1} / {list.length} · {p.name}
          </h3>
          {[1, 5].includes(game) && (
            <Scene script={script} time={4} role={p.role} improv={game === 5} />
          )}
          <PlayerAudio
            auto
            key={p.id}
            src={p.clip!}
            volume={volume}
            ended={() => go(n + 1)}
          />
        </>
      ) : (
        <p>播放完畢</p>
      )}
      <button onClick={() => go(p ? n + 1 : 0)}>
        {p ? "下一段" : "重新播放"}
      </button>
      {host && (
        <button className="primary" onClick={() => send("vote")}>
          進入投票
        </button>
      )}
    </>
  );
}
if (
  !standalone &&
  "serviceWorker" in navigator &&
  location.protocol !== "file:"
) {
  navigator.serviceWorker.register("./sw.js").catch(() => {});
}
createRoot(document.getElementById("root")!).render(<App />);
