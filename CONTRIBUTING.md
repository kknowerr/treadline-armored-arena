# Working on Treadline

`master` is the stable build. The live site at play.trevinnovations.com runs from it.
Experiments go on your own branch and reach `master` through a pull request.

## Start a change

```sh
git fetch origin
git switch -c kai/<topic> origin/master    # Jacob uses jacob/<topic>
```

Keep one topic per branch, for example `kai/gunner-tuning` or `jacob/flamer-buff`.

## Test it

```sh
npm ci
npm test
HOST=127.0.0.1 PORT=3318 TREADLINE_FRIENDS_FILE=/tmp/treadline-dev-friends.json npm start
```

The last command runs a private copy on http://127.0.0.1:3318 that doesn't touch the live game.

## Get it into master

1. `git push -u origin kai/<topic>`
2. Open a pull request into `master` on GitHub.
3. The Tests check runs `npm test`. Fix anything red.
4. Merge when Tests is green. Don't push straight to `master`.

If `master` moved while you worked, update your branch first:

```sh
git fetch origin
git merge origin/master
```

## Go live

After a merge, the host machine pulls `master` and restarts the game.
A restart closes open rooms, so tell the other person first.
Client-only files (renderers, client.js, CSS) go live on pull without a restart.
