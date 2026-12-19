import * as T from "three";
import { iconData } from "./icons.js";
import { bodyParts, key, palette, pass, eye, aim, ray } from "./world.js";
import { foods, colors, base, border, weapons, blocks } from "./rules.js";
let renderer, scene, cam, w, atlas, ring, outline, hand, handKey, arm, water;
let chunks = new Map(),
  actors = new Map(),
  particles = [],
  objects = [];
const cube = new T.BoxGeometry(),
  mats = new Map();
function box(parent, x, y, z, a, b, c, color, glow = false) {
  let k = color + ":" + glow;
  if (!mats.has(k))
    mats.set(
      k,
      new T.MeshLambertMaterial({ color, emissive: glow ? 0x9225d2 : 0 }),
    );
  let m = new T.Mesh(cube, mats.get(k));
  parent.add(m);
  m.position.set(x, y, z);
  m.scale.set(a, b, c);
  return m;
}
function texture() {
  let canvas = document.createElement("canvas");
  canvas.width = 512;
  canvas.height = 32;
  let g = canvas.getContext("2d");
  palette.forEach((hex, id) => {
    if (!id) return;
    for (let side = 0; side < 2; side++) {
      g.save();
      g.translate(id * 16, side * 16);
      for (let x = 0; x < 16; x++)
        for (let y = 0; y < 16; y++) {
          let col = hex;
          if (side && [1, 7, 9].includes(id) && y > 3 + Math.random() * 2)
            col = palette[2];
          if (id === 4 && side && x % 4 === 0) col = "653c24";
          if (id >= 17 && id < 20 && Math.random() < 0.8) col = palette[3];
          g.fillStyle = "#" + col;
          g.fillRect(x, y, 1, 1);
          g.fillStyle = "rgba(15,8,20," + Math.random() * 0.22 + ")";
          g.fillRect(x, y, 1, 1);
        }
      if (id >= 20) {
        g.fillStyle = "#302537";
        g.fillRect(0, 0, 16, 16);
        g.fillStyle = "#" + hex;
        g.fillRect(1, 1, 14, 14);
        g.fillStyle = "#814522";
        g.fillRect(2, 2, 12, 12);
        g.fillStyle = "#eda64c";
        g.fillRect(2, 2, 12, 3);
        g.fillStyle = "#302537";
        g.fillRect(0, 6, 16, 2);
        g.fillRect(6, 5, 4, 6);
        g.fillStyle = "#fff4af";
        g.fillRect(7, 6, 2, 4);
      }
      if (id === 16 || id === 12) {
        g.fillStyle = "#0003";
        g.fillRect(0, 0, 16, 1);
        g.fillRect(0, 8, 16, 1);
        g.fillRect(3, 0, 1, 8);
        g.fillRect(11, 8, 1, 8);
      }
      g.restore();
    }
  });
  let t = new T.CanvasTexture(canvas);
  t.colorSpace = T.SRGBColorSpace;
  t.magFilter = T.NearestFilter;
  t.minFilter = T.NearestMipmapNearestFilter;
  return t;
}
const faces = [
  [1, 0, 0, 2, 1],
  [-1, 0, 0, 1, 2],
  [0, 1, 0, 0, 2],
  [0, -1, 0, 2, 0],
  [0, 0, 1, 1, 0],
  [0, 0, -1, 0, 1],
];
function chunk(cx, cz) {
  let k = cx + "," + cz,
    old = chunks.get(k);
  if (old) {
    for (let m of old) {
      scene.remove(m);
      m.geometry.dispose();
    }
  }
  let parts = [[], []],
    meshes = [];
  for (let x = cx * 16; x < cx * 16 + 16; x++)
    for (let z = cz * 16; z < cz * 16 + 16; z++) {
      let h = w.height(x, z);
      if (!h) continue;
      for (let y = Math.max(0, h - 15); y <= Math.max(38, h + 14); y++) {
        let id = w.get(x, y, z);
        if (!id || w.opened.has(key(x, y, z))) continue;
        let arr = parts[+(id === 8)];
        for (let [dx, dy, dz, u, v] of faces) {
          let adj = w.get(x + dx, y + dy, z + dz);
          if (adj && adj !== 14 && (adj !== 8 || id === 8)) continue;
          for (let j of [0, 3, 1, 0, 2, 3]) {
            let p = [x + (dx > 0), y + (dy > 0), z + (dz > 0)];
            p[u] += j & 1;
            p[v] += j >> 1;
            let side = dy === 0 ? 1 : 0,
              top = p[1] > y;
            arr.push(
              ...p,
              dx,
              dy,
              dz,
              (id + 0.005 + 0.99 * (u === 1 ? j >> 1 : j & 1)) / 32,
              (1 - side + (dy ? j >> 1 : +top) * 0.99 + 0.005) / 2,
            );
          }
        }
      }
    }
  for (let [i, a] of parts.entries())
    if (a.length) {
      let g = new T.BufferGeometry(),
        b = new T.InterleavedBuffer(new Float32Array(a), 8);
      for (let [name, size, offset] of [
        ["position", 3, 0],
        ["normal", 3, 3],
        ["uv", 2, 6],
      ])
        g.setAttribute(name, new T.InterleavedBufferAttribute(b, size, offset));
      let m = new T.Mesh(g, i ? water : atlas);
      scene.add(m);
      meshes.push(m);
    }
  chunks.set(k, meshes);
}
export function edit([x, y, z, id]) {
  let old = w.get(x, y, z);
  w.set(x, y, z, id);
  if (!id)
    for (let i = 0; i < 10; i++) {
      let m = box(
        scene,
        x + 0.5,
        y + 0.5,
        z + 0.5,
        0.1,
        0.1,
        0.1,
        "#" + palette[old],
      );
      particles.push({
        m,
        v: new T.Vector3(
          Math.random() - 0.5,
          Math.random(),
          Math.random() - 0.5,
        ).multiplyScalar(4),
        life: 0.45,
      });
    }
  for (let [a, b] of [
    [x, z],
    [x + 1, z],
    [x - 1, z],
    [x, z - 1],
    [x, z + 1],
  ]) {
    let cx = Math.floor(a / 16),
      cz = Math.floor(b / 16);
    if (chunks.has(cx + "," + cz)) chunk(cx, cz);
  }
}
export function init(world) {
  w = world;
  w.opened = new Set();
  if (!renderer) {
    renderer = new T.WebGLRenderer({ antialias: false });
    document.body.prepend(renderer.domElement);
    let map = texture();
    atlas = new T.MeshLambertMaterial({ map });
    water = new T.MeshLambertMaterial({
      map,
      transparent: true,
      opacity: 0.63,
      side: T.DoubleSide,
    });
  }
  renderer.domElement.hidden = false;
  scene = new T.Scene();
  cam = new T.PerspectiveCamera(76, innerWidth / innerHeight, 0.03, 180);
  scene.add(cam);
  scene.background = new T.Color(0x98d5ff);
  scene.fog = new T.Fog(0xbfe2ff, 38, 80);
  let sun = new T.DirectionalLight(0xffebc4, 2.1);
  sun.position.set(5, 10, 3);
  scene.add(sun, new T.HemisphereLight(0xfffaff, 0xbbb4ea, 1.8));
  ring = new T.Mesh(
    new T.CylinderGeometry(1, 1, 65, 128, 1, true),
    new T.MeshBasicMaterial({
      color: 0xef4fff,
      transparent: true,
      opacity: 0.18,
      side: T.DoubleSide,
    }),
  );
  ring.position.y = 30;
  scene.add(ring);
  outline = new T.LineSegments(
    new T.EdgesGeometry(cube),
    new T.LineBasicMaterial({ color: 0xfff5ce }),
  );
  outline.scale.setScalar(1.006);
  scene.add(outline);
  handKey = "";
  hand = null;
  for (let x = -1; x <= 0; x++) for (let z = -1; z <= 0; z++) chunk(x, z);
}
export function stop() {
  if (!renderer) return;
  renderer.domElement.hidden = true;
  scene.traverse((o) => {
    if (o.geometry && o.geometry !== cube) o.geometry.dispose();
    if (o.isSprite) {
      o.material.map.dispose();
      o.material.dispose();
    }
  });
  ring.material.dispose();
  outline.material.dispose();
  actors.clear();
  ground.clear();
  chunks.clear();
  particles = [];
  objects = [];
}
function equipment(parent, i) {
  let group = new T.Group();
  parent.add(group);
  let b = base(i),
    color = colors[i?.t] || "#ff9b47",
    glow = !!Object.keys(i?.e || {}).length;
  let part = (x, y, width, height, c = color) =>
    box(group, x, y, 0, width, height, 0.07, c, glow);
  if (!i) box(group, 0, 0, 0, 0.16, 0.44, 0.17, "#d99065");
  else if (["Bow", "Crossbow"].includes(b)) {
    for (let j = -3; j <= 3; j++) part(0.03 * Math.abs(j), j * 0.09, 0.06, 0.1);
    part(0.12, 0, 0.012, 0.6, "white");
    if (b === "Crossbow") group.rotation.z = 1.57;
  } else if (weapons[b] || ["Pickaxe", "Shovel", "Shears"].includes(b)) {
    part(0, 0, 0.055, 0.5, "#703619");
    if (["Sword", "Dagger", "Spear", "Trident"].includes(b)) {
      part(0, 0.12, 0.25, 0.05, "#ffc45b");
      part(0, 0.3, 0.09, b === "Dagger" ? 0.27 : 0.45);
      part(0, 0.54, 0.04, 0.05);
      if (b === "Trident")
        for (let j of [-1, 1]) part(j * 0.1, 0.34, 0.04, 0.39);
    } else {
      part(
        0,
        0.27,
        b === "Shovel" ? 0.15 : 0.32,
        b === "Pickaxe" ? 0.08 : 0.18,
      );
      if (b === "Axe" || b === "Pickaxe") part(-0.14, 0.19, 0.07, 0.14);
    }
  } else
    box(
      group,
      0,
      0.12,
      0,
      0.24,
      0.24,
      0.24,
      blocks.includes(i.name)
        ? "#ac7347"
        : i.name.includes("Potion")
          ? "#ed57b7"
          : "#f5ab35",
      glow,
    );
  return group;
}
function avatar(p) {
  let g = new T.Group();
  scene.add(g);
  const skin = [0xe5a779, 0x288ba2, 0x393e61, 0x422e31, 0xc48353, 0xc48353];
  bodyParts.forEach(([x, y, width, height, depth], j) =>
    box(
      g,
      x,
      y,
      0,
      width,
      height,
      depth,
      colors[p.armor[j]?.t] || skin[j],
      !!p.armor[j]?.e,
    ),
  );
  for (let j of [-1, 1])
    box(g, j * 0.12, 1.53, -0.26, 0.07, 0.06, 0.015, 0x201826);
  g.weapon = equipment(g, p.hand);
  g.weapon.position.set(0.4, 0.83, -0.31);
  let c = document.createElement("canvas");
  c.width = 256;
  c.height = 48;
  let ctx = c.getContext("2d");
  ctx.font = "bold 25px monospace";
  ctx.textAlign = "center";
  ctx.fillStyle = "white";
  ctx.fillText(p.name, 128, 32, 250);
  g.tag = new T.Sprite(new T.SpriteMaterial({ map: new T.CanvasTexture(c) }));
  g.tag.position.y = 2.15;
  g.tag.scale.set(2.2, 0.42, 1);
  g.add(g.tag);
  g.position.set(p.x, p.y, p.z);
  return g;
}
export function draw(state, p, dt) {
  if (
    renderer.domElement.width !== innerWidth ||
    renderer.domElement.height !== innerHeight
  ) {
    renderer.setSize(innerWidth, innerHeight);
    cam.aspect = innerWidth / innerHeight;
    cam.updateProjectionMatrix();
  }
  let cx = Math.floor(p.x / 16),
    cz = Math.floor(p.z / 16);
  outer: for (let r = 0; r <= 5; r++)
    for (let x = cx - r; x <= cx + r; x++)
      for (let z = cz - r; z <= cz + r; z++)
        if (
          !chunks.has(x + "," + z) &&
          Math.hypot(x * 16 + 8, z * 16 + 8) < w.R + 12
        ) {
          chunk(x, z);
          break outer;
        }
  let o = eye(p);
  cam.position.set(o.x, o.y, o.z);
  cam.rotation.set(p.pitch, p.yaw, 0, "YXZ");
  let h = ray(w, o, aim(p), 5);
  outline.visible = !!h.id;
  if (h.id) outline.position.set(h.x + 0.5, h.y + 0.5, h.z + 0.5);
  let radius = border(w.n, state.time).radius;
  ring.scale.set(radius, 1, radius);
  let cloud = state.clouds.some(
      (a) => Math.hypot(a.x - p.x, a.y - p.y, a.z - p.z) < 4,
    ),
    wet = w.get(o.x, o.y, o.z) === 8;
  scene.fog.near = cloud || wet ? 0 : 38;
  scene.fog.far = cloud ? 3 : wet ? 11 : 80;
  scene.fog.color.set(cloud ? 0xe7ba81 : wet ? 0x287fb9 : 0xbfe2ff);
  scene.background.set(cloud || wet ? scene.fog.color : 0x98d5ff);
  let k = JSON.stringify(p.hand);
  if (handKey !== k) {
    if (hand) cam.remove(hand);
    hand = equipment(cam, p.hand);
    handKey = k;
  }
  let swing =
    p.mine || p.eat
      ? Math.sin(performance.now() / 85) * 0.35
      : Math.max(0, 1 - (state.time - (p.swing ?? -20)) * 4);
  hand.position.set(0.32, -0.32, -0.56);
  hand.rotation.set(-0.31 - swing, 0.1, -0.22 + swing);
  for (let q of state.ps) {
    let a = actors.get(q.id),
      sig = JSON.stringify([q.armor, q.hand]);
    if (a && a.sig !== sig) {
      scene.remove(a);
      a.tag.material.map.dispose();
      a.tag.material.dispose();
      a = null;
    }
    if (!a) {
      a = avatar(q);
      actors.set(q.id, a);
      a.sig = sig;
    }
    a.visible = q.id !== p.id && q.hp > 0;
    a.tag.visible = !q.sneak;
    a.scale.y = q.sneak ? 0.82 : 1;
    a.position.lerp(new T.Vector3(q.x, q.y, q.z), 1 - Math.exp(-18 * dt));
    a.rotation.y = q.yaw;
    a.weapon.rotation.x = -Math.max(0, 1 - (state.time - (q.swing ?? -10)) * 3);
  }
  for (let m of objects) scene.remove(m);
  objects = [];
  drawLoot(state.drops, p);
  for (let a of state.shots) {
    let m = box(
      scene,
      a.x,
      a.y,
      a.z,
      0.16,
      0.16,
      a.i ? 0.16 : 0.4,
      colors[a.i?.t] || 0xffdf63,
      !!a.i?.e,
    );
    objects.push(m);
  }
  particles = particles.filter((a) => {
    a.m.position.addScaledVector(a.v, dt);
    a.v.y -= 12 * dt;
    if ((a.life -= dt) > 0) return true;
    scene.remove(a.m);
  });
  renderer.render(scene, cam);
  return h;
}

