"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { DIG_LAYERS, type DigLayer } from "@/config/game";
import { layerAt } from "@/lib/layers";
import { blockTexture, grassTexture, minerHead, particleColors, pickaxe } from "@/lib/pixel";

/** Screen pixels per block of depth. */
const BLOCK = 24;
/** How far the last layer runs below its top, in blocks. */
const TAIL = 200;
const MAX_DEPTH = DIG_LAYERS[DIG_LAYERS.length - 1].depth;

const bands = DIG_LAYERS.map((l, i) => {
  const next = DIG_LAYERS[i + 1]?.depth ?? l.depth + TAIL;
  const newIsland = i > 0 && DIG_LAYERS[i - 1].island !== l.island;
  // deeper layers get darker
  const dark = Math.min(0.5, (l.depth / MAX_DEPTH) * 0.5);
  return { layer: l, top: l.depth * BLOCK, height: (next - l.depth) * BLOCK, newIsland, dark };
});

const TREES = [
  { x: -170, trunk: 3, leaves: 5 },
  { x: -95, trunk: 2, leaves: 3 },
  { x: 118, trunk: 4, leaves: 5 },
  { x: 230, trunk: 2, leaves: 3 },
  { x: -300, trunk: 3, leaves: 3 },
];
const CLOUDS = [
  { x: -220, y: 9, w: 6 },
  { x: 60, y: 13, w: 8 },
  { x: 190, y: 7, w: 5 },
  { x: -60, y: 18, w: 4 },
];

/** How long the camera takes to dig a number of blocks, in ms. */
export const digDuration = (blocks: number) => Math.min(3400, Math.max(1000, 700 + blocks * 22));

const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

interface Particle {
  el: HTMLSpanElement;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
}

function spawnCrumbs(fx: HTMLElement, list: Particle[], layer: DigLayer, amount: number) {
  const colors = particleColors(layer.block);
  const n = Math.min(4, Math.max(1, Math.round(amount * 2)));
  for (let i = 0; i < n; i++) {
    if (list.length > 60) break;
    const el = document.createElement("span");
    el.className = "crumb";
    el.style.background = colors[Math.floor(Math.random() * colors.length)];
    fx.appendChild(el);
    list.push({
      el,
      x: (Math.random() - 0.5) * 40,
      y: 0,
      vx: (Math.random() - 0.5) * 7,
      vy: -2 - Math.random() * 5,
      life: 34 + Math.random() * 20,
    });
  }
}

/** Moves every crumb one frame and returns the ones still alive. */
function stepCrumbs(list: Particle[]): Particle[] {
  return list.filter((p) => {
    p.vy += 0.45;
    p.x += p.vx;
    p.y += p.vy;
    p.life -= 1;
    if (p.life <= 0) {
      p.el.remove();
      return false;
    }
    p.el.style.transform = `translate(${p.x}px, ${p.y}px)`;
    p.el.style.opacity = String(Math.min(1, p.life / 12));
    return true;
  });
}

type Banner = { key: number; title: string; sub?: string; big: boolean } | null;

/**
 * The background: a side view of SkyBlock from the Hub down to the Glacite Mineshafts. The camera
 * follows the player's head down a shaft as `depth` (blocks dug) grows. Islands are visual only.
 */
