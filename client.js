import { glyph } from "./icons.js";
import "@fontsource/press-start-2p/latin-400.css";
import "@fontsource/rajdhani/latin-700.css";
import "./style.css";
import {
  cfg,
  max,
  blocks,
  armor,
  base,
  blockCount,
  biomes,
  border,
  ench,
  foods,
  recipes,
  stats,
  tiers,
  colors,
  weapons,
  count,
} from "./rules.js";
import {
  world,
  move,
  palette,
  dist,
  aimFactor,
  lootTarget,
  key as voxelKey,
} from "./world.js";
import { init, stop, draw, edit, openLid, displayedTargets } from "./render.js";
const $ = (s) => document.querySelector(s),
  ui = $("#ui"),
  hud = $("#hud");
const icons = {
  play: "M4 1h3v2h3v2h3v2h3v2h3v4h-3v2h-3v2h-3v2H7v2H4Z",
  plus: "M9 2h4v7h7v4h-7v7H9v-7H2V9h7Z",
  user: "M6 2h10v10H6ZM4 14h14v2h2v5H2v-5h2Z",
  browse: "M1 3h9v8H1Zm12 2h7v7h-7ZM1 13h9v2h2v6H0v-6h1Zm13 1h6v2h2v5h-8Z",
  book: "M1 3h8v2h1v15H8v-2H1Zm20 0h-8v2h-1v15h2v-2h7Z",
  gear: "M8 1h6v3h3V3h2v5h2v6h-3v5h-4v2H8v-3H4v-4H1V8h3V4h4Zm0 7v6h6V8Z",
};
const icon = (k) =>
  '<svg viewBox="0 0 22 22"><path fill-rule="evenodd" d="' +
  icons[k] +
  '"/></svg>';
let ws,
  id,
  list = [],
  room,
  w,
  state,
  me,
  inv = [],
  hitUntil = 0,
  screen = "home",
  result,
  selected = -1,
  carried = 0,
  heldDirection = 0,
  repeatAt = 0,
  pointerX = 0,
  pointerY = 0,
  watch = 0,
  toastTimer,
  recipe = 0,
  hover = -1,
  remap,
  keys = {},
  pad = {},
  lastPad = {},
  padMode = false,
  mouse = false,
  ctx,
  chat = [],
  lastStep = 0;
let name = localStorage.nameTag || "",
  status = "CONNECTING";
const defaults = {
  mouse: 1,
  pad: 1,
  dead: 0.18,
  invert: false,
  assist: true,
  key: {
    forward: "KeyW",
    back: "KeyS",
    left: "KeyA",
    right: "KeyD",
    jump: "Space",
    sprint: "ControlLeft",
    sneak: "ShiftLeft",
    attack: "Mouse0",
    use: "Mouse2",
    bag: "KeyE",
    open: "KeyF",
    drop: "KeyQ",
    map: "KeyM",
    chat: "KeyT",
    pause: "Escape",
    next: "WheelDown",
    prev: "WheelUp",
    ...Object.fromEntries(
      Array.from({ length: 9 }, (_, i) => [
        "slot" + (i + 1),
        "Digit" + (i + 1),
      ]),
    ),
  },
  buttons: {
    jump: 0,
    sneak: 1,
    open: 2,
    bag: 3,
    prev: 4,
    next: 5,
    use: 6,
    attack: 7,
    map: 8,
    pause: 9,
    sprint: 10,
    drop: 11,
    chat: 12,
  },
};
let prefs =
  JSON.parse(localStorage.controls || "null") || structuredClone(defaults);
