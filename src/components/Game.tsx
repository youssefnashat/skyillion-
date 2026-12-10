"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { GAME, TIERS } from "@/config/game";
import { layerAt, placeName } from "@/lib/layers";
import { formatPct } from "@/lib/scoring";
import type { AnswerResponse, Mode, RevealResponse, StartResponse } from "@/lib/types";
import DepthChart, { sampleDistribution } from "./DepthChart";
import DigScene, { digDuration } from "./DigScene";
import ItemIcon from "./ItemIcon";
import Tooltip from "./Tooltip";

type Phase = "home" | "loading" | "prompt" | "feedback" | "end";
type Miss = { key: number; message: string; corrected?: AnswerResponse["corrected"] };

const PLAYER_KEY = "skyillion.playerId";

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

const tierColor = (id: string | undefined) => TIERS.find((t) => t.id === id)?.color ?? "#fff";

export default function Game() {
  const [phase, setPhase] = useState<Phase>("home");
  const [error, setError] = useState<string | null>(null);
  const [dig, setDig] = useState<StartResponse | null>(null);
  const [index, setIndex] = useState(0);
  const [results, setResults] = useState<(AnswerResponse | null)[]>([]);
  const [input, setInput] = useState("");
  const [miss, setMiss] = useState<Miss | null>(null);
  const [misses, setMisses] = useState(0);
  const [remaining, setRemaining] = useState<number>(GAME.secondsPerPrompt * 1000);

  const playerId = useRef("");
  const token = useRef("");
  const startedAt = useRef(0);
  const typed = useRef("");
  const inFlight = useRef(false);
  const finished = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const depthNumRef = useRef<HTMLSpanElement>(null);
  const depthPlaceRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    playerId.current = getPlayerId();
  }, []);

  const depth = results.reduce((s, r) => s + (r?.blocks ?? 0), 0);

  // the previous card stays up while the next prompt is fetched, then everything swaps at once
  const openPrompt = useCallback(async (d: StartResponse, i: number) => {
    const r = await post<RevealResponse>("/api/reveal", { playerId: playerId.current, promptId: d.prompts[i].id, mode: d.mode });
    token.current = r.token;
    typed.current = "";
    finished.current = false;
    setInput("");
    setMiss(null);
    setMisses(0);
    setRemaining(GAME.secondsPerPrompt * 1000);
    setIndex(i);
    startedAt.current = performance.now();
    setPhase("prompt");
  }, []);

  const start = async (mode: Mode) => {
    setError(null);
    setPhase("loading");
    try {
      const d = await post<StartResponse>("/api/dig", { playerId: playerId.current, mode });
      setDig(d);
      setResults(d.prompts.map(() => null));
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
          if (!matchMedia("(prefers-reduced-motion: reduce)").matches)
            inputRef.current?.animate(
            [{ transform: "translateX(0)" }, { transform: "translateX(-6px)" }, { transform: "translateX(6px)" }, { transform: "translateX(-3px)" }, { transform: "translateX(0)" }],
            { duration: 260 },
          );
          inputRef.current?.select();
          return;
        }
        finished.current = true;
        setResults((prev) => prev.map((x, k) => (k === index ? r : x)));
        setPhase("feedback");
      } catch (e) {
        setError((e as Error).message);
      } finally {
        inFlight.current = false;
      }
    },
    [dig, index],
  );

  // countdown while a prompt is open; at zero, whatever is in the box gets judged once more
  useEffect(() => {
    if (phase !== "prompt") return;
    inputRef.current?.focus();
    let raf = 0;
    const tick = () => {
      const left = GAME.secondsPerPrompt * 1000 - (performance.now() - startedAt.current);
      setRemaining(Math.max(0, left));
      if (left <= 0 && !inFlight.current) {
        guess(true);
        return;
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [phase, guess]);

  const next = useCallback(async () => {
    if (!dig) return;
    if (index + 1 >= dig.prompts.length) {
      setPhase("end");
      return;
    }
    try {
      await openPrompt(dig, index + 1);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [dig, index, openPrompt]);

  // after an answer: let the dig play out (or the miss be read), then move on by itself
  const result = results[index];
  const [advanceMs, setAdvanceMs] = useState(0);
  useEffect(() => {
    if (phase !== "feedback" || !result) return;
    const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const delay = result.blocks > 0 ? (reduce ? 0 : digDuration(result.blocks)) + GAME.advanceDelayMs : GAME.advanceDelayMs + 1400;
    const show = setTimeout(() => setAdvanceMs(delay), 0);
    const t = setTimeout(next, delay);
    return () => {
      clearTimeout(show);
      clearTimeout(t);
    };
  }, [phase, result, next]);

  const layer = layerAt(depth);
  const prompt = dig?.prompts[index];
  const secs = Math.ceil(remaining / 1000);
  const playing = phase === "prompt" || phase === "feedback";

  return (
    <>
      <DigScene depth={phase === "home" ? 0 : depth} counter={depthNumRef} place={depthPlaceRef} />
      <main className="app">
        <header className="hud">
          {phase !== "home" && <span className="wordmark">Skyillion</span>}
          {phase !== "home" && (
            <span className="depth-chip">
              <span className="depth-num" ref={depthNumRef}>
                {depth}
              </span>
              <span className="depth-label">
                blocks down
                <br />
                <span ref={depthPlaceRef}>{layer.name}</span>
              </span>
            </span>
          )}
        </header>

        {dig?.localMode && phase !== "home" && (
          <div className="devnote">Local mode: no database configured. Every generated prompt is playable and picks reset on restart.</div>
        )}
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}

        {phase === "home" && (
          <section className="home">
            <h1 className="title">Skyillion</h1>
            <p className="lede">Name SkyBlock things. The rarer your answer, the deeper you dig, from the Hub down to the Glacite Mineshafts.</p>
            <p className="rules">
              {GAME.promptsPerDig} prompts, {GAME.secondsPerPrompt} seconds each. Wrong guesses cost nothing, so keep trying until time runs out.
            </p>
            <div className="actions">
              <button className="mc-btn primary" onClick={() => start("daily")}>
                Play today&apos;s dig
              </button>
              <button className="mc-btn" onClick={() => start("practice")}>
                Practice (doesn&apos;t count)
              </button>
            </div>
          </section>
        )}

        {phase === "loading" && <p className="loading">Digging…</p>}

        {playing && prompt && (
          <section className="card" aria-live="polite">
            <div className="card-head">
              <span>
                Prompt {index + 1} of {dig!.prompts.length}
                {dig!.mode === "practice" ? ", practice" : ""}
              </span>
              <span>{prompt.answerCount} answers</span>
            </div>
            <h2 className="prompt-text">{prompt.text}</h2>

            {phase === "prompt" && (
              <>
                <div className={`xpbar${secs <= 5 ? " low" : ""}`} role="timer" aria-label={`${secs} seconds left`}>
                  <div className="xpbar-fill" style={{ transform: `scaleX(${remaining / (GAME.secondsPerPrompt * 1000)})` }} />
                  <span className="xpbar-time">{secs}</span>
                </div>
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
                    aria-describedby="miss"
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    enterKeyHint="go"
                    maxLength={80}
                  />
                  <button className="mc-btn primary" type="submit" disabled={!input.trim()}>
                    Dig
                  </button>
                </form>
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
              <div className="feedback">
                {result.answer ? (
                  <>
                    {result.corrected && (
                      <div className="muted">
                        Read &lsquo;{result.corrected.from}&rsquo; as {result.corrected.to}
                      </div>
                    )}
                    <Tooltip answer={result.answer} />
                    <div className="fb-stats">
                      <span className="fb-points">+{result.points} points</span>
                      <span className="fb-blocks">{result.blocks} blocks dug</span>
                    </div>
                  </>
                ) : (
                  <>
                    <p className="fb-bad">{result.message} 0 points.</p>
                    {result.summary && (
                      <p className="muted">Most picked: {result.summary.topAnswers.map((a) => a.name).join(", ")}</p>
                    )}
                  </>
                )}
                {/* fills up until the next prompt opens */}
                <div className="advance" aria-hidden="true">
                  {advanceMs > 0 && <span key={index} style={{ animationDuration: `${advanceMs}ms` }} />}
                </div>
              </div>
            )}
          </section>
        )}

        {phase === "end" && dig && (
          <section className="card end">
            <h2 className="end-title">You dug {depth} blocks</h2>
            <p className="reached">Reached {placeName(layer)}.</p>
            <DepthChart counts={sampleDistribution(dig.day)} depth={depth} sample />
            <ol className="end-list">
              {dig.prompts.map((p, i) => {
                const r = results[i];
                return (
                  <li key={p.id} className="end-item">
                    <div className="end-q">{p.text}</div>
                    <div className="end-you">
                      {r?.answer ? (
                        <>
                          <ItemIcon answer={r.answer} small />
                          <span style={{ color: tierColor(r.answer.tier) }}>{r.answer.name}</span>
                          <span className="muted">
                            {TIERS.find((t) => t.id === r.answer!.tier)?.label}, +{r.points}
                          </span>
                        </>
                      ) : (
                        <span className="fb-bad">{r?.input.trim() ? `"${r.input}", out of time` : "Out of time"}</span>
                      )}
                    </div>
                    {r?.summary && (
                      <div className="end-meta">
                        Most picked: <b>{r.summary.topAnswers.map((a) => `${a.name} (${formatPct(a.pct)})`).join(", ")}</b>
                        <br />
                        Deep cuts: <b>{r.summary.deepCuts.map((a) => a.name).join(", ")}</b>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
            <div className="end-actions">
              <button className="mc-btn primary" onClick={() => start("practice")}>
                Play again (practice)
              </button>
              <button className="mc-btn" onClick={() => setPhase("home")}>
                Home
              </button>
            </div>
          </section>
        )}
      </main>
    </>
  );
}