export default function DigScene({
  depth,
  counter,
  place,
}: {
  depth: number;
  /** Elements outside the scene that should count up with the dig: the depth number and layer name. */
  counter?: RefObject<HTMLElement | null>;
  place?: RefObject<HTMLElement | null>;
}) {
  const worldRef = useRef<HTMLDivElement>(null);
  const shaftRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<HTMLDivElement>(null);
  const shown = useRef(0);
  const particles = useRef<Particle[]>([]);
  const [banner, setBanner] = useState<Banner>(null);

  // draw the textures once, on the client
  useEffect(() => {
    const root = worldRef.current;
    if (!root) return;
    const cache = new Map<string, string>();
    const tex = (k: string) => cache.get(k) ?? (cache.set(k, blockTexture(k)), cache.get(k)!);
    root.querySelectorAll<HTMLElement>("[data-block]").forEach((el) => {
      const shade = el.dataset.dark ?? "0";
      el.style.backgroundImage = `linear-gradient(rgba(0,0,0,${shade}), rgba(0,0,0,${shade})), linear-gradient(${el.dataset.tint}33, ${el.dataset.tint}33), url(${tex(el.dataset.block!)})`;
    });
    root.querySelectorAll<HTMLElement>("[data-tex]").forEach((el) => {
      el.style.backgroundImage = `url(${el.dataset.tex === "grass" ? grassTexture() : tex(el.dataset.tex!)})`;
    });
    const head = playerRef.current?.querySelector<HTMLElement>(".head");
    const pick = playerRef.current?.querySelector<HTMLElement>(".pick");
    if (head) head.style.backgroundImage = `url(${minerHead()})`;
    if (pick) pick.style.backgroundImage = `url(${pickaxe()})`;
    root.parentElement?.classList.add("ready");
  }, []);

  // dig animation: move the camera from the shown depth to the new one
  useEffect(() => {
    const world = worldRef.current;
    const shaft = shaftRef.current;
    const player = playerRef.current;
    if (!world || !shaft || !player) return;
    const apply = (d: number, jitter = 0) => {
      world.style.transform = `translate3d(${jitter}px, ${-d * BLOCK}px, 0)`;
      shaft.style.height = `${d * BLOCK}px`;
      if (counter?.current) counter.current.textContent = String(Math.round(d));
      if (place?.current) place.current.textContent = layerAt(d).name;
    };
    const from = shown.current;
    const to = depth;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (to <= from || reduce) {
      // a new dig starts back at the surface; reduced motion skips straight there
      shown.current = to;
      apply(to);
      if (to > from) announce(from, to);
      return;
    }

    const duration = digDuration(to - from);
    const t0 = performance.now();
    let raf = 0;
    let last = from;
    player.classList.add("digging");
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / duration);
      const d = from + (to - from) * ease(t);
      apply(d, t < 1 ? Math.round((Math.random() - 0.5) * 3) : 0);
      if (fxRef.current) spawnCrumbs(fxRef.current, particles.current, layerAt(d), (d - last) * 0.6);
      announce(last, d);
      last = d;
      shown.current = d;
      particles.current = stepCrumbs(particles.current);
      if (t < 1) raf = requestAnimationFrame(tick);
      else {
        player.classList.remove("digging");
        settle();
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      player.classList.remove("digging");
      shown.current = to;
      apply(to);
    };

    function announce(a: number, b: number) {
      const la = layerAt(a);
      const lb = layerAt(b);
      if (la.id === lb.id) return;
      if (la.island !== lb.island) setBanner({ key: Date.now(), title: `You broke into the ${lb.island}!`, sub: lb.name !== lb.island ? lb.name : undefined, big: true });
      else setBanner({ key: Date.now(), title: lb.name, big: false });
    }
    // keep stepping particles for a moment after the camera stops
    function settle() {
      const end = performance.now() + 900;
      const loop = (now: number) => {
        particles.current = stepCrumbs(particles.current);
        if (now < end) raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }
  }, [depth, counter, place]);

  useEffect(() => {
    if (!banner) return;
    const t = setTimeout(() => setBanner(null), banner.big ? 2800 : 1600);
    return () => clearTimeout(t);
  }, [banner]);

  return (
    <>
    <div className="scene" aria-hidden="true">
      <div className="world" ref={worldRef}>
        <div className="sky" />
        {CLOUDS.map((c, i) => (
          <span key={i} className="cloud" style={{ left: `calc(50% + ${c.x}px)`, top: -c.y * BLOCK, width: c.w * BLOCK }} />
        ))}
        {TREES.map((t, i) => (
          <div key={i} className="tree" style={{ left: `calc(50% + ${t.x}px)` }}>
            <span className="leaves" data-tex="leaves" style={{ width: t.leaves * BLOCK, height: 3 * BLOCK, marginLeft: (-(t.leaves - 1) / 2) * BLOCK }} />
            <span className="trunk" data-tex="log" style={{ height: t.trunk * BLOCK }} />
          </div>
        ))}
        {bands.map((b) => (
          <div
            key={b.layer.id}
            className="band"
            data-block={b.layer.id === "hub" ? "dirt" : b.layer.block}
            data-tint={b.layer.sky}
            data-dark={b.dark.toFixed(2)}
            style={{ top: b.top, height: b.height }}
          >
            {b.layer.id === "hub" && <div className="grass" data-tex="grass" />}
            {b.layer.depth > 0 && (
              <span className={`layer-tag${b.newIsland ? " island" : ""}`}>
                <b>{b.layer.depth}</b> {b.newIsland && b.layer.name !== b.layer.island ? `${b.layer.island}: ${b.layer.name}` : b.layer.name}
              </span>
            )}
          </div>
        ))}
        <div className="shaft" ref={shaftRef} />
      </div>

      <div className="player" ref={playerRef}>
        <span className="pick" />
        <span className="head" />
      </div>
      <div className="fx" ref={fxRef} />
    </div>
    <div className="dig-banner-wrap" role="status">
      {banner && (
        <div key={banner.key} className={`dig-banner${banner.big ? " big" : ""}`}>
          <div className="dig-banner-title">{banner.title}</div>
          {banner.sub && <div className="dig-banner-sub">{banner.sub}</div>}
        </div>
      )}
    </div>
    </>
  );
}
