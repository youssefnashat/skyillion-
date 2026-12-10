"use client";

import { memo, useEffect, useRef, useState, type CSSProperties } from "react";
import { MINER_SKINS, type Expedition, type Feature, type Upgrade } from "@/config/expeditions";
import { Pixel, toolArt } from "@/lib/icons";
import { BLOCK_TEX, texUrl } from "@/lib/mc";
import McIcon from "./McIcon";
import { blockTexture, grassTexture, particleColors } from "@/lib/pixel";
import { cameraAt, toolStats } from "@/lib/route";

/**
 * The background: one level per stop of the route, stacked top to bottom: a block of rock, a cave
 * with the stop's scenery (Minecraft blocks and SkyBlock heads), and a shaft down the middle.
 *
 * The camera moves at an even pace between where it is and where the new depth puts it (it
 * animates the camera position, not the depth), so a long dig through several short floors
 * doesn't crawl and then jump.
 */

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

function spawnCrumbs(fx: HTMLElement, list: Particle[], colors: string[]) {
  for (let i = 0; i < 2; i++) {
    if (list.length > 40) break;
    const el = document.createElement("span");
    el.className = "crumb";
    el.style.background = colors[Math.floor(Math.random() * colors.length)];
    fx.appendChild(el);
    list.push({ el, x: (Math.random() - 0.5) * 40, y: 0, vx: (Math.random() - 0.5) * 7, vy: -2 - Math.random() * 5, life: 30 + Math.random() * 16 });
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
    return true;
  });
}

// fixed spots for scenery, as % of the screen width (kept clear of the shaft in the middle)
const SPOTS = [8, 20, 31, 69, 80, 92];

/** One Minecraft block (or block sprite) in the cave: x in % of the width, y in blocks from the floor (or the ceiling). */
function Block({ tex, x, y = 0, top, w = 1, h = 1, className }: { tex: string; x: number; y?: number; top?: boolean; w?: number; h?: number; className?: string }) {
  const style: CSSProperties = {
    left: `${x}%`,
    width: `calc(var(--blk) * ${w})`,
    height: `calc(var(--blk) * ${h})`,
    backgroundImage: `url("${texUrl(tex)}")`,
    [top ? "top" : "bottom"]: `calc(var(--blk) * ${y})`,
  };
  return <span className={`blk${className ? ` ${className}` : ""}`} style={style} />;
}

const GEMS = ["red", "orange", "light_blue", "lime", "purple", "yellow"].map((c) => `block/${c}_stained_glass`);
const DRIP = { middle: "block/pointed_dripstone_down_middle", frustum: "block/pointed_dripstone_down_frustum", tip: "block/pointed_dripstone_down_tip" };
const SKIN = {
  scatha: "https://textures.minecraft.net/texture/df03ad96092f3f789902436709cdf69de6b727c121b3c2daef9ffa1ccaed186c",
  corpses: [
    "https://textures.minecraft.net/texture/b565b5aa83d4aa7f7af22dc1271b2f0b27441f9ac1495f6b4653cf68dfb105ef",
    "https://textures.minecraft.net/texture/a95280a7b21b06e3887f165c8ca7a03bfac96378acd96cdf5944bcd08a0b6587",
    "https://textures.minecraft.net/texture/9bb8687e73c84e310d1bc0231b842dad1f93001b6d9ba3329e3c8a685b535623",
  ],
};

/** A hanging pointed-dripstone column, `len` blocks long. */
const dripstone = (x: number, len: number, key: string) =>
  Array.from({ length: len }, (_, k) => <Block key={`${key}-${k}`} tex={k === len - 1 ? DRIP.tip : k === len - 2 ? DRIP.frustum : DRIP.middle} x={x} y={k} top />);

/**
 * The stop's scenery, all Minecraft blocks and SkyBlock heads: dripstone, gemstones
 * (stained glass, as in the Crystal Hollows), titanium (polished diorite), ice spikes (packed ice),
 * lava, Glacite corpses and a Scatha.
 */
