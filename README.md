# Treadline online duel

Two players share one room. Choose one of seven tanks, create a room, and send the invite link. Your opponent opens it, chooses a tank and clicks **Join room**. A four-character code also works when both players open the same host.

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

Open the generated HTTPS address **before creating the room** so your invite contains the public address. Keep the host computer awake and both processes running. Stopping the tunnel closes that public route. Restarting a quick tunnel gives it a new address.

## Existing web service

The build runs as a single Node web service with WebSocket upgrades on `/play`. Set the build command to `npm ci`, the start command to `npm start`, the root to the repository root, and the health check path to `/healthz`. The host honors the platform's `PORT`. Use one running instance because room and seat state live in memory. A server restart clears rooms. GitHub carries the source; the Node process hosts the duel.

## Play a match

In **Round duel**, the first player to win five rounds wins the match. Each round pays 3 credits for a win and 1 for a loss. Between rounds, buy an upgrade or save your credits, then select **Ready for next round**. Both players must be ready. A Common upgrade costs 2 credits, Uncommon 5, Rare 8 and Legendary 12. Four wins can fund a Legendary before the deciding round. Items apply for the rest of that match. A rematch resets both inventories and balances.

**Relay hunt** uses the same rounds and shop. Two neutral drones patrol the middle of the arena, chase tanks that approach and deal contact damage. Destroying one earns a credit, so contesting the drones changes what you can afford after the round.

| Chassis | HP | What to play around |
| --- | ---: | --- |
| Soldier | 500 | Guide missiles, time a frontal cut, or block incoming shots with Aegis. |
| Tesla | 500 | Switch grenade fields between magnetic and electric. Capacitor reduces incoming damage and empowers shots. |
| Enforcer | 620 | Close for a ram blade strike and a five-second firing frenzy. Last Stand reduces damage below one-third health. |
| Flanker | 430 | Build speed with Oil Rush, leave slowing oil behind, then hop over hazards and deal damage on landing. Primary shots lose damage quickly at range. |
| Artillery | 450 | Fire splash rockets, line up a fast rail shot, or tether an approaching tank with a mine. |
| Scout | 290 | Use high-velocity rounds at range. Place a charge and press its ability again to detonate. Blink to reposition. |
| Gunner | 660 | Fire alternating barrels behind Bulwark. Deploy a field station for healing and faster fire inside its radius. |

### Controls and settings

WASD moves and Space dashes toward your aim. Hold an ability to see its reach and affected area, then release to cast. Artillery primary rockets and Soldier secondary missiles use this control too. Other primary guns fire while held. The HUD lists the current tank's abilities and your bindings.

Press **Esc** or click **Settings** to remap keyboard and mouse buttons, switch aim mode or enable high-contrast sights and HUD. In trackpad mode, click the arena to capture the pointer and swipe to turn your turret. While aiming a grenade or remote charge, scroll to change placement distance. In mouse mode, point at the target. Settings persist in the same browser.

### Friends and reconnects

Open **Friends** in the lobby and share your friend code. Once the other player accepts, you can see their online status and invite them to a waiting room. A direct room link also works. Your identity is stored in your browser for that host address. The server saves contacts to `.treadline-friends.json`. Set `TREADLINE_FRIENDS_FILE` to a persistent file location when hosting on an ephemeral service.

Refresh or reconnect in the same tab within 30 seconds to reclaim your seat. Leaving explicitly frees it immediately.

### Two ideas for a future playtest

**Control Relay** would score time spent holding a rotating capture circle. The changing position would give mobile tanks a reason to leave cover and heavy tanks a reason to contest the next point early.

**Convoy** would give each player one turn escorting a repair crawler. Distance moved before the timer expires would break the tie, creating a way to win with shielding, slows and area denial.

### Multiplayer checks

The host simulates combat at 60 steps per second and sends 20 snapshots per second during play. The browser predicts local movement and interpolates remote movement. The host checks bullet travel between simulation steps, applies damage falloff and armor, confirms hits and validates purchases. Run `npm test` for the combat and network checks. The earlier farming sandbox is available in `Treadline.html` and through `node server.cjs`.
