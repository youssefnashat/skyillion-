"use client";

import { memo, useEffect, useState } from "react";
import type { Expedition, Upgrade } from "@/config/expeditions";
import { GAME } from "@/config/game";
import { answerArt, Pixel, toolArt } from "@/lib/icons";
import { ORE_TEX } from "@/lib/mc";
import McIcon from "./McIcon";
import { answerLore, C, rarityColor, tierOf, toolLore } from "@/lib/lore";
import { digNumber, islands, liftStops, skyblockTime, stopAt, toolStats, untilNextDaily } from "@/lib/route";
import type { AnswerView } from "@/lib/types";
import { Segs, useTip, type Line } from "./McTooltip";

/** Top centre: "PROMPT 4 OF 5 · 14s LEFT" over a pink bar that shrinks with the timer. */
export const BossBar = memo(function BossBar({ index, total, secs, running }: { index: number; total: number; secs: number; running: boolean }) {
  return (
    <div className="bossbar" role="timer" aria-label={`Prompt ${index + 1} of ${total}, ${secs} seconds left`}>
      <div className="bossbar-text">
        PROMPT {index + 1} OF {total} · <span style={{ color: secs <= 5 ? C.red : C.green }}>{secs}s LEFT</span>
      </div>
      <div className="bossbar-track">
        <div className="bossbar-fill timer-fill" style={{ animationDuration: `${GAME.secondsPerPrompt}s`, animationPlayState: running ? "running" : "paused" }} />
      </div>
    </div>
  );
});

/** Top left: the Lift, listing this island's floors (or the next islands) with their depths. */
export const LiftPanel = memo(function LiftPanel({ expedition, depth }: { expedition: Expedition; depth: number }) {
  const cur = stopAt(expedition.route, depth);
  return (
    <div className="lift chest" aria-label="The Lift">
      <div className="chest-title">The Lift</div>
      <ol className="lift-list">
        {liftStops(expedition.route, depth).map((s) => (
          <li key={s.id} className={`lift-row${s.id === cur.id ? " here" : ""}${s.depth > depth ? " ahead" : ""}`} aria-current={s.id === cur.id ? "location" : undefined}>
            <span className="slot small">
              <McIcon icon={{ tex: ORE_TEX[s.ore] }} size={22} />
            </span>
            <span className="lift-name">{s.name}</span>
            <span className="lift-depth">{s.depth}</span>
          </li>
        ))}
      </ol>
    </div>
  );
});

function useClock() {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const t0 = setTimeout(() => setNow(Date.now()), 0);
    const t = setInterval(() => setNow(Date.now()), 10_000);
    return () => {
      clearTimeout(t0);
      clearInterval(t);
    };
  }, []);
  return now;
}

/** Top right: the SkyBlock sidebar. */
export const Scoreboard = memo(function Scoreboard({ expedition, depth, day, label }: { expedition: Expedition; depth: number; day: string; label?: string }) {
  const now = useClock();
  const sb = skyblockTime(now || Date.parse(day));
  const [y, m, d] = day.split("-");
  const stop = stopAt(expedition.route, depth);
  return (
    <aside className="scoreboard" aria-label="Scoreboard">
      <div className="sb-title">
        <span style={{ color: C.yellow }}>SKYILLI</span>
        <span style={{ color: C.gold }}>ON</span>
      </div>
      <div className="sb-line" style={{ color: C.dark }}>
        {m}/{d}/{y.slice(2)} {label ?? `dig${digNumber(day)}`}
      </div>
      <div className="sb-gap" />
      <div className="sb-line">{sb.date}</div>
      <div className="sb-line">
        <span style={{ color: C.gray }}>{sb.time}</span> <span style={{ color: sb.night ? C.aqua : C.yellow }}>{sb.night ? "☽" : "☀"}</span>
      </div>
      <div className="sb-line">
        <span style={{ color: C.aqua }}>⏣</span> {stop.name}
      </div>
      <div className="sb-gap" />
      <div className="sb-line">
        Depth: <span style={{ color: C.aqua }}>{depth}</span>
      </div>
      <div className="sb-gap" />
      <div className="sb-line">
        <span style={{ color: C.pink }}>Daily Dig!</span> {now ? untilNextDaily(now) : "--:--"}
      </div>
      <div className="sb-gap" />
      <div className="sb-line" style={{ color: C.yellow }}>
        skyillion
      </div>
    </aside>
  );
});

