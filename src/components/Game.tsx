"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { GAME, TIERS, type TierId } from "@/config/game";
import { answerArt, Pixel } from "@/lib/icons";
import McIcon from "./McIcon";
import { recordDig } from "@/lib/localStats";
import { C, rarityColor, tierOf } from "@/lib/lore";
import { MINING, placeName, serverName, stopAt, stopIndex, toolStats, upgradeAt, upgradeIndex } from "@/lib/route";
import { formatPct } from "@/lib/scoring";
import type { AnswerResponse, Mode, PreviewResponse, RevealResponse, StartResponse } from "@/lib/types";
import DepthChart from "./DepthChart";
import DigScene, { digDuration } from "./DigScene";
import Home from "./Home";
import { ActionBar, BossBar, Chat, Hotbar, IslandStrip, LiftPanel, MiniScoreboard, Scoreboard, type ChatLine } from "./Hud";
import { TipProvider, useTip, type Line } from "./McTooltip";
import CommandBar from "./CommandBar";
import type { Category } from "./Home";

type Phase = "home" | "loading" | "prompt" | "feedback" | "end";
type Miss = { key: number; message: string; corrected?: AnswerResponse["corrected"] };

const PLAYER_KEY = "skyillion.playerId";
const ADMIN_KEY = "skyillion.admin";
const EXPEDITION = MINING;

function getPlayerId(): string {
  let id = localStorage.getItem(PLAYER_KEY);
  if (!id) {
    id = crypto.randomUUID();
    localStorage.setItem(PLAYER_KEY, id);
  }
  return id;
}

async function post<T>(url: string, body: object): Promise<T> {
  const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `Request failed (${res.status})`);
  return data as T;
}

const reduceMotion = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

export default function Game() {
  return (
    <TipProvider>
      <GameInner />
    </TipProvider>
  );
}