function Scenery({ features }: { features: Feature[] }) {
  return (
    <>
      {features.map((f) => {
        switch (f) {
          case "stalactites":
          case "dripstone":
            return SPOTS.map((x, i) => dripstone(x, 1 + ((i * 2) % 3), f + x));
          case "icicles":
            // ice spikes: packed-ice pillars with a narrower block on top
            return SPOTS.map((x, i) => {
              const h = 1 + ((i * 2) % 3);
              return [
                <Block key={f + x} tex="block/packed_ice" x={x} h={h} />,
                <Block key={`${f}${x}t`} tex="block/packed_ice" x={x} y={h} w={0.5} h={0.5} className="spike-tip" />,
              ];
            });
          case "redstone_blocks":
            return [12, 84, 89].map((x) => <Block key={f + x} tex="block/redstone_ore" x={x} />);
          case "leaves":
            return [4, 18, 74, 90].map((x, i) => <Block key={f + x} tex="block/azalea_leaves" x={x} top w={1 + (i % 2)} />);
          case "mushrooms":
            return [24, 34, 71, 82].map((x, i) => <Block key={f + x} tex={i % 2 ? "block/brown_mushroom" : "block/red_mushroom"} x={x} />);
          case "pillars":
            return [16, 84].map((x) => <Block key={f + x} tex="block/blackstone" x={x} h={4} className="pillar" />);
          case "lava":
            // on open floor: clear of the pillars (16%, 84%) and the shaft
            return [24, 60].map((x, i) => <Block key={f + x} tex="block/lava_still" x={x} w={i ? 2 : 1.5} h={0.5} className="lava" />);
          case "magma_pools":
            // on open floor: clear of the Scatha (22%), the shaft and the gemstones (in the walls)
            return [34, 58].map((x) => <Block key={f + x} tex="block/lava_still" x={x} w={1.5} h={0.5} className="lava" />);
          case "titanium":
            return [10, 27, 77, 93].map((x, i) => <Block key={f + x} tex="block/polished_diorite" x={x} y={1 + (i % 3)} />);
          case "crystals":
            // gemstone veins: little clusters of stained glass in the walls (the floor stays clear for lava)
            return SPOTS.map((x, i) => {
              const tex = GEMS[i % GEMS.length];
              const y = i % 2 ? 2 : 1;
              return [
                <Block key={`${f}${x}a`} tex={tex} x={x} y={y} />,
                <Block key={`${f}${x}b`} tex={tex} x={x + 3.4} y={y} />,
                <Block key={`${f}${x}c`} tex={tex} x={x + 1.7} y={y + 1} />,
              ];
            });
          case "corpses":
            return SKIN.corpses.map((skin, i) => (
              <span key={f + i} className="scene-head" style={{ left: `${[12, 26, 84][i]}%` }}>
                <McIcon icon={{ skin }} size={80} />
              </span>
            ));
          case "scatha":
            // the Scatha's head (its only texture in the game data)
            return (
              <span key={f} className="scene-head" style={{ left: "22%" }}>
                <McIcon icon={{ skin: SKIN.scatha }} size={80} />
              </span>
            );
          default:
            return null;
        }
      })}
    </>
  );
}

const CLOUDS = [
  { x: 8, y: 14, w: 7 },
  { x: 70, y: 9, w: 9 },
  { x: 84, y: 30, w: 5 },
  { x: 22, y: 40, w: 5 },
];

