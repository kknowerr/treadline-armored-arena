# Treadline

Read [README.md](README.md) for the game rules, controls and hosting setup. Run `git status --short` before editing so you can preserve work from other contributors in this checkout.

- The online game starts with `npm start`. Its authoritative combat and WebSocket server live in `duel/`.
- Class and item definitions are in `duel/loadouts.js`. Ability logic is in `duel/combat.cjs` and `duel/specials.cjs`. Tank and weapon visuals are in `duel/renderers/`.
- Run `npm ci` to install dependencies if needed, and `npm test` to check combat, room lifecycles and reconnects.
- For manual testing alongside a live game, launch a separate local-only host with `HOST=127.0.0.1 PORT=3318 TREADLINE_FRIENDS_FILE=/tmp/treadline-dev-friends.json npm start`.
- Desktop launchers and tunnel supervision are in `hosting/`. Machine-local hosting data and credentials live outside the checkout in `~/.treadline-host` and `~/.cloudflared`.