function GameInner() {
  const [phase, setPhase] = useState<Phase>("home");
  const [error, setError] = useState<string | null>(null);
  const [dig, setDig] = useState<StartResponse | null>(null);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<(AnswerResponse | null)[]>([]);
  const [input, setInput] = useState("");
  const [miss, setMiss] = useState<Miss | null>(null);
  const [misses, setMisses] = useState(0);
  /** Whole seconds left (state changes once a second; the bars animate in CSS). */
  const [secs, setSecs] = useState<number>(GAME.secondsPerPrompt);
  const [preview, setPreview] = useState<PreviewResponse["match"]>(null);
  const [chat, setChat] = useState<ChatLine[]>([]);
  /** Depth the camera has arrived at: the Lift, scoreboard place and tool follow this one. */
  const [settled, setSettled] = useState(0);
  /** Admin mode (/admin <password>): a signed token from the server, kept on this device. */
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [homeView, setHomeView] = useState<"main" | "tests">("main");
  const [cats, setCats] = useState<Category[] | null>(null);
  /** Test digs: which answer rarities the Random button picks from (kept between prompts). */
  const [pickTiers, setPickTiers] = useState<TierId[]>(["LEGENDARY", "MYTHIC"]);

  const playerId = useRef("");
  const token = useRef("");
  const startedAt = useRef(0);
  const typed = useRef("");
  const inFlight = useRef(false);
  const finished = useRef(false);
  const settledRef = useRef(0);
  const chatId = useRef(0);
  const previewSeq = useRef(0);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    playerId.current = getPlayerId();
    const t = setTimeout(() => setAdminToken(localStorage.getItem(ADMIN_KEY)), 0);
    return () => clearTimeout(t);
  }, []);

  const setAdmin = useCallback((t: string | null) => {
    if (t) localStorage.setItem(ADMIN_KEY, t);
    else localStorage.removeItem(ADMIN_KEY);
    setAdminToken(t);
    setCats(null);
    if (!t) setHomeView("main");
  }, []);

  const loadCats = useCallback(async (tok: string) => {
    const r = await post<{ categories: Category[] }>("/api/admin", { action: "categories", adminToken: tok });
    setCats(r.categories);
    return r.categories;
  }, []);

  const openTests = useCallback(() => {
    if (!adminToken) return;
    setHomeView("tests");
    if (!cats) loadCats(adminToken).catch((e) => setError((e as Error).message));
  }, [adminToken, cats, loadCats]);

  const say = useCallback((...lines: Line[]) => {
    setChat((c) => [...c, ...lines.map((line) => ({ id: ++chatId.current, line }))].slice(-12));
  }, []);

  const answers = useMemo(() => results.map((r) => r?.answer), [results]);
  const depth = results.reduce((s, r) => s + (r?.blocks ?? 0), 0);
  const day = dig?.day ?? "";

  const openPrompt = useCallback(async (d: StartResponse, i: number) => {
    const r = await post<RevealResponse>("/api/reveal", { playerId: playerId.current, promptId: d.prompts[i].id, mode: d.mode });
    token.current = r.token;
    typed.current = "";
    finished.current = false;
    previewSeq.current++;
    setInput("");
    setPreview(null);
    setMiss(null);
    setMisses(0);
    setSecs(GAME.secondsPerPrompt);
    setIndex(i);
    startedAt.current = performance.now();
    setPhase("prompt");
  }, []);

  const start = async (mode: Mode, family?: string) => {
    setError(null);
    setPhase("loading");
    try {
      const d = await post<StartResponse>("/api/dig", { playerId: playerId.current, mode, family, adminToken });
      settledRef.current = 0;
      setSettled(0);
      setDig(d);
      setResults(d.prompts.map(() => null));
      setChat([]);
      say([{ t: `Sending to server ${serverName(d.day, 0)}...`, c: C.gray }], [
        { t: mode === "daily" ? "Today's dig: " : mode === "test" ? `Test dig (${d.category}): ` : "Practice dig: ", c: mode === "test" ? C.pink : C.yellow },
        { t: mode === "test" ? `${d.prompts.length} prompts. Picks don't count.` : `${d.prompts.length} prompts, ${GAME.secondsPerPrompt}s each. Rarer answers dig deeper!`, c: C.gray },
      ]);
      await openPrompt(d, 0);
    } catch (e) {
      setError((e as Error).message);
      setPhase("home");
    }
  };

  /** Send a guess. Wrong guesses come back non-final: the timer keeps running and they guess again. */
  const guess = useCallback(
    async (timedOut: boolean) => {
      if (!dig || finished.current || inFlight.current) return;
      inFlight.current = true;
      try {
        const r = await post<AnswerResponse>("/api/answer", { playerId: playerId.current, token: token.current, input: typed.current, timedOut });
        if (!r.final) {
          setMiss({ key: Date.now(), message: r.message, corrected: r.corrected });
          setMisses((n) => n + 1);
          // shake the box (no remount, so the phone keyboard stays open) and select the text to retype
          if (!reduceMotion())
            inputRef.current?.animate(
              [{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "translateX(-3px)" }, { transform: "translateX(0)" }],
              { duration: 260 },
            );
          inputRef.current?.select();
          return;
        }
        finished.current = true;
        previewSeq.current++;
        setResults((prev) => prev.map((x, k) => (k === index ? r : x)));
        if (r.answer) {
          const tier = tierOf(r.answer.tier);
          say([
            { t: `${tier.label} ANSWER! `, c: tier.color, b: true },
            { t: r.answer.name, c: C.white },
            { t: ` (+${r.points} Points)`, c: C.gray },
          ]);
        } else say([{ t: "OUT OF TIME! ", c: C.red, b: true }, { t: "0 Points", c: C.gray }]);
        setPhase("feedback");
      } catch (e) {
        setError((e as Error).message);
      } finally {
        inFlight.current = false;
      }
    },
    [dig, index, say],
  );

  // countdown while a prompt is open; at zero, whatever is in the box gets judged once more
  useEffect(() => {
    if (phase !== "prompt") return;
    inputRef.current?.focus();
    const tick = () => {
      const left = GAME.secondsPerPrompt * 1000 - (performance.now() - startedAt.current);
      setSecs(Math.max(0, Math.ceil(left / 1000)));
      if (left <= 0 && !inFlight.current) guess(true);
    };
    const t = setInterval(tick, 200);
    return () => clearInterval(t);
  }, [phase, guess]);

  // live "Matches: …" line: ask the server what the text would be read as, after a short pause
  useEffect(() => {
    if (phase !== "prompt") return;
    const seq = ++previewSeq.current;
    const text = input.trim();
    if (text.length < 3) {
      const t = setTimeout(() => seq === previewSeq.current && setPreview(null), 0);
      return () => clearTimeout(t);
    }
    const t = setTimeout(async () => {
      try {
        const r = await post<PreviewResponse>("/api/preview", { playerId: playerId.current, token: token.current, input: text });
        if (seq === previewSeq.current) setPreview(r.match);
      } catch {
        if (seq === previewSeq.current) setPreview(null);
      }
    }, 220);
    return () => clearTimeout(t);
  }, [input, phase]);

  // the camera arrived: post the Lift and upgrade lines, swap the tool
  const onSettle = useCallback(
    (d: number) => {
      const prev = settledRef.current;
      settledRef.current = d;
      setSettled(d);
      if (!dig || d <= prev) return;
      const route = EXPEDITION.route;
      const a = stopIndex(route, prev);
      const b = stopIndex(route, d);
      if (b !== a) {
        const s = route[b];
        say([{ t: `Sending to server ${serverName(dig.day, b)}...`, c: C.gray }], [
          { t: "You took the Lift down to ", c: C.yellow },
          { t: s.name, c: s.color },
          { t: "!", c: C.yellow },
        ]);
      }
      if (upgradeIndex(EXPEDITION, d) !== upgradeIndex(EXPEDITION, prev)) {
        const from = upgradeAt(EXPEDITION, prev);
        const to = upgradeAt(EXPEDITION, d);
        say([
          { t: `${to.sprite === "drill" ? "DRILL" : EXPEDITION.upgradeWord} UPGRADED! `, c: C.gold, b: true },
          { t: from.name, c: rarityColor(toolStats(from.name).rarity) },
          { t: " → ", c: C.gray },
          { t: to.name, c: rarityColor(toolStats(to.name).rarity) },
        ]);
      }
    },
    [dig, say],
  );

  const next = useCallback(async () => {
    if (!dig) return;
    if (index + 1 >= dig.prompts.length) {
      if (dig.mode !== "test") recordDig(depth, dig.mode === "daily");
      setPhase("end");
      return;
    }
    try {
      await openPrompt(dig, index + 1);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [dig, index, openPrompt, depth]);

  // after an answer: let the dig play out (or the miss be read), then move on by itself
  const result = results[index];
  const [advanceMs, setAdvanceMs] = useState(0);
  useEffect(() => {
    if (phase !== "feedback" || !result) return;
    const delay = result.blocks > 0 ? (reduceMotion() ? 0 : digDuration(result.blocks)) + GAME.advanceDelayMs : GAME.advanceDelayMs + 1400;
    const show = setTimeout(() => setAdvanceMs(delay), 0);
    const t = setTimeout(next, delay);
    return () => {
      clearTimeout(show);
      clearTimeout(t);
    };
  }, [phase, result, next]);

  /** Admin test digs: fill in a random right answer of the chosen rarities and mine it. */
  const randomAnswer = async () => {
    if (!adminToken || inFlight.current || finished.current) return;
    try {
      const r = await post<{ name: string }>("/api/admin", { action: "random", adminToken, token: token.current, playerId: playerId.current, tiers: pickTiers });
      setInput(r.name);
      typed.current = r.name;
      guess(false);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  /** Commands typed in the chat bar on the home screen. */
  const runCommand = async (raw: string): Promise<Line[]> => {
    const [cmd = "", ...rest] = raw.trim().replace(/^\//, "").split(/\s+/);
    const arg = rest.join(" ");
    const red = (t: string): Line[] => [[{ t, c: C.red }]];
    switch (cmd.toLowerCase()) {
      case "help":
        return [
          [{ t: "Commands:", c: C.gold }],
          [{ t: "/admin <password>", c: C.yellow }, { t: " turn on admin mode", c: C.gray }],
          [{ t: "/admin off", c: C.yellow }, { t: " turn it off", c: C.gray }],
          [{ t: "/test", c: C.yellow }, { t: " pick a prompt category to test", c: C.gray }],
          [{ t: "/test <category>", c: C.yellow }, { t: " start a test dig from it, e.g. /test pets", c: C.gray }],
        ];
      case "admin":
        if (arg.toLowerCase() === "off") {
          setAdmin(null);
          return [[{ t: "Admin mode off.", c: C.yellow }]];
        }
        if (!arg) return red("Usage: /admin <password>");
        try {
          const r = await post<{ adminToken: string }>("/api/admin", { action: "login", password: arg });
          setAdmin(r.adminToken);
          return [[{ t: "Admin mode on. ", c: C.green }, { t: "Open the command block in the menu, or type /test.", c: C.gray }]];
        } catch (e) {
          return red((e as Error).message);
        }
      case "test": {
        if (!adminToken) return red("You need admin mode first: /admin <password>");
        if (!arg) {
          openTests();
          return [[{ t: "Pick a category to test.", c: C.gray }]];
        }
        try {
          const list = cats ?? (await loadCats(adminToken));
          const q = arg.toLowerCase();
          const hit = list.find((c) => c.family === q.replace(/\s+/g, "_")) ?? list.find((c) => c.label.toLowerCase().includes(q));
          if (!hit) return red(`No category matches "${arg}". Type /test to see them all.`);
          start("test", hit.family);
          return [[{ t: `Starting a test dig: ${hit.label}`, c: C.pink }]];
        } catch (e) {
          if (/expired/i.test((e as Error).message)) setAdmin(null);
          return red((e as Error).message);
        }
      }
      default:
        return red("Unknown command. Type /help for help.");
    }
  };

  if (phase === "home")
    return (
      <main className="app home-app">
        <Sky />
        <Home
          onStart={start}
          busy={false}
          error={error}
          admin={!!adminToken}
          view={homeView}
          categories={cats}
          onOpenTests={openTests}
          onBack={() => setHomeView("main")}
          onTest={(family) => start("test", family)}
        />
        <footer className="footer">Skyillion is a fan project. Not affiliated with Hypixel, Mojang or Microsoft.</footer>
        <CommandBar onRun={runCommand} />
      </main>
    );

  const prompt = dig?.prompts[index];
  const tool = upgradeAt(EXPEDITION, settled);
  const timing = phase === "prompt";

  return (
    <>
      <DigScene expedition={EXPEDITION} depth={depth} tool={tool} counterId="depth-counter" onSettle={onSettle} />
      <main className={`app dig-app phase-${phase}`}>
        <header className="phone-top">
          <span className="wordmark">Skyillion</span>
          <MiniScoreboard expedition={EXPEDITION} depth={settled} />
        </header>
        <IslandStrip expedition={EXPEDITION} depth={settled} />
        {dig && phase === "prompt" && <BossBar key={index} index={index} total={dig.prompts.length} secs={secs} running={timing} />}
        <LiftPanel expedition={EXPEDITION} depth={settled} />
        {dig && <Scoreboard expedition={EXPEDITION} depth={settled} day={day} label={dig.mode === "daily" ? undefined : dig.mode} />}

        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        {dig?.localMode && <div className="devnote">Local mode: no database. Every generated prompt is playable; picks reset on restart.</div>}

        {phase === "loading" && (
          <section className="pbox">
            <p className="pb-loading">Sending you to the Hub…</p>
          </section>
        )}

        {(phase === "prompt" || phase === "feedback") && prompt && dig && (
          <section className="pbox" aria-live="polite">
            <div className="pb-head">
              <span>
                Prompt {index + 1} of {dig.prompts.length}
                {dig.mode === "practice" ? " · practice" : dig.mode === "test" ? ` · test: ${dig.category}` : ""}
              </span>
              <span className="pb-count">
                <span className="pb-secs" style={{ color: secs <= 5 ? C.red : C.green }}>
                  {phase === "prompt" ? `${secs}s` : ""}
                </span>
                <span className="pb-answers">{prompt.answerCount} answers count</span>
              </span>
            </div>
            <h2 className="prompt-text">{prompt.text}</h2>
            {prompt.hint && <p className="pb-hint">{prompt.hint}</p>}
            <div className="pb-timer" aria-hidden="true">
              <span key={index} className="timer-fill" style={{ animationDuration: `${GAME.secondsPerPrompt}s`, animationPlayState: timing ? "running" : "paused" }} />
            </div>

            {phase === "prompt" && (
              <>
                <form
                  className="answer-form"
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (typed.current.trim()) guess(false);
                  }}
                >
                  <input
                    ref={inputRef}
                    className={`answer-input${miss ? " missed" : ""}`}
                    value={input}
                    onChange={(e) => {
                      setInput(e.target.value);
                      typed.current = e.target.value;
                    }}
                    placeholder="Type an answer"
                    aria-label="Your answer"
                    aria-describedby="pb-matches miss"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    enterKeyHint="go"
                    maxLength={80}
                  />
                  <button className="mc-btn" type="submit" disabled={!input.trim()}>
                    Mine it
                  </button>
                  {dig.mode === "test" && (
                    <button className="mc-btn random" type="button" onClick={randomAnswer} disabled={!pickTiers.length} title="Mine a random right answer of the rarities picked below">
                      Random
                    </button>
                  )}
                </form>
                {dig.mode === "test" && (
                  <div className="tier-pick" role="group" aria-label="Random picks from these rarities">
                    <span className="tier-pick-label">Random picks:</span>
                    {TIERS.map((t) => {
                      const on = pickTiers.includes(t.id);
                      return (
                        <button
                          key={t.id}
                          type="button"
                          className={`tier-chip${on ? " on" : ""}`}
                          aria-pressed={on}
                          style={{ color: t.color }}
                          onClick={() => setPickTiers((p) => (on ? p.filter((x) => x !== t.id) : [...p, t.id]))}
                        >
                          {t.label}
                        </button>
                      );
                    })}
                  </div>
                )}
                <p id="pb-matches" className="pb-matches">
                  {preview ? (
                    <>
                      <span style={{ color: C.green }}>Matches: </span>
                      <span style={{ color: preview.rarity ? rarityColor(preview.rarity) : C.white }}>{preview.name}</span>
                    </>
                  ) : (
                    " "
                  )}
                </p>
                <p id="miss" className="miss" role="status">
                  {miss && (
                    <>
                      {miss.corrected && <span className="muted">Read &lsquo;{miss.corrected.from}&rsquo; as {miss.corrected.to}. </span>}
                      {miss.message} <span className="muted">Keep guessing{misses > 1 ? ` (${misses} misses)` : ""}.</span>
                    </>
                  )}
                </p>
              </>
            )}

            {phase === "feedback" && result && (
              <div className="pb-result">
                {result.answer ? (
                  <>
                    <p className="pb-result-main">
                      <span style={{ color: tierOf(result.answer.tier).color }} className="b">
                        {tierOf(result.answer.tier).label} ANSWER!
                      </span>{" "}
                      <span style={{ color: rarityColor(result.answer.rarity) }}>{result.answer.name}</span>
                    </p>
                    <p className="pb-result-sub">
                      <span style={{ color: C.gold }}>+{result.points} Points</span>
                      <span style={{ color: C.gray }}> · {formatPct(result.answer.pct)} of players picked this</span>
                    </p>
                    {result.corrected && (
                      <p className="muted">
                        Read &lsquo;{result.corrected.from}&rsquo; as {result.corrected.to}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <p className="pb-result-main" style={{ color: C.red }}>
                      {result.message} 0 points.
                    </p>
                    {result.summary && <p className="muted">Most picked: {result.summary.topAnswers.map((a) => a.name).join(", ")}</p>}
                  </>
                )}
                <div className="advance" aria-hidden="true">
                  {advanceMs > 0 && <span key={index} style={{ animationDuration: `${advanceMs}ms` }} />}
                </div>
              </div>
            )}
          </section>
        )}

        {phase === "end" && dig && <Results dig={dig} results={results} depth={depth} onAgain={() => start("practice")} onHome={() => setPhase("home")} />}

        <Chat lines={chat} keep={4} />
        <ActionBar secs={secs} depth={depth} />
        <Hotbar tool={tool} answers={answers} size={9} />
      </main>
    </>
  );
}

/** Blocky clouds on the home screen's sky. */
function Sky() {
  return (
    <div className="home-sky" aria-hidden="true">
      <span className="cloud" style={{ left: "6%", top: "12%", width: 160 }} />
      <span className="cloud" style={{ left: "80%", top: "8%", width: 190 }} />
      <span className="cloud" style={{ left: "4%", top: "70%", width: 130 }} />
      <span className="cloud" style={{ left: "85%", top: "76%", width: 150 }} />
    </div>
  );
}

function EndRow({ i, text, r }: { i: number; text: string; r: AnswerResponse | null }) {
  const a = r?.answer;
  const tip = useTip(`end-${i}`, a ? [[{ t: a.name, c: rarityColor(a.rarity) }], [{ t: text, c: C.gray }]] : [[{ t: "No answer", c: C.red }]]);
  return (
    <li className="end-item">
      <div className="end-q">{text}</div>
      <div className="end-you">
        {a ? (
          <>
            <span className="slot small" {...tip} tabIndex={0}>
              <McIcon icon={a.icon} size={22} fallback={<Pixel art={answerArt(a.kind, a.type, rarityColor(a.rarity))} size={22} />} />
            </span>
            <span style={{ color: tierOf(a.tier).color }}>{a.name}</span>
            <span className="muted">
              {tierOf(a.tier).label}, +{r!.points}
            </span>
          </>
        ) : (
          <span style={{ color: C.red }}>{r?.input.trim() ? `"${r.input}", out of time` : "Out of time"}</span>
        )}
      </div>
      {r?.summary && (
        <div className="end-meta">
          Most picked: <b>{r.summary.topAnswers.map((x) => `${x.name} (${formatPct(x.pct)})`).join(", ")}</b>
          <br />
          Deep cuts: <b>{r.summary.deepCuts.map((x) => x.name).join(", ")}</b>
        </div>
      )}
    </li>
  );
}

/** End of the dig: depth, the players chart, each prompt's answer. */
function Results({ dig, results, depth, onAgain, onHome }: {
  dig: StartResponse;
  results: (AnswerResponse | null)[];
  depth: number;
  onAgain: () => void;
  onHome: () => void;
}) {
  const tool = upgradeAt(EXPEDITION, depth);
  // other players' daily digs (real data), for the chart
  const [others, setOthers] = useState<number[] | null>(null);
  useEffect(() => {
    let live = true;
    post<{ depths: number[] }>("/api/depths", { playerId: getPlayerId(), day: dig.day })
      .then((r) => live && setOthers(r.depths))
      .catch(() => live && setOthers([]));
    return () => {
      live = false;
    };
  }, [dig.day]);
  return (
    <section className="results pbox">
      <h2 className="end-title">You dug {depth} blocks</h2>
      <p className="reached">
        Reached {placeName(stopAt(EXPEDITION.route, depth))} with a{" "}
        <span style={{ color: rarityColor(toolStats(tool.name).rarity) }}>{tool.name}</span>.
      </p>
      <DepthChart others={others} depth={depth} />
      <ol className="end-list">
        {dig.prompts.map((p, i) => (
          <EndRow key={p.id} i={i} text={p.text} r={results[i]} />
        ))}
      </ol>
      <div className="end-actions">
        <button className="mc-btn" onClick={onAgain}>
          Play again (practice)
        </button>
        <button className="mc-btn" onClick={onHome}>
          Back to the menu
        </button>
      </div>
    </section>
  );
}

