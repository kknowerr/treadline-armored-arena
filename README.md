# Treadline online duel

### Pilot accounts and hangar

Open **Friends · Account** to register a callsign and keep the current friend code and contacts. Use **Copy friend code** to share your 12-character public code. Save the 32-character private sign-in key in a password manager. The key display clears after 30 seconds, on disconnect, when switching tabs or when closing the dialog. Enter it on a second device to sign in. Anyone with that key can use the account. There is no email recovery. Sign out before leaving a shared browser. The host stores a verifier and callsign in the existing friends file. Back it up before updating, since older hosts may discard those fields on save. Settings remain local to each browser. Guests and the host's site password still work.

### Pilot cosmetics

Open **Friends · Account** in the hangar to equip a finish. Signed-in pilots have Factory and Polar frost by default. The selected paint applies to all tanks. Blue and red trim still identify teams. A gold star beside the callsign marks supporters.

The private pilot record stores `ownedPaints`, `paint` and the boolean `supporter`. Optional paint IDs are `brass` and `graphite`. Only trusted saved records can confer these extras. This build includes no checkout, purchases or client grant action. Other players receive just the active finish and visible badge, never the collection. Cosmetics have no effect on tank stats or rewards.

### Ranked matches

Under **Friends · Account**, signed-in pilots can queue for 1v1 or 2v2. The
first open lobby of the chosen size takes each new pilot. Ranked uses random
arenas and first to five round wins. The host can fill open seats with hard
bots, but a match with any bot is unrated. There is no bot takeover, direct
room-code entry or spectating in ranked.
You can leave the queue freely before lock-in. Resigning or leaving before
either team wins a round ends the match unrated. After that, resigning or
leaving forfeits it for the team. The same pilots are rated against each
other at most three times in 24 hours; later matches are unrated. A dropped connection keeps its seat for 30
seconds. Return with the same account and seat token during that window.

The browser retries automatically when the network returns. **Retry now** skips the current backoff. When two tabs resume the same pilot seat, the newer tab takes control. The older tab stops retrying and offers a return to the hangar without forfeiting the match.

Ratings start at 1000 Elo. K is 32 and 2v2 uses average team ratings. Every pilot on a team receives the same change. The
latest 50 results appear in the pilot profile. Set `TREADLINE_RATINGS_FILE`
to choose the private history file. It defaults to `ratings.json` beside an
explicit friends file or `~/.treadline/ratings.json` otherwise. Use one host
process per file. Unranked matches never change ratings. Each network can
create 5 accounts a day (`TREADLINE_ACCOUNTS_PER_DAY`).

### Open rooms

A room that never starts closes after 10 minutes while only one pilot is in
it (`TREADLINE_LOBBY_MINUTES`). Each network can hold 6 rooms that haven't
started (`TREADLINE_LOBBIES_PER_ADDRESS`). Behind the Cloudflare tunnel the
host reads the visitor's address from `CF-Connecting-IP`.

Each address gets 12 wrong room codes a minute (`TREADLINE_CODE_MISSES`), then
every join or watch is refused until the minute passes. A pilot holds at most
30 pending friend requests, and each network can send 10 in 10 minutes. Guest
names that look like an account's name, including swapped lookalike letters,
become "Guest …". Spectator names go through the same check. The password
sign-in hashes off the game loop, one guess at a time per address and 10 a
minute.

### Hangar

The hangar cycles through sunset, thunderstorms and dawn. The side-view barrel tracks elevation and the Tank Info turret follows the cursor after the intro. Menu clicks no longer fire shots. Thunder follows the sound volume control.

In the Night Ops hangar, enter your callsign and choose a game mode. Create a room or join with a four-character code. Share the invite link from Tank Select or the waiting room. Open **Tank Info** to preview all 15 tanks, review their abilities and compare simulation results.

## Control Zones on Switchyard

Choose **Control Zones** and create a 3v3, 4v4 or 5v5 room. Friends join by room code. The host can fill seats with bots. Your side is blue on your display. The top bars show both teams’ progress on A (north) and B (south). A check marks a completed point.

Earn 50% at each point to win. A living tank’s center must be inside the circle. One tank earns 1% per second. Each additional teammate adds 0.15% per second. Progress stays banked when empty. If opponents enter, scoring there stops even at 99%. A team that finished A can still contest it while the other team works toward its own 50%.

Earn 2 credits per kill and 1 per death. Open **Shop** inside a marked circle at either spawn or in the middle. B is a shortcut if unbound. Shopping leaves you exposed. Items and credits survive death. Respawns take 5 seconds plus 1 second per elapsed minute, up to 15 seconds.

The north and south pairs of lift walls alternate every 8 seconds. Watch for amber warnings. A wall waits if a tank occupies its slot. Vent smoke conceals tanks like Smoke Canisters. Ordinary cover can break.

If both teams finish within half a second, everyone returns to spawn with their gear. A larger center point replaces A and B. The center shop closes and the lift walls retract. First to earn 10 seconds of control wins overtime, with the same teammate bonus and contest rules.

## Contributing

`master` is the stable build that the live site runs. Work on your own branch and merge through a pull request. See [CONTRIBUTING.md](CONTRIBUTING.md).

## Host on a desktop

Use a computer that can stay awake while you play. Install Node.js 20 or later and put `cloudflared` on the system PATH.

- **macOS** — Open `hosting/Treadline Host.command`. You can make a Finder alias to place on your Desktop.
- **Windows** — Open `hosting/Treadline Host.cmd`. To put it on the desktop, create a shortcut to the file inside the project.
- **Linux** — Run `npm ci` and then `node hosting/toggle.cjs`.