function DigScene({
  expedition,
  depth,
  tool,
  counterId,
  onSettle,
}: {
  expedition: Expedition;
  depth: number;
  /** The tool in the player's hand (changes once the dig settles, see Game). */
  tool: Upgrade;
  /** id of an element outside the scene that counts up with the dig (the depth number). */
  counterId?: string;
  /** Called when the camera arrives at `depth`. */
  onSettle?: (depth: number) => void;
}) {
  const route = expedition.route;
  const sceneRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<HTMLDivElement>(null);
  const fxRef = useRef<HTMLDivElement>(null);
  const shown = useRef(0);
  const shownCam = useRef(0);
  const particles = useRef<Particle[]>([]);
  // the miner: a random player's head each dig (the scene only mounts once a dig starts, on the client)
  const [miner] = useState(() => MINER_SKINS[Math.floor(Math.random() * MINER_SKINS.length)]);
  const settle = useRef(onSettle);
  useEffect(() => {
    settle.current = onSettle;
  }, [onSettle]);

  // draw each texture once, on the client
  useEffect(() => {
    const root = sceneRef.current;
    if (!root) return;
    const cache = new Map<string, string>();
    // real Minecraft block textures where there is one; drawn ones for the rest
    const real = BLOCK_TEX as Record<string, string | undefined>;
    const tex = (k: string) =>
      cache.get(k) ?? (cache.set(k, real[k] ? texUrl(real[k]) : k === "grass" ? grassTexture() : blockTexture(k)), cache.get(k)!);
    root.querySelectorAll<HTMLElement>("[data-tex]").forEach((el) => {
      const shade = el.dataset.shade;
      const light = el.dataset.light;
      el.style.backgroundImage = [
        shade ? `linear-gradient(rgba(0,0,0,${shade}), rgba(0,0,0,${shade}))` : "",
        light ? `linear-gradient(${light}, ${light})` : "",
        `url(${tex(el.dataset.tex!)})`,
      ]
        .filter(Boolean)
        .join(", ");
    });
  }, []);

  // dig animation: glide the camera from where it is to where the new depth puts it
  useEffect(() => {
    const scene = sceneRef.current;
    const player = playerRef.current;
    if (!scene || !player) return;
    const counterEl = counterId ? document.getElementById(counterId) : null;
    const put = (cam: number, d: number) => {
      scene.style.setProperty("--cam", cam.toFixed(4));
      if (counterEl) counterEl.textContent = String(Math.round(d));
    };
    const from = shown.current;
    const to = depth;
    const camFrom = shownCam.current;
    const camTo = cameraAt(route, to);
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (to <= from || reduce) {
      // a new dig starts back at the surface; reduced motion skips straight there
      shown.current = to;
      shownCam.current = camTo;
      put(camTo, to);
      settle.current?.(to);
      return;
    }

    const duration = digDuration(to - from);
    const t0 = performance.now();
    let raf = 0;
    player.classList.add("digging");
    const tick = (now: number) => {
      const t = Math.min(1, (now - t0) / duration);
      const e = ease(t);
      const cam = camFrom + (camTo - camFrom) * e;
      put(cam, from + (to - from) * e);
      shownCam.current = cam;
      if (fxRef.current && t < 1) spawnCrumbs(fxRef.current, particles.current, particleColors(route[Math.min(route.length - 1, Math.floor(cam + 0.4))].look.wall));
      particles.current = stepCrumbs(particles.current);
      if (t < 1) raf = requestAnimationFrame(tick);
      else {
        shown.current = to;
        player.classList.remove("digging");
        settle.current?.(to);
        linger();
      }
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      player.classList.remove("digging");
      shown.current = to;
      shownCam.current = camTo;
      put(camTo, to);
    };
    // let the last crumbs fall after the camera stops
    function linger() {
      const loop = () => {
        particles.current = stepCrumbs(particles.current);
        if (particles.current.length) raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);
    }
  }, [depth, counterId, route]);

  return (
    <div className="scene" ref={sceneRef} aria-hidden="true">
      <div className="world">
        {/* Each stop is one level: a block of rock, then a 4-block-tall cave whose floor the miner
            stands on. Levels are stacked tight, so the ones above and below stay in view. */}
        <section className="sec sec-hub">
          {CLOUDS.map((c, k) => (
            <span key={k} className="cloud" style={{ left: `${c.x}%`, top: `${c.y}%`, width: c.w * 24 }} />
          ))}
        </section>
        {route.slice(1).map((s, k) => (
          <section key={s.id} className="sec" style={{ top: `calc(${k + 1} * var(--S))` }}>
            <div className="band" data-tex={k === 0 ? "grass" : s.look.rock} data-shade={k === 0 ? undefined : (0.1 + ((k + 1) / route.length) * 0.35).toFixed(2)} />
            <div className="cave" data-tex={s.look.wall} data-shade={s.look.shade.toFixed(2)} data-light={s.look.light}>
              <Scenery features={s.look.features} />
            </div>
          </section>
        ))}
        <div className="sec deep" data-tex={route[route.length - 1].look.rock} data-shade="0.5" style={{ top: `calc(${route.length} * var(--S))` }} />
        <div className="shaft" />
      </div>
      <div className="player" ref={playerRef}>
        <McIcon icon={toolStats(tool.name).icon} size={48} className="player-tool" fallback={<Pixel art={toolArt(tool)} size={48} className="player-tool" />} />
        <McIcon icon={{ skin: miner.skin }} size={64} className="player-head" />
      </div>
      <div className="fx" ref={fxRef} />
    </div>
  );
}

/** Re-renders only when the depth, tool or route change (not on every timer tick). */
export default memo(DigScene);