export function displayedTargets(state, p) {
  return state.ps
    .filter((q) => q.hp > 0 && q.id !== p.id)
    .map((q) => {
      const a = actors.get(q.id);
      if (!a) return q;
      const { x, y, z } = a.position;
      return { ...q, x, y, z };
    });
}
export function openLid([x, y, z, id]) {
  const k = key(x, y, z);
  if (w.opened.has(k)) return;
  w.opened.add(k);
  const cx = Math.floor(x / 16),
    cz = Math.floor(z / 16);
  if (chunks.has(cx + "," + cz)) chunk(cx, cz);
  const g = new T.Group();
  g.position.set(x + 0.5, y, z + 0.5);
  scene.add(g);
  const trim = "#" + palette[id];
  box(g, 0, 0.32, 0, 0.98, 0.6, 0.98, 0x764021);
  box(g, 0, 0.61, 0, 1, 0.1, 1, trim);
  box(g, 0, 0.67, 0, 0.83, 0.02, 0.83, 0x231622);
  box(g, 0, 0.44, 0.5, 0.14, 0.23, 0.05, 0xffcf64);
  box(g, 0, 0.98, -0.42, 1, 0.75, 0.16, trim);
  box(g, 0, 0.98, -0.42, 0.87, 0.62, 0.18, 0x522616);
}
const ground = new Map();
function lootSprite({ i, rarity }) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const g = canvas.getContext("2d"),
    b = base(i);
  const { path, tint } = iconData(b, foods[b], colors[i.t]);
  const enchanted = i.book || Object.keys(i.e || {}).length;
  const light = enchanted
    ? "#ce67ff"
    : colors[i.t] || (rarity >= 0 ? "#" + palette[20 + rarity] : tint);
  const glow = g.createRadialGradient(48, 48, 0, 48, 48, 48);
  glow.addColorStop(0, light);
  glow.addColorStop(1, light + "00");
  g.fillStyle = glow;
  g.fillRect(0, 0, 96, 96);
  g.translate(16, 16);
  g.scale(4, 4);
  const shape = new Path2D(path);
  g.strokeStyle = enchanted ? "#8c19ed" : "#22132e";
  g.lineWidth = 1.4;
  g.stroke(shape);
  g.fillStyle = tint;
  g.fill(shape);
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.magFilter = T.NearestFilter;
  const m = new T.Sprite(new T.SpriteMaterial({ map, depthWrite: false }));
  m.scale.setScalar(0.64);
  scene.add(m);
  return m;
}
function drawLoot(drops, p) {
  const now = performance.now() / 1000,
    seen = new Set();
  for (const d of drops) {
    if (Math.hypot(d.x - p.x, d.z - p.z) > 42) continue;
    seen.add(d.id);
    if (!ground.has(d.id)) ground.set(d.id, lootSprite(d));
    const m = ground.get(d.id);
    m.position.set(d.x, d.y + 0.045 * Math.sin(now * 2 + d.id), d.z);
    m.material.rotation = 0.19 * Math.sin(now * 1.6 + d.id);
  }
  for (const [id, m] of ground)
    if (!seen.has(id)) {
      scene.remove(m);
      m.material.map.dispose();
      m.material.dispose();
      ground.delete(id);
    }
}
