import http from "node:http";
import { readFile } from "node:fs/promises";
import { WebSocketServer } from "ws";
import { Match } from "./match.js";
const server = http.createServer(async (req, res) => {
  let path = req.url.split("?")[0];
  if (path === "/health") return res.end("ok");
  if (path === "/") path = "/index.html";
  if (!/^\/(index\.html|dusk\.png|game\.(js|css)|[\w-]+\.woff2?)$/.test(path))
    return res.writeHead(404).end();
  try {
    let data = await readFile(
      (path === "/index.html" || path === "/dusk.png" ? "." : "dist") + path,
    );
    res.setHeader(
      "Content-Type",
      {
        js: "text/javascript",
        css: "text/css",
        html: "text/html",
        png: "image/png",
        woff2: "font/woff2",
        woff: "font/woff",
      }[path.split(".").pop()],
    );
    res.end(data);
  } catch {
    res.writeHead(404).end();
  }
});
const ws = new WebSocketServer({ server, maxPayload: 2048 }),
  rooms = new Map();
let serial = 0;
const clean = (s, n = 18) =>
  typeof s === "string"
    ? s
        .replace(/[^\p{L}\p{N} .!_'-]/gu, "")
        .trim()
        .slice(0, n)
    : "";
const send = (c, data) => {
  if (c.readyState === 1 && c.bufferedAmount < 2e6)
    c.send(JSON.stringify(data));
  else if (c.bufferedAmount >= 2e6) c.terminate();
};
const all = (r, d) => r.users.forEach((c) => send(c, d));
const summary = (r) => ({
  id: r.id,
  name: r.name,
  host: r.users[0]?.name,
  size: r.users.length,
  active: !!r.game,
});
function update(r) {
  if (r)
    all(r, {
      room: {
        ...summary(r),
        users: r.users.map(({ id, name, ready }) => ({ id, name, ready })),
      },
    });
  let list = Array.from(rooms.values(), summary);
  for (let c of ws.clients) if (!c.room) send(c, { list });
}
function leave(c) {
  let r = c.room;
  if (!r) return;
  if (c.p) c.p.hp = 0;
  c.room = c.p = null;
  c.ready = false;
  r.users.splice(r.users.indexOf(c), 1);
  if (!r.users.length) rooms.delete(r.id);
  send(c, { left: true });
  update(r);
}
function handle(c, m) {
  let r = c.room;
  if (!r) {
    if (!["create", "join"].includes(m.op)) return;
    c.name = clean(m.name) || "Scout";
    if (m.op === "create") {
      r = {
        users: [],
        name: clean(m.title, 26) || c.name + " Arena",
        id: ++serial,
      };
      rooms.set(r.id, r);
    } else r = rooms.get(m.id);
    if (!r || r.users.length >= 10)
      return send(c, { error: "Lobby unavailable" });
    if (r.users.some((u) => u.name === c.name)) c.name += " " + c.id;
    c.room = r;
    r.users.push(c);
    update(r);
    return;
  }
  if (m.op === "leave") return leave(c);
  if (
    m.op === "chat" &&
    clean(m.text, 100) &&
    Date.now() - (c.chat || 0) > 450
  ) {
    c.chat = Date.now();
    all(r, { chat: c.name + " · " + clean(m.text, 100) });
    return;
  }
  if (r.game) {
    r.game.act(c.p, m, c.rtt || 0);
    if (m.op === "open") syncInventory(c, r.game);
    if (m.op === "move" || m.op === "quick") {
      c.sig = null;
      syncInventory(c, r.game);
    }
    return;
  }
  if (m.op === "ready") {
    c.ready = !c.ready;
    update(r);
  }
  if (c !== r.users[0]) return;
  if (m.op === "kick") {
    let u = r.users.find((u) => u.id === m.id && u !== c);
    if (u) leave(u);
  }
  if (m.op === "start" && r.users.length >= 2) {
    let game = (r.game = new Match(r.users, (data) => all(r, data)));
    r.users.forEach((u, i) => {
      u.sig = null;
      u.p = game.ps[i];
      u.ready = false;
    });
    update(r);
    all(r, { start: { seed: game.w.seed, n: game.w.n } });
  }
}
ws.on("connection", (c) => {
  c.id = ++serial;
  c.budget = 120;
  c.alive = true;
  send(c, { id: c.id });
  update();
  c.on("pong", () => {
    c.alive = true;
    if (c.sentAt) c.rtt = Math.min(0.15, (performance.now() - c.sentAt) / 1000);
  });
  c.sentAt = performance.now();
  c.ping();
  c.on("error", () => c.terminate());
  c.on("close", () => leave(c));
  c.on("message", (raw) => {
    if (--c.budget < 0) return;
    let m;
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (typeof m?.op === "string") handle(c, m);
  });
});
function syncInventory(c, g) {
  if (!c.p) return;
  const inv = c.p.inv,
    sig = JSON.stringify(inv);
  if (c.sig !== sig) {
    c.sig = sig;
    send(c, { inv });
  }
}
let ticks = 0;
setInterval(() => {
  ticks++;
  for (let c of ws.clients) {
    c.budget = Math.min(120, c.budget + 5);
    if (ticks % 300 === 0) {
      if (!c.alive) c.terminate();
      else {
        c.alive = false;
        c.sentAt = performance.now();
        c.ping();
      }
    }
  }
  for (let r of rooms.values()) {
    let g = r.game;
    if (!g) continue;
    g.tick();
    if (g.result) {
      all(r, { result: g.result });
      r.game = null;
      r.users.forEach((c) => (c.p = null));
      update(r);
      continue;
    }
    if (ticks % 2) continue;
    let state = g.state();
    for (let c of r.users)
      if (c.p) {
        syncInventory(c, g);
        // Only transmit loot within drawing distance of a possible viewpoint.
        const views = c.p.hp > 0 ? [c.p] : g.ps.filter((p) => p.hp > 0);
        const drops = state.drops.filter((a) =>
          views.some((p) => Math.hypot(p.x - a.x, p.z - a.z) < 45),
        );
        send(c, { state: { ...state, drops } });
      }
  }
}, 50);
server.listen(process.env.PORT || 3000, "0.0.0.0", () =>
  console.log("Riftfall listening", server.address().port),
);
