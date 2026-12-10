"use client";

import { useEffect, useState, type ReactNode } from "react";
import { EXPEDITIONS, type Expedition } from "@/config/expeditions";
import { GAME } from "@/config/game";
import { familyTex } from "@/config/families";
import { UI_TEX } from "@/lib/mc";
import McIcon from "./McIcon";
import { readStats, type LocalStats } from "@/lib/localStats";
import { C, rarityColor } from "@/lib/lore";
import { stopAt, toolStats, untilNextDaily } from "@/lib/route";
import type { Line } from "./McTooltip";
import { useTip } from "./McTooltip";

/** A chest-style menu: grey bevelled panel, a title, rows of 9 slots. */
export function ChestGui({ title, children, className }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={`chest${className ? ` ${className}` : ""}`}>
      <div className="chest-title">{title}</div>
      <div className="chest-grid">{children}</div>
    </div>
  );
}

/** A black stained-glass pane: the filler in empty slots. */
export const Pane = () => <span className="slot pane" aria-hidden="true" />;

function Slot({ id, lines, icon, onActivate, highlight, locked, label }: {
  id: string;
  lines: Line[];
  icon: ReactNode;
  onActivate?: () => void;
  highlight?: boolean;
  locked?: boolean;
  label: string;
}) {
  const tip = useTip(id, lines, onActivate);
  return (
    <button
      type="button"
      className={`slot${highlight ? " hl" : ""}${locked ? " locked" : ""}`}
      aria-label={label}
      aria-describedby="mc-tip"
      aria-disabled={locked || !onActivate ? true : undefined}
      {...tip}
    >
      {icon}
    </button>
  );
}

const EX_ICON = { pickaxe: { tex: UI_TEX.pickaxe }, skull: { skin: UI_TEX.skull }, sword: { tex: UI_TEX.sword } };

function expeditionLines(ex: Expedition, stats: LocalStats): Line[] {
  if (ex.status === "soon")
    return [
      [{ t: ex.name, c: C.gray }],
      [{ t: ex.description, c: C.gray }],
      [],
      ...(ex.outline ? [[{ t: ex.outline.join(" · "), c: C.dark }]] : []),
      [],
      [{ t: "COMING SOON", c: C.red, b: true }],
    ];
  const tool = ex.upgrades[0];
  const best = stats.best >= 0 ? stopAt(ex.route, stats.best) : null;
  return [
    [{ t: ex.name, c: C.gold }],
    [{ t: ex.description, c: C.gray }],
    [],
    [{ t: "Prompts: ", c: C.gray }, { t: String(GAME.promptsPerDig), c: C.green }, { t: " · Time: ", c: C.gray }, { t: `${GAME.secondsPerPrompt}s each`, c: C.green }],
    [{ t: "Starting tool: ", c: C.gray }, { t: tool.name, c: rarityColor(toolStats(tool.name).rarity) }],
    [{ t: "Best depth today: ", c: C.gray }, best ? { t: best.name, c: C.aqua } : { t: "none yet", c: C.dark }],
    [],
    [{ t: "Click to start today's dig!", c: C.yellow }],
  ];
}

/** The home screen: title, one line, and the Expeditions menu. */
/** A prompt category, as the admin test menu lists it (src/server/admin.ts). */
export interface Category {
  family: string;
  label: string;
  count: number;
  example: string;
}

