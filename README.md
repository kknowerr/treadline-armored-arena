# Treadline online duel

Two players share one room. Choose Soldier or Tesla, create a room, and send the invite link. Your opponent opens it, chooses a tank and clicks **Join room**. A four-character code also works when both players open the same host.

## Host on a desktop

Install Node.js 20 or later. From the repository directory run:

```sh
npm ci
npm start
```

Open the address printed by the host. For two computers on the same Wi-Fi, both should use the printed **LAN** address so invitation links point to the desktop. The game uses one HTTP port for the page and the WebSocket connection. The default port is 3000. Set `PORT` or `HOST` to override it.

For an internet playtest with Cloudflare's `cloudflared` installed, run this in a second terminal:

```sh
cloudflared tunnel --url http://127.0.0.1:3000
```

Open the generated HTTPS address **before creating the room** so your invite contains the public address. Keep the desktop awake and both processes running. Stopping the tunnel closes that public route. Restarting a quick tunnel gives it a new address.

## Existing web service

The build runs as a single Node web service with WebSocket upgrades on `/play`. Set the build command to `npm ci`, the start command to `npm start`, the root to the repository root, and the health check path to `/healthz`. The host honors the platform's `PORT`. Use one running instance because room and seat state live in memory. A server restart clears rooms. GitHub carries the source; the Node process hosts the duel.

## Playtest

WASD moves. Move the mouse or swipe the trackpad to aim. Click the field to capture the pointer and hold left-click to fire. Esc releases it. The HUD shows the active class's ability controls and the measured round-trip ping. Refresh or reconnect in the same tab within 30 seconds to reclaim a reserved seat. Leave duel releases the seat immediately.

The host simulates at 60 steps per second and sends snapshots at 20 per second during play. The browser predicts its own movement, replays unacknowledged inputs after corrections, and interpolates the opponent and projectiles. The host handles hits, health and respawns. The provisional primary-fire curve gives full damage for the first 240 units of projectile travel, tapering to half at 900 units.

Run `npm test` for the network and combat checks. The earlier farming and shop sandbox remains available in `Treadline.html` and through `node server.cjs`. The five proposed classes, terrain interactions, shop progression and balance pass are future work for the online duel.
