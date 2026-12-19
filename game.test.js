import test from "node:test";
import assert from "node:assert/strict";
import { Match, defense } from "./match.js";
import {
  world,
  key,
  solid,
  aimFactor,
  eye,
  ray,
  pass,
  lootTarget,
} from "./world.js";
import {
  item,
  add,
  apply,
  enchant,
  blockCount,
  craft,
  recipes,
  tiers,
  materials,
  blocks,
  loot,
  exclusive,
  spells,
  odds,
  special,
  magic,
  border,
  mineDrop,
} from "./rules.js";
const players = (n) =>
  Array.from({ length: n }, (_, id) => ({ name: "P" + id, id }));
function match(n = 2, fn) {
  let g = new Match(players(n), fn, 234);
  g.time = 0;
  return g;
}
function ticks(g, n) {
  while (n--) g.tick();
}
const slots = () => Array(40).fill(null);
test("map sizes, deterministic world, sectors, rarity totals and spawn safety", () => {
  for (let n of [2, 3, 10]) {
    let g = match(n),
      w = g.w;
    assert.equal(w.R, 160);
    assert.equal(g.chests.size, 193);
    assert.deepEqual(
      w.chests.filter((c) => c.b < 0).map((c) => c.r),
      [3, 2, 2],
    );
    assert.deepEqual(
      [0, 1, 2, 3].map(
        (r) => w.chests.filter((c) => c.b >= 0 && c.r === r).length,
      ),
      [100, 50, 30, 10],
    );
    assert.equal(new Set(w.chests.map((c) => c.b)).size, 7);
    for (let c of w.chests) {
      assert.equal(w.get(c.x, c.y, c.z), 20 + c.r);
      if (c.b >= 0) assert.equal(w.biome(c.x + 0.5, c.z + 0.5), c.b);
    }
    for (let p of g.ps) {
      assert(Math.abs(Math.hypot(p.x, p.z) - 21) < 1e-8);
      assert.equal(w.get(p.x, p.y, p.z), 0);
      assert.equal(border(n, 60 * (n + 3)).radius, 0);
      assert(!solid(w, p.x, p.y, p.z));
      assert(solid(w, p.x, p.y - 0.1, p.z));
    }
    if (n === 2) assert.deepEqual(w.chests, world(n, w.seed).chests);
  }
});
test("loot tables, exclusivity, rarity and magic frequencies", () => {
  const seen = new Set();
  let seed = 882,
    random = () =>
      ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let r = 0; r < 4; r++) {
    let counts = Array(5).fill(0),
      equipment = 0,
      enchanted = 0,
      hits = 0,
      sticks = Array(7).fill(0);
    for (let j = 0; j < 14000; j++) {
      let b = (j % 7) - 1,
        a = loot(r, b, random);
      assert(a.length >= 3 && a.length <= 6);
      for (let i of a) {
        let sector = exclusive.findIndex((x) => x.includes(i.name));
        assert(i.name !== "Book" && !i.book);
        if (i.name === "Stick") {
          assert(i.n >= 2 && i.n <= 5);
          sticks[b + 1]++;
        }
        assert(Object.keys(i.e || {}).length <= 2);
        for (const [key, level] of Object.entries(i.e || {})) {
          seen.add(key);
          assert([1, 2, 3].includes(level));
          if (spells.indexOf(key) >= 14) sector = spells.indexOf(key) - 14;
        }
        if (sector >= 0) {
          assert.equal(sector, b);
          hits++;
        } else if (i.t != null) {
          counts[i.t]++;
          equipment++;
          if (Object.keys(i.e || {}).length) enchanted++;
        }
      }
    }
    assert(sticks.every((n) => n > 0));
    assert(Math.abs(hits / 12000 - special[r]) < 0.016);
    assert(Math.abs(enchanted / equipment - magic[r]) < 0.018);
    counts.forEach((n, t) =>
      assert(Math.abs(n / equipment - odds[r][t] / 100) < 0.018),
    );
  }
  assert.equal(seen.size, 20);
  assert.deepEqual(seen, new Set(spells));
});
test("stick roll covers 5.25% of eligible slots", () => {
  let hits = 0;
  for (let n = 0; n < 10000; n++) {
    const draws = [0, n / 10000];
    if (loot(0, -1, () => draws.shift() ?? 0.5)[0].name === "Stick") hits++;
  }
  assert.equal(hits, 525);
});
test("craft every recipe atomically", () => {
  for (let [j, [out, cost]] of recipes.entries()) {
    let a = slots();
    assert(!craft(a, j));
    for (let [name, n] of Object.entries(cost)) {
      assert(!/stick/i.test(name));
      add(a, item(name, n));
    }
    assert(craft(a, j));
    assert.deepEqual(a[0], out);
    assert(!a[1]);
  }
  assert.equal(
    new Set(recipes.map(([i]) => i.t).filter((t) => t != null)).size,
    5,
  );
});
test("enchant and upgrade constraints", () => {
  let a = slots(),
    i = (a[0] = item("Sword", 1, 0));
  assert(!enchant(i, "Protection"));
  for (let j = 1; j <= 3; j++) {
    assert(enchant(i, "Sharpness", j === 3 ? 2 : 1));
    assert.equal(i.e.Sharpness, j);
  }
  assert(!enchant(i, "Sharpness", 3));
  assert(enchant(i, "Venom"));
  assert(!enchant(i, "Frost"));
  for (let j = 1; j <= 4; j++) {
    a[1] = { ...item("Upgrade"), kit: j };
    assert(apply(a, 1, 0));
    assert.equal(i.t, j);
    assert.equal(i.e.Sharpness, 3);
    assert(!a[1]);
  }
});
test("combined cap and mining whitelist", () => {
  let a = slots();
  for (let j = 0; j < 5; j++) assert(add(a, item(blocks[j % 3])));
  assert(!add(a, item(blocks[1])));
  assert.equal(blockCount(a), 5);
  for (let m of [...materials, "Stick"]) assert(add(a, item(m, 64)));
  for (let j = 0; j < 24; j++) {
    let d = mineDrop(j, () => 0);
    assert.equal(!!d, [3, 4].includes(j));
    if (d) assert.equal(d.name, j === 4 ? materials[0] : blocks[2]);
    assert(!mineDrop(j, () => 0.25));
  }
});
test("countdown, cooldown, reach, armor and cover", () => {
  let g = match(),
    [p, q] = g.ps;
  p.z = 6;
  q.z = 4;
  p.inv[0] = item("Sword", 1, 3);
  g.time = -10;
  g.act(p, { op: "attack" });
  ticks(g, 200);
  assert.equal(q.hp, 20);
  q.inv[37] = item("Chestplate", 1, 4);
  g.act(p, { op: "attack" });
  assert.equal(q.hp, 20 - 3.275 * (1 - defense(q)));
  let hp = q.hp;
  g.act(p, { op: "attack" });
  assert.equal(q.hp, hp);
  p.cool = 0;
  g.w.set(0, 15, 5, 3);
  g.act(p, { op: "attack" });
  assert.equal(q.hp, hp);
  p.cool = 0;
  q.z = -6;
  g.w.set(0, 15, 5, 0);
  g.act(p, { op: "attack" });
  assert.equal(q.hp, hp);
});
test("cobble still has both rare drops, wood only gives timber", () => {
  let rolls = [0.249, 0.9];
  assert.equal(mineDrop(3, () => rolls.shift()).name, materials[1]);
  assert.equal(mineDrop(3, () => 0).name, blocks[2]);
  assert.equal(mineDrop(4, () => 0).name, materials[0]);
  for (const id of [1, 2, 7, 17, 18, 19])
    assert.equal(
      mineDrop(id, () => 0),
      undefined,
    );
});
test("mining duration and placement broadcast edits", () => {
  let edits = [],
    g = match(2, (m) => edits.push(m)),
    p = g.ps[0];
  p.z = 11;
  p.x = 0.5;
  p.yaw = Math.PI;
  p.y = g.w.height(0, 11) + 1;
  let y = Math.floor(p.y + 1.6);
  g.w.set(0, y, 13, 2);
  g.w.set(0, y, 14, 3);
  g.act(p, { op: "attack" });
  assert(p.mine);
  ticks(g, 5);
  assert.equal(g.w.get(0, y, 13), 2);
  ticks(g, 35);
  assert.equal(g.w.get(0, y, 13), 0);
  p.inv[0] = item(blocks[2]);
  g.act(p, { op: "use" });
  assert.equal(g.w.get(0, y, 13), 3);
  assert.equal(edits.length, 2);
});
test("food, potion and consumption lock", () => {
  let g = match(),
    p = g.ps[0];
  p.food = 5;
  p.hp = 6;
  p.inv[0] = item("Bread");
  p.inv[1] = item("Healing Potion");
  g.act(p, { op: "use" });
  g.act(p, { op: "slot", j: 1 });
  ticks(g, 39);
  assert.equal(p.food, 5);
  ticks(g, 2);
  assert.equal(p.food, 11);
  assert(!p.inv[0]);
  g.act(p, { op: "slot", j: 1 });
  g.act(p, { op: "use" });
  ticks(g, 62);
  assert.equal(p.hp, 12);
  assert(!p.inv[1]);
});
test("border, bypass damage, simultaneous draw", () => {
  for (let i = 0; i <= 4; i++)
    assert.deepEqual(border(2, 75 * i), {
      interval: 3 - i * 0.5,
      radius: 160 - 40 * i,
    });
  let g = match();
  g.time = 301;
  for (let p of g.ps) {
    p.food = 14;
    p.hp = 2;
    p.inv[36] = item("Helmet", 1, 4);
  }
  ticks(g, 20);
  assert.equal(g.ps[0].hp, 1);
  ticks(g, 20);
  assert.equal(g.result.winner, "Draw");
});
test("projectile, trident recovery, elimination, drops and winner", () => {
  let g = match(3),
    [p, q, r] = g.ps;
  p.z = 6;
  q.z = 3;
  q.x = 0;
  p.inv[0] = item("Trident", 1, 2);
  q.hp = 1;
  q.inv[36] = item("Helmet", 1, 0);
  g.act(p, { op: "use" });
  ticks(g, 21);
  g.act(p, { op: "fire" });
  ticks(g, 5);
  assert(q.dead);
  assert.equal(p.kills, 1);
  assert(!g.result);
  assert.equal(g.drops.length, 2);
  assert(g.drops.every((a) => a.i.n === 1));
  assert(!q.inv[36]);
  r.hp = 0;
  g.tick();
  assert.equal(g.result.winner, p.name);
});