function save() {
  localStorage.controls = JSON.stringify(prefs);
}
function say(t) {
  $("#toast").textContent = t;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => ($("#toast").textContent = ""), 3000);
}
function sound(type) {
  if (!ctx || ctx.state !== "running") return;
  let osc = ctx.createOscillator(),
    g = ctx.createGain(),
    t = ctx.currentTime;
  osc.type = "square";
  osc.frequency.value =
    {
      hit: 100,
      confirm: 1020,
      pickup: 670,
      open: 530,
      step: 65,
      mine: 125,
      build: 180,
      eat: 250,
      drink: 400,
      click: 710,
    }[type] || 320;
  osc.frequency.exponentialRampToValueAtTime(45, t + 0.14);
  g.gain.value = 0.045;
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
  osc.connect(g).connect(ctx.destination);
  osc.start();
  osc.stop(t + 0.17);
}
const send = (op, data = {}) => {
  if (ws?.readyState === 1) ws.send(JSON.stringify({ op, ...data }));
  else say("Reconnecting…");
};
function connect() {
  ws = new WebSocket(
    (location.protocol === "https:" ? "wss://" : "ws://") + location.host,
  );
  ws.onopen = () => {
    status = "ONLINE";
    online();
  };
  ws.onclose = () => {
    status = "RECONNECTING";
    reset();
    show("home");
    setTimeout(connect, 1500);
  };
  ws.onmessage = ({ data }) => {
    let m = JSON.parse(data);
    if (m.id) id = m.id;
    if (m.list) {
      list = m.list;
      if (screen === "browse") menu();
    }
    if (m.error) say(m.error);
    if (m.left) {
      reset();
      show("home");
    }
    if (m.room) {
      room = m.room;
      if (!w && !result && screen !== "chat" && screen !== "settings")
        show("lobby");
    }
    if (m.start) {
      hitUntil = 0;
      $("#toast").textContent = "";
      result = null;
      w = world(m.start.n, m.start.seed);
      init(w);
      state = me = null;
      watch = 0;
      show("game");
    }
    if (m.inv) {
      const source = JSON.stringify(at(selected));
      inv = m.inv;
      if (source !== JSON.stringify(at(selected))) selected = -1;
      if (screen === "bag") menu();
    }
    if (m.opened && w) openLid(m.opened);
    if (m.state) {
      state = m.state;
      let p = state.ps.find((q) => q.id === id);
      if (me && p.hp > 0) {
        p.yaw = me.yaw;
        p.pitch = me.pitch;
        if (dist(me, p) < 0.5)
          for (let k of ["x", "z"]) p[k] += (me[k] - p[k]) * 0.35;
      }
      me = p;
      if (!p.hp && screen === "bag") show("game");
    }
    if (m.edit && w) {
      edit(m.edit);
      sound(m.edit[3] ? "build" : "mine");
    }
    if (m.sound === "hit" && m.attacker === id) {
      hitUntil = performance.now() + 230;
      if (me && m.swing != null) me.swing = m.swing;
      sound("confirm");
    } else if (m.sound && (m.sound !== "hit" || m.at === id)) sound(m.sound);
    if (m.chat) {
      chat.unshift(m.chat);
      chat.length = Math.min(4, chat.length);
      say(m.chat);
      if (screen === "lobby") menu();
    }
    if (m.result && w) {
      result = m.result;
      stop();
      state = w = me = null;
      hud.innerHTML = "";
      show("result");
    }
  };
}
function online() {
  if ($(".status")) {
    $(".status").className = "status " + (status === "ONLINE" ? "online" : "");
    $(".status").innerHTML = "<i></i>" + status;
  }
}
function reset() {
  if (w) stop();
  w = room = me = state = result = null;
  inv = [];
  chat = [];
  hud.innerHTML = "";
}
const btn = (a, t, c = "") =>
    '<button class="' + c + '" data-a="' + a + '">' + t + "</button>",
  back = () => btn("back", "Back"),
  panel = (t, body) => "<section><h2>" + t + "</h2>" + body + "</section>";
