import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_DEPTH, MINING_ROUTE } from "../src/config/expeditions";
import { cameraAt, islands, liftStops, MINING, skyblockTime, stopAt, upgradeAt, untilNextDaily } from "../src/lib/route";
import ROUTE_DATA from "../src/config/route-data.json";

test("stops and tools follow the route table", () => {
  assert.equal(stopAt(MINING_ROUTE, 0).name, "Hub");
  assert.equal(stopAt(MINING_ROUTE, 85).name, "Pigmen's Den");
  assert.equal(stopAt(MINING_ROUTE, 500).name, "Glacite Mineshafts");
  assert.equal(upgradeAt(MINING, 69).name, "Rookie Pickaxe");
  assert.equal(upgradeAt(MINING, 70).name, "Lapis Pickaxe");
  assert.equal(upgradeAt(MINING, 340).name, "Divan's Drill");
});

test("every tool on the route was found in the data", () => {
  for (const u of MINING.upgrades) assert.ok(u.name in ROUTE_DATA.tools, u.name);
});

test("the Lift lists the Deep Caverns floors, then the Dwarven Mines", () => {
  assert.deepEqual(
    liftStops(MINING_ROUTE, 85).map((s) => s.name),
    ["Gunpowder Mines", "Lapis Quarry", "Pigmen's Den", "Slimehill", "Diamond Reserve", "Obsidian Sanctuary", "Dwarven Mines"],
  );
  assert.equal(liftStops(MINING_ROUTE, 0)[0].name, "Hub");
});

test("the camera only moves down and keeps each stop in view", () => {
  let prev = cameraAt(MINING_ROUTE, 0);
  for (let d = 0.5; d <= MAX_DEPTH; d += 0.5) {
    const c = cameraAt(MINING_ROUTE, d);
    assert.ok(c >= prev, `depth ${d}: ${prev} → ${c}`);
    prev = c;
  }
  // in Pigmen's Den (the 5th stop) the view is on its section
  assert.ok(Math.floor(cameraAt(MINING_ROUTE, 89)) === 4);
  assert.ok(prev < MINING_ROUTE.length);
});

test("island segments cover the whole dig", () => {
  const all = islands(MINING_ROUTE);
  assert.equal(all[0].from, 0);
  assert.equal(all[all.length - 1].to, MAX_DEPTH);
  assert.equal(all.length, 6);
});

test("scoreboard clock and countdown", () => {
  const t = skyblockTime(Date.UTC(2026, 11, 9, 12, 0));
  assert.match(t.date, /^(Early |Late )?(Spring|Summer|Autumn|Winter) \d+(st|nd|rd|th)$/);
  assert.match(t.time, /^\d{1,2}:\d0(am|pm)$/);
  assert.equal(untilNextDaily(Date.UTC(2026, 11, 9, 20, 44)), "03:16");
});
