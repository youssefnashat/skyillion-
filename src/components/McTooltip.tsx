"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

/** A run of coloured text, like a Minecraft chat component. */
export interface Seg {
  t: string;
  c?: string;
  b?: boolean;
}
export type Line = Seg[];

/** Coloured text segments on one line. */
export function Segs({ line }: { line: Line }) {
  return (
    <>
      {line.map((s, i) => (
        <span key={i} style={{ color: s.c, fontWeight: s.b ? 700 : undefined }} className={s.b ? "b" : undefined}>
          {s.t}
        </span>
      ))}
    </>
  );
}

/** The SkyBlock item tooltip: name line, grey lore, bold rarity line last. A blank line is []. */
export function Lore({ lines }: { lines: Line[] }) {
  return (
    <div className="lore">
      {lines.map((l, i) =>
        l.length ? (
          <div key={i} className={i === 0 ? "lore-name" : "lore-line"}>
            <Segs line={l} />
          </div>
        ) : (
          <div key={i} className="lore-gap" />
        ),
      )}
    </div>
  );
}

interface Tip {
  lines: Line[];
  x: number;
  y: number;
  /** Who opened it, so a second tap on the same slot can act. */
  owner: string;
}

const Ctx = createContext<{
  show: (owner: string, lines: Line[], x: number, y: number) => void;
  hide: (owner?: string) => void;
  openOwner: () => string | null;
} | null>(null);

/** Floating tooltip layer: one tooltip at a time, just below and right of the pointer, like Minecraft. */
export function TipProvider({ children }: { children: ReactNode }) {
  const [tip, setTip] = useState<Tip | null>(null);
  const owner = useRef<string | null>(null);
  const box = useRef<HTMLDivElement>(null);

  const show = useCallback((o: string, lines: Line[], x: number, y: number) => {
    owner.current = o;
    setTip({ lines, x, y, owner: o });
  }, []);
  const hide = useCallback((o?: string) => {
    if (o && owner.current !== o) return;
    owner.current = null;
    setTip(null);
  }, []);
  const openOwner = useCallback(() => owner.current, []);

  // keep it on screen: flip left/up when it would overflow
  useEffect(() => {
    const el = box.current;
    if (!el || !tip) return;
    const r = el.getBoundingClientRect();
    const pad = 8;
    let left = tip.x + 14;
    let top = tip.y + 14;
    if (left + r.width > innerWidth - pad) left = Math.max(pad, tip.x - r.width - 10);
    if (top + r.height > innerHeight - pad) top = Math.max(pad, tip.y - r.height - 10);
    el.style.transform = `translate(${left}px, ${top}px)`;
    el.style.visibility = "visible";
  }, [tip]);

  // a tap anywhere else closes it (phones)
  useEffect(() => {
    if (!tip) return;
    const close = (e: PointerEvent) => {
      if ((e.target as HTMLElement).closest?.("[data-tip]")) return;
      hide();
    };
    addEventListener("pointerdown", close);
    return () => removeEventListener("pointerdown", close);
  }, [tip, hide]);

  return (
    <Ctx.Provider value={{ show, hide, openOwner }}>
      {children}
      {tip && (
        <div className="mc-tip" ref={box} role="tooltip" id="mc-tip" style={{ visibility: "hidden" }}>
          <Lore lines={tip.lines} />
        </div>
      )}
    </Ctx.Provider>
  );
}

const noHover = () => typeof matchMedia !== "undefined" && matchMedia("(hover: none)").matches;

/**
 * Props for an element that shows a tooltip on hover or keyboard focus. On touch screens the first
 * tap shows the tooltip and a second tap runs `onActivate`.
 */
export function useTip(id: string, lines: Line[], onActivate?: () => void) {
  const ctx = useContext(Ctx)!;
  return {
    "data-tip": id,
    onPointerMove: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse") ctx.show(id, lines, e.clientX, e.clientY);
    },
    onPointerLeave: (e: React.PointerEvent) => {
      if (e.pointerType === "mouse") ctx.hide(id);
    },
    onFocus: (e: React.FocusEvent<HTMLElement>) => {
      // keyboard focus only: a tap also focuses, and that must not count as the first tap
      if (!e.currentTarget.matches(":focus-visible")) return;
      const r = e.currentTarget.getBoundingClientRect();
      ctx.show(id, lines, r.right - 8, r.bottom - 8);
    },
    onBlur: () => ctx.hide(id),
    onClick: (e: React.MouseEvent<HTMLElement>) => {
      if (noHover() && ctx.openOwner() !== id) {
        const r = e.currentTarget.getBoundingClientRect();
        ctx.show(id, lines, r.right - 8, r.bottom - 8);
        return;
      }
      ctx.hide();
      onActivate?.();
    },
  };
}
