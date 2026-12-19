export const tiers = ["Wood", "Stone", "Copper", "Gold", "Iron"],
  colors = ["#b67a44", "#9498ac", "#ed9063", "#ffcf47", "#e1f6ff"],
  materials = [
    "Timber",
    "Cobblestone",
    "Copper ingot",
    "Gold ingot",
    "Iron ingot",
  ],
  blocks = ["Dirt block", "Wood block", "Cobble block"],
  armor = ["Helmet", "Chestplate", "Leggings", "Boots"];
export const biomes = [
  "Desert",
  "Jungle",
  "Ocean",
  "Plains",
  "Snow",
  "Mountains",
];
export const exclusive = [
  ["Sand Bomb", "Golden Apple", "Desert Blade"],
  ["Poison Dart", "Healing Fruit", "Vine Whip"],
  ["Water Boots", "Ocean Pearl", "Tidal Trident"],
  ["Wind Feather", "Hearty Bread", "Hunter's Bow"],
  ["Frost Bomb", "Ice Boots", "Frost Axe"],
  ["Grappling Hook", "Stone Skin Potion", "Mountain Hammer"],
];
export const aliases = {
  "Desert Blade": "Sword",
  "Vine Whip": "Spear",
  "Water Boots": "Boots",
  "Ice Boots": "Boots",
  "Tidal Trident": "Trident",
  "Hunter's Bow": "Bow",
  "Frost Axe": "Axe",
  "Mountain Hammer": "Hammer",
};
export const base = (i) => aliases[i?.name] || i?.name;
// damage, cooldown, reach, knockback, launch speed
export const weapons = {
  Sword: [4, 0.65, 3.25, 4],
  Axe: [6, 1, 3, 5],
  Dagger: [2.5, 0.38, 2.55, 2],
  Spear: [4, 0.9, 4.55, 3],
  Hammer: [7, 1.35, 2.9, 9],
  Trident: [4, 0.85, 3.6, 4, 23],
  Bow: [5, 1, 2, 3, 31],
  Crossbow: [8, 1.65, 2, 5, 39],
  Hand: [1, 0.55, 3, 2],
};
export const cfg = {
  pvpDamage: 0.5,
  drop: 0.25,
  radius: 160,
  spawnRadius: 7 * 3,
  aimSlowdown: 0.05,
  rewindSeconds: 0.15,
  stoneBlock: 0.5,
  depth: 6,
  height: 8,
  hookRange: 16,
  hookCooldown: 5,
  hookSpeed: 14,
  cloud: 5,
  pearl: 12,
  freeze: 4,
  wind: 10,
  skin: 12,
  bonus: 25,
  fast: 0.72,
  whip: 5,
  tidal: 1.3,
  hammer: 1.6,
  swim: 1.7,
  slow: 0.3,
  fire: 1.5,
  poison: 2,
  scorch: 0.1,
  penetration: 0.1,
  force: 0.15,
  momentum: 0.1,
  sharp: 0.65,
  power: 0.8,
  quick: 0.12,
  thorns: 0.07,
  leech: 0.06,
  protection: 0.025,
  speed: 0.055,
  regen: 0.15,
  fall: 0.24,
  blast: 1.6,
  frost: 0.12,
  knock: 1.8,
  crit: 1.5,
  walk: 4.6,
  sprint: 6.6,
  jump: 8,
  gravity: 24,
  armor: 0.03,
  tierDamage: 0.85,
  stack: 64,
  cap: 5,
};
export const foods = {
  Apple: [2, 4],
  Bread: [2, 6],
  "Cooked Fish": [2, 8],
  "Cooked Steak": [2, 10],
  "Healing Potion": [3, 0, 6],
  "Greater Healing Potion": [5, 0, 10],
  "Regeneration Potion": [3, 0, 0, "Renew", 10],
  "Golden Apple": [2, 4, 5, "Bonus", cfg.bonus],
  "Healing Fruit": [1, 2, 7],
  "Wind Feather": [1, 0, 0, "Wind", cfg.wind],
  "Hearty Bread": [2, 20],
  "Stone Skin Potion": [3, 0, 0, "Stone", cfg.skin],
};
export const ench = {
  Sharpness: ["m", "More melee damage"],
  "Fire Aspect": ["m", "Ignites enemies"],
  Frost: ["mr", "Slows targets"],
  Lifesteal: ["m", "Heals on hit"],
  Poison: ["mr", "Damage over time"],
  Knockback: ["m", "Pushes targets farther"],
  Protection: ["a", "Reduces damage"],
  Thorns: ["a", "Reflects damage"],
  Swiftness: ["b", "Move faster"],
  "Feather Falling": ["b", "Less fall damage"],
  Power: ["r", "More projectile damage"],
  "Quick Charge": ["r", "Faster charging"],
  Explosive: ["r", "Area damage"],
  Regeneration: ["a", "Slowly restores health"],
  Scorch: ["m", "Extra damage against burning targets"],
  Venom: ["m", "Poisons for 2 seconds per level"],
  "Tidal Force": ["mr", "Extra damage in water"],
  Momentum: ["m", "Bonus after sprinting 2 seconds"],
  "Deep Freeze": ["mr", "Slows for 3 seconds"],
  "Crushing Blow": ["m", "Pierces armor"],
};
export const spells = Object.keys(ench),
  level = (i, k) => i?.e?.[k] || 0;
