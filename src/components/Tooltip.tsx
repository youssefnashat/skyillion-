import { TIERS } from "@/config/game";
import { formatPct } from "@/lib/scoring";
import type { AnswerView } from "@/lib/types";

const cap = (s: string) => s.charAt(0) + s.slice(1).toLowerCase();

/** In-game style hover box: name and bottom line in the answer's tier colour, details in grey. */
export default function Tooltip({ answer }: { answer: AnswerView }) {
  const tier = TIERS.find((t) => t.id === answer.tier)!;
  const what =
    answer.kind === "item" || answer.kind === "armor_set"
      ? [answer.rarity && cap(answer.rarity), answer.kind === "armor_set" ? "armor set" : answer.type?.toLowerCase()].filter(Boolean).join(" ")
      : { pet: "Pet", mob: "Mob", npc: "NPC", mayor: "Mayor", mayor_perk: "Mayor perk", rune: "Rune" }[answer.kind] ?? "";
  return (
    <div className="tooltip" role="group" aria-label={`${answer.name}, ${tier.label}`}>
      <div className="tt-name" style={{ color: tier.color }}>
        {answer.name}
      </div>
      {what && <div className="tt-lore">{what}</div>}
      {answer.tooltip.slice(0, 2).map((l, i) => (
        <div className="tt-lore" key={i}>
          {l}
        </div>
      ))}
      <div className="tt-rarity" style={{ color: tier.color }}>
        {tier.label} ANSWER
      </div>
      <div className="tt-lore">{formatPct(answer.pct)} of players picked this</div>
    </div>
  );
}