The first launch installs the Node dependencies if needed. The toggle starts the game in the background and opens the Treadline Host status page at `http://127.0.0.1:47863`. Open its HTTPS link before creating a room so the invite uses the public address. If Cloudflare rate-limits the request, the local game stays available while the launcher retries. You can close the terminal or status page while the host runs. Run the same launcher again to turn off the server and tunnel. A Quick Tunnel gets a new link on each start. A configured named tunnel keeps the same hostname. The Mac launcher keeps the host awake during idle time, but closing a MacBook lid can still suspend it. For a lid-closed MacBook, run the launcher on a separate awake computer.

For a local network game, run `node hosting/toggle.cjs --lan` and share the printed LAN address. For manual hosting, run `npm ci` and `npm start`. Direct hosting uses port 3000 by default. The toggle uses 3307, or the port set by `TREADLINE_PORT`.

### Windows load monitor

On a Windows host, open `hosting/windows/Treadline Load.cmd` to see how much of the PC Treadline uses. A small window shows the host's CPU and memory next to the whole PC's, and whether hosting is online. It updates every 2 seconds. Closing it leaves hosting running.

### Password

To make players enter a password before the game loads, put it alone in a file named `password` in the host data folder (`~/.treadline-host/password` on macOS/Linux), then restart hosting. Delete the file and restart to open the game again. For manual hosting, set `TREADLINE_PASSWORD` or point `TREADLINE_PASSWORD_FILE` at a file. Keep the password out of the project folder.

Only the host checks the password. A correct password sets a cookie that keeps that browser signed in for 30 days, or until the password changes. Until then the page, game files and game connection are all refused. `/healthz` stays open for health checks.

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

The browser remembers your callsign (up to 16 characters). Click a tank or use the arrow keys, then select **Lock in** or press Enter. Your seat is reserved while you choose. Until the match starts, **Cancel lock-in** in the waiting room lets you pick again. A duel starts once every seat is filled and everyone has locked in. The team reveal and countdown follow the host clock. **Skip intro** shows the arena early without starting combat. Training opens immediately after lock-in.

In a **1v1 duel**, the host chooses a target of 5, 10, 15, 30, 50 or 100 round wins. The default is 5. Both players earn 2 credits for round 1, and each later round pays 1 more than the last. A player who has lost two or more rounds in a row also gets 1 extra credit for each of those losses, starting with the second. Each round ends with a screen showing who won, the score and the credits you earned. The shop opens after 3 seconds, or when you select **Open shop**. Use **Tank** and **Shop** to switch pages. Enemy equipment is listed between rounds. Your credits show at the top right of the shop. Select an item to read its effect, then choose **Buy** or **Upgrade**. You can refund purchases from this visit until the next round starts. Refunding an upgrade restores the original item and credits the difference. If you already readied up, choose **Cancel ready** while waiting. Your equipment and credits carry over, and equipment the new tank cannot use is refunded. You can also buy an upgrade or save your credits, then select **Ready for next round**. Both players must be ready. Browse 32 items across Utility, Sustain, Munitions and Ability. Tier 1 costs 2 credits, Tier 2 costs 4–5, and Tier 3 costs 6–11. Bulwark, Advanced Plate Targeting, Smash & Dash, Double Dash and Belt Feeder replace their prerequisites, and you pay only the difference: the upgrade's price less what the item it replaces cost. The shop shows that lower price. Shrapnel and HESH occupy the same ammo slot. Artillery, Flamer, Warden and Lancer can't use the gun-round items: Muzzle Velocity, HESH, Shrapnel and Guided Rounds. Mirage and Juggernaut fire pellets, so they can't use HESH. Items apply for the rest of that match. A rematch resets both inventories and balances.

**Random Item Duel** is a 1v1 best of five. The first pilot to win three rounds wins. Each round both pilots independently receive two distinct items compatible with their current tank. Rounds 1–2 use Tier I, rounds 3–4 use Tier II and round 5 uses Tier III. Upgraded items work immediately. There are no credits or purchases. Choose a tank and ready up between rounds to replace both items with a fresh draw. Items can repeat across rounds.

**Armor class** is the share of damage a tank ignores, so 10% armor class means 10% less damage from weapons and abilities. Armor sources multiply together like resists in Deadlock, so 20% and 10% make 28% and no build becomes immune. **Armor penetration** comes only from items and applies to primary weapons. Its sources combine the same way, and the total is subtracted from the target's armor class. If that goes below zero, the target takes extra damage.

Ultimates stay locked for the first 5 seconds of every round. A round lasts 3 minutes. After that, **sudden death** starts: a storm closes in on the middle of the arena, shown on the field and the minimap.

- The safe circle shrinks from the whole arena to a 150-unit radius over 45 seconds. It holds there for 15 seconds, then closes completely over another 15.
- Outside it, you take 10 damage per second at first, and 1 more per second for every second the storm has lasted. Armor doesn't reduce it.
- If the storm would destroy several tanks at the same moment, the ones with the smallest share of their health left go first.

The clock stops while a player is disconnected. Training has no clock or storm.

**2v2 and 3v3 team duels** use the same rounds, shop and storm. Your team is blue and the other is red.

- New players fill the smaller team. Anyone can **Switch team** in the waiting room while the other side has an open seat.
- A round lasts until one team has no tanks left. Destroyed players watch a teammate until the next round.
- Every player is paid each round, as in a 1v1. The first team to reach the chosen win target takes the match.
- Nothing you do hurts a teammate, and your rounds pass through them. Teammates still block each other's way. They share a Gunner's field station.
- You always see your teammates and their mines. You don't see enemies that only a teammate can see.
- If someone leaves, the match goes on as long as both teams have a player. Whoever takes the seat joins in the next round, with the credits paid so far.

**4v4, 5v5 and 6v6 Team Duel** use Depot, a mirrored arena with six staging lanes per side. The standard round wins, shop, storm and respawn rules apply.

