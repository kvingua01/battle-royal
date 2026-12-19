import { cfg } from "./rules.js";
export const palette = [
  "",
  "78b743",
  "956444",
  "878894",
  "88512d",
  "377e40",
  "f6d886",
  "298b4c",
  "379bea",
  "fafcff",
  "9ce6fa",
  "323244",
  "d6b16e",
  "287443",
  "638e46",
  "e7ae36",
  "a79083",
  "ad7460",
  "ffd962",
  "d7dce1",
  "acb4c2",
  "4bd475",
  "3999ff",
  "bb52fa",
];
export const pass = (id) => !id || id === 8 || id === 14;
export const key = (x, y, z) => ((x + 192) * 384 + z + 192) * 64 + y;
export const floor = Math.floor,
  dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
export function world(n, seed) {
  let s = seed,
    rand = () => ((s = Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296;
  let R = cfg.radius,
    grid = new Uint8Array(384 * 384 * 64),
    h = new Uint8Array(384 * 384),
    order = [0, 1, 2, 3, 4, 5];
  for (let i = 5; i; i--) {
    let j = floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  let phase = rand() * 6,
    biome = (x, z) => order[floor(((Math.atan2(z, x) * 3) / Math.PI + 6) % 6)];
  let get = (x, y, z) =>
      y < 0 ? 11 : y >= 64 ? 0 : grid[key(floor(x), floor(y), floor(z))],
    set = (x, y, z, v) => (grid[key(x, y, z)] = v);
  let height = (x, z) => h[key(floor(x), 0, floor(z)) / 64];
  let spots = order.map(() => []),
    caves = order.map(() => []),
    sites = order.map(() => []),
    chests = [];
  for (let x = -R; x < R; x++)
    for (let z = -R; z < R; z++) {
      let d = Math.hypot(x + 0.5, z + 0.5);
      if (d > R) continue;
      let b = biome(x + 0.5, z + 0.5),
        wave =
          Math.sin(x * 0.19 + phase) +
          Math.cos(z * 0.24 - phase) +
          0.45 * Math.sin((x + z) * 0.36);
      // Blend adjacent elevation fields along each sector seam.
      let sector = ((Math.atan2(z + 0.5, x + 0.5) * 3) / Math.PI + 6) % 1,
        edge = d * Math.sin((Math.PI / 3) * Math.min(sector, 1 - sector));
      let blend = Math.min(1, Math.max(0, (d - 10) / 10), edge / 11);
      let island = b === 2 && wave > 1.1;
      let lake = b === 4 && wave < -0.6;
      let y =
        13 +
        Math.round(
          blend *
            (b === 2
              ? island
                ? 2
                : wave - 4
              : b === 5
                ? 6 + wave * 3
                : b === 3
                  ? wave * 0.42
                  : lake
                    ? -1
                    : wave * 1.3),
        );
      y = Math.max(7, y);
      h[key(x, 0, z) / 64] = y;
      let top = d < 5 ? 16 : [6, 7, 6, 1, lake ? 10 : 9, y > 23 ? 9 : 3][b];
      for (let j = 0; j <= y; j++)
        set(
          x,
          j,
          z,
          j === y
            ? top
            : j <= y - 7
              ? 11
              : j > y - 3
                ? [1, 7].includes(top)
                  ? 2
                  : top
                : rand() < 0.045
                  ? 17 + floor(rand() * 3)
                  : 3,
        );
      if (b === 2 && d > 10) for (let j = y + 1; j <= 13; j++) set(x, j, z, 8);
      if (d > 13 && d < R - 5) spots[b].push([x, z]);
    }
  for (let b = 0; b < 6; b++) {
    let pick = () => spots[b][floor(rand() * spots[b].length)];
    for (let t = 0; t < Math.ceil(R / 18); t++) {
      let [x, z] = pick(),
        y = height(x, z);
      for (let i = -3; i <= 3; i++)
        for (let j = -2; j <= 2; j++) {
          let a = x + i,
            c = z + j,
            l = height(a, c);
          for (let k = l - 4; k <= l - 2; k++) set(a, k, c, 0);
          if (b === 4) set(a, l - 5, c, 10);
          if (b === 5 && i % 3 === 0 && Math.abs(j) === 2)
            for (let k = l - 4; k < l; k++) set(a, k, c, 4);
        }
      for (let i = 0; i < 5; i++) {
        let l = height(x + i, z);
        for (let k = l - 4 + i; k <= l + 1; k++) set(x + i, k, z, 0);
      }
      caves[b].push([x - 1, height(x - 1, z) - 4, z + 1]);
    }
    for (
      let i = 0;
      i < spots[b].length * [0.025, 0.12, 0.002, 0.008, 0.062, 0.004][b];
      i++
    ) {
      let [x, z] = pick(),
        y = height(x, z);
      if (get(x, y + 1, z) || !get(x, y, z)) continue;
      let tall = b === 1 ? 8 : 4;
      for (let j = 1; j <= tall; j++) set(x, y + j, z, b === 0 ? 13 : 4);
      if (!b) continue;
      for (let a = -2; a <= 2; a++)
        for (let c = -2; c <= 2; c++)
          for (let j = -1; j <= 2; j++) {
            if (Math.abs(a) + Math.abs(c) + j > 3) continue;
            set(x + a, y + tall + j, z + c, b === 4 && j === 2 ? 9 : 5);
            if (b === 1 && j === -1 && rand() < 0.15)
              for (let k = 1; k < tall - 1; k++) set(x + a, y + k, z + c, 14);
          }
    }
    // Level footprints and leave doorways open.
    let used = [];
    for (let t = 0; t < Math.max(2, floor(R / 12)); t++) {
      let x,
        z,
        ok = false;
      for (let tries = 0; tries < 100; tries++) {
        [x, z] = pick();
        if (
          used.every(([a, c]) => Math.hypot(x - a, z - c) > 8) &&
          Math.hypot(x, z) > 18
        ) {
          ok = true;
          break;
        }
      }
      if (!ok) continue;
      used.push([x, z]);
      let y = height(x, z),
        tree = b === 1 && t % 2 === 0,
        ship = b === 2 && t % 2 === 0,
        m = tree || ship || b === 3 ? 4 : [12, 3, 16, 4, 9, 3][b],
        l = tree ? y + 5 : ship ? 13 : y;
      for (let i = -3; i <= 3; i++)
        for (let j = -3; j <= 3; j++) {
          let a = x + i,
            c = z + j,
            d = Math.max(Math.abs(i), Math.abs(j));
          for (let k = y - 4; k <= l + 10; k++)
            set(
              a,
              k,
              c,
              k < l
                ? tree
                  ? k <= y
                    ? 7
                    : !d
                      ? 4
                      : 0
                  : ship
                    ? 8
                    : m
                : k === l
                  ? m
                  : 0,
            );
          for (let k = 1; k <= 4; k++) {
            let wall = d === 3 && (k > 2 || (i !== 0 && j !== 0));
            if (b === 0)
              wall =
                t % 2
                  ? wall && rand() < 0.48
                  : d === 4 - k && (i !== 0 || k > 2);
            if (b === 4)
              wall =
                (d === (k < 3 ? 3 : 2) || (k === 4 && d < 2)) &&
                (i !== 0 || k > 2);
            if (b === 2 || b === 5)
              wall = ship
                ? (d === 3 && k === 1) || !d
                : wall &&
                  (Math.abs(i) === Math.abs(j) || k === 4) &&
                  rand() < 0.9;
            if (b === 1 || b === 3) wall = wall || k === 4;
            if (wall) set(a, l + k, c, m);
            else if (b === 2 && !ship && l + k <= 13) set(a, l + k, c, 8);
          }
          if (tree && i === 0 && j === -3)
            for (let k = y + 1; k <= l + 1; k++) set(a, k, c, 14);
          if (b === 3 && t % 2 && d < 3 && i !== 0 && j !== 0)
            set(a, l + 1, c, i === 1 ? 8 : 15);
          if (ship && i === 0 && j === 0)
            for (let k = 1; k < 7; k++) set(a, l + k, c, 4);
          if (ship && j === 1 && i >= 0 && i <= 2)
            for (let k = 3; k <= 5; k++) set(a, l + k, c, 9);
          if ((b === 5 || b === 1) && j === -3 && i === 1)
            for (let k = 1; k <= 3; k++) set(a, l + k, c, 14);
        }
      // Bridge height differences on the approach with climbable rungs.
      for (let j of [-4, 4]) {
        let outside = height(x, z + j);
        for (
          let k = Math.min(l, outside) + 1;
          k <= Math.max(l, outside) + 1;
          k++
        )
          set(x, k, z + j, 14);
      }
      sites[b].push([x + 1, l + 1, z]);
    }
  }
  // Dry, level approaches from each spawn into the existing central clearing.
  const reserved = new Set();
  for (let j = 0; j < n; j++) {
    const angle = (2 * Math.PI * j) / n;
    for (let d = 9; d <= cfg.spawnRadius + 2; d += 0.5) {
      const sx = Math.sin(angle) * d,
        sz = Math.cos(angle) * d;
      for (let x = floor(sx) - 2; x <= floor(sx) + 2; x++)
        for (let z = floor(sz) - 2; z <= floor(sz) + 2; z++) {
          if (Math.hypot(x + 0.5 - sx, z + 0.5 - sz) > 2.4) continue;
          const col = key(x, 0, z);
          if (reserved.has(col)) continue;
          reserved.add(col);
          h[col / 64] = 13;
          const top = [6, 7, 6, 1, 9, 3][biome(x + 0.5, z + 0.5)];
          grid.fill(0, col, col + 64);
          grid.fill(11, col, col + 7);
          grid.fill(3, col + 7, col + 11);
          grid.fill(top === 1 || top === 7 ? 2 : top, col + 11, col + 13);
          set(x, 13, z, top);
        }
    }
  }
  function chest(x, y, z, r, b) {
    set(x, y, z, 20 + r);
    chests.push({ x, y, z, r, b, id: key(x, y, z) });
  }
  chest(0, 14, 0, 3, -1);
  chest(-2, 14, 0, 2, -1);
  chest(2, 14, 0, 2, -1);
  for (let x of [-3, 3])
    for (let z of [-3, 3])
      for (let y = 14; y <= 17; y++) set(x, y, z, y === 17 ? 15 : 16);
  let rarities = [10, 5, 3, 1].flatMap((k, i) => Array(k * 10).fill(i));
  for (let i = 0; rarities.length; i++) {
    let b = i % 6,
      r = rarities.splice(floor(rand() * rarities.length), 1)[0],
      p = sites[b].shift() || caves[b].shift();
    if (
      p &&
      !reserved.has(key(p[0], 0, p[2])) &&
      biome(p[0] + 0.5, p[2] + 0.5) === b &&
      get(...p) < 20 &&
      pass(get(...p)) &&
      !pass(get(p[0], p[1] - 1, p[2]))
    ) {
      chest(...p, r, b);
      continue;
    }
    for (;;) {
      let [x, z] = spots[b][floor(rand() * spots[b].length)],
        y = height(x, z) + 1;
      if (
        !reserved.has(key(x, 0, z)) &&
        pass(get(x, y, z)) &&
        !pass(get(x, y - 1, z)) &&
        pass(get(x, y + 1, z))
      ) {
        chest(x, y, z, r, b);
        break;
      }
    }
  }
  return { R, seed, n, get, set, height, biome, chests, order };
}
export function solid(w, x, y, z) {
  if (Math.hypot(x, z) > w.R - 0.35) return true;
  for (let a of [x - 0.29, x + 0.29])
    for (let b of [z - 0.29, z + 0.29])
      for (let c of [y, y + 0.9, y + 1.77])
        if (!pass(w.get(a, c, b))) return true;
  return false;
}
export function move(w, p, input, dt) {
  let { x = 0, z = 0, jump, sneak, sprint } = input,
    angle = p.yaw;
  let wet = w.get(p.x, p.y + 0.35, p.z) === 8,
    climb = w.get(p.x, p.y + 0.4, p.z) === 14;
  p.wet = wet;
  p.sneak = !!sneak;
  p.running = !!(sprint && !sneak && p.food > 6 && z > 0 && !p.eat);
  let speed =
    ((p.running ? cfg.sprint : cfg.walk) *
      (p.eat ? 0.32 : sneak ? 0.38 : wet ? 0.56 * (p.fins ? cfg.swim : 1) : 1) *
      (p.speed || 1)) /
    Math.max(1, Math.hypot(x, z));
  let vx = (x * Math.cos(angle) - z * Math.sin(angle)) * speed + p.vx,
    vz = (-z * Math.cos(angle) - x * Math.sin(angle)) * speed + p.vz;
  p.vx *= Math.exp(-5 * dt);
  p.vz *= Math.exp(-5 * dt);
  if (climb || wet) p.vy = jump || (climb && z > 0) ? 4 : sneak ? -3 : -1;
  else
    p.vy = jump && p.ground ? cfg.jump : Math.max(-28, p.vy - cfg.gravity * dt);
  let impact = 0;
  for (let k of ["x", "z", "y"]) {
    let delta = { x: vx, z: vz, y: p.vy }[k] * dt,
      steps = Math.ceil(Math.abs(delta) / 0.12);
    for (let i = 0; i < steps; i++) {
      let old = p[k];
      p[k] += delta / steps;
      if (
        solid(w, p.x, p.y, p.z) ||
        (k !== "y" &&
          sneak &&
          p.ground &&
          !jump &&
          !solid(w, p.x, p.y - 0.2, p.z))
      ) {
        p[k] = old;
        if (k === "y") {
          impact = -p.vy;
          p.vy = 0;
        }
        break;
      }
    }
  }
  p.ground = solid(w, p.x, p.y - 0.13, p.z);
  return impact;
}
export const eye = (p) => ({ x: p.x, y: p.y + (p.sneak ? 1.36 : 1.6), z: p.z }),
  aim = (p) => ({
    x: -Math.sin(p.yaw) * Math.cos(p.pitch),
    y: Math.sin(p.pitch),
    z: -Math.cos(p.yaw) * Math.cos(p.pitch),
  });
// Shared model dimensions: local center, width, height, depth.
export const bodyParts = [
  [0, 1.54, 0.52, 0.5, 0.5],
  [0, 1, 0.58, 0.62, 0.34],
  [0, 0.47, 0.49, 0.46, 0.32],
  [0, 0.13, 0.5, 0.26, 0.36],
  [-0.37, 1, 0.15, 0.57, 0.22],
  [0.37, 1, 0.15, 0.57, 0.22],
];
function playerDistance(o, v, q, limit) {
  const c = Math.cos(q.yaw),
    s = Math.sin(q.yaw),
    scale = q.sneak ? 0.82 : 1;
  const x = o.x - q.x,
    z = o.z - q.z;
  const origin = [x * c - z * s, (o.y - q.y) / scale, x * s + z * c];
  const dir = [v.x * c - v.z * s, v.y / scale, v.x * s + v.z * c];
  let nearest = Infinity;
  parts: for (const [dx, y, w, h, d] of bodyParts) {
    let lo = 0,
      hi = limit;
    const center = [dx, y, 0],
      size = [w, h, d];
    for (let i = 0; i < 3; i++) {
      const gap = center[i] - origin[i],
        r = size[i] / 2;
      if (Math.abs(dir[i]) < 1e-9) {
        if (Math.abs(gap) > r) continue parts;
        continue;
      }
      const a = (gap - r) / dir[i],
        b = (gap + r) / dir[i];
      lo = Math.max(lo, Math.min(a, b));
      hi = Math.min(hi, Math.max(a, b));
      if (lo > hi) continue parts;
    }
    nearest = Math.min(nearest, lo);
  }
  return nearest;
}
// Traverse exact voxel boundaries. The ray parameter also supports a projectile
// segment whose direction includes a vertical velocity from gravity.
export function ray(w, o, v, range, targets = [], previous = []) {
  const pos = [o.x, o.y, o.z],
    dir = [v.x, v.y, v.z],
    cell = pos.map(floor),
    step = dir.map(Math.sign);
  const stride = dir.map((d) => (d ? Math.abs(1 / d) : Infinity));
  const next = dir.map((d, k) =>
    d ? (cell[k] + (d > 0 ? 1 : 0) - pos[k]) / d : Infinity,
  );
  let hit = {},
    prev,
    d = 0;
  while (d <= range) {
    const [x, y, z] = cell,
      id = w.get(x, y, z);
    if (!pass(id) || id === 14) {
      hit = { x, y, z, id, prev, d };
      break;
    }
    const axis =
      next[0] < next[1]
        ? next[0] < next[2]
          ? 0
          : 2
        : next[1] < next[2]
          ? 1
          : 2;
    d = next[axis];
    if (d > range) break;
    prev = cell.slice();
    for (let i = 0; i < 3; i++)
      if (next[i] <= d + 1e-10) {
        cell[i] += step[i];
        next[i] += stride[i];
      }
  }
  for (const q of targets) {
    // Sweep against a moving target in its frame of reference. A teleport
    // must not create a hitbox stretching between the two endpoints.
    const start = previous.find((a) => a.id === q.id);
    const moving = start && range > 0 && dist(start, q) < 2.5;
    const relative = moving
      ? {
          x: v.x - (q.x - start.x) / range,
          y: v.y - (q.y - start.y) / range,
          z: v.z - (q.z - start.z) / range,
        }
      : v;
    const t = playerDistance(o, relative, moving ? start : q, range);
    if (t < (hit.d ?? Infinity)) hit = { q, d: t };
  }
  return hit;
}
export function aimFactor(w, p, targets, enabled) {
  if (!enabled) return 1;
  return ray(w, eye(p), aim(p), 32, targets).q ? 1 - cfg.aimSlowdown : 1;
}
export function visible(w, o, t) {
  const r = dist(o, t);
  if (!r) return true;
  return !ray(
    w,
    o,
    { x: (t.x - o.x) / r, y: (t.y - o.y) / r, z: (t.z - o.z) / r },
    r,
  ).id;
}
export function lootTarget(w, p, drops) {
  const o = eye(p),
    v = aim(p);
  let best,
    score = Infinity;
  for (const a of drops) {
    const r = dist(o, a);
    if (r > 5) continue;
    const along = (a.x - o.x) * v.x + (a.y - o.y) * v.y + (a.z - o.z) * v.z;
    const miss = Math.sqrt(Math.max(0, r * r - along * along));
    if (along <= 0 || miss > 0.32 || miss / along >= score || !visible(w, o, a))
      continue;
    best = a;
    score = miss / along;
  }
  return best;
}
