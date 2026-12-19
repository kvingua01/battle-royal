import {
  cfg,
  armor,
  blocks,
  base,
  level,
  stats,
  foods,
  add,
  take,
  apply,
  craft,
  recipes,
  max,
  blockCount,
  loot,
  mineDrop,
  border,
} from "./rules.js";
import {
  visible,
  lootTarget,
  move,
  world,
  eye,
  aim,
  ray,
  key,
  dist,
  solid,
  pass,
} from "./world.js";
const held = (p) => p.inv[p.slot],
  gear = (p, k) =>
    Math.min(
      3,
      p.inv.slice(36).reduce((s, i) => s + level(i, k), 0),
    ),
  live = (p) => p.hp > 0;
export const defense = (p) =>
  Math.min(
    0.78,
    p.inv
      .slice(36)
      .reduce(
        (s, i, j) =>
          s + (i ? (1 + i.t) * [0.8, 1.4, 1.1, 0.7][j] * cfg.armor : 0),
        0,
      ) +
      gear(p, "Protection") * cfg.protection,
  );
const index = (j, n) => Number.isInteger(j) && j >= 0 && j < n;
const fits = (i, j) => !i || j < 36 || j >= 40 || armor[j - 36] === base(i);
function hurt(p, d, a, bypass = false) {
  if (a && a !== p) d *= cfg.pvpDamage;
  return applyDamage(p, d, a, bypass);
}
function applyDamage(p, d, a, bypass = false) {
  if (!live(p) || !(d > 0)) return 0;
  if (!bypass && p.fx.Stone) d *= 0.68;
  let dealt = Math.min(p.hp + p.bonus, d);
  let used = Math.min(p.bonus, d);
  p.bonus -= used;
  p.hp = Math.max(0, p.hp - d + used);
  if (a && a !== p) {
    a.damage += dealt;
    if (!live(p)) {
      a.kills++;
      p.killer = a.name;
    }
  }
  return dealt;
}
function heal(p, v) {
  if (live(p)) p.hp = Math.min(20, p.hp + v);
}
export class Match {
  constructor(
    users,
    emit = () => {},
    seed = Math.floor(Math.random() * 4294967296),
  ) {
    this.emit = emit;
    this.time = -10;
    this.w = world(users.length, seed);
    this.chests = new Map(this.w.chests.map((c) => [c.id, loot(c.r, c.b)]));
    this.history = [];
    this.nextDrop = 1;
    this.ps = users.map(({ id, name }, i) => {
      let a = (i * 2 * Math.PI) / users.length;
      return {
        id,
        name,
        x: cfg.spawnRadius * Math.sin(a),
        y: 14,
        z: cfg.spawnRadius * Math.cos(a),
        yaw: a,
        pitch: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        ground: true,
        hp: 20,
        food: 20,
        air: 10,
        fx: {},
        bonus: 0,
        kills: 0,
        damage: 0,
        slot: 0,
        inv: Array(40).fill(null),
        input: {},
        cool: 0,
        period: 0.55,
        hook: 0,
        run: 0,
        out: 0,
        life: 0,
      };
    });
    this.changes = new Map();
    this.drops = [];
    this.shots = [];
    this.ice = [];
    this.clouds = [];
    this.feed = [];
  }
  change(x, y, z, id) {
    this.w.set(x, y, z, id);
    let a = [x, y, z, id];
    this.changes.set(key(x, y, z), a);
    this.emit({ edit: a });
  }
  drop(p, i, delay = 0, rarity = -1) {
    let { x, y, z } = p;
    y += 0.27;
    while (y < 62 && !pass(this.w.get(x, y, z))) y += 0.25;
    this.drops.push({ id: this.nextDrop++, x, y, z, i, delay, rarity, vy: 0 });
  }
  interact(p, h, id) {
    if (id != null) {
      const target = lootTarget(this.w, p, this.drops);
      if (
        !target ||
        target.id !== id ||
        target.delay > 0 ||
        !add(p.inv, target.i)
      )
        return;
      this.drops.splice(this.drops.indexOf(target), 1);
      this.emit({ sound: "pickup", at: p.id });
      return;
    }
    if (!(h.id >= 20)) return;
    const k = key(h.x, h.y, h.z),
      contents = this.chests.get(k);
    if (!contents || !h.prev) return;
    this.chests.delete(k);
    // A roof directly on the lid requires ejecting from the accessible face.
    const center = pass(this.w.get(h.x, h.y + 1, h.z))
      ? { x: h.x + 0.5, y: h.y + 1.25, z: h.z + 0.5 }
      : { x: h.prev[0] + 0.5, y: h.prev[1] + 0.2, z: h.prev[2] + 0.5 };
    const positions = [];
    for (let j = 0; j < contents.length; j++) {
      // Prefer a clear ring. In tight caves keep the remaining loot on the lid.
      let spot;
      for (const radius of [1.18, 0.88, 0.32]) {
        for (let t = 0; t < 24; t++) {
          const angle = 2 * Math.PI * (j / contents.length + t / 24);
          const a = {
            x: center.x + Math.cos(angle) * radius,
            y: center.y,
            z: center.z + Math.sin(angle) * radius,
          };
          if (
            Math.hypot(a.x, a.z) > this.w.R - 0.4 ||
            positions.some((b) => dist(a, b) < radius * 0.52)
          )
            continue;
          if (
            !visible(this.w, center, a) ||
            !pass(this.w.get(a.x, a.y + 0.28, a.z))
          )
            continue;
          spot = a;
          break;
        }
        if (spot) break;
      }
      if (!spot) spot = { ...center };
      positions.push(spot);
      this.drop(spot, contents[j], 0, h.id - 20);
    }
    this.emit({ opened: [h.x, h.y, h.z, h.id], sound: "open", at: p.id });
  }
  settle(a, dt) {
    a.delay = Math.max(0, a.delay - dt);
    if (!pass(this.w.get(a.x, a.y, a.z))) {
      a.y = Math.floor(a.y) + 1.27;
      a.vy = 0;
    }
    a.vy = Math.max(-15, a.vy - cfg.gravity * dt);
    const floor = Math.floor(a.y - 0.26);
    let y = a.y + a.vy * dt;
    // Never step over a solid voxel, including freshly placed blocks.
    for (let j = floor; j >= Math.floor(y - 0.26); j--) {
      if (!pass(this.w.get(a.x, j, a.z))) {
        y = j + 1.27;
        a.vy = 0;
        break;
      }
    }
    a.y = y;
  }
  others(p) {
    return this.ps.filter((q) => q !== p && live(q));
  }
  look(p, r = 5, combat = false, latency = 0) {
    const o = eye(p),
      v = aim(p),
      targets = combat ? this.others(p) : [];
    const direct = ray(this.w, o, v, r, targets);
    if (!combat || direct.q || !this.history.length) return direct;
    // Match the remote avatar's interpolation delay plus measured network time.
    const age = Math.min(cfg.rewindSeconds, 0.05 + Math.max(0, latency));
    const frame = this.history.find((f) => f.time >= this.time - age - 1e-6);
    if (!frame) return direct;
    const old = frame.players.filter((a) => targets.some((q) => q.id === a.id));
    const hit = ray(this.w, o, v, r, old);
    if (!hit.q) return direct;
    const current = targets.find((q) => q.id === hit.q.id);
    // Require a legal current hit distance and an unobstructed path too.
    const point = {
      x: current.x,
      y: current.y + (o.y + v.y * hit.d - hit.q.y),
      z: current.z,
    };
    const length = dist(o, point);
    if (!length) return direct;
    const toward = {
      x: (point.x - o.x) / length,
      y: (point.y - o.y) / length,
      z: (point.z - o.z) / length,
    };
    return ray(this.w, o, toward, r, [current]).q && visible(this.w, o, point)
      ? { q: current, d: hit.d }
      : direct;
  }
  hit(p, q, i, f, ranged = false) {
    let { d, k } = stats(i),
      e = (k) => level(i, k);
    let amount =
      d + (ranged ? cfg.power * e("Power") : cfg.sharp * e("Sharpness"));
    if (!ranged && p.vy < -0.4 && !p.wet) amount *= cfg.crit;
    if (p.wet)
      amount *=
        (1 + cfg.force * e("Tidal Force")) *
        (i?.name === "Tidal Trident" ? cfg.tidal : 1);
    if (q.fx.Fire) amount *= 1 + cfg.scorch * e("Scorch");
    if (p.run >= 2 && !ranged) {
      amount *= 1 + cfg.momentum * e("Momentum");
      p.run = 0;
    }
    let dealt = hurt(
      q,
      f *
        amount *
        (1 - defense(q) * (1 - cfg.penetration * e("Crushing Blow"))),
      p,
    );
    if (f >= 0.5) {
      let poison = Math.max(e("Poison"), e("Venom"));
      if (poison) {
        q.fx.Poison = cfg.poison * poison;
        q.poisoner = p.id;
      }
      if (e("Fire Aspect")) {
        q.fx.Fire = cfg.fire * e("Fire Aspect");
        q.burner = p.id;
      }
      if (e("Frost") || e("Deep Freeze") || i?.name === "Frost Axe") {
        q.fx.Slow = 3;
        q.slow = Math.max(
          cfg.frost * e("Frost"),
          0.1 * e("Deep Freeze"),
          i?.name === "Frost Axe" ? cfg.slow : 0,
        );
      }
    }
    heal(p, dealt * cfg.leech * e("Lifesteal"));
    // Reflection is based on damage already scaled for PvP.
    applyDamage(p, dealt * cfg.thorns * gear(q, "Thorns"), q);
    let a = Math.atan2(q.x - p.x, q.z - p.z);
    q.vx += k * f * Math.sin(a);
    q.vz += k * f * Math.cos(a);
    q.vy = Math.max(q.vy, 3 * f);
    this.emit({ sound: "hit", at: q.id, attacker: p.id, swing: p.swing });
  }
  inventory(p, m) {
    let { j, k } = m,
      a = p.inv;
    if (m.op === "craft" && index(j, recipes.length)) return craft(a, j);
    if (!index(j, 40)) return;
    const i = a[j];
    if (!i) return;
    if (m.op === "drop") {
      this.drop(p, { ...i, n: 1 }, 1);
      take(a, j);
      return;
    }
    if (m.expected != null && m.expected !== JSON.stringify(i)) return;
    if (m.op === "quick") {
      let t = armor.indexOf(base(i));
      if (t >= 0 && j < 36 && !a[36 + t]) k = 36 + t;
      else {
        if (add(a, i, j < 9 ? 9 : 0, j < 9 ? 36 : j < 36 ? 9 : 36)) a[j] = null;
        return;
      }
    }
    if (!index(k, 40) || k === j) return;
    let y = a[k];
    if (m.target != null && JSON.stringify(y ?? null) !== m.target) return;
    if (j < 36 && (i.kit || i.book) && y?.t != null) return apply(a, j, k);
    if (!fits(i, k) || !fits(y, j)) return;
    let n = m.amount ?? (m.split ? Math.ceil(i.n / 2) : i.n);
    if (!Number.isInteger(n) || n < 1 || n > i.n) return;
    if (m.single && y && (y.name !== i.name || max(i) === 1)) return;
    if (y?.name === i.name && max(i) > 1) {
      n = Math.min(n, max(i) - y.n);
      if (!n) return;
      y.n += n;
      take(a, j, n);
      return;
    }
    if (y && n < i.n) return;
    a[j] = n < i.n ? { ...i, n: i.n - n } : y || null;
    a[k] = { ...i, n };
    if (blockCount(a) > cfg.cap) {
      a[j] = i;
      a[k] = y || null;
    }
  }
  act(p, m, latency = 0) {
    if (!p || !live(p) || this.result) return;
    if (m.op === "input") {
      let { x, z, yaw, pitch, jump, sprint, sneak } = m;
      if (
        ![x, z, yaw, pitch].every(Number.isFinite) ||
        Math.abs(x) > 1 ||
        Math.abs(z) > 1 ||
        Math.abs(pitch) > 1.58 ||
        Math.abs(yaw) > 1e6
      )
        return;
      p.yaw = yaw;
      p.pitch = pitch;
      p.input = { x, z, jump: !!jump, sprint: !!sprint, sneak: !!sneak };
      return;
    }
    if (this.time < 0) return;
    if (m.op === "close") {
      p.mine = p.charge = null;
      return;
    }
    if (p.eat) return;
    let i = held(p),
      b = base(i),
      s = stats(i),
      h = this.look(p);
    if (m.op === "release") {
      p.mine = null;
      return;
    }
    if (m.op === "slot" && index(m.j, 9)) {
      p.slot = m.j;
      p.mine = p.charge = null;
      return;
    }
    if (["quick", "move", "drop", "craft"].includes(m.op)) {
      p.mine = p.charge = null;
      return this.inventory(p, m);
    }
    if (m.op === "open") {
      p.mine = p.charge = null;
      return this.interact(p, h, m.id);
    }
    if (m.op === "attack") {
      if (p.charge != null || p.period - p.cool < 0.13) return;
      let q = this.look(p, s.r, true, latency).q;
      let f = (1 - p.cool / p.period) ** 2;
      p.cool = p.period = s.c;
      p.swing = this.time;
      if (q) {
        this.hit(p, q, s.v && b !== "Trident" ? null : i, f);
        return;
      }
      if (
        h.id &&
        h.id !== 11 &&
        h.id < 20 &&
        Math.hypot(h.x + 0.5, h.z + 0.5) > 9 &&
        h.y >= this.w.height(h.x, h.z) - cfg.depth
      ) {
        let tool = [3, 10, 12, 16, 17, 18, 19].includes(h.id)
          ? "Pickaxe"
          : [5, 14, 13].includes(h.id)
            ? "Shears"
            : h.id === 4
              ? "Axe"
              : "Shovel";
        if (["Shears", "Pickaxe"].includes(tool) && tool !== b) return;
        p.mine = {
          ...h,
          left: 1,
          duration:
            b === tool ? 0.85 / (1 + 0.38 * i.t) : h.id === 4 ? 3 : 1.55,
        };
      }
      return;
    }
    if (!i) return;
    if (m.op === "fire" && p.charge != null) {
      let f = Math.min(1, (this.time - p.charge) / s.c);
      p.charge = null;
      if (f < 0.16 || (b === "Crossbow" && f < 0.999)) return;
      if (b !== "Trident") {
        let j = p.inv.findIndex((x) => x?.name === "Arrow");
        if (j < 0) return;
        take(p.inv, j);
      } else {
        i = { ...i };
        take(p.inv, p.slot);
      }
      p.swing = this.time;
      this.launch(p, i, s.v * (0.4 + 0.6 * f), f);
      p.cool = p.period = b === "Crossbow" ? 0.6 : 0.25;
      return;
    }
    if (m.op !== "use" || p.charge != null) return;
    if (s.v) {
      if (p.cool <= 0) p.charge = this.time;
      return;
    }
    if (foods[i.name]) {
      p.eat = { left: foods[i.name][0], name: i.name };
      return;
    }
    if (armor.includes(b))
      return this.inventory(p, {
        op: "move",
        j: p.slot,
        k: 36 + armor.indexOf(b),
      });
    if (blocks.includes(i.name) && h.prev) {
      let [x, y, z] = h.prev,
        l = this.w.height(x, z);
      if (
        !l ||
        Math.hypot(x + 0.5, z + 0.5) <= 9 ||
        y > l + cfg.height ||
        y < l - cfg.depth ||
        this.ps.some(
          (q) =>
            live(q) &&
            Math.abs(x + 0.5 - q.x) < 0.8 &&
            Math.abs(z + 0.5 - q.z) < 0.8 &&
            y < q.y + 1.8 &&
            y + 1 > q.y,
        )
      )
        return;
      this.change(x, y, z, [2, 4, 3][blocks.indexOf(i.name)]);
      take(p.inv, p.slot);
      return;
    }
    if (
      i.name === "Grappling Hook" &&
      p.hook <= 0 &&
      this.look(p, cfg.hookRange).id
    ) {
      let v = aim(p);
      p.vx = v.x * cfg.hookSpeed * 3;
      p.vz = v.z * cfg.hookSpeed * 3;
      p.vy = v.y * cfg.hookSpeed + 5;
      p.hook = cfg.hookCooldown;
      return;
    }
    if (
      ["Sand Bomb", "Poison Dart", "Ocean Pearl", "Frost Bomb"].includes(
        i.name,
      ) &&
      p.cool <= 0
    ) {
      this.launch(p, i, 18, 1);
      take(p.inv, p.slot);
      p.cool = p.period = 0.5;
    }
  }
  launch(p, i, v, f) {
    this.shots.push({
      ...eye(p),
      v,
      dir: aim(p),
      p,
      i,
      f,
      left: i.name === "Ocean Pearl" ? cfg.pearl : 65,
    });
  }
  projectile(a, dt, previous = []) {
    let { p, i, v, dir } = a,
      len = Math.min(a.left, v * dt),
      { q, id, d } = ray(this.w, a, dir, len, this.others(p), previous);
    for (let k of ["x", "y", "z"])
      a[k] += dir[k] * (d == null ? len : Math.max(0, d - 0.06));
    a.left -= len;
    dir.y -= (9 * dt) / v;
    if (!q && !id && a.left > 0 && a.y > 0 && Math.hypot(a.x, a.z) < this.w.R)
      return true;
    let near = this.others(p).filter((t) => dist(t, a) < 4);
    if (i.name === "Sand Bomb")
      this.clouds.push({ x: a.x, y: a.y, z: a.z, left: cfg.cloud });
    else if (i.name === "Frost Bomb")
      for (let t of near) {
        if (!visible(this.w, a, eye(t))) continue;
        t.fx.Slow = cfg.freeze;
        t.slow = cfg.slow;
      }
    else if (i.name === "Poison Dart") {
      if (q) {
        q.fx.Poison = 6;
        q.poisoner = p.id;
        hurt(q, 2, p);
        this.emit({ sound: "hit", at: q.id, attacker: p.id });
      }
    } else if (i.name === "Ocean Pearl") {
      for (let j = 0; j < 12; j++) {
        let x = a.x - dir.x * j * 0.1,
          z = a.z - dir.z * j * 0.1,
          y = a.y + 0.1;
        if (
          y > this.w.height(x, z) - 6 &&
          y < this.w.height(x, z) + 9 &&
          !solid(this.w, x, y, z) &&
          !ray(
            this.w,
            eye(p),
            {
              x: (x - p.x) / dist(eye(p), { x, y, z }),
              y: (y - eye(p).y) / dist(eye(p), { x, y, z }),
              z: (z - p.z) / dist(eye(p), { x, y, z }),
            },
            dist(eye(p), { x, y, z }),
          ).id
        ) {
          Object.assign(p, { x, y, z, vy: 0 });
          break;
        }
      }
    } else {
      if (q) this.hit(p, q, i, a.f, true);
      if (base(i) === "Trident") this.drop(a, i);
      for (let t of near)
        if (t !== q && visible(this.w, a, eye(t)))
          hurt(
            t,
            cfg.blast * level(i, "Explosive") * a.f * (1 - defense(t)),
            p,
          );
    }
  }
  step(p, dt) {
    let w = this.w,
      h = this.look(p),
      i = held(p);
    p.cool = Math.max(0, p.cool - dt);
    p.hook -= dt;
    if (p.eat && (p.eat.left -= dt) <= 0) {
      let [, food, hp, fx, dur] = foods[p.eat.name];
      p.food = Math.min(20, p.food + food);
      heal(p, hp || 0);
      if (fx) p.fx[fx] = dur;
      if (fx === "Bonus") p.bonus = 6;
      take(p.inv, p.slot);
      p.eat = null;
    }
    if (p.mine) {
      let m = p.mine;
      if (h.x !== m.x || h.y !== m.y || h.z !== m.z || h.id !== m.id)
        p.mine = null;
      else if ((m.left -= dt / m.duration) <= 0) {
        this.change(m.x, m.y, m.z, 0);
        let drop = mineDrop(m.id);
        if (drop && !add(p.inv, drop)) this.drop(p, drop);
        p.mine = null;
      }
    }
    p.life = this.time;
    for (let k in p.fx) if ((p.fx[k] -= dt) <= 0) delete p.fx[k];
    if (!p.fx.Bonus) p.bonus = 0;
    p.speed =
      (1 + cfg.speed * gear(p, "Swiftness") + (p.fx.Wind ? 0.35 : 0)) *
      (p.fx.Slow ? 1 - p.slow : 1);
    p.fins = p.inv[39]?.name === "Water Boots";
    if (p.inv[39]?.name === "Ice Boots") {
      let x = Math.floor(p.x),
        y = Math.floor(p.y - 0.15),
        z = Math.floor(p.z);
      if (w.get(x, y, z) === 8) {
        this.change(x, y, z, 10);
        this.ice.push({ x, y, z, end: this.time + cfg.freeze });
      }
    }
    let impact = move(w, p, p.input, dt);
    if (impact > 13 && !p.wet)
      hurt(
        p,
        (impact ** 2 / 48 - 3) * (1 - cfg.fall * gear(p, "Feather Falling")),
      );
    p.run = p.running ? p.run + dt : 0;
    if (p.input.x || p.input.z)
      p.food = Math.max(0, p.food - dt * (p.running ? 0.095 : 0.033));
    if (w.get(p.x, eye(p).y, p.z) === 8) p.air = Math.max(0, p.air - dt);
    else p.air = Math.min(10, p.air + dt * 4);
    if (!p.air) hurt(p, 2 * dt);
    if (!p.food) hurt(p, 0.7 * dt);
    if (p.food >= 16 && p.hp < 20) {
      heal(p, 0.5 * dt);
      p.food -= 0.25 * dt;
    }
    if (p.fx.Fire)
      hurt(
        p,
        dt,
        this.ps.find((q) => q.id === p.burner),
      );
    if (p.fx.Poison)
      hurt(
        p,
        0.8 * dt,
        this.ps.find((q) => q.id === p.poisoner),
      );
    heal(
      p,
      dt * ((p.fx.Renew ? 0.8 : 0) + gear(p, "Regeneration") * cfg.regen),
    );
    let { radius, interval } = border(w.n, this.time);
    if (Math.hypot(p.x, p.z) >= radius) {
      p.out += dt;
      if (p.out >= interval) {
        hurt(p, 1, null, true);
        p.out -= interval;
      }
    } else p.out = 0;
  }
  tick(dt = 0.05) {
    if (this.result) return;
    this.time = Math.round((this.time + dt) * 1e6) / 1e6;
    if (this.time >= 0) {
      this.history.push({
        time: this.time - dt,
        players: this.ps
          .filter(live)
          .map(({ x, y, z, yaw, sneak, id }) => ({ x, y, z, yaw, sneak, id })),
      });
      while (
        this.history.length &&
        this.history[0].time < this.time - cfg.rewindSeconds - 1e-6
      )
        this.history.shift();

      this.clouds = this.clouds.filter((a) => (a.left -= dt) > 0);
      this.ice = this.ice.filter((a) => {
        if (this.time < a.end) return true;
        if (this.w.get(a.x, a.y, a.z) === 10) this.change(a.x, a.y, a.z, 8);
      });
      for (let p of this.ps) {
        if (live(p)) this.step(p, dt);
      }
      const previous = this.history.at(-1)?.players;
      this.shots = this.shots.filter((a) => this.projectile(a, dt, previous));
      for (const a of this.drops) this.settle(a, dt);
    }
    for (let p of this.ps)
      if (!live(p) && !p.dead) {
        p.dead = true;
        this.feed.unshift((p.killer || "Arena") + " × " + p.name);
        this.feed.length = Math.min(this.feed.length, 5);
        for (let i of p.inv) if (i) this.drop(p, i);
        p.inv.fill(null);
      }
    let alive = this.ps.filter(live);
    if (alive.length <= 1)
      this.result = {
        winner: alive[0]?.name || "Draw",
        stats: this.ps.map(({ name, kills, damage, life }) => ({
          name,
          kills,
          damage,
          life,
        })),
      };
  }
  state() {
    return {
      time: this.time,
      feed: this.feed,
      clouds: this.clouds,
      ps: this.ps.map(({ inv, input, ...p }) => ({
        ...p,
        hand: inv[p.slot],
        armor: inv.slice(36),
        def: defense({ ...p, inv }),
      })),
      shots: this.shots.map(({ x, y, z }) => ({ x, y, z })),
      drops: this.drops.map(({ id, x, y, z, i, rarity }) => ({
        id,
        x,
        y,
        z,
        i,
        rarity,
      })),
    };
  }
}