**Lobby capacity.** The default game upload budget is 16 Mbps. Set `TREADLINE_UPLOAD_MBPS` to the usable upload reserved for the game after allowing for other traffic and Wi-Fi fluctuations. The server allows one connection per whole Mbps, with a minimum of one. Missing or invalid budgets use the default. This is an estimate based on roughly 126 kB/s per Freight client before compression. It does not measure the connection or guarantee peak throughput.

The lobby shows the shared count across rooms. Each human pilot, reconnect reservation and spectator uses one connection. Bots and idle hangar tabs use none. For example, a 10 Mbps budget lets ten people play 6v6 with two bots if no other rooms or spectators are using the host. An existing seat can reconnect even at the limit.

Press **F3** during a match to see round-trip ping, jitter and incoming message size in kB/s before transport overhead. Ping shows as delayed after 4.5 seconds without a reply. Large rooms omit inactive tank values and restore them when each update arrives.

**FFA 16** uses Freight, a 4000 × 2800 arena with twenty spawn points. First to 25 kills wins, or the leader at 10 minutes. The following payout, shop and return rules apply to both sizes.

**Free-for-all** puts up to 8 tanks in a larger arena, everyone for themselves. The host starts it once at least two tanks are in and everyone has locked in, and people can join while it runs.

- The first to 15 kills wins, or whoever leads after 8 minutes. Deaths break ties.
- A kill pays 2 credits and being destroyed pays 1. The shop is open while your tank is out, and you can return after 3 seconds. You return on your own after 20.
- You keep your equipment and cooldowns when you return. You can't be hurt for 2 seconds, or until you attack.
- There is no storm. If someone disconnects, the match carries on without them.

**Bots** can take empty seats in 1v1 through 6v6 and both free-for-all sizes. The host adds or removes them in the waiting room. They use the same tanks, abilities, shop and rules as players, and only know about tanks they can see. A friend who joins a full room takes over a bot, with its tank, equipment and score.

Between rounds, bots buy items that suit their tank and answer the tanks they face, and may change tanks after poor results. The shop lists what each bot did. Hard bots sometimes misjudge your movement or swerve when a shot approaches. Warden bots stay near teammates between heals.

The host picks the **bot difficulty** in the waiting room before the match starts, and the browser remembers it. It applies to every bot in the room. Easy bots react slowly, aim loosely and seldom use abilities. Hard bots react in 0.2s, aim closely, dodge most missiles and use abilities as soon as they can. Every level has the same health, damage and credits. Bot behavior and the levels are in `duel/bots.cjs`.

**Relay hunt** uses the same rounds and shop. Two neutral drones patrol the middle of the arena, chase tanks that approach and deal contact damage. Destroying one earns 1 credit, so contesting the drones changes what you can afford after the round.

