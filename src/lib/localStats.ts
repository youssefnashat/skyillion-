/** What this device remembers between visits (no account): today's best daily depth, digs played. */
const KEY = "skyillion.stats";

export interface LocalStats {
  /** UTC day of `best`. */
  day: string;
  /** Deepest daily dig today, in blocks. */
  best: number;
  /** Digs finished on this device, daily and practice. */
  digs: number;
}

const utcDay = () => new Date().toISOString().slice(0, 10);

export function readStats(): LocalStats {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "null") as LocalStats | null;
    if (s && typeof s.digs === "number") return s.day === utcDay() ? s : { day: utcDay(), best: -1, digs: s.digs };
  } catch {}
  return { day: utcDay(), best: -1, digs: 0 };
}

/** Record a finished dig. */
export function recordDig(depth: number, daily: boolean): LocalStats {
  const s = readStats();
  const next = { day: utcDay(), best: daily ? Math.max(s.best, depth) : s.best, digs: s.digs + 1 };
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {}
  return next;
}
