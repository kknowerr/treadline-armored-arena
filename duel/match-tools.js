// Chat, pause and resign votes, and the spectator bar. The host decides what
// happens: this only shows the state it sends and passes requests on.
const $ = (id) => document.getElementById(id);
const VOTE_TEXT = {
  pause: "pause the match",
  resume: "resume the match",
  resign: "resign the match",
};
const LIFETIME = 10000;

export function setupMatchTools({ send, seat, latest, playing }) {
  const log = $("chatLog"),
    box = $("chatBox"),
    input = $("chatInput"),
    scope = $("chatScope");
  let team = false,
    lines = [];

  const teamChat = () => {
    const m = latest();
    return !!m && m.mode !== "ffa" && m.teamSize > 1 && !seat()?.spectator;
  };
  function setScope(toTeam) {
    team = toTeam && teamChat();
    scope.textContent = team ? "Team" : "All";
    scope.classList.toggle("team", team);
  }
  function open() {
    if (!playing()) return;
    setScope(teamChat());
    box.hidden = false;
    log.classList.add("open");
    if (document.pointerLockElement) document.exitPointerLock();
    input.focus();
  }
  function close() {
    box.hidden = true;
    log.classList.remove("open");
    input.value = "";
    input.blur();
    render();
  }
  scope.onclick = () => {
    setScope(!team);
    input.focus();
  };
  $("chatOpen").onclick = open;
  input.addEventListener("keydown", (e) => {
    e.stopPropagation();
    if (e.code === "Escape") return close();
    if (e.code === "Tab") {
      e.preventDefault();
      return setScope(!team);
    }
    if (e.code !== "Enter") return;
    e.preventDefault();
    const text = input.value.trim();
    if (text) send({ type: "chat", text, team });
    close();
  });
  input.addEventListener("keyup", (e) => e.stopPropagation());
  // Clicking back into the fight closes an empty chat box. A box with a draft
  // stays open, but it no longer holds your controls.
  input.addEventListener("blur", () => setTimeout(() => {
    if (!box.hidden && !box.contains(document.activeElement) && !input.value.trim()) close();
  }, 0));
  addEventListener("keydown", (e) => {
    if (e.code !== "Enter" || !box.hidden || e.repeat || e.defaultPrevented || !playing()) return;
    if (document.querySelector("dialog[open]")) return;
    const active = document.activeElement;
    if (active && active !== document.body && active.id !== "field" && !document.pointerLockElement) return;
    e.preventDefault();
    open();
  });

  function add(line) {
    lines.push({ ...line, at: performance.now() });
    lines = lines.slice(-30);
    render();
  }
  // Recent lines fade out. All of them show while you type.
  function render() {
    const now = performance.now(),
      shown = box.hidden ? lines.filter((l) => now - l.at < LIFETIME).slice(-6) : lines.slice(-12);
    log.replaceChildren(
      ...shown.map((l) => {
        const row = document.createElement("div");
        if (l.system) {
          row.className = "system";
          row.textContent = l.text;
          return row;
        }
        const who = document.createElement("b");
        who.textContent = (l.team ? "[Team] " : "") + l.name + (l.spectator ? " (watching)" : "") + ": ";
        row.className = (l.team ? "team " : "") + (l.id === seat()?.id && !seat()?.spectator ? "you" : "");
        row.append(who, document.createTextNode(l.text));
        return row;
      }),
    );
  }
  setInterval(() => box.hidden && render(), 1000);

  // Votes
  const bar = $("voteBar");
  $("voteYes").onclick = () => send({ type: "vote", yes: true });
  $("voteNo").onclick = () => send({ type: "vote", yes: false });
  $("pauseVote").onclick = () => send({ type: "vote", kind: "pause" });
  $("resumeVote").onclick = () => send({ type: "vote", kind: "resume" });
  $("resignVote").onclick = () => {
    const m = latest(),
      alone = m && m.players.filter((p) => !p.bot && p.team === mine(m)?.team).length <= 1;
    if (!confirm(alone ? "Resign and lose this match?" : "Ask your team to resign this match?")) return;
    send({ type: "vote", kind: "resign" });
  };
  const mine = (m) => m.players.find((p) => p.id === seat()?.id);
  const nameOf = (m, id) => m.players.find((p) => p.id === id)?.name || "Someone";

  function update(m, serverTime) {
    const me = seat(),
      watching = !!me?.spectator,
      v = m.vote,
      voter = v && !watching && v.voters.includes(me.id),
      answered = v && (v.yes.includes(me?.id) || v.no.includes(me?.id));
    bar.hidden = !v;
    if (v) {
      const left = Math.max(0, Math.ceil((v.endsAt - serverTime) / 1000));
      $("voteText").textContent =
        nameOf(m, v.by) +
        " wants to " +
        VOTE_TEXT[v.kind] +
        (v.kind === "resign" ? " for their team" : "") +
        ` · ${v.yes.length} yes, ${v.no.length} no · ${left}s`;
      $("voteYes").hidden = $("voteNo").hidden = !voter || answered;
    }
    const held = m.held;
    $("paused").hidden = !held;
    if (held)
      $("pausedText").textContent =
        "Paused by a vote · resumes in " + Math.max(0, Math.ceil((held.until - serverTime) / 1000)) + "s";
    const fighting = m.live && m.phase === "fight" && !held && serverTime >= m.startsAt && !watching;
    $("pauseVote").hidden = !fighting || !!v || m.mode === "training";
    $("resignVote").hidden =
      !m.live || held || watching || !!v || m.phase === "finished" || ["ffa", "training"].includes(m.mode);
    $("resumeVote").hidden = !held || !!v || watching;
    $("chatOpen").hidden = $("menuChat").hidden = !playing();
    $("chatOpen").textContent = document.body.classList.contains("touch") ? "Chat" : "Chat · Enter";
    // Spectators
    $("watchBar").hidden = !watching;
    if (watching) {
      const tank = m.players.find((p) => p.id === me.id);
      $("watchText").textContent = "Watching " + (tank?.name || "…") + " · ← → to switch";
    }
  }
  addEventListener("keydown", (e) => {
    if (!seat()?.spectator || !box.hidden || !["ArrowLeft", "ArrowRight"].includes(e.code)) return;
    e.preventDefault();
    send({ type: "follow", step: e.code === "ArrowLeft" ? -1 : 1 });
  });
  $("watchPrev").onclick = () => send({ type: "follow", step: -1 });
  $("watchNext").onclick = () => send({ type: "follow", step: 1 });

  function receive(m) {
    if (m.type === "chat") {
      add(m);
      return true;
    }
    if (m.type === "voted") {
      add({
        system: true,
        text: "The vote to " + VOTE_TEXT[m.kind] + (m.passed ? " passed." : " failed."),
      });
      return true;
    }
    return false;
  }
  function reset() {
    lines = [];
    close();
    bar.hidden = $("paused").hidden = $("watchBar").hidden = true;
  }
  return { receive, update, reset, typing: () => !box.hidden && box.contains(document.activeElement) };
}