| Chassis | HP | What to play around |
| --- | ---: | --- |
| Soldier | 470 | A steady cannon, a 105° Devastating Cut that reaches 239.4 units (6.5s cooldown) and Aegis Shield, which blocks rounds and missiles from the front for 3s while you keep firing, at 12% less speed (11s cooldown). |
| Tesla | 470 | Switch grenade fields between magnetic and electric. A magnetic field pulls for 1s and the electric field deals 48 damage per second for 3s. Each spent grenade recharges in 8s. Capacitor Mode adds 25% armor class for 3s. Each point of damage you would have taken adds 0.19% to your shots, or 0.25% during Dielectric Breakdown, up to 25%, until 2s after it ends. |
| Enforcer | 550 | Release E once to ready Reckless Hammer, which takes 0.56s, and again to swing through a 75° arc that reaches 246 units and stuns. Its cooldown is 9s. The area it hits appears once it is ready. Frenzy speeds up fire for 4s, with an 8s cooldown that starts when it ends, and heals you on hits for 15% of the damage dealt, rising evenly to 40% as your health drops to 1. Blitzkrieg channels, rushes and makes the next swing stun for 1.4s instead of 0.8s. It locks on to a tank it can see within 428 units. |
| Flanker | 480 | Switch (E, 3s) trades places with your indestructible AI partner, keeping HP and cooldowns. Only the piloted hull blocks movement and takes hits. Pincer (R, 6s) orders the partner to a point up to 860 units away for 4s. For 5s after a Pincer ends, or after a Switch, the partner hunts the nearest enemy it can see. The partner uses Easy aim and fires at 80% damage every 0.28s. Both hulls deal 25% more direct gun damage from behind the enemy turret. Primary shots lose damage quickly at range. |
| Artillery | 480 | Saturation adds 8% damage per prior blast on the same enemy, up to 30%. Stacks reset after 3s without a blast. Fire accelerating rockets with a 110.4-unit splash radius, place up to three hidden mines dealing 95 damage each, or launch a volley of four homing missiles that travel 660 units. The volley has a 9s cooldown. The first launches after 0.25s and the next three launch 75ms apart. Fast tanks can dodge them by moving early. Slower tanks need distance, cover or a dash. Dashing up to 0.35s before one hits cancels its damage, and up to 0.7s before halves it. Orbital Strike pulls the camera back over the whole arena, where you place up to four shots anywhere. |
| Scout | 375 | Use high-velocity rounds at range, where they keep at least 60% of their damage. Place a charge up to 200 units away. Press again for a 0.7s fuse. It detonates automatically when its 8.5s cooldown ends. The owner sees a diamond through cover. The blast destroys a tank that is below 20% health. If a tank is inside the blast circle when you place the charge, it sticks to that tank, unless cover is in the way. Blink up to 240 units, passing through cover when there is open ground behind it. |
| Gunner | 480 | Fire alternating barrels. Damage drops quickly past short range, down to 40% at long range. Incendiary Rounds last 3.5s, with a 9s cooldown that starts when they end, and every tenth hit sets the target burning for 20 damage per second over 4s, before armor. Orange segments above the health bar show how many hits it has taken, and minigun rounds add none. The segments fade one at a time once the hits stop for 1.5s. Its ultimate, Unnecessary Firepower, mounts a minigun for 6s that spins up while you hold fire and slows the hull by 15%. Deploy a field station (18s cooldown) for healing (5.4 HP every 0.25s) and faster fire inside its radius. |
| Tracker | 440 | A sniper with one 52-damage shot every 0.8s at 2300 units per second. Damage starts rising at 200 units and reaches 25% more at 1040. Bouncing Round loads a shot that flies at 60% speed, bounces off walls for 2s and deals 25% more damage, and a dotted line shows its path. Mark (10s cooldown) arms the first shot fired within 4s. A miss spends it. A direct hit adds 40 damage, reveals the target through cover only to the Tracker for 5s and prevents movement and dashing for 0.8s. The target can still shoot. |
| Mountaineer | 465 | Fires three-round bursts, 89.3 base damage per second, that lose up to 45% of their damage at range. It drives a little slower than average. Ice-a-Rang (E) throws a spinning ice pick up to 540 units. It speeds up, slows near the turn, curves back and speeds home, dealing 70 damage on the way out and 55 on the way back, so one tank can take both. Cover turns it around early, Rock Walls don't stop it, and on the way back it passes through everything. Rock Wall (R) raises six boulders across your aim for 7s, up to 260 units away. Each has 220 health. Explosive rounds deal 2.5 times their damage to boulders, and blasts from abilities deal 150. The wall stops tanks and every gun's rounds, yours too. Drive into your own wall to hop over it: for 0.3s you can't fire or use abilities, then you are 10% faster for 2s. |
| Hive | 460 | A drone carrier with a light cannon: 8 damage every 0.11s, about 73 damage per second. Launch (E) sends out a 60-health drone that circles you and shoots your last target, or the nearest enemy your team can see, for 12 damage per second. It holds 3 charges, and each comes back after 6s. Drones circle 160 units out and fly over cover, but never settle inside it. Up to 3 fly at once, each shows a health bar, and anything that hurts tanks hurts them too: rounds, blasts, fields, swings, flames and beams. Recall Screen (R) pulls your drones in to spin close around you for 3s, where they block rounds but still take damage. Relay: your team sees anything your drones can see within 360 units, grass included. |
| Flamer | 520 | Hold fire for a flame stream: a cone 30° wide that reaches 340 units and ticks every 0.1s for 10 damage, 100 per second point blank. Damage starts dropping at 120 units, to half at 340. Flamer stores two dashes, which recharge one at a time, 3.5s each. It hits every enemy in the cone, wears away cover at half a gun's rate, and stops at cover and Rock Walls. Aegis Shield blocks it from the front. Firing builds Heat by 25 a second. After 0.4s without firing, Heat drops by 35 a second. At 100 the stream stops for 1.5s. Above 60 Heat, Running Hot adds 10% armor class. Every 0.5s in the stream adds a Scorch stack, up to 4. Each stack cuts healing received by 12%, with stacks fading one at a time over 2.5s. The stream shows tanks inside smoke while it touches them, sets enemy Flanker oil burning for 2s, and on a tank with three Cold stacks clears them and deals 25% more for 1s. Heat Vent (E) dumps your Heat in a 190-unit ring for 40 damage plus 1.05 per point of Heat, pushes tanks 120 units, and deals 20 more to a tank it drives into cover. Thermite Slug (R) flies slowly up to 380 units and sticks to the first cover or tank. On cover it melts a 90-unit hole after 1.2s and destroys a Rock Wall boulder outright. On a tank it burns for 90 over 1.5s and adds 4 Scorch stacks. |
| Warden | 520 | A support tank. Hold fire for a repair beam that reaches 180 units and locks on to the tank nearest your aim, then holds it while you keep firing and it stays in reach and in the open. On a teammate it heals 72 health per second. On an enemy it deals 30 damage per second, so it is a weak duelist by design. Scorch cuts its healing. Field Medic: you heal for 25% of the healing you give. Tether (E) links you for 5s to the teammate within 450 units nearest your aim, and you take 30% of the damage they take. It breaks past 700 units. Bulkhead (R) drops a wall of 3 steel plates 120 units ahead, 250 health each, for 8s. They block tanks and rounds like Rock Wall boulders. |
| Sapper | 530 | A builder with a rivet gun: 14 damage every 0.12s, about 117 per second, but rivets drop after 360 units. Rivets do double damage to cover, Rock Walls, Bulkhead plates, Ramparts, Hive drones and mines. Rampart (E) has a 7s cooldown and places a 360-health block 90 units ahead for 20s. You can have 3 at once, and a fourth replaces the oldest. Tripwire (R) sets two posts 260 units apart across your aim, up to 220 units ahead, with a laser between them for 15s. The laser stops at cover. An enemy that crosses it is slowed 30% and seen by your team for 2s. A new Tripwire replaces the old one. Salvage: each Rock Wall boulder, plate or Rampart destroyed within 300 units of you takes 3s off Rampart's cooldown. Within 120 units of your own Rampart you gain 10% damage resistance. Multiple blocks do not stack. |
| Lodestone | 540 | A displacement tank. Its polarity rounds deal 15 damage every 0.16s, about 94 per second, and mark what they hit red or blue for 5s, alternating each shot. Grounded: nothing can push or pull you. Attract (E) deals 25 damage and pulls every enemy you've marked red within 450 units up to 200 toward you. Repel (R) pushes every enemy you've marked blue within 450 units 250 away and slows them by 25% for 0.7s, and one driven into cover is stunned for 0.6s. Each needs a marked enemy in range. |
| Lancer | 480 | Hold fire for a beam that reaches 520 units. It deals 40 damage per second, rising to 110 after 2.5s on the same target, and starts over when you switch targets or lose sight. Cover stops it and Aegis Shield blocks it from the front. Overheat: after 6s of firing, the beam shuts off for 1s. Focus Lens (E): for 3s the beam reaches 50% farther and keeps its ramp. Light Pane (R) places an intangible 100-unit pane at the cursor within 150 units for 4s, with a 10s cooldown. Beams crossing it ramp from 40 to 137.5 DPS over the same 2.5s. Each crossing Prism beam gains 25% damage. Wall damage increases 30%. |
| Mirage | 520 | An ambusher at speed 275 with 3% armor class. Its scattergun fires 5 pellets of 10 damage every 0.42s, about 119 per second up close, and they drop after 380 units. Opener: your first shot out of Fade deals 40% more. Other stealth openers deal 25% more. Decoy (E): a copy of your tank, name and health bar included, drives forward for 3s and bursts on the first hit or expiry for 60 damage to enemies within 110 units. Fade (R, 9s cooldown) makes you invisible for up to 4s, until you fire. Moving faster than half speed, averaged over about 0.4s, shows a faint shimmer. Flamer's stream and Tripwire still reveal you. |
| Juggernaut | 640 | A rammer with 12% armor class. Momentum: driving straight builds speed from 200 to 300 over 1.5s, and turning sharply, stopping or a stun loses it. Ramming a tank deals 0.4 × your speed, 120 at full, and knocks it back; each tank once every 0.6s. You can't fire above 270. Its twin shotgun fires 4 pellets of 8 damage every 0.4s, 80 per second up close. Plow (E): your next ram within 5s pins the tank and carries it until you stop; driven into cover it's stunned for 0.8s and the cover is smashed. Brace (R): stop dead for 2s, take 30% less damage, heal 40, deal double gun damage, and nothing can push or pull you, then leave at full speed. |