function show(s) {
  screen = s;
  remap = null;
  selected = hover = -1;
  keys = {};
  if (s !== "game") {
    document.exitPointerLock?.();
    if (w) {
      send("close");
      if (me) send("input", input());
    }
  }
  menu();
  if (s === "game" && !padMode) lock();
}
function lock() {
  if (!document.pointerLockElement)
    document.body.requestPointerLock?.()?.catch(() => {});
}
function menu() {
  let old = document.activeElement?.dataset?.a,
    scroll = $("section")?.scrollTop || 0,
    html = "";
  switch (screen) {
    case "home":
      html =
        '<header><div class="status"></div></header><main><h1>RIFTFALL</h1><div class="subtitle">VOXEL BATTLE ROYALE</div><div class="menu"><label class="field">' +
        icon("user") +
        '<input id="name" placeholder="Enter player name" maxlength="18" autocomplete="off" aria-label="Player name"></label>' +
        btn("play", icon("play") + "PLAY", "gold") +
        btn("create", icon("plus") + "Create Public Lobby") +
        btn("browse", icon("browse") + "Browse Public Lobbies") +
        '<div class="row">' +
        btn("settings", icon("gear") + "Settings") +
        btn("help", icon("book") + "How to Play") +
        "</div></div></main><footer><span>2–10 PLAYERS</span><span>V 1.0</span></footer>";
      break;
    case "create":
      html = panel(
        "Public Lobby",
        '<input id="title" placeholder="Lobby name (optional)" maxlength="26">' +
          btn("host", "Create Lobby", "gold") +
          back(),
      );
      break;
    case "browse":
      html = panel(
        "Public Lobbies",
        (list
          .map((r) =>
            btn(
              "join" + r.id,
              r.name +
                " · " +
                r.host +
                " · " +
                r.size +
                "/10 · " +
                (r.active ? "Playing" : "Waiting"),
            ),
          )
          .join("") || "<p>No public lobbies yet.</p>") +
          btn("create", "Create Public Lobby", "gold") +
          back(),
      );
      break;
    case "lobby": {
      let host = room.users[0].id === id;
      html = panel(
        room.name,
        "<p>" +
          room.users.length +
          "/10 players · " +
          (room.active
            ? "Match in progress · Waiting for next round"
            : "Waiting for host") +
          "</p>" +
          room.users
            .map(
              (u, j) =>
                '<div class="row"><span>' +
                u.name +
                (u.id === id ? " (you)" : "") +
                "</span><b>" +
                (j ? (u.ready ? "Ready" : "Waiting") : "Host") +
                "</b>" +
                (!room.active && host && j ? btn("kick" + u.id, "Kick") : "") +
                "</div>",
            )
            .join("") +
          (room.active
            ? ""
            : host
              ? btn("start", "Start Match", "gold")
              : btn("ready", "Toggle Ready", "gold")) +
          "<small>" +
          chat.join("<br>") +
          '</small><div class="row">' +
          btn("chat", "Chat") +
          btn("leave", "Leave Lobby") +
          "</div>",
      );
      break;
    }
    case "result":
      html = panel(
        result.winner === "Draw" ? "Draw" : result.winner + " wins!",
        result.stats
          .map(
            (p) =>
              "<p>" +
              p.name +
              " · " +
              p.kills +
              " kills · " +
              Math.round(p.damage) +
              " damage · " +
              clock(p.life) +
              "</p>",
          )
          .join("") +
          btn("again", "Return to Lobby", "gold") +
          btn("leave", "Leave"),
      );
      break;
    case "help":
      html = panel(
        "How to Play",
        "<p>Play joins an open lobby or creates one. Gather 2–10 players. The host starts the ten-second countdown.</p><p>Rush the three central chests or search the six biomes. Stay inside the shrinking ring and be the last survivor.</p><p><b>WASD</b> move · <b>Ctrl</b> sprint · <b>Shift</b> sneak · <b>Space</b> jump, swim or climb · <b>M</b> map</p><p><b>Left click</b> strike or hold to mine. Wait for the charge bar. <b>Right click</b> use, equip or build. Hold and release to shoot or throw a trident.</p><p><b>F</b> open chest or collect targeted loot · <b>E</b> inventory and crafting · <b>Q</b> drop · <b>1–9</b> or wheel to select · <b>T</b> chat · <b>Esc</b> settings</p><p>Shift-click to transfer. Select a book or kit and then its target. Right-click a stack to split. Carry up to five building blocks.</p><p>Controller uses both sticks, D-pad to navigate, A to confirm, B to return, LB to transfer, RT to split, R3 to drop. See Settings to remap.</p>" +
          back(),
      );
      break;
    case "settings":
      html = panel(
        "Settings",
        btn("back", w ? "Resume" : "Back", "gold") +
          ["mouse", "pad", "dead"]
            .map(
              (k, i) =>
                '<label class="row"><span>' +
                ["Mouse sensitivity", "Controller sensitivity", "Deadzone"][i] +
                '</span><input type="range" data-pref="' +
                k +
                '" value="' +
                prefs[k] +
                '" min="0.05" step=".05" max="' +
                (i === 2 ? 0.8 : 3) +
                '"></label>',
            )
            .join("") +
          btn(
            "assist",
            "Controller aim slowdown · " +
              (prefs.assist === false ? "Off" : "5%"),
          ) +
          btn("invert", "Invert Y · " + (prefs.invert ? "On" : "Off")) +
          btn("defaults", "Reset Controls") +
          (w ? btn("leave", "Leave Match") : "") +
          "<p>Action · Keyboard / Mouse · Controller</p>" +
          Object.keys(prefs.key)
            .map(
              (k) =>
                '<div class="row"><span>' +
                k +
                "</span>" +
                ["key", "buttons"]
                  .map((t) =>
                    prefs[t][k] != null
                      ? btn(
                          "bind:" + t + ":" + k,
                          remap?.join(":") === t + ":" + k
                            ? "Press…"
                            : prefs[t][k],
                        )
                      : "<span></span>",
                  )
                  .join("") +
                "</div>",
            )
            .join("") +
          back(),
      );
      break;
    case "bag":
      html = bag();
      break;
    case "map":
      html =
        '<div class="center"><canvas id="map" width="480" height="480"></canvas>' +
        btn("back", "Close Map") +
        "</div>";
      break;
    case "chat":
      html = panel(
        "Chat",
        '<input id="msg" maxlength="100" placeholder="Message lobby">' +
          btn("send", "Send", "gold") +
          back(),
      );
      break;
  }
  ui.innerHTML = html;
  online();
  if ($("#name")) $("#name").value = name;
  if ($("#msg")) $("#msg").focus();
  if ($("section")) $("section").scrollTop = scroll;
  if (screen === "bag" && padMode && !old) $('[data-a="slot36"]')?.focus();
  if (screen === "bag" && selected >= 0 && !padMode) positionCursor();
  if (screen === "bag" && !padMode) {
    const target = document.elementFromPoint(pointerX, pointerY);
    if (target?.closest(".slot")) ui.onmouseover({ target });
  }
  if (old && padMode) document.querySelector('[data-a="' + old + '"]')?.focus();
  if (screen === "map" && me) paintMap();
}
function backTo() {
  return w ? "game" : result ? "result" : room ? "lobby" : "home";
}
function action(a) {
  if (!a) return;
  if (a === "recipes") return;
  if (a.startsWith("slot")) return choose(+a.slice(4));
  if (a.startsWith("bind:")) {
    remap = a.split(":").slice(1);
    menu();
    return;
  }
  if (a.startsWith("join")) return send("join", { id: +a.slice(4), name });
  if (a.startsWith("kick")) return send("kick", { id: +a.slice(4) });
  switch (a) {
    case "play": {
      let r = list.find((r) => !r.active && r.size < 10);
      send(r ? "join" : "create", { name, id: r?.id });
      break;
    }
    case "host":
      send("create", { name, title: $("#title").value });
      break;
    case "start":
      if (room.users.length < 2) say("Waiting for a second player");
      else send(a);
      break;
    case "ready":
    case "leave":
      send(a);
      break;
    case "again":
      result = null;
      show("lobby");
      break;
    case "send":
      send("chat", { text: $("#msg").value });
      show(backTo());
      break;
    case "back":
      show(backTo());
      break;
    case "assist":
      prefs.assist = prefs.assist === false;
      save();
      menu();
      break;
    case "invert":
      prefs.invert = !prefs.invert;
      save();
      menu();
      break;
    case "defaults":
      prefs = structuredClone(defaults);
      remap = null;
      save();
      menu();
      break;
    case "craft":
      send("craft", { j: recipe });
      break;
    case "quick":
      if (selected >= 0) quick(selected);
      selected = -1;
      break;
    default:
      show(a);
  }
}
function bind(t, value) {
  let [, k] = remap,
    other = Object.keys(prefs[t]).find((j) => prefs[t][j] === value);
  if (other && other !== k) {
    prefs[t][other] = prefs[t][k];
    say("Conflict resolved · swapped with " + other);
  }
  prefs[t][k] = value;
  remap = null;
  save();
  menu();
}
ui.oninput = (e) => {
  let t = e.target;
  if (t.id === "name") localStorage.nameTag = name = t.value;
  if (t.dataset.pref) {
    prefs[t.dataset.pref] = +t.value;
    save();
  }
  if (t.id === "recipe") recipe = +t.value;
};
ui.onclick = (e) => {
  let a = e.target.closest("button")?.dataset.a;
  if (a) {
    if (e.shiftKey && a.startsWith("slot")) quick(+a.slice(4));
    else action(a);
  }
};
const label = (i) =>
  i
    ? (i.t != null ? tiers[i.t] + " " : "") +
      (i.kit
        ? tiers[i.kit] + " kit"
        : i.book
          ? i.book + " " + ["", "I", "II", "III"][i.l]
          : i.name)
    : "";
