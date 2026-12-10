# Treadline online duel

Two players share one room. Choose one of seven tanks, create a room, and send the invite link. Your opponent opens it, chooses a tank and clicks **Join room**. A four-character code also works when both players open the same host.

## Host on a desktop

Use a computer that can stay awake while you play. Install Node.js 20 or later and put `cloudflared` on the system PATH.

- **macOS** — Open `hosting/Treadline Host.command`. You can make a Finder alias to place on your Desktop.
- **Windows** — Open `hosting/Treadline Host.cmd`. To put it on the desktop, create a shortcut to the file inside the project.
- **Linux** — Run `npm ci` and then `node hosting/toggle.cjs`.

The first launch installs the Node dependencies if needed. The toggle starts the game in the background and opens the Treadline Host status page at `http://127.0.0.1:47863`. Open its HTTPS link before creating a room so the invite uses the public address. If Cloudflare rate-limits the request, the local game stays available while the launcher retries. You can close the terminal or status page while the host runs. Run the same launcher again to turn off the server and tunnel. A Quick Tunnel gets a new link on each start. A configured named tunnel keeps the same hostname. The Mac launcher keeps the host awake during idle time, but closing a MacBook lid can still suspend it. For a lid-closed MacBook, run the launcher on a separate awake computer.

For a local network game, run `node hosting/toggle.cjs --lan` and share the printed LAN address. For manual hosting, run `npm ci` and `npm start`. Direct hosting uses port 3000 by default. The toggle uses 3307, or the port set by `TREADLINE_PORT`.

### Keep a bookmarkable Cloudflare address

Choose a subdomain on a zone you control in Cloudflare, such as `play.example.com`. The launcher uses a named tunnel when it finds both files in your host data folder (`~/.treadline-host` on macOS/Linux and `%USERPROFILE%\.treadline-host` on Windows).

- `public-hostname` contains your full hostname on one line, without `https://`.
- `cloudflared.yml` contains the named tunnel ID, the absolute path to its credentials JSON and the ingress rules shown below.

Create a locally managed tunnel with `cloudflared tunnel login` and `cloudflared tunnel create treadline`. Point the subdomain at the tunnel with `cloudflared tunnel route dns treadline play.example.com`. Replace the sample hostname, UUID, and credential path with your own.

```yaml
tunnel: YOUR-TUNNEL-UUID
credentials-file: "/absolute/path/to/YOUR-TUNNEL-UUID.json"
ingress:
  - hostname: play.example.com
    service: http://127.0.0.1:3307
  - service: http_status:404
```

Restart the launcher to pick up the configuration. Bookmark the named URL on the host status page. The hostname stays assigned when the host is off and serves the game again once the same tunnel reconnects. Keep the Cloudflare credentials on the host. A friend with their own copy can create their own tunnel and hostname, or start a temporary link with the default launcher.

[Cloudflare's locally managed tunnel guide](https://developers.cloudflare.com/tunnel/features/locally-managed-tunnels/create-local-tunnel/)

## Existing web service

The build runs as a single Node web service with WebSocket upgrades on `/play`. Set the build command to `npm ci`, the start command to `npm start`, the root to the repository root, and the health check path to `/healthz`. The host honors the platform's `PORT`. Use one running instance because room and seat state live in memory. A server restart clears rooms. GitHub carries the source; the Node process hosts the duel.

## Play a match

In **Round duel**, the first player to win five rounds wins the match. Each round pays 3 credits for a win and 1 for a loss. Between rounds, buy an upgrade or save your credits, then select **Ready for next round**. Both players must be ready. A Common upgrade costs 2 credits, Uncommon 5, Rare 8 and Legendary 12. Four wins can fund a Legendary before the deciding round. Items apply for the rest of that match. A rematch resets both inventories and balances.

**Relay hunt** uses the same rounds and shop. Two neutral drones patrol the middle of the arena, chase tanks that approach and deal contact damage. Destroying one earns a credit, so contesting the drones changes what you can afford after the round.

| Chassis | HP | What to play around |
| --- | ---: | --- |
| Soldier | 500 | Direct or guided missiles, a 105° Devastating Cut and Aegis Shield. |
| Tesla | 500 | Switch grenade fields between magnetic and electric. Capacitor reduces incoming damage and empowers shots. |
| Enforcer | 620 | Release E once to ready Reckless Hammer and again to swing. Frenzy speeds up fire and heals on hits. Blitzkrieg channels, rushes and empowers the next swing. |
| Flanker | 430 | Build speed with Oil Rush, leave slowing oil behind, then hop over hazards and deal damage on landing. Primary shots lose damage quickly at range. |
| Artillery | 450 | Fire accelerating splash rockets, place up to three mines, or launch a four-missile homing volley. Orbital Strike deploys a stationary mortar with four aimed shots on primary fire. |
| Scout | 290 | Use high-velocity rounds at range. Place a charge and press its ability again to detonate. Blink to reposition. |
| Gunner | 660 | Fire alternating barrels behind Bulwark. Deploy a field station for healing and faster fire inside its radius. |

### Controls and settings

WASD moves and Space boosts in the held movement direction on the four demo chassis, with aim as a fallback. Flanker, Scout and Gunner dash toward aim. Hold an ability to see its reach and affected area, then release to cast. Artillery primary rockets and Soldier secondary missiles use this control too. Other primary guns fire while held. The HUD lists the current tank's abilities and your bindings.

Press **Esc** or click **Settings** to remap keyboard and mouse buttons, switch aim mode or enable high-contrast sights and HUD. In trackpad mode, click the arena to capture the pointer and swipe to turn your turret. While aiming a grenade, remote charge or orbital shot, scroll to change placement distance. In mouse mode, point at the target. Settings persist in the same browser.

### Friends and reconnects

Open **Friends** in the lobby and share your friend code. Once the other player accepts, you can see their online status and invite them to a waiting room. A direct room link also works. Your identity is stored in your browser for that host address. The desktop toggle saves contacts to `.treadline-host/friends.json` in the host’s home folder. Manual hosting defaults to `.treadline-friends.json` in the project. Set `TREADLINE_FRIENDS_FILE` to a persistent file location when hosting on an ephemeral service.

Refresh or reconnect in the same tab within 30 seconds to reclaim your seat. Leaving explicitly frees it immediately.

### Two ideas for a future playtest

**Control Relay** would score time spent holding a rotating capture circle. The changing position would give mobile tanks a reason to leave cover and heavy tanks a reason to contest the next point early.

**Convoy** would give each player one turn escorting a repair crawler. Distance moved before the timer expires would break the tie, creating a way to win with shielding, slows and area denial.

### Multiplayer checks

The host simulates combat at 60 steps per second and sends 20 snapshots per second during play. The browser predicts local movement and interpolates remote movement. The host checks bullet travel between simulation steps, applies damage falloff and armor, confirms hits and validates purchases. Run `npm test` for the combat and network checks. The earlier farming sandbox is available in `Treadline.html` and through `node server.cjs`.
