# Riftfall

A first-person browser voxel battle royale for 2–10 human players per public lobby. Matches run in memory on one authoritative Node.js server. The original sunset menu illustration is AI-generated. The game builds its voxel atlas and models locally.

## Run

Use Node.js 22 or later and npm. From the checkout run

```sh
npm ci
npm run build
npm start
```

Visit the site on port 3000. Set PORT to change the port. The service binds to 0.0.0.0 and serves the client and WebSockets on the same origin. No API keys or database are required. Use a desktop browser with WebGL 2 and pointer lock enabled. For development, `npm run dev` bundles the frontend and starts the server. Restart it after changes. Run `npm test` for the simulation and live socket tests. The network suite opens a temporary server on an ephemeral port and plays through the countdown.

## Play

Enter a name. **Play** fills a waiting lobby or creates one. You can also create a named public lobby or browse active and waiting rooms. Use a second tab or another device to join. The first player hosts. Ready indicators are optional. The host can kick players before starting. Click the game to capture the mouse if necessary.

Every arena spans 320 blocks and contains 193 chests. Players start 21 blocks from the center. After ten seconds, compete for the three central chests or explore the six sectors. Stay inside the magenta border. The map shows your location and the Cornucopia. Players outside the border take damage even after the ring closes. The last survivor wins. A simultaneous wipe is a draw. Eliminated players can cycle through survivors with attack or the hotbar cycle controls. Leaving or losing the connection forfeits your life. Rejoining an active lobby puts you in the waiting room. After the results screen return to the lobby to start a new map.

| Action                      | Keyboard and mouse    | Standard gamepad           |
| --------------------------- | --------------------- | -------------------------- |
| Move and aim                | WASD and mouse        | Left and right sticks      |
| Jump, climb or swim up      | Space                 | A / Cross                  |
| Sprint, sneak               | Left Ctrl, Left Shift | L3, B / Circle             |
| Strike, hold to mine        | Left mouse            | Right trigger              |
| Use, build, equip or charge | Right mouse           | Left trigger               |
| Select                      | 1–9 or wheel          | Bumpers                    |
| Open chest / pick up loot   | F                     | X / Square                 |
| Inventory                   | E                     | Y / Triangle               |
| Drop one                    | Q                     | R3                         |
| Map                         | M                     | View / Share               |
| Chat                        | T                     | D-pad up, keyboard to type |
| Settings                    | Esc                   | Menu / Options             |

Settings persist in this browser. Rebinding to an occupied input swaps the two bindings. In menus use the D-pad or left stick, A to confirm and B to go back. In the crafting selector use left and right to change recipes. Use LB / L1 to quick-transfer from a focused slot and RT / R2 to split or place one. Press R3 to drop an item and RB to select recipes. Use A to craft or apply a selected upgrade kit. Settings lets you disable the 5% controller aiming slowdown.

Wait for the attack meter to fill. Hold and release use for bows, crossbows and tridents. Crossbows require a full charge. Recover thrown tridents with the interact button. Use a pickaxe on rock, shears on foliage, a shovel on soft ground and an axe on wood. Dirt drops nothing. Wood can yield timber for crafting. Rock can yield cobblestone for crafting or placement. The five-block carry limit is separate from crafting materials. The center is protected.

Aim at a chest within five blocks and press F or X / Square to scatter its loot. Aim at an individual drop and press the same button to collect it. Anyone can collect remaining loot. Chests never refill.

Press E to manage your inventory. Click a stack and then a destination or drag between slots. Right-click the source to take half and right-click a destination to place one. Items stay at the source until placement, so closing cancels any unplaced selection. The match continues while you browse. Shift-click for quick transfer. Hover and press a number to exchange with a hotbar slot. Select an upgrade kit and then a compatible item to apply it. Kits preserve enchantments. Sticks drop in stacks of 2–5 and do not count toward the building limit. Choose a recipe in the inventory and click Craft when you have the listed materials. Timber and cobblestone are crafting ingredients. Wood blocks and cobble blocks are for placement.

## Deploy on Railway

1. Create a Railway project from this GitHub repository and select the main branch and repository root.
2. Use one Railpack service with one replica. The included railway.json sets the build to `npm run build`, the start command to `npm start`, and the health check to `/health`. Railway supplies PORT. Allow npm dependency installation.
3. Generate a public domain under Networking. Use HTTPS. The game automatically connects over WSS. No separate socket service or client IP configuration is needed.
4. Verify that GET /health returns ok, then open the public domain in two browsers and play a match.

Redeployments and process restarts end current matches. Horizontal replicas require shared matchmaking and routing before use. Lobby names and player names are public display labels, not authenticated accounts. Use platform traffic limits and monitoring before advertising an open server.

## Code

- rules.js contains equipment data, crafting, enchantments, item limits and loot tables.
- world.js generates deterministic terrain from the match seed and implements collision and movement shared by the server and client.
- match.js owns match state, ray tests, inventory mutations, projectiles and damage.
- server.js manages HTTP, WebSockets, public rooms, the 20 Hz simulation and 10 Hz snapshots. World edits are discrete events. The server broadcasts chest openings, includes nearby drops in snapshots and sends inventory updates on change.
- render.js creates culled chunk meshes, first-person equipment, avatars and effects. client.js handles prediction, menus, HUD and input.

### Optional browser check

With Python Playwright and Chromium at `/usr/bin/chromium`, run `python3 checks/browser.py` against a fresh local instance on port 3000 with no other lobbies. This uses a simulated standard gamepad, a headless WebGL browser and a second WebSocket participant.