const at = (j) => inv[j];
function slot(j, hot = false) {
  let i = at(j);
  if (!hot && j === selected && i)
    i = i.n > carried ? { ...i, n: i.n - carried } : null;
  let b = base(i),
    sym = i ? glyph(i, b, foods[b], colors[i.t]) : "";
  return (
    '<button draggable="' +
    !!i +
    '" data-a="slot' +
    j +
    '" class="slot ' +
    ((hot ? me.slot : selected) === j ? "selected " : "") +
    (i?.e || i?.book ? "glow" : "") +
    '">' +
    (i
      ? "<em>" +
        sym +
        "</em>" +
        i.name +
        "<span>" +
        (i.n > 1 || (!hot && max(i) > 1) ? i.n : "") +
        "</span>"
      : j < 9
        ? j + 1
        : armor[j - 36] || "") +
    "</button>"
  );
}
const grid = (start, n) =>
  '<div class="grid">' +
  Array.from({ length: n }, (_, j) => slot(j + start)).join("") +
  "</div>";
function bag() {
  const held = at(selected);
  const cursor = held
    ? '<div id="carried" class="' +
      (padMode ? "controller" : "") +
      '">' +
      glyph(held, base(held), foods[held.name], colors[held.t]) +
      " " +
      label(held) +
      " ×" +
      carried +
      "</div>"
    : "";
  return (
    cursor +
    '<section class="bag">' +
    (padMode
      ? '<div class="padHelp">D-pad / stick · Navigate &nbsp; A · Pick / place / apply &nbsp; B · Close<br>RT · Split / one &nbsp; LB · Equip / transfer &nbsp; R3 · Drop<br>RB · Recipes &nbsp; ← → · Choose &nbsp; A · Craft</div>'
      : "") +
    "Armor · " +
    blockCount(inv) +
    "/5 blocks" +
    grid(36, 4) +
    grid(9, 27) +
    grid(0, 9) +
    '<div id="tip">Select a kit or book, then equipment.</div><div class="row"><select id="recipe" data-a="recipes">' +
    recipes
      .map(
        ([i, c], j) =>
          "<option " +
          (recipe === j ? "selected" : "") +
          ' value="' +
          j +
          '">' +
          label(i) +
          (i.n > 1 ? " ×" + i.n : "") +
          " · " +
          Object.entries(c)
            .map(([k, n]) => k + " " + count(inv, k) + "/" + n)
            .join(", ") +
          "</option>",
      )
      .join("") +
    "</select>" +
    btn("craft", "Craft", "gold") +
    '</div><div class="row">' +
    btn("quick", "Transfer selected") +
    btn("back", "Close") +
    "</div></section>"
  );
}
// The cursor previews the selected quantity. The server commits source and
// destination together on placement, so cancellation cannot lose or duplicate loot.
function positionCursor() {
  const el = $("#carried");
  if (el && !padMode) {
    el.style.left =
      Math.max(0, Math.min(pointerX + 14, innerWidth - el.offsetWidth)) + "px";
    el.style.top =
      Math.max(0, Math.min(pointerY + 14, innerHeight - el.offsetHeight)) +
      "px";
  }
}
function quick(j) {
  if (!at(j)) return;
  send("quick", { j, expected: JSON.stringify(at(j)) });
  selected = -1;
  menu();
}
function choose(j, right = false) {
  const i = at(selected),
    y = at(j);
  if (!i) {
    if (!y) return;
    selected = j;
    carried = right ? Math.ceil(y.n / 2) : y.n;
  } else if (selected === j) {
    if (!right || --carried <= 0) selected = -1;
  } else {
    let amount = right ? 1 : carried;
    if (y && y.name === i.name && max(i) > 1)
      amount = Math.min(amount, max(i) - y.n);
    else if (y && (right || amount < i.n)) return;
    if (amount <= 0) {
      say("No space for this stack");
      return;
    }
    send("move", {
      j: selected,
      k: j,
      amount,
      single: right,
      target: JSON.stringify(y ?? null),
      expected: JSON.stringify(i),
    });
    carried -= amount;
    if (carried <= 0) selected = -1;
    else i.n -= amount;
  }
  menu();
}
const slotId = (e) => {
  let a = e.target.closest("button")?.dataset.a;
  return a?.startsWith("slot") ? +a.slice(4) : -1;
};
ui.onmouseover = ui.onfocusin = (e) => {
  hover = slotId(e);
  let i = at(hover);
  if (!$("#tip")) return;
  if (!i) {
    $("#tip").textContent = "";
    return;
  }
  let s = stats(i),
    ref = inv[me.slot],
    b = base(i);
  $("#tip").textContent =
    label(i) +
    " ×" +
    i.n +
    details(i) +
    (weapons[b]
      ? " · " +
        (s.d * cfg.pvpDamage).toFixed(2) +
        " dmg vs " +
        (stats(ref).d * cfg.pvpDamage).toFixed(2) +
        " held · " +
        s.c.toFixed(2) +
        "s · reach " +
        s.r
      : armor.includes(b)
        ? " · Equipped " + (label(inv[36 + armor.indexOf(b)]) || "none")
        : "") +
    Object.entries(i.book ? { [i.book]: i.l } : i.e || {})
      .map(
        ([k, v]) =>
          " · " + k + " " + ["", "I", "II", "III"][v] + " " + ench[k][1],
      )
      .join("");
};
function details(i) {
  const b = base(i),
    effect = {
      "Sand Bomb": "Obscures vision",
      "Golden Apple": "Temporary bonus hearts",
      "Desert Blade": "Faster strikes",
      "Poison Dart": "Poisons on impact",
      "Healing Fruit": "Rapid healing",
      "Vine Whip": "Extended melee reach",
      "Water Boots": "Faster swimming",
      "Ocean Pearl": "Short teleport",
      "Tidal Trident": "Bonus damage in water",
      "Wind Feather": "Speed boost",
      "Hearty Bread": "Fills hunger",
      "Hunter's Bow": "Charges faster",
      "Frost Bomb": "Slows enemies nearby",
      "Ice Boots": "Freezes water underfoot",
      "Frost Axe": "Slows on hit",
      "Grappling Hook": "Pull toward a block",
      "Stone Skin Potion": "Reduces incoming damage",
      "Mountain Hammer": "Increased knockback",
      "Regeneration Potion": "Restores 8 HP over 10s",
    }[i.name];
  let extra = effect ? " · " + effect : "";
  if (foods[b]) {
    const [time, food, hp, fx, duration] = foods[b];
    extra +=
      " · " +
      time +
      "s use" +
      (food ? " · +" + food + " hunger" : "") +
      (hp ? " · +" + hp + " HP" : "") +
      (fx ? " · " + duration + "s effect" : "");
  }
  if (armor.includes(b))
    extra +=
      " · " +
      (
        (1 + i.t) *
        [0.8, 1.4, 1.1, 0.7][armor.indexOf(b)] *
        cfg.armor *
        100
      ).toFixed(1) +
      "% armor";
  if (["Shovel", "Pickaxe", "Shears", "Axe"].includes(b))
    extra += " · " + (0.85 / (1 + 0.38 * i.t)).toFixed(2) + "s mining";
  if (i.kit) extra += " · Upgrades " + tiers[i.kit - 1] + " equipment";
  if (blocks.includes(i.name)) extra += " · Placeable";
  return extra;
}
ui.ondragstart = (e) => {
  selected = slotId(e);
  carried = at(selected)?.n || 0;
  e.dataTransfer.setData("text/plain", selected);
};
ui.ondragover = (e) => e.preventDefault();
ui.ondrop = (e) => {
  e.preventDefault();
  let j = slotId(e);
  if (j >= 0) choose(j);
};
window.oncontextmenu = (e) => {
  e.preventDefault();
  let j = slotId(e);
  if (screen === "bag" && j >= 0) choose(j, true);
};
function paintMap() {
  let g = $("#map").getContext("2d"),
    s = 240 / w.R;
  for (let x = -w.R; x < w.R; x++)
    for (let z = -w.R; z < w.R; z++) {
      let y = w.height(x, z);
      if (!y) continue;
      let b = w.biome(x + 0.5, z + 0.5);
      g.fillStyle = "#" + palette[b === 2 && y < 13 ? 8 : w.get(x, y, z)];
      g.fillRect(240 + x * s, 240 + z * s, s + 1, s + 1);
    }
  g.font = "bold 15px sans-serif";
  g.textAlign = "center";
  for (let j = 0; j < 6; j++) {
    let a = (j * Math.PI) / 3;
    g.strokeStyle = "#1f203a88";
    g.beginPath();
    g.moveTo(240, 240);
    g.lineTo(240 + 240 * Math.cos(a), 240 + 240 * Math.sin(a));
    g.stroke();
    a += Math.PI / 6;
    g.fillStyle = "#251a37";
    g.fillText(
      biomes[w.order[j]],
      240 + 157 * Math.cos(a),
      240 + 157 * Math.sin(a),
    );
  }
  for (let r of [w.R, border(w.n, state.time).radius]) {
    g.strokeStyle = r === w.R ? "white" : "#ff36eb";
    g.lineWidth = 3;
    g.beginPath();
    g.arc(240, 240, s * r, 0, 7);
    g.stroke();
  }
  g.fillStyle = "#ffda5e";
  g.fillRect(233, 233, 14, 14);
  g.fillStyle = "#171025";
  g.fillText("Cornucopia", 240, 225);
  g.beginPath();
  g.arc(240 + s * me.x, 240 + s * me.z, 5, 0, 7);
  g.fillStyle = "white";
  g.strokeStyle = "black";
  g.stroke();
  g.fill();
}
const clock = (t) =>
  Math.floor(Math.max(0, t) / 60) +
  ":" +
  String(Math.floor(Math.max(0, t) % 60)).padStart(2, "0");
