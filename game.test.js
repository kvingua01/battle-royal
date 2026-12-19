import test from "node:test";
import assert from "node:assert/strict";
import { Match, defense } from "./match.js";
import { world, key, solid } from "./world.js";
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
    assert.equal(w.R, 10 + n * 15);
    assert.equal(g.chests.size, 19 * n + 3);
    assert.deepEqual(
      w.chests.filter((c) => c.b < 0).map((c) => c.r),
      [3, 2, 2],
    );
    assert.deepEqual(
      [0, 1, 2, 3].map(
        (r) => w.chests.filter((c) => c.b >= 0 && c.r === r).length,
      ),
      [10 * n, 5 * n, 3 * n, n],
    );
    assert.equal(new Set(w.chests.map((c) => c.b)).size, 7);
    for (let c of w.chests) {
      assert.equal(w.get(c.x, c.y, c.z), 20 + c.r);
      if (c.b >= 0) assert.equal(w.biome(c.x + 0.5, c.z + 0.5), c.b);
    }
    for (let p of g.ps) {
      assert(!solid(w, p.x, p.y, p.z));
      assert(solid(w, p.x, p.y - 0.1, p.z));
    }
    if (n === 2) assert.deepEqual(w.chests, world(n, w.seed).chests);
  }
});
test("loot tables, exclusivity, rarity and magic frequencies", () => {
  let seed = 882,
    random = () =>
      ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296;
  for (let r = 0; r < 4; r++) {
    let counts = Array(5).fill(0),
      equipment = 0,
      enchanted = 0,
      hits = 0;
    for (let j = 0; j < 14000; j++) {
      let b = (j % 7) - 1,
        a = loot(r, b, random);
      assert(a.length >= 3 && a.length <= 6);
      for (let i of a) {
        let sector = exclusive.findIndex((x) => x.includes(i.name));
        if (i.book && spells.indexOf(i.book) >= 14)
          sector = spells.indexOf(i.book) - 14;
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
    assert(Math.abs(hits / 12000 - special[r]) < 0.016);
    assert(Math.abs(enchanted / equipment - magic[r]) < 0.018);
    counts.forEach((n, t) =>
      assert(Math.abs(n / equipment - odds[r][t] / 100) < 0.018),
    );
  }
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
  for (let m of materials) assert(add(a, item(m, 64)));
  for (let j = 0; j < 24; j++) {
    let d = mineDrop(j, () => 0);
    assert.equal(!!d, [1, 2, 3, 4, 7].includes(j));
    if (d) assert(blocks.includes(d.name));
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
test("synchronized chest, range checks and capped chest transfers", () => {
  let g = match(),
    [p, q] = g.ps;
  for (let u of g.ps) {
    u.yaw = 0;
    u.x = 0.5;
    u.z = 3;
    u.pitch = -0.45;
    g.act(u, { op: "open" });
  }
  let c = g.chest(p);
  assert(c);
  assert.equal(c, g.chest(q));
  g.act(p, { op: "quick", j: 40 });
  g.act(q, { op: "quick", j: 40 });
  assert(p.inv[0]);
  assert(!q.inv[0]);
  c[0] = item(blocks[0], 5);
  q.inv[1] = item(blocks[1]);
  g.act(q, { op: "move", j: 40, k: 0 });
  assert.equal(c[0].n, 5);
  q.z = 10;
  assert(!g.chest(q));
  g.act(q, { op: "quick", j: 41 });
  assert(!q.inv[0]);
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
  p.inv[0] = item(blocks[1]);
  g.act(p, { op: "use" });
  assert.equal(g.w.get(0, y, 13), 4);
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
      radius: 40 - 10 * i,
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

function openCenter() {
  const g = match(3),
    p = g.ps[0];
  Object.assign(p, { yaw: 0, x: 0.5, z: 3, pitch: -0.45 });
  const c = g.chests.get(key(0, 14, 0)),
    initial = structuredClone(c);
  g.act(p, { op: "open" });
  assert.equal(g.chest(p), c);
  assert.deepEqual(c, initial);
  assert.equal(c.length, 6);
  assert(p.inv.every((x) => !x));
  return { g, p, c };
}
test("opening and closing are read-only, block combat, and leave match time running", () => {
  let { g, p, c } = openCenter(),
    initial = structuredClone(c);
  g.act(p, { op: "input", x: 1, z: 1, pitch: 0, yaw: 2 });
  g.act(p, { op: "attack" });
  ticks(g, 5);
  assert.equal(g.time, 0.25);
  assert.equal(p.x, 0.5);
  assert.equal(p.cool, 0);
  assert.equal(p.yaw, 0);
  assert.equal(g.chest(p), c);
  g.act(p, { op: "open" });
  assert(!g.chest(p));
  g.act(p, { op: "quick", j: 40 });
  g.act(p, { op: "open" });
  assert.deepEqual(g.chest(p), initial);
  assert(p.inv.every((x) => !x));
  p.z = 12;
  g.tick();
  assert.equal(p.chest, null);
  p.z = 3;
  g.act(p, { op: "open" });
  assert.equal(g.chest(p), c);
  p.hp = 0;
  g.tick();
  assert.equal(p.chest, null);
  assert.deepEqual(c, initial);
});
test("explicit split, single placement, deposit and empty chest persist", () => {
  let { g, p, c } = openCenter();
  c.fill(null);
  c[0] = item("Timber", 9);
  let move = (j, k, extra = {}) => g.act(p, { op: "move", j, k, ...extra });
  for (let amount of [0, -1, 0.5, 10, "3"]) move(40, 0, { amount });
  assert.equal(c[0].n, 9);
  move(40, 0, { split: true });
  assert.equal(c[0].n, 4);
  assert.equal(p.inv[0].n, 5);
  move(0, 41, { single: true, amount: 1 });
  assert.equal(c[1].n, 1);
  assert.equal(p.inv[0].n, 4);
  move(0, 40);
  assert.equal(c[0].n, 8);
  g.act(p, { op: "close" });
  g.act(p, { op: "open" });
  assert.equal(g.chest(p)[0].n, 8);
  g.act(p, { op: "quick", j: 40 });
  g.act(p, { op: "quick", j: 41 });
  assert.equal(p.inv[0].n, 9);
  g.act(p, { op: "close" });
  g.act(p, { op: "open" });
  assert(g.chest(p).every((x) => !x));
});
test("quick transfer respects full containers, partial capacity and shared block cap", () => {
  let { g, p, c } = openCenter();
  p.inv.fill(item("Sword", 1, 0), 0, 36);
  c.fill(item("Hammer", 1, 1));
  c[0] = item("Timber", 10);
  let quick = (j) => g.act(p, { op: "quick", j });
  quick(40);
  assert.equal(c[0].n, 10);
  p.inv[2] = item("Timber", 62);
  quick(40);
  assert.equal(c[0].n, 8);
  assert.equal(p.inv[2].n, 64);
  quick(0);
  assert.equal(p.inv[0].name, "Sword");
  c[0] = item(blocks[0], 4);
  p.inv[1] = item(blocks[1], 3);
  p.inv[4] = null;
  quick(40);
  assert.equal(blockCount(p.inv), 5);
  assert.equal(c[0].n, 2);
  quick(40);
  assert.equal(c[0].n, 2);
  quick(4);
  assert.equal(c[0].n, 4);
  assert.equal(blockCount(p.inv), 3);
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
