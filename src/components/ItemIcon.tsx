import { ITEM_RARITY_COLORS, TIERS } from "@/config/game";
import type { AnswerView } from "@/lib/types";

/** Answer icon. Until icon textures are wired up (see README), a rarity-coloured tile with the first letter. */
export default function ItemIcon({ answer, small }: { answer: Pick<AnswerView, "name" | "tier" | "rarity">; small?: boolean }) {
  const tierColor = TIERS.find((t) => t.id === answer.tier)?.color;
  const bg = tierColor ?? ITEM_RARITY_COLORS[answer.rarity ?? "COMMON"] ?? "#777";
  return (
    <span className={`tile${small ? " small" : ""}`} style={{ background: bg }} aria-hidden="true">
      {answer.name.replace(/[^A-Za-z0-9]/g, "").charAt(0).toUpperCase()}
    </span>
  );
}