### Scrapyard

The automatic driver enters through the center gate, clears barricades and
turns toward a live sentry. A working bumper prompts a close approach.
The automatic gunner leads moving defenders and the shield crew watches for
incoming fire. Your selected seat stays under manual control. Defending bots
spread out according to their weapon range.

During either assault the Mule is immune to forced movement, swaps, stuns and
roots. You can still steer and drive it while taking damage. Tracker still
marks it. Regular tanks in the gathering and defending phases keep their
usual movement rules.

### Training

In **Tank Info**, select a tank and open **View abilities** to start its guided drill directly. Each tank’s stats page also links to this preview. Opening a preview does not reserve a seat. Keyboard and mouse prompts follow your saved controls.

You can also open the training panel, pick your tank and choose **Start drill**. The drill
resets the range and removes items. Your objective and progress appear above
the arena. Reopen the panel to retry, switch tank or choose **Free practice**.
Signed-in pilots keep completed drills across visits. Guest checkmarks last
for the current training room. Scout gets five Railgun shots to hit a moving
target three times. Lodestone starts with a marked target across a wall.

Choose **Training** as the game mode to practice alone. It starts right away on its own map, with no rounds, credits or second player. The target is a full tank, so weapons, armor and items behave as they do in a duel. Press **P** or click **Training panel** to:

- switch your tank or the target's tank at any time
- add or remove any item for free
- make the target move or fire back
- turn off your cooldowns
- reset positions and damage
- open **Tank info**, a page with every tank's stats, abilities, cooldowns and the latest simulation results

The readout at the top shows damage dealt and taken, damage per second and how long the target took to destroy. It starts over after three seconds without a hit. Rings on the ground mark the distance from the target's starting spot.

### Arena and ultimates

**Teleporters** sit near the four corners of the duel yard and the free-for-all arena. Drive onto one to come out beside its partner, facing the same way. Partner pads share a colour, and the minimap joins them with a dotted line. Every 15s the pairs change, from side to side to up and down to corner to corner. Pad rims flash for 2s before each change. A tank can't use a pad again for 1.2s, and tanks in the air pass over them. Training has no teleporters.

**Cover can be destroyed.** Walls wear away bit by bit where they are hit, and you can shoot or drive through any hole that is big enough. The outer wall never breaks. Most guns only chip at cover. Rockets, missiles, mines, charges, hammers, hops and Orbital Strike carve round holes, the sword peels off a strip, and the Railgun bores a straight tunnel. Every round starts with whole walls. In free-for-all broken pieces return after 45 seconds, once no tank is near that wall. The numbers are under `wall` in `duel/loadouts.js`.

In 1v1 and 2v2, select **Choose arena** in the hangar. The preview shows blue and red spawns, cover, grass and gold teleporter pads. Select a layout and press **Create room**. Both teams see the arena name in Tank Select. **Shuffle** draws a new map on each rematch, using all four before repeating. The arena stays the same between rounds.

| Arena | Layout | Opening move |
| --- | --- | --- |
| Motor Pool | Clear middle lane with new outer barricades and flank grass | Move around the ends of the shortened inner walls to change lanes. |
| Switchback | Compact corridors with two walls blocking the first shot across the center | Split around the inner walls and watch the grass between them. |
| Proving Ground | Wide gaps, isolated cover and distant spawns | Cross open ground in short bursts between outcrops. |
| Four Corners | Four corner barricades around a contested courtyard | Take a side gate to support your teammate from another angle. |

Each player can choose **Menu → Map theme** before or during a match. Default keeps the original artwork. Blue Steel, Pine Ridge, Red Mesa and Violet Hour change only how the arena looks on your screen. Your browser remembers your choice across modes and rematches. The same preference is available in **Choose arena**, where the thumbnails update as you try each theme.