function face(p, t) {
  const o = eye(p);
  p.yaw = Math.atan2(o.x - t.x, o.z - t.z);
  p.pitch = Math.atan2(t.y - o.y, Math.hypot(t.x - o.x, t.z - o.z));
}
test("ground loot is released once, shared, and collected explicitly", () => {
  const events = [],
    g = match(3, (e) => events.push(e)),
    [p, q] = g.ps;
  const k = key(0, 14, 0),
    expected = structuredClone(g.chests.get(k));
  for (const u of [p, q]) {
    Object.assign(u, { x: 0.5, z: 3, yaw: 0, pitch: -0.45 });
    g.act(u, { op: "open" });
  }
  assert.equal(events.filter((e) => e.opened).length, 1);
  assert(!g.chests.has(k));
  ticks(g, 45);
  assert.deepEqual(
    g.drops.map((d) => d.i),
    expected,
  );
  for (const d of g.drops) {
    assert(pass(g.w.get(d.x, d.y, d.z)));
    assert(!pass(g.w.get(d.x, d.y - 0.3, d.z)));
  }
  assert(p.inv.every((i) => !i) && q.inv.every((i) => !i));
  const first = g.drops[0];
  for (const u of [p, q]) {
    face(u, first);
    g.act(u, { op: "open", id: first.id });
  }
  assert.deepEqual(p.inv[0], first.i);
  assert(!q.inv[0]);
  assert.equal(g.drops.length, expected.length - 1);
  const next = g.drops[0];
  Object.assign(q, { x: next.x, z: next.z + 0.5 });
  face(q, next);
  q.inv.fill(item("Hammer", 1, 2), 0, 36);
  g.act(q, { op: "open", id: next.id });
  assert(g.drops.includes(next));
  q.inv[1] = null;
  g.act(q, { op: "open", id: next.id });
  assert.deepEqual(q.inv[1], next.i);
  assert(!g.drops.includes(next));
});
test("loot targeting rejects walls, distance and wrong IDs", () => {
  const g = match(),
    p = g.ps[0];
  Object.assign(p, { z: 6, x: 0.5 });
  g.drop({ x: 0.5, y: 14, z: 3 }, item("Bread"));
  const d = g.drops[0];
  face(p, d);
  assert.equal(lootTarget(g.w, p, g.drops), d);
  g.act(p, { op: "open", id: 999 });
  g.w.set(0, 15, 5, 3);
  g.act(p, { op: "open", id: d.id });
  assert(!p.inv[0]);
  p.z = 10;
  g.w.set(0, 15, 5, 0);
  face(p, d);
  g.act(p, { op: "open", id: d.id });
  assert(!p.inv[0]);
});
test("inventory supports splitting, single transfers, equipping and capped pickup", () => {
  const g = match(),
    p = g.ps[0];
  p.inv[0] = item("Timber", 9);
  g.act(p, { op: "move", j: 0, k: 1, split: true });
  assert.equal(p.inv[1].n, 5);
  g.act(p, { op: "move", j: 1, k: 2, amount: 1, single: true });
  assert.equal(p.inv[2].n, 1);
  p.inv[3] = item("Helmet", 1, 1);
  g.act(p, { op: "quick", j: 3 });
  assert.equal(p.inv[36].name, "Helmet");
  p.inv[4] = item(blocks[2], 5);
  g.drop(p, item(blocks[2]));
  face(p, g.drops[0]);
  g.act(p, { op: "open", id: g.drops[0].id });
  assert.equal(g.drops.length, 1);
  assert.equal(blockCount(p.inv), 5);
});
test("model arms, crouching, exact reach and controller-only visible slowdown", () => {
  const g = match(),
    [p, q] = g.ps;
  Object.assign(p, { x: 0, z: 6 });
  Object.assign(q, { x: 0, z: 4, yaw: 0 });
  const v = { x: 0, y: 0, z: -1 };
  assert.equal(ray(g.w, { x: 0.37, y: 15, z: 6 }, v, 2, [q]).q, q);
  assert(!ray(g.w, { x: 0.46, y: 15, z: 6 }, v, 3, [q]).q);
  assert(!ray(g.w, eye(p), v, 1.749, [q]).q);
  assert.equal(ray(g.w, eye(p), v, 1.75, [q]).q, q);
  assert.equal(aimFactor(g.w, p, [q], true), 0.95);
  assert.equal(aimFactor(g.w, p, [q], false), 1);
  q.sneak = true;
  assert.equal(aimFactor(g.w, p, [q], true), 1);
  q.sneak = false;
  g.w.set(0, 15, 5, 3);
  assert.equal(aimFactor(g.w, p, [q], true), 1);
});
test("bounded melee rewind rejects walls, expired poses and distant players", () => {
  const g = match(),
    [p, q] = g.ps;
  Object.assign(p, { x: 0.5, z: 6 });
  Object.assign(q, { x: 0.5, z: 4 });
  ticks(g, 2);
  q.x = 1;
  assert.equal(g.look(p, 3, true, 0.1).q, q);
  g.w.set(0, 15, 5, 3);
  assert(!g.look(p, 3, true, 0.1).q);
  g.w.set(0, 15, 5, 0);
  q.z = 2;
  assert(!g.look(p, 3, true, 0.1).q);
  q.z = 4;
  ticks(g, 5);
  assert(!g.look(p, 3, true, 99).q);
});
test("PvP halves ranged damage and status ticks, scaling reflection once", () => {
  const g = match(),
    [p, q] = g.ps;
  q.inv[36] = { ...item("Helmet", 1, 0), e: { Thorns: 1 } };
  const expected = 2.5 * (1 - defense(q));
  g.hit(p, q, item("Bow", 1, 0), 1, true);
  assert.equal(q.hp, 20 - expected);
  assert.equal(p.hp, 20 - expected * 0.07);
  q.food = 10;
  q.fx.Fire = q.fx.Poison = 2;
  q.burner = q.poisoner = p.id;
  ticks(g, 10);
  assert(Math.abs(p.damage - expected - 0.45) < 1e-8);
});

test("projectiles sweep across moving targets and stop at the first solid face", () => {
  const g = match(),
    [p, q] = g.ps;
  Object.assign(p, { x: 0.5, z: 6 });
  Object.assign(q, { x: 0.95, z: 5 });
  const start = { ...q, x: 0.05 };
  const from = eye(p),
    v = { x: 0, y: 0, z: -1 };
  assert(!ray(g.w, from, v, 2, [q]).q);
  assert.equal(ray(g.w, from, v, 2, [q], [start]).q, q);
  g.w.set(0, 15, 5, 3);
  assert(!ray(g.w, from, v, 2, [q], [start]).q);
});
test("a covered chest scatters into reachable air instead of the floor above", () => {
  const g = match(),
    p = g.ps[0];
  Object.assign(p, { x: 0.5, z: 3, pitch: -0.45 });
  g.w.set(0, 15, 0, 3);
  g.act(p, { op: "open" });
  assert(g.drops.length >= 3);
  ticks(g, 30);
  for (const d of g.drops) {
    assert(d.y < 15);
    assert(pass(g.w.get(d.x, d.y, d.z)));
  }
});