/** Phone: "⏣ Pigmen's Den" and "Depth 85". */
export const MiniScoreboard = memo(function MiniScoreboard({ expedition, depth }: { expedition: Expedition; depth: number }) {
  return (
    <div className="mini-sb" aria-label="Scoreboard">
      <div>
        <span style={{ color: C.aqua }}>⏣</span> {stopAt(expedition.route, depth).name}
      </div>
      <div>
        Depth <span style={{ color: C.aqua }}>{depth}</span>
      </div>
    </div>
  );
});

/** Phone: one coloured segment per island, with a marker at the current depth. */
export const IslandStrip = memo(function IslandStrip({ expedition, depth }: { expedition: Expedition; depth: number }) {
  const all = islands(expedition.route);
  const max = all[all.length - 1].to;
  return (
    <div className="strip" role="img" aria-label={`Depth ${depth} of ${max}: ${stopAt(expedition.route, depth).island}`}>
      {all.map((s) => (
        <span key={s.island} className={depth >= s.from ? "on" : ""} style={{ flexGrow: s.to - s.from, background: s.color }} title={s.island} />
      ))}
      <i style={{ left: `${Math.min(100, (depth / max) * 100)}%` }} />
    </div>
  );
});

export interface ChatLine {
  id: number;
  line: Line;
}

/** Bottom left: Minecraft chat. Newest last; older lines fade. */
export const Chat = memo(function Chat({ lines, keep }: { lines: ChatLine[]; keep: number }) {
  const shown = lines.slice(-keep);
  return (
    <div className="chat" role="log" aria-live="polite" aria-label="Chat">
      {shown.map((l, i) => (
        <div key={l.id} className="chat-line" style={{ opacity: Math.max(0.35, 1 - (shown.length - 1 - i) * 0.2) }}>
          <Segs line={l.line} />
        </div>
      ))}
    </div>
  );
});

/** Above the hotbar: "14/25s❤   85⛏ Depth". The depth counts up with the dig. */
export const ActionBar = memo(function ActionBar({ secs, depth }: { secs: number; depth: number }) {
  return (
    <div className="actionbar">
      <span style={{ color: C.red }}>
        {secs}/{GAME.secondsPerPrompt}s❤
      </span>
      <span style={{ color: C.green }}>
        <span id="depth-counter">{depth}</span>⛏ Depth
      </span>
    </div>
  );
});

function ToolSlot({ tool }: { tool: Upgrade }) {
  const tip = useTip("hb-tool", toolLore(tool, "Your current tool. Dig deeper to upgrade it."));
  return (
    <button type="button" className="slot hb selected" aria-label={tool.name} aria-describedby="mc-tip" {...tip}>
      <McIcon icon={toolStats(tool.name).icon} size={34} fallback={<Pixel art={toolArt(tool)} size={34} />} />
    </button>
  );
}

function AnswerSlot({ a, i }: { a: AnswerView; i: number }) {
  const tip = useTip(`hb-${i}`, answerLore(a));
  return (
    <button type="button" className="slot hb" aria-label={`${a.name}, ${tierOf(a.tier).label} answer`} aria-describedby="mc-tip" {...tip}>
      <McIcon icon={a.icon} size={34} fallback={<Pixel art={answerArt(a.kind, a.type, rarityColor(a.rarity))} size={34} />} />
      <span className="hb-strip" style={{ background: tierOf(a.tier).color }} />
    </button>
  );
}

/** Bottom centre: the tool in slot 1, this dig's answers in slots 2–6, then empty slots up to `size`. */
export const Hotbar = memo(function Hotbar({ tool, answers, size }: { tool: Upgrade; answers: (AnswerView | null | undefined)[]; size: number }) {
  return (
    <div className="hotbar" aria-label="Hotbar">
      <ToolSlot tool={tool} />
      {Array.from({ length: size - 1 }, (_, i) => {
        const a = answers[i];
        return a ? <AnswerSlot key={i} a={a} i={i} /> : <span key={i} className="slot hb empty" aria-hidden="true" />;
      })}
    </div>
  );
});