export function enchant(i, k, l = 1) {
  let b = base(i),
    type = armor.includes(b)
      ? b === "Boots"
        ? "ab"
        : "a"
      : b === "Trident"
        ? "mr"
        : ["Bow", "Crossbow"].includes(b)
          ? "r"
          : weapons[b] || ["Pickaxe", "Shovel", "Shears"].includes(b)
            ? "m"
            : "";
  if (![...type].some((t) => ench[k][0].includes(t))) return false;
  i.e ??= {};
  let n = level(i, k);
  if (n >= 3 || (!n && Object.keys(i.e).length >= 2)) return false;
  i.e[k] = Math.min(3, n === l ? n + 1 : Math.max(n, l));
  return true;
}
export function stats(i) {
  let b = base(i),
    [d, c, r, k, v] = weapons[b] || weapons.Hand;
  return {
    d: d + (weapons[b] ? cfg.tierDamage * i.t : 0),
    c:
      c *
      (["Desert Blade", "Hunter's Bow"].includes(i?.name) ? cfg.fast : 1) *
      (v ? 1 - cfg.quick * level(i, "Quick Charge") : 1),
    r: i?.name === "Vine Whip" ? cfg.whip : r,
    k:
      k * (i?.name === "Mountain Hammer" ? cfg.hammer : 1) +
      cfg.knock * level(i, "Knockback"),
    v,
  };
}
export const item = (name, n = 1, t) => ({
  name,
  n,
  t: t ?? (aliases[name] != null ? 2 : undefined),
});
export const recipes = [];
for (let [t, m] of materials.entries()) {
  for (let [name, n] of Object.entries({
    Dagger: 1,
    Sword: 2,
    Axe: 3,
    Spear: 3,
    Hammer: 4,
    Trident: 3,
    Pickaxe: 3,
    Shovel: 1,
    Helmet: 5,
    Chestplate: 8,
    Leggings: 7,
    Boots: 4,
    Bow: 3,
    Crossbow: 3,
    ...(t >= 2 ? { Shears: 2 } : {}),
  })) {
    let cost = { [m]: n };
    if (name === "Bow") cost.String = 3;
    if (name === "Crossbow") {
      cost.String = 2;
      cost[materials[4]] = (cost[materials[4]] || 0) + 1;
    }
    recipes.push([item(name, 1, t), cost]);
  }
}
recipes.push([item("Arrow", 4), { Timber: 1, Flint: 1, Feather: 1 }]);
export const count = (inv, name) =>
    inv.reduce((s, i) => s + (i?.name === name ? i.n : 0), 0),
  blockCount = (a) => blocks.reduce((s, b) => s + count(a, b), 0);
export const max = (i) =>
  i.t != null || i.kit || i.name === "Grappling Hook"
    ? 1
    : foods[i.name]
      ? 8
      : cfg.stack;
