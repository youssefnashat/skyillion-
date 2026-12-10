"use client";

import { useState } from "react";

/** Blocks per bar. */
const BIN = 25;
const BINS = 20; // 0–499, the last bar also holds anything deeper

const OTHERS = "#8577c9";
const YOU = "#cf8f17";

const binLabel = (i: number) => (i === BINS - 1 ? `${i * BIN}+ blocks` : `${i * BIN}–${i * BIN + BIN - 1} blocks`);

/**
 * Histogram of how deep players' daily digs went (real data: /api/depths), with the player's own
 * dig added and picked out. `others` is null while it loads.
 */
export default function DepthChart({ others, depth }: { others: number[] | null; depth: number }) {
  const [hover, setHover] = useState<number | null>(null);
  const counts = Array(BINS).fill(0);
  for (const d of [...(others ?? []), depth]) counts[Math.min(BINS - 1, Math.floor(d / BIN))]++;
  const total = counts.reduce((a, b) => a + b, 0) || 1;
  const mine = Math.min(BINS - 1, Math.floor(depth / BIN));
  const n = others?.length ?? 0;
  const beat = n ? Math.round((others!.filter((d) => d < depth).length / n) * 100) : 0;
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
        <span className="chart-big">
          {others === null ? "Comparing with other players…" : n ? `You dug deeper than ${beat}% of players` : "You're the first to finish a daily dig!"}
        </span>
        {others !== null && (
          <span className="chart-sample">
            {n ? `From ${n} daily dig${n === 1 ? "" : "s"} so far, all days. Answers score as they do now.` : "Other players' digs will show here."}
          </span>
        )}
      </figcaption>

      <div className="chart-readout" aria-live="polite">
        {binLabel(shown)}: {((counts[shown] / total) * 100).toFixed(1)}% of players{shown === mine ? ", including you" : ""}
      </div>

      <svg viewBox={`0 0 ${W} ${H + 18}`} className="chart-svg" role="img" aria-label={`How deep players dug. You dug ${depth} blocks${n ? `, deeper than ${beat}% of ${n} daily digs` : ""}.`}>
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