3v3 and Relay Hunt use Motor Pool. Training and Free-for-all keep their own maps.

Gun rounds stop at the first wall or tank they touch. Explosive rounds detonate on contact. The minimap shows cover, neutral drones, your tank and opponents in direct line of sight. An enemy behind cover is hidden from your screen and minimap unless you or a teammate can see past the cover to it, or a reveal shows it. It stays visible for 0.25s after the line is lost, so it doesn't flicker at corners.

Tall grass hides a tank from anyone outside the same patch, including on the minimap. Homing missiles, guided rounds and Gatling Turrets cannot track a tank they cannot see. Shots and hits still show, tracer pings still work, and tanks within 100 units of each other are always visible. The HUD says **Hidden in grass** while the opponent cannot see you.

Artillery mines and Scout remote charges stay visible to the opponent for a second, then fade out over the next second. The owner can always see them. Mines can't be shot: rounds and blasts pass over them. Both players see a trail when a Scout blinks. Scout charges that are stuck to a tank or have a lit fuse stay visible to both players.

Hold **F** to preview your ultimate and release to cast. Tesla, Enforcer and Artillery also keep their original ultimate keys. Cooldowns reset at the start of each round.

| Tank | Ultimate | Base cooldown |
| --- | --- | --- |
| Soldier | Crushing Slam leaps up to 300 units, over cover too, and lands for 110 damage within 130 units. It raises a flag and a 275-unit arena for 5s. Inside it the Soldier is 20% faster and has 75 extra health, which takes damage first. The first time an enemy leaves the arena, it is thrown back to the flag. The second time, it gets away. | 26s |
| Tesla | Dielectric Breakdown runs Capacitor Mode for 5s, builds its shot bonus faster and speeds up movement. Grenades keep recharging as usual. | 24s |
| Enforcer | Blitzkrieg rushes 360 units, deals 125 impact damage and makes the next hammer swing stun for longer. If the other tank is visible within 428 units with no cover between you, brackets appear around it and the rush follows it. Once locked, the rush keeps chasing the target for up to 0.9s past its normal range, so driving away doesn't escape it. Breaking line of sight with cover, grass, smoke or Saboflage does. With no lock, it rushes straight along your aim. | 22s |
| Flanker | Flashover sets every oil spot you have on the map on fire for 4s and starts a 2s oil rush that lays burning oil and lets you drive through the other tank. Driving through lasts 0.4s past the end of any rush. Burning oil deals 48 damage per second and slows. | 23s |
| Artillery | Orbital Strike roots the tank and zooms out until the whole arena fits on screen, with both tanks still moving live. Press Z (rebindable) or tap Wide view to toggle a wider overview. Each deployment starts at normal scale. Click to place four shots, which land 0.5s after their warning appears. You gain 50% armor class while deployed. The camera returns after the fourth click, after 8s, or when you press the key again. The tank can then move at once, placed shots still land, and the cooldown starts. Tanks hidden by grass, smoke or Saboflage stay hidden. | 20s |
| Scout | Railgun swaps in over 1s, with rails sliding out of the barrel and a ring closing around the hull. You then have 5s for one shot: click and it fires 0.1s later along your aim, through cover, for 125 damage, ignoring armor. The cooldown starts when you press it. | 14s |
| Gunner | Unnecessary Firepower mounts a spin-up minigun for 6s. Its rounds wear cover away three times as fast as before. The hull moves 15% slower while it is mounted. | 30s |
| Tracker | Supply Drop lands a crate up to 650 units away after 0.9s. It crushes cover and deals 140 damage to enemies within 100 units. The first teammate to drive over it gets 75 extra health and 10% more speed for 8s. The crate waits for 10s. | 24s |
| Mountaineer | Ice³ (Q, or F) puts three icicles in orbit for 6s. Right click fires one at a time toward your aim, for 40 damage and a stack of Cold. Rock Walls and cover stop icicles. Each Cold stack slows the target 10% and its fire rate 6%, up to three stacks, and each hit refreshes the 5s. Frost grows on the target with each stack. | 24s |
| Hive | Swarm (Q, or F) turns each drone you have out into 3 micro-drones, up to 9, that home on enemies your team can see, within 900 units, for 22 damage each. It needs at least one drone out. You launch fresh drones after it. | 25s |
| Flamer | Meltdown (Q, or F) surrounds you with a 220-unit aura for 6s that deals 30 damage per second and melts cover. The stream never overheats, and you move 10% slower. It ends in a 200-unit blast for 100 damage. | 24s |
| Warden | Overhaul (Q, or F) heals you and every teammate within 400 units for 180, and clears burn, slows, stuns, Cold and Scorch. | 25s |
| Sapper | Bunker (Q, or F) digs you in for 8s: you can't move or dash, you have 40% more armor class, and your rivets reach 720 units. | 26s |
| Lodestone | Polar Flip (Q, or F) swaps places with the marked enemy within 700 units nearest your aim, then Attracts and Repels every marked enemy at once. | 24s |
| Lancer | Prism Spread (Q, or F) splits your beam into 3 for 4s, each at full ramp. | 24s |
| Mirage | Ambush (Q, or F) makes you fully invisible for 3s, with no shimmer, then your next 3 shots within 3s deal 60% more. Firing ends the invisibility. | 22s |
| Juggernaut | Stampede (Q, or F): 4s at full speed that drives through walls and breaks them, immune to slows, pulls and stuns. Every ram deals 150. | 26s |

The active shop items use **1** for Guided Round System, **2** for Gatling Turret, **3** for Smoke Canisters, **4** for Saboflage, **5** for EMP, **6** for Fix Er' Up and **7** for Rocket Thrusters. All the bindings are customizable.

The Utility items change how you move and what the other player can see:

| Item | Tier | Credits | Effect |
| --- | ---: | ---: | --- |
| Light Treads | 1 | 2 | 6% more movement speed. |
| Dash Coupler | 1 | 2 | Dash recharges 10% faster. |
| Rocket Thrusters | 2 | 5 | Hop 400 units along your aim over cover every 20s. A blocked landing moves back along the same line. No impact damage or crater. |
| Smoke Canisters | 2 | 5 | Every 11.2s, leave a 170-unit smoke cloud where you stand for 3s. Anyone inside is hidden from tanks outside it. Shots pass through. |
| Hermes Rounds | 2 | 5 | Each gun hit on a tank adds 1% movement speed, up to 15% after 15 hits. The bonus ends 3s after your last hit. Shrapnel fragments and turret rounds don't count. |
| Sprint Drive | 2 | 4 | Dashes go 15% further and recharge 10% faster. Move 6% faster, rising to 12% at half health or less. |
| Smash & Dash | 3 | 7 (3 after Sprint Drive), needs Sprint Drive | Dashes pass through the other tank and deal 40 damage, once per dash. A hit gives you a 25-health shield for 4s. Keeps Sprint Drive's bonuses. |
| Double Dash | 3 | 8 (6 after Dash Coupler), needs Dash Coupler | Store two dashes, which recharge one at a time, 13% faster. |
| EMP | 2 | 5 | Every 25s, send out a pulse that spreads 280 units in 0.4s. Enemies it reaches can't use abilities, ultimates or items, and move 20% slower, for 2.75s. Guns and dashes still work. |
| Saboflage | 3 | 8 | Every 25s, turn invisible for 4s. Any damage ends it. The other tank still sees you within 300 units. Firing doesn't reveal you, but your shots are visible. |

Explosive Reactive Armor (6) reduces the next hit of 40 or more damage by 70% before armor every 8 seconds. Scout’s low-health execution still applies. Active Protection System (6) intercepts one nearby rocket or missile and blocks one gun round on separate 12-second cooldowns.

Other items, with the numbers from `store` in `duel/loadouts.js`:

- **Sustain:** Fortress Hull (11) adds 22% health and 5% armor class. Bulwark (7) adds 15% armor class and 10% health, but costs 5% speed and 10% dash distance. Fix Er' Up (5, key 6) repairs 16 health a second for 6s, stops when you take damage and has a 20s cooldown.
- **Munitions:** Shrapnel Rounds (4) add 10% gun damage and slow a target hit from within 400 units by 15% for 1s. HESH (8) adds 17% with splash, and its blast reaches tanks behind cover up to 24 units thick at half strength. Enhanced Belt (2) adds 8% fire rate, and Belt Feeder (4) replaces it with 18%. Enhanced Caliber (2) adds 6 percentage points of armor penetration. Advanced Plate Targeting (7) gives 15% penetration, and steady hits open a 3s weak spot on the side you hit, where gun rounds deal 20% more. Enhanced Muzzle Velocity (2) adds 20% round speed. Draining Rounds (4) heal you for 15% of gun damage and add 8% round speed. Impact Core (8) adds 28% gun damage. Guided Round System has a 22s cooldown. Assault Turbine (9) adds 10% speed and 14% shorter firing intervals, and dealing 250 damage within 5s gives 8% penetration for 4s.
- **Sustain:** Field Patch (2) heals 2% of maximum health after each dash.
- **Ability:** Reserve Cell (4) gives a 50-health shield for 5s when you use your ultimate. Hydro Cooling (5) and Immersion Cooling (8) shorten ability cooldowns by 14% and 24%. Rearmament (2), Modern Logistics (5) and Mutually Assured Domination (8) increase direct ability damage by 10%, 23% and 41%. Range Booster (2) extends direct reach by 12%. Dynamic Systems (5) extends beneficial durations by 16%. Goop Arsenal (2) slows targets, Booster Feedback (4) speeds the user, and Nanite Infestation (7) rewards sustained ability damage. Item shields take damage before health and don't stack.

Reactive Weave and Tracer Rounds are out of the shop for now.

### Controls and settings

WASD moves and Space dashes as soon as you press it. **Menu → Dash direction** picks between your held movement keys (the default, using aim when you stand still) and your aim. Hold an ability to see its reach and affected area, then release to cast. On desktop, a row of buttons shows each ability with its key. A used ability goes dark, counts down the seconds and lights up again when it is ready. Primary weapons, including Artillery rockets, keep firing while held. Each round starts after a three-second countdown, and the first one shows both tanks beforehand. Press **T** or use **Menu → Autofire** to keep your primary weapon firing. The HUD shows the round, score and credits. Turn on **Menu → Interface → Show ability descriptions** to list each ability, what it does and its binding.

Press **Esc** or tap **Menu** to open the menu. In a match it opens on **Match** (scoreboard, chat, autofire, votes, leave). **Controls** holds aim mode, dash direction and key bindings. **Video** holds map theme, vision shading, high contrast and reduced motion. **Audio** holds volume. **Interface** holds ability descriptions, the connection graph and hover previews. Maps carry no painted text; the HUD and minimap carry the information. In trackpad mode, click the arena to capture the pointer and swipe to turn your turret. A reticle shows where it points. While aiming a grenade, remote charge or hop, scroll to change placement distance. In mouse mode, point at the target. **Sound effects** sets the volume of hits, kills and round results, and 0 turns them off. Settings persist in the same browser.

**Phones and tablets** get on-screen controls instead, and matches are played sideways. The left stick appears wherever your thumb lands and moves the tank. The right stick aims, and fires for as long as you hold it. Each ability has a button that shows its cooldown: tap to cast where you are aiming, or drag to aim and let go to cast. Drag back to the middle to cancel. Tesla's grenade button is different: tap it to switch between magnetic and electric, and drag to throw. The game goes full screen when you create or join a room, and the page does not zoom. Safari on iPhone cannot show web pages full screen, so tap **Share → Add to Home Screen** and open Treadline from the new icon. The view zooms out on small screens. Computers, including laptops with touchscreens, keep the keyboard and mouse controls.

