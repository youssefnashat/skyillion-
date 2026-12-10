"use client";

import { useState } from "react";

/** Blocks per bar. */
const BIN = 25;
const BINS = 20; // 0–499, the last bar also holds anything deeper

const OTHERS = "#8577c9";
const YOU = "#cf8f17";

/**
 * SAMPLE DATA until real dig scores are stored (stage 5): a fixed, made-up spread of 1,000 players,
 * shaped like a typical score curve and seeded by the day so it doesn't jump around on reload.
 */
export function sampleDistribution(day: string): number[] {
  let h = 2166136261;
  for (const ch of day) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  const rand = () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const counts = Array(BINS).fill(0);
  for (let i = 0; i < 1000; i++) {
    // five prompts, each worth 0–100 and usually low: the sum bunches around 120–200
    let score = 0;
    for (let k = 0; k < 5; k++) score += rand() < 0.12 ? 0 : 10 + Math.floor(rand() ** 2.2 * 90);
    counts[Math.min(BINS - 1, Math.floor(score / BIN))]++;
  }
  return counts;
}

const binLabel = (i: number) => (i === BINS - 1 ? `${i * BIN}+ blocks` : `${i * BIN}–${i * BIN + BIN - 1} blocks`);

/** Histogram of how deep players dug, with the player's own bar picked out. */
export default function DepthChart({ counts, depth, sample }: { counts: number[]; depth: number; sample: boolean }) {
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  const mine = Math.min(BINS - 1, Math.floor(depth / BIN));
  const deeperThan = counts.slice(0, mine).reduce((a, b) => a + b, 0) + Math.round(counts[mine] / 2);
  const beat = Math.round((deeperThan / total) * 100);
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? mine;

  // geometry (viewBox units)
  const W = 320;
  const H = 120;
  const gap = 2;
  const bw = W / BINS;
  const max = Math.max(...counts, 1);
  const y = (c: number) => H - (c / max) * (H - 14);

  return (
    <figure className="chart">
      <figcaption className="chart-head">
        <span className="chart-big">You dug deeper than {beat}% of players</span>
        {sample && <span className="chart-sample">Sample data: real scores appear once players start digging</span>}
      </figcaption>

      <div className="chart-readout" aria-live="polite">
        {binLabel(shown)}: {((counts[shown] / total) * 100).toFixed(1)}% of players{shown === mine ? ", including you" : ""}
      </div>

      <svg viewBox={`0 0 ${W} ${H + 18}`} className="chart-svg" role="img" aria-label={`How deep players dug. You dug ${depth} blocks, deeper than ${beat}% of players.`}>
        <line x1={0} x2={W} y1={H} y2={H} stroke="rgba(255,255,255,0.25)" strokeWidth={1} />
        {counts.map((c, i) => {
          const x = i * bw + gap / 2;
          const top = y(c);
          const h = Math.max(H - top, c > 0 ? 2 : 0);
          const r = Math.min(4, h / 2, (bw - gap) / 2);
          return (
            <g key={i} onMouseEnter={() => setHover(i)} onMouseLeave={() => setHover(null)} onFocus={() => setHover(i)} onBlur={() => setHover(null)} tabIndex={0} aria-label={`${binLabel(i)}: ${c} players`}>
              {/* hit target: the whole column, taller than the bar */}
              <rect x={i * bw} y={0} width={bw} height={H} fill="transparent" />
              {h > 0 && (
                <path
                  d={`M${x},${H} V${H - h + r} Q${x},${H - h} ${x + r},${H - h} H${x + bw - gap - r} Q${x + bw - gap},${H - h} ${x + bw - gap},${H - h + r} V${H} Z`}
                  fill={i === mine ? YOU : OTHERS}
                  opacity={hover === null || hover === i ? 1 : 0.55}
                />
              )}
              {i === mine && (
                <text x={x + (bw - gap) / 2} y={H - h - 4} textAnchor="middle" className="chart-you">
                  You
                </text>
              )}
            </g>
          );
        })}
        {[0, 100, 200, 300, 400, 500].map((v) => (
          <text key={v} x={Math.min(W - 10, (v / BIN) * bw)} y={H + 14} textAnchor={v === 0 ? "start" : v === 500 ? "end" : "middle"} className="chart-tick">
            {v}
          </text>
        ))}
      </svg>

      <details className="chart-table">
        <summary>Show as a table</summary>
        <table>
          <thead>
            <tr>
              <th>Depth</th>
              <th>Players</th>
            </tr>
          </thead>
          <tbody>
            {counts.map((c, i) => (
              <tr key={i} className={i === mine ? "you" : undefined}>
                <td>
                  {binLabel(i)}
                  {i === mine ? " (you)" : ""}
                </td>
                <td>{((c / total) * 100).toFixed(1)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
