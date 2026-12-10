/**
 * Normalise a player's answer or an answer name so they can be compared.
 * lowercase → strip accents/™ → drop apostrophes → other punctuation becomes spaces →
 * drop the word "the" → drop a trailing "pet", "armor"/"armour" → collapse spaces.
 */
export function normalize(input: string): string {
  let s = input
    .replace(/[™®©]/g, "") // before NFKD, which would turn ™ into "TM"
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "") // accents (Khazad-dûm → khazad-dum)
    .toLowerCase()
    .replace(/['‘’`´]/g, "") // apostrophes vanish: giant's → giants
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  s = s
    .split(" ")
    .filter((w) => w !== "the")
    .join(" ");
  // trailing suffixes (repeat: "dragon armor pet" is unlikely but harmless)
  for (;;) {
    const next = s.replace(/ (pet|armor|armour)$/, "");
    if (next === s) break;
    s = next;
  }
  return s.trim();
}

/** Compact form (no spaces) used as a secondary key: "aspect ofthe void" still matches. */
export function compact(input: string): string {
  return normalize(input).replace(/ /g, "");
}