### Chat, votes and spectating

Press **Enter** in a match, or tap **Chat** on a phone, to type a message of up to 140 characters. **Tab** switches between team chat and all-chat in team matches, Enter sends and Esc closes. Messages fade after 10 seconds. Anyone who sends more than five messages in 10 seconds has to wait.

Open **Menu → Match** to vote on a pause, resume play, resign or leave.

**Vote to pause** stops the match for up to 60 seconds. The pause starts only when most of the human players on every team vote yes, so one side can't freeze the other. In a 1v1 the other player has to agree. **Vote to resume** ends a pause early by the same rule. Each team can call two pauses a match. Bots don't vote. A vote stays open for 15 seconds, and whoever called a vote that failed waits 20 seconds before calling another.

**Resign** ends the match as a loss for your team, during a round or between rounds. Alone on your team, you only confirm it. In a team match most of your human teammates have to agree. Free-for-all and Training have no resign vote.

To watch a match, enter its room code and choose **Watch**. Up to eight spectators can watch a room. A spectator sees the match through one tank's eyes, the same as that player sees it, so spectators can't tell either side about anything hidden from it. Switch tanks with the arrow keys or the arrows on the bar at the bottom. Spectators can read and write all-chat but not team chat, and they can't vote or act in the match. Training rooms can't be watched.

### Friends and reconnects

Open **Friends** in the lobby and share your friend code. Once the other player accepts, you can see their online status and invite them to a waiting room. Online pilots appear first. Requests and accepted friends show registered callsigns alongside their public codes. **Review room** opens the join dialog with the code filled in. You can dismiss an invitation without leaving your current match. A direct room link also works. Your identity is stored in your browser for that host address. The desktop toggle saves contacts to `.treadline-host/friends.json` in the host’s home folder. Manual hosting defaults to `.treadline-friends.json` in the project. Set `TREADLINE_FRIENDS_FILE` to a persistent file location when hosting on an ephemeral service.

Refresh or reconnect in the same tab within 30 seconds to reclaim your seat. Leaving explicitly frees it immediately.

### Two ideas for a future playtest

**Control Relay** would score time spent holding a rotating capture circle. The changing position would give mobile tanks a reason to leave cover and heavy tanks a reason to contest the next point early.

**Convoy** would give each player one turn escorting a repair crawler. Distance moved before the timer expires would break the tie, creating a way to win with shielding, slows and area denial.

### Multiplayer checks

The host simulates combat at 60 steps per second and targets 30 snapshots per second during play. The browser sends inputs at up to 60 Hz and predicts local movement. Catch-up inputs travel together, and the host trims repeated commands during a backlog. Remote interpolation adjusts between 35 and 85 ms and smooths small timing corrections. These changes apply to both localhost and online rooms. The host uses measured latency to look back up to 65 ms for direct shell hits and Scout’s instant beam. Press F3 during play or choose **Menu → Connection graph** to see frame rate, updates, ping, jitter, buffer, pending inputs, host rate and peak simulation step time.

The graph tracks the longest gap between game updates (cyan) and between browser frames (gold) each second. The line marks 100 ms and bars cap at 200 ms. The numbers show the largest observed gaps over the last 12 samples. A cyan spike with steady frame times means updates arrived late. When both spike, the browser may also have stalled. These readings do not directly measure packet loss. Backgrounding the tab resets the graph on return.

The host checks bullet travel between simulation steps, applies damage falloff and armor, confirms hits and validates purchases. Run `npm test` for the combat and network checks. The earlier farming sandbox is available in `Treadline.html` and through `node server.cjs`.

### Match scoreboard and honors

Hold **Tab** in the arena or open **Menu → Match → Scoreboard**. The final report ranks tanks by kills and shows damage dealt and taken, damage per second of time alive in combat, effective healing, highest driving speed, ultimate activations and ultimate kills. Ultimate Abuser goes to the most ultimate kills. Those are kills made by an ultimate's own damage, by a hammer swing that Blitzkrieg empowered, or by anything Tesla does during Dielectric Breakdown. Light Treads measures actual driving speed, including movement buffs and excluding teleports and dashes. Healing counts only HP restored. Players can earn several honors, and positive ties share the award. Garbage Can on Wheels goes to anyone who leads no category.

## Font

The game uses Black Ops One, Barlow and Barlow Condensed. The fonts and their SIL Open Font Licenses are stored in `duel/fonts/`.

### Offline balance runs

Adapted from Kai’s seeded simulator in PR #23. Run on an idle development machine.
`npm run sim -- --duels 100 --seed 42 --workers 3 --modes 1v1,2v2`
prints JSON. Use `npm run --silent sim -- ...` for redirection. Each mode gets
the requested number of rounds. The paired item comparison adds extra fights.
Workers default to three (maximum three), each at priority 19. Only
`--write` replaces the tank page data, and requires 1v1 coverage of every
selected class. The date identifies the source commit. Add `--include-retired`
to include retired classes. Use a clean checkout for publishable results.

Hard bots alternate sides on Yard. An odd final round is unpaired. Two-on-two
compares the two featured tanks with an identical partner on either team.
Item deltas compare a single eligible base item against an empty inventory
with identical opponents and seed. Upgrades requiring a parent are excluded.
Check sample counts before interpreting deltas. Run
`TREADLINE_SIM_TEST=1 node --test duel/sim.test.cjs` when idle for an actual
20-trial comparison across worker counts. Normal tests use scripted outcomes.