export default function Home({ onStart, busy, error, admin, view, categories, onOpenTests, onBack, onTest }: {
  onStart: (mode: "daily" | "practice") => void;
  busy: boolean;
  error: string | null;
  admin: boolean;
  view: "main" | "tests";
  categories: Category[] | null;
  onOpenTests: () => void;
  onBack: () => void;
  onTest: (family: string) => void;
}) {
  const [stats, setStats] = useState<LocalStats>({ day: "", best: -1, digs: 0 });
  const [clock, setClock] = useState("--:--");
  useEffect(() => {
    const t0 = setTimeout(() => {
      setStats(readStats());
      setClock(untilNextDaily());
    }, 0);
    const t = setInterval(() => setClock(untilNextDaily()), 30_000);
    return () => {
      clearTimeout(t0);
      clearInterval(t);
    };
  }, []);


  const go = (mode: "daily" | "practice") => () => !busy && onStart(mode);

  // 3 rows × 9: daily info on top, expeditions in the middle row, practice and stats below
  const slots: (ReactNode | null)[] = Array(27).fill(null);
  slots[4] = (
    <Slot
      key="daily"
      id="daily"
      label="Daily dig"
      icon={<McIcon icon={{ tex: UI_TEX.clock }} />}
      lines={[
        [{ t: "Daily Dig", c: C.pink }],
        [{ t: "Everyone gets the same 5 prompts each day.", c: C.gray }],
        [{ t: "Rarer answers dig deeper.", c: C.gray }],
        [],
        [{ t: "Next dig in: ", c: C.gray }, { t: clock, c: C.yellow }],
      ]}
    />
  );
  EXPEDITIONS.forEach((ex, i) => {
    slots[9 + 2 + i * 2] = (
      <Slot
        key={ex.id}
        id={ex.id}
        label={ex.status === "open" ? `${ex.name}: start today's dig` : `${ex.name}, coming soon`}
        icon={<McIcon icon={EX_ICON[ex.icon]} />}
        highlight={ex.status === "open"}
        locked={ex.status !== "open"}
        lines={expeditionLines(ex, stats)}
        onActivate={ex.status === "open" ? go("daily") : undefined}
      />
    );
  });
  slots[18 + 3] = (
    <Slot
      key="practice"
      id="practice"
      label="Practice dig"
      icon={<McIcon icon={{ tex: UI_TEX.book }} />}
      onActivate={go("practice")}
      lines={[
        [{ t: "Practice", c: C.green }],
        [{ t: "5 random prompts. Doesn't count toward", c: C.gray }],
        [{ t: "today's dig.", c: C.gray }],
        [],
        [{ t: "Click to practice!", c: C.yellow }],
      ]}
    />
  );
  slots[18 + 5] = (
    <Slot
      key="stats"
      id="stats"
      label="Your stats"
      icon={<McIcon icon={{ tex: UI_TEX.paper }} />}
      lines={[
        [{ t: "Your stats", c: C.aqua }],
        [{ t: "Kept on this device.", c: C.dark }],
        [],
        [{ t: "Best depth today: ", c: C.gray }, stats.best >= 0 ? { t: `${stats.best} blocks`, c: C.aqua } : { t: "none yet", c: C.dark }],
        [{ t: "Digs played: ", c: C.gray }, { t: String(stats.digs), c: C.green }],
      ]}
    />
  );

  if (admin)
    slots[26] = (
      <Slot
        key="admin"
        id="admin"
        label="Admin: test a category"
        icon={<McIcon icon={{ tex: "block/command_block_front" }} />}
        onActivate={onOpenTests}
        lines={[
          [{ t: "Test a Category", c: C.red }],
          [{ t: "Admin only. Pick a prompt category and", c: C.gray }],
          [{ t: "play random prompts from it.", c: C.gray }],
          [{ t: "Picks don't count.", c: C.dark }],
          [],
          [{ t: "Click to open!", c: C.yellow }],
        ]}
      />
    );

  if (admin && view === "tests") {
    // 4 rows: categories in the first three, Back in the middle of the last
    const tests: (ReactNode | null)[] = Array(36).fill(null);
    (categories ?? []).slice(0, 27).forEach((c, i) => {
      tests[i] = (
        <Slot
          key={c.family}
          id={`test-${c.family}`}
          label={`Test ${c.label}`}
          icon={<McIcon icon={{ tex: familyTex(c.family) }} />}
          onActivate={() => !busy && onTest(c.family)}
          lines={[
            [{ t: c.label, c: C.gold }],
            [{ t: `${c.count} approved prompt${c.count === 1 ? "" : "s"}`, c: C.gray }],
            ...(c.example ? [[], [{ t: "e.g. ", c: C.dark }, { t: c.example, c: C.gray }]] : []),
            [],
            [{ t: "Click to start a test dig!", c: C.yellow }],
          ]}
        />
      );
    });
    tests[31] = (
      <Slot
        key="back"
        id="back"
        label="Back"
        icon={<McIcon icon={{ tex: "item/arrow" }} />}
        onActivate={onBack}
        lines={[[{ t: "Go Back", c: C.green }], [{ t: "To Expeditions", c: C.gray }]]}
      />
    );
    return (
      <section className="home">
        <h1 className="title">Skyillion</h1>
        <p className="lede">Admin test: pick a category. You get random prompts from it, and a Random button that fills in a right answer.</p>
        <ChestGui title="Test a Category" className="expeditions">
          {tests.map((s, i) => s ?? <Pane key={i} />)}
        </ChestGui>
        <p className="home-status" role="status">
          {busy ? "Sending you to the Hub…" : error ?? (categories ? "" : "Loading categories…")}
        </p>
      </section>
    );
  }

  return (
    <section className="home">
      <h1 className="title">Skyillion</h1>
      <p className="lede">Name the rarest SkyBlock answer you can. Pick an expedition and start digging.</p>
      <ChestGui title="Expeditions" className="expeditions">
        {slots.map((s, i) => s ?? <Pane key={i} />)}
      </ChestGui>
      <p className="home-status" role="status">
        {busy ? "Sending you to the Hub…" : error}
      </p>
    </section>
  );
}