let previous = "";
function overlay(p, h, alive) {
  const drop = lootTarget(w, p, state.drops),
    i = drop?.i;
  const prompt = padMode
    ? prefs.buttons.open === 2
      ? "X / □"
      : "Button " + prefs.buttons.open
    : prefs.key.open.replace("Key", "");
  const itemText = i
    ? label(i) +
      " ×" +
      i.n +
      Object.entries(i.e || {})
        .map(([k, v]) => " · " + k + " " + ["", "I", "II", "III"][v])
        .join("")
    : "";

  let t = state.time,
    out = Math.hypot(p.x, p.z) - border(w.n, t).radius;
  let msg =
    t < 0
      ? "Prepare · " + Math.ceil(-t)
      : !me.hp
        ? "Spectating " + p.name + " · Click to cycle"
        : out >= 0
          ? "OUTSIDE BORDER · " + Math.ceil(out) + " m"
          : drop
            ? prompt + " · Take " + itemText
            : h.id >= 20 && !w.opened.has(voxelKey(h.x, h.y, h.z))
              ? prompt + " · Open chest"
              : !document.pointerLockElement && !padMode
                ? "Click to capture mouse"
                : "";
  let progress = p.mine
    ? 1 - p.mine.left
    : p.eat
      ? 1 - p.eat.left / foods[p.eat.name][0]
      : p.charge != null
        ? (t - p.charge) / stats(p.hand).c
        : 1 - p.cool / p.period;
  let html =
    (performance.now() < hitUntil ? '<div class="hitMarker">×</div>' : "") +
    '<header><div class="strip">' +
    alive.length +
    " alive &nbsp; " +
    p.kills +
    " kills &nbsp; " +
    clock(t) +
    '</div><div class="strip">' +
    state.feed.join("<br>") +
    '</div></header><div id="cross">+<progress value="' +
    progress +
    '"></progress></div><div class="pixel" style="margin-bottom:130px">' +
    msg +
    '</div><footer class="center">' +
    Object.entries(p.fx)
      .map(([k, v]) => k + " " + Math.ceil(v) + "s")
      .join(" · ") +
    (p.air < 10 ? " Air " + Math.ceil(p.air) : "") +
    "<br>" +
    label(p.hand) +
    (p.eat ? " · Consuming" : p.mine ? " · Mining" : "") +
    '<div class="row strip"><span style="color:#ff6675">' +
    "♥".repeat(Math.ceil(p.hp / 2)) +
    " " +
    Math.ceil(p.hp) +
    (p.bonus ? " +" + Math.ceil(p.bonus) : "") +
    "</span><span>Armor " +
    Math.round(p.def * 100) +
    "% · " +
    blockCount(inv) +
    '/5</span><span style="color:#ffba52">' +
    "◆".repeat(Math.ceil(p.food / 2)) +
    " " +
    Math.ceil(p.food) +
    '</span></div><div class="grid">' +
    Array.from({ length: 9 }, (_, j) => slot(j, true)).join("") +
    "</div></footer>";
  if (previous !== html || !hud.innerHTML) {
    hud.innerHTML = html;
    previous = html;
  }
}
function control(k, on) {
  if (!k) return;
  keys[k] = on;
  if (!on) {
    if (w && k === "attack") send("release");
    if (w && me && k === "use" && screen === "game") {
      send("input", input());
      send("fire");
    }
    return;
  }
  if (screen === "bag" && hover >= 0 && k.startsWith("slot")) {
    send("move", {
      j: hover,
      k: +k.slice(4) - 1,
      expected: JSON.stringify(at(hover)),
    });
    selected = -1;
    return;
  }
  if (screen === "bag" && k === "drop" && hover >= 0) {
    send("drop", { j: hover });
    return;
  }
  if (screen !== "game") {
    if (k === "pause" || (k === screen && w)) show(backTo());
    else if (k === "chat" && screen === "lobby") show("chat");
    return;
  }
  if (!me) return;
  if (["bag", "map", "chat", "pause"].includes(k)) {
    show(k === "pause" ? "settings" : k);
    return;
  }
  if (!me.hp) {
    if (["next", "attack", "prev"].includes(k)) watch++;
    return;
  }
  if (k === "attack" || k === "open" || k === "use") {
    send("input", input());
    send(k, k === "open" ? { id: lootTarget(w, me, state.drops)?.id } : {});
    if (k === "use" && foods[me.hand?.name])
      sound(me.hand.name.includes("Potion") ? "drink" : "eat");
  }
  if (k === "drop") send("drop", { j: me.slot });
  if (k.startsWith("slot") || k === "next" || k === "prev") {
    let j = k.startsWith("slot")
      ? +k.slice(4) - 1
      : (me.slot + (k === "next" ? 1 : 8)) % 9;
    send("slot", { j });
    me.slot = j;
  }
}
function key(code, on) {
  if (remap) {
    if (on && remap[0] === "key") bind("key", code);
    return;
  }
  let k = Object.keys(prefs.key).find((k) => prefs.key[k] === code);
  control(k, on);
}
window.onkeydown = (e) => {
  padMode = false;
  if (e.repeat) return;
  if (remap) {
    e.preventDefault();
    key(e.code, true);
    return;
  }
  if (screen === "chat" || screen === "create") {
    if (e.code === "Enter") action(screen === "chat" ? "send" : "host");
    if (e.code === "Escape") show(backTo());
    return;
  }
  if (["game", "bag", "map"].includes(screen) && e.target.tagName !== "SELECT")
    e.preventDefault();
  if (w || room || screen === "settings" || e.code === "Escape") {
    if (
      screen === "settings" &&
      e.code !== "Escape" &&
      e.code !== prefs.key.pause
    )
      return;
    key(e.code, true);
  }
};
window.onkeyup = (e) => key(e.code, false);
window.onmousedown = (e) => {
  padMode = false;
  if (!ctx) ctx = new AudioContext();
  ctx.resume();
  if (remap?.[0] === "key") {
    bind("key", "Mouse" + e.button);
    e.preventDefault();
    return;
  }
  if (screen !== "game") {
    sound("click");
    return;
  }
  if (!document.pointerLockElement) {
    lock();
    return;
  }
  key("Mouse" + e.button, true);
};
window.onmouseup = (e) => {
  if (screen === "game") key("Mouse" + e.button, false);
};
window.onwheel = (e) => {
  if (screen === "game" || remap) {
    let c = e.deltaY > 0 ? "WheelDown" : "WheelUp";
    key(c, true);
    key(c, false);
  }
};
window.onblur = () => {
  keys = {};
  if (w) send("close");
};
// Esc can release pointer lock after an inventory has already closed.
// Only an explicit pause input should open Settings.
document.onpointerlockchange = () => {
  if (!document.pointerLockElement && screen === "game" && !padMode) {
    keys = {};
    send("release");
  }
};
function look(x, y) {
  if (!me || !me.hp) return;
  me.yaw -= x;
  me.pitch = Math.max(
    -1.56,
    Math.min(1.56, me.pitch + y * (prefs.invert ? 1 : -1)),
  );
}
window.onmousemove = (e) => {
  pointerX = e.clientX;
  pointerY = e.clientY;
  if (selected >= 0) positionCursor();
  if (screen === "game" && document.pointerLockElement)
    look(e.movementX * 0.002 * prefs.mouse, e.movementY * 0.002 * prefs.mouse);
};
function navigate(j) {
  let a = [...ui.querySelectorAll("button,input,select")],
    t = document.activeElement,
    i = a.indexOf(t);
  if (j === 0) {
    if (t?.id === "recipe") action("craft");
    else if (t?.tagName === "BUTTON") t.click();
    else a.find((x) => x.tagName === "BUTTON")?.click();
    return;
  }
  if (j === 1) {
    show(backTo());
    return;
  }
  const focused = slotId({ target: t });
  if (screen === "bag" && j === 5) {
    $("#recipe").focus();
    return;
  }
  if (screen === "bag" && j === 7 && focused >= 0) {
    choose(focused, true);
    return;
  }
  if (screen === "bag" && j === 11 && focused >= 0) {
    selected = -1;
    send("drop", { j: focused });
    menu();
    return;
  }
  if ((j === 4 || j === 2) && focused >= 0) {
    quick(focused);
    return;
  }
  if (j < 12 || j > 15) return;
  let dir = j === 12 || j === 14 ? -1 : 1;
  if (j >= 14 && t?.tagName === "SELECT") {
    t.selectedIndex = Math.max(
      0,
      Math.min(t.options.length - 1, t.selectedIndex + dir),
    );
    recipe = t.selectedIndex;
    return;
  }
  if (j >= 14 && t?.type === "range") {
    t.value = +t.value + dir * 0.05;
    t.dispatchEvent(new Event("input", { bubbles: true }));
    return;
  }
  if (screen === "bag" && i >= 0) {
    // Row lengths differ between armor, storage, recipes and action buttons.
    const rows = [
      [0, 1, 2, 3],
      ...[4, 13, 22, 31].map((first) =>
        Array.from({ length: 9 }, (_, k) => first + k),
      ),
      [40, 41],
      [42, 43],
    ];
    const r = rows.findIndex((row) => row.includes(i));
    if (r >= 0) {
      const column = rows[r].indexOf(i);
      const row = rows[(r + (j < 14 ? dir : 0) + rows.length) % rows.length];
      const col =
        j < 14
          ? Math.min(row.length - 1, column)
          : (column + dir + row.length) % row.length;
      a[row[col]]?.focus();
      return;
    }
  }
  let step = j < 14 && t?.classList.contains("slot") ? 9 : 1;
  let next = i + dir * step;
  if (next < 0 || next >= a.length) next = i + dir;
  a[i < 0 ? 0 : (next + a.length) % a.length]?.focus();
}
function gamepad(dt) {
  let g = Array.from(navigator.getGamepads?.() || []).find(Boolean);
  if (!g) {
    if (padMode) {
      keys = {};
      lastPad = {};
      padMode = false;
    }
    pad = {};
    return;
  }
  let [x, z, a, b] = g.axes.map((x) => (Math.abs(x) > prefs.dead ? x : 0));
  pad = screen === "game" ? { x, z: -z } : {};
  if (screen === "bag") {
    let direction = [12, 13, 14, 15].find((j) => g.buttons[j]?.pressed);
    if (!direction && Math.max(Math.abs(x), Math.abs(z)) > 0.55)
      direction =
        Math.abs(x) > Math.abs(z) ? (x > 0 ? 15 : 14) : z > 0 ? 13 : 12;
    const now = performance.now();
    if (direction && (heldDirection !== direction || now >= repeatAt)) {
      if (!padMode) {
        padMode = true;
        menu();
      }
      navigate(direction);
      repeatAt = now + (direction === heldDirection ? 160 : 360);
    }
    heldDirection = direction;
  } else heldDirection = 0;
  if (screen === "game" && (x || z || a || b)) {
    padMode = true;
    if ((a || b) && me && me.hp) {
      const scale =
        dt *
        3 *
        prefs.pad *
        aimFactor(w, me, displayedTargets(state, me), prefs.assist !== false);
      look(a * scale, b * scale);
    }
  }
  g.buttons.forEach(({ pressed }, j) => {
    if (!!lastPad[j] === pressed) return;
    lastPad[j] = pressed;
    if (screen === "bag" && j >= 12 && j <= 15) return;
    if (pressed) {
      ctx ??= new AudioContext();
      if (ctx.state !== "running") ctx.resume();
    }
    padMode = true;
    if (remap?.[0] === "buttons" && pressed) {
      bind("buttons", j);
      return;
    }
    let k = Object.keys(prefs.buttons).find((k) => prefs.buttons[k] === j);
    if (screen === "bag" && pressed) {
      if (j === 3 || j === 9) show("game");
      else navigate(j);
    } else if (screen === "game" || !pressed) control(k, pressed);
    else if (k === "pause" || k === screen) show(backTo());
    else navigate(j);
  });
}
function input() {
  let active = screen === "game" && me?.hp > 0,
    val = (k) => (keys[k] ? 1 : 0);
  return {
    x: active ? pad.x || val("right") - val("left") : 0,
    z: active ? pad.z || val("forward") - val("back") : 0,
    yaw: me.yaw,
    pitch: me.pitch,
    sprint: active && keys.sprint,
    sneak: active && keys.sneak,
    jump: active && keys.jump,
  };
}
setInterval(() => {
  if (w && me && me.hp) {
    send("input", input());
    if (keys.attack && !me.mine && me.cool <= 0 && screen === "game")
      send("attack");
    if (screen === "map" && me) paintMap();
  }
}, 50);
let last = performance.now();
function frame(now) {
  let dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  gamepad(dt);
  if (state && me) {
    let alive = state.ps.filter((q) => q.hp > 0),
      p = me.hp ? me : alive[watch % alive.length];
    if (p) {
      let u = input();
      if (me.hp && state.time >= 0) {
        move(w, me, u, dt);
        if (me.ground && (u.x || u.z) && now - lastStep > 360) {
          sound("step");
          lastStep = now;
        }
      }
      let h = draw(state, p, dt);
      if (screen === "game") overlay(p, h, alive);
      else hud.innerHTML = "";
    }
  }
  requestAnimationFrame(frame);
}
menu();
connect();
requestAnimationFrame(frame);