export function add(a, i, start = 0, end = 36) {
  if (blocks.includes(i.name) && blockCount(a) + i.n > cfg.cap) return false;
  let j = a.findIndex(
    (x, j) =>
      j >= start && j < end && x?.name === i.name && x.n + i.n <= max(i),
  );
  if (j >= 0) a[j].n += i.n;
  else {
    j = a.findIndex((x, j) => j >= start && j < end && !x);
    if (j < 0) return false;
    a[j] = { ...i };
  }
  return true;
}
export function take(a, j, n = 1) {
  if ((a[j].n -= n) <= 0) a[j] = null;
}
export function craft(a, j) {
  let [out, cost] = recipes[j],
    copy = structuredClone(a);
  for (let [name, n] of Object.entries(cost)) {
    if (count(copy, name) < n) return false;
    while (n--)
      take(
        copy,
        copy.findIndex((i) => i?.name === name),
      );
  }
  if (!add(copy, out)) return false;
  a.splice(0, a.length, ...copy);
  return true;
}
export function apply(a, j, k) {
  let x = a[j],
    y = a[k];
  if (y?.t == null || x?.kit !== y.t + 1) return false;
  y.t++;
  take(a, j);
  return true;
}
export const odds = [
    [50, 30, 15, 4, 1],
    [20, 40, 25, 12, 3],
    [5, 15, 35, 30, 15],
    [1, 4, 15, 35, 45],
  ],
  magic = [0.05, 0.15, 0.35, 0.7],
  special = [0.02, 0.06, 0.2, 0.5];
const chestMaterials = [...materials, "String", "Flint", "Feather"];
// Sticks use three times one material's original share of the 14% roll.
const stickChance = 3 * (0.14 / chestMaterials.length);
export function loot(r, b, rand = Math.random) {
  let pick = (a) => a[Math.floor(rand() * a.length)],
    tier = () => {
      let u = rand() * 100;
      return odds[r].findIndex((x) => (u -= x) < 0);
    },
    lvl = () => (rand() < 0.7 ? 1 : rand() < 0.8 ? 2 : 3),
    reg = spells.slice(0, 14);
  let a = [],
    size = 3 + Math.floor(rand() * 4);
  if (b >= 0 && rand() < special[r]) {
    if (rand() < 0.25) {
      const gear = item(
        pick(["Sword", "Axe", "Dagger", "Spear", "Hammer", "Trident"]),
        1,
        tier(),
      );
      enchant(gear, spells[14 + b], lvl());
      a.push(gear);
    } else a.push(item(pick(exclusive[b])));
  }
  while (a.length < size) {
    let u = rand(),
      x;
    if (
      u < 0.43 ||
      (a.length === size - 1 && !a.some((i) => weapons[base(i)]))
    ) {
      let t = tier(),
        names = Object.keys(weapons).slice(0, -1);
      if (u < 0.43)
        names.push(
          ...armor,
          "Pickaxe",
          "Shovel",
          ...(t >= 2 ? ["Shears"] : []),
        );
      x = item(pick(names), 1, t);
      if (rand() < magic[r])
        for (let n = rand() < 0.17 ? 2 : 1; n; n--)
          for (let tries = 0; tries < 40; tries++)
            if (enchant(x, pick(reg), lvl())) break;
    } else if (u < 0.62) x = item(pick(Object.keys(foods).slice(0, 7)));
    else if (u >= 1 - stickChance) x = item("Stick", pick([2, 3, 4, 5]));
    else if (u < 0.76 || u >= 0.93)
      x = item(pick(chestMaterials), pick([1, 2, 3]));
    else if (u < 0.85) x = item("Arrow", 8);
    else x = { ...item("Upgrade"), kit: 1 + Math.floor(rand() ** 2 * 4) };
    a.push(x);
  }
  return a;
}
export function mineDrop(id, rand = Math.random) {
  if (rand() >= cfg.drop) return;
  if (id === 4) return item(materials[0]);
  if (id === 3) return item(rand() < cfg.stoneBlock ? blocks[2] : materials[1]);
}
export function border(n, time) {
  let f = Math.max(0, Math.min(1, time / ((n + 3) * 60)));
  return { radius: cfg.radius * (1 - f), interval: 3 - 2 * f };
}
