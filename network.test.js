import { world, eye, aim, ray } from "./world.js";
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import WebSocket from "ws";
import { setTimeout as sleep } from "node:timers/promises";
async function until(fn, limit = 5000) {
  let start = Date.now();
  while (!fn()) {
    if (Date.now() - start > limit) throw Error("Timed out " + fn);
    await sleep(20);
  }
}
test(
  "production server, two live arenas, 10 players, waiting, spectator, host migration and rematch",
  { timeout: 35000 },
  async (t) => {
    let server = spawn(process.execPath, ["server.js"], {
      env: { ...process.env, PORT: "0" },
      stdio: ["ignore", "pipe", "inherit"],
    });
    let clients = [];
    t.after(() => {
      for (let c of clients) c.ws.terminate();
      server.kill();
    });
    let [line] = await once(server.stdout, "data");
    let url = "127.0.0.1:" + Number(String(line).trim().split(" ").pop());
    assert.equal(await (await fetch("http://" + url + "/health")).text(), "ok");
    async function join(id, name) {
      let ws = new WebSocket("ws://" + url);
      let c = {
        ws,
        frames: 0,
        send: (op, data = {}) => ws.send(JSON.stringify({ op, ...data })),
      };
      clients.push(c);
      ws.on("message", (data) => {
        let m = JSON.parse(data);
        if (m.state) c.frames++;
        Object.assign(c, m);
      });
      await once(ws, "open");
      c.send(id ? "join" : "create", {
        name: name || "Guest" + clients.length,
        id,
      });
      await until(() => c.room);
      return c;
    }
    let a = await join(),
      b = await join(a.room.id),
      host = await join(),
      others = [];
    for (let i = 0; i < 9; i++) others.push(await join(host.room.id));
    a.send("start");
    host.send("start");
    await until(() => [a, b, host, ...others].every((c) => c.frames >= 2));
    assert.equal(a.state.ps.length, 2);
    assert.equal(host.state.ps.length, 10);
    a.send("input", { z: 0, x: 0, pitch: -0.46, yaw: -Math.PI + 0.04 });
    a.send("move", { j: -1, k: 5 });
    a.send("craft", { j: 4000 });
    await sleep(400);
    assert.equal(a.state.ps[0].z, 21);
    assert(a.inv.every((i) => !i));
    let old = host.id;
    host.ws.close();
    await until(
      () =>
        others[0].room.host === others[0].room.users[0].name &&
        others[0].room.size === 9,
    );
    let waiting = await join(others[0].room.id, "Guest3");
    await until(() => others[0].state.ps.find((p) => p.id === old).dead);
    assert(!waiting.start);
    assert(waiting.room.active);
    await until(() => a.state.time > 0.2, 13000);
    // Use the ten-player arena to find a spawn facing hand-mineable ground.
    // A fixed ray can hit stone or ice, both of which require a pickaxe.
    const arena = world(10, host.start.seed);
    await until(() => others[0].state.time > 0);
    const miner = others.find((c) => {
      const p = c.state.ps.find((q) => q.id === c.id);
      const hit = ray(
        arena,
        eye(p),
        aim({ yaw: p.yaw + Math.PI, pitch: -0.55 }),
        5,
      );
      return (
        [1, 2, 6, 7, 9].includes(hit.id) &&
        Math.hypot(hit.x + 0.5, hit.z + 0.5) > 9
      );
    });
    assert(miner);
    const yaw = miner.state.ps.find((q) => q.id === miner.id).yaw + Math.PI;
    miner.send("input", { x: 0, z: 0, pitch: -0.55, yaw });
    miner.send("attack");
    await until(() => others.every((c) => c.edit));
    for (const c of others) assert.deepEqual(c.edit, miner.edit);
    assert.equal(miner.edit[3], 0);
    assert(!a.edit && !b.edit);
    async function approach(c, dir) {
      let yaw = dir === 1 ? -0.029 : Math.PI + 0.029;
      let input = (z) => c.send("input", { x: 0, z, yaw, pitch: -0.29 });
      input(1);
      await until(() => c.state.ps.find((p) => p.id === c.id).z * dir < 4.35);
      input(0);
      c.send("open");
      await until(() => c.opened);
    }
    await Promise.all([approach(a, 1), approach(b, -1)]);
    assert.deepEqual(a.opened, b.opened);
    await until(() =>
      [a, b].every(
        (c) =>
          c.state.drops.length >= 3 && c.state.drops.every((d) => d.y < 14.5),
      ),
    );
    const initial = a.state.drops;
    assert(initial.length <= 6);
    assert.deepEqual(initial, b.state.drops);
    for (const c of [a, b]) assert(c.inv.every((i) => !i));
    function grab(c, d) {
      const p = c.state.ps.find((q) => q.id === c.id);
      const yaw = Math.atan2(p.x - d.x, p.z - d.z);
      const pitch = Math.atan2(
        d.y - p.y - 1.6,
        Math.hypot(p.x - d.x, p.z - d.z),
      );
      c.send("input", { x: 0, z: 0, yaw, pitch });
      c.send("open", { id: d.id });
    }
    const front = initial.reduce((x, y) => (x.z > y.z ? x : y)),
      back = initial.reduce((x, y) => (x.z < y.z ? x : y));
    grab(a, front);
    grab(a, front);
    grab(b, back);
    await until(
      () =>
        a.inv[0] &&
        b.inv[0] &&
        [a, b].every((c) => c.state.drops.length === initial.length - 2),
    );
    assert.deepEqual(a.inv[0], front.i);
    assert.deepEqual(b.inv[0], back.i);
    assert.deepEqual(a.state.drops, b.state.drops);
    assert(others.every((c) => c.frames >= 90));
    b.ws.close();
    await until(() => a.result);
    assert.equal(a.result.winner, a.room.users[0].name);
    let seed = a.start.seed;
    let c = await join(a.room.id);
    a.send("start");
    await until(() => c.start);
    assert.notEqual(seed, c.start.seed);
    assert.equal(waiting.frames, 0);
    assert.equal(others[0].state.ps.length, 10);
  },
);
