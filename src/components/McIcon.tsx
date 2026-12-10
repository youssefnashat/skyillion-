/**
 * A real Minecraft icon: an item/block texture drawn pixel-sharp, or a player head drawn as a small
 * 3D cube from its skin (top, face and side, shaded like the inventory). Falls back to `fallback`.
 */
import { memo, type CSSProperties, type ReactNode } from "react";
import type { McIconSpec } from "@/lib/types";
import { texUrl } from "@/lib/mc";

/** Skin regions (x, y in skin pixels) for the head's top, front and left side, and the hat layer offset. */
const FACES = [
  { cls: "top", x: 8, y: 0 },
  { cls: "front", x: 8, y: 8 },
  { cls: "side", x: 16, y: 8 },
] as const;

function Head({ skin, size }: { skin: string; size: number }) {
  const f = Math.round(size * 0.6);
  const url = `url("${texUrl(skin)}")`;
  return (
    <span className="mc-head" style={{ "--f": `${f}px` } as CSSProperties}>
      <span className="mc-cube">
        {FACES.map(({ cls, x, y }) => (
          <span
            key={cls}
            className={`mc-face ${cls}`}
            style={{ backgroundImage: `${url}, ${url}`, backgroundPosition: `${(-(x + 32) * f) / 8}px ${(-y * f) / 8}px, ${(-x * f) / 8}px ${(-y * f) / 8}px` }}
          />
        ))}
      </span>
    </span>
  );
}

function McIcon({ icon, size = 32, fallback, className }: { icon: McIconSpec | null | undefined; size?: number; fallback?: ReactNode; className?: string }) {
  if (!icon) return <>{fallback ?? null}</>;
  const cls = `mc-icon${className ? ` ${className}` : ""}`;
  if ("skin" in icon)
    return (
      <span className={cls} style={{ width: size, height: size }} aria-hidden="true">
        <Head skin={icon.skin} size={size} />
      </span>
    );
  const url = texUrl(icon.tex);
  if (icon.tint)
    return (
      <span className={`${cls} mc-tinted`} style={{ width: size, height: size }} aria-hidden="true">
        <span className="mc-tint" style={{ background: icon.tint, maskImage: `url("${url}")`, WebkitMaskImage: `url("${url}")` }} />
        <span className="mc-tex" style={{ backgroundImage: `url("${url}")`, mixBlendMode: "multiply" }} />
        {icon.overlay && <span className="mc-tex" style={{ backgroundImage: `url("${texUrl(icon.overlay)}")` }} />}
      </span>
    );
  return <span className={`${cls} mc-tex-icon`} style={{ width: size, height: size, backgroundImage: `url("${url}")` }} aria-hidden="true" />;
}

export default memo(McIcon);
