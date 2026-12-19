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
  { timeout: 25000 },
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
    assert.equal(a.state.ps[0].z, 7);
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
    // Use the larger arena to find a spawn facing hand-mineable ground.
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
      let yaw = dir === 1 ? -0.09 : Math.PI + 0.09;
      let input = (z) =>
        c.send("input", { x: 0, z, yaw, pitch: -0.24, sneak: true });
      input(1);
      await until(() => c.state.ps.find((p) => p.id === c.id).z * dir < 4.35);
      input(0);
      c.send("open");
      await until(() => c.chest);
    }
    await Promise.all([approach(a, 1), approach(b, -1)]);
    assert.deepEqual(a.chest, b.chest);
    assert.equal(a.rarity, 3);
    assert.equal(a.chest.length, 6);
    let initial = a.chest,
      first = initial[0];
    const before = [a.inv, b.inv];
    a.send("close");
    await until(() => !a.chest);
    a.send("open");
    await until(() => a.chest);
    assert.deepEqual(a.chest, initial);
    assert.deepEqual([a.inv, b.inv], before);
    // Both sockets request the same stack without waiting for a broadcast.
    for (const c of [a, b]) c.send("quick", { j: 40, chestId: c.chestId });
    await until(() => !a.chest[0] && !b.chest[0]);
    let winners = [a, b].filter(
      (c, j) => JSON.stringify(c.inv) !== JSON.stringify(before[j]),
    );
    assert.equal(winners.length, 1);
    const winner = winners[0],
      j = winner.inv.findIndex((i) => i?.name === first.name);
    assert.deepEqual(winner.inv[j], first);
    winner.send("move", { j, k: 40, chestId: winner.chestId });
    await until(() => a.chest[0] && b.chest[0]);
    assert.deepEqual(a.chest, initial);
    assert.deepEqual(b.chest, initial);
    assert.deepEqual([a.inv, b.inv], before);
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
