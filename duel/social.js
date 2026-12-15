export function friends(send) {
  const $ = (id) => document.getElementById(id);
  let secret = localStorage.duelIdentity;
  if (!secret) {
    secret = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("");
    localStorage.duelIdentity = secret;
  }
  let restoring = "";
  const identify = () => send({ type: "identify", secret });
  const status = text => $("accountStatus").textContent = text;
  $("registerPilot").onclick = () => {
    if (!send({ type: "accountCreate", name: $("profileName").value })) status("Reconnect to create an account.");
  };
  $("restorePilot").onclick = () => {
    if (restoring) return;
    restoring = $("restoreKey").value.trim().toLowerCase();
    if (!restoring || !send({ type: "accountRestore", key: restoring })) {
      restoring = "";
      status("Connect and enter your private key.");
    }
  };
  function hideKey() {
    $("pilotKey").value = $("restoreKey").value = "";
    $("pilotKey").hidden = true;
    $("showPilotKey").textContent = "Show sign-in key";
  }
  $("friendsDialog").addEventListener("close", hideKey);
  $("showPilotKey").onclick = () => {
    if (!$("pilotKey").hidden) return hideKey();
    $("pilotKey").hidden = false;
    $("pilotKey").value = secret;
    $("pilotKey").select();
    $("showPilotKey").textContent = "Hide key";
  };
  $("logoutPilot").onclick = () => {
    if (!confirm("Have you saved your sign-in key? You will need it to return.")) return;
    localStorage.removeItem("duelIdentity");
    localStorage.removeItem("duelName");
    sessionStorage.removeItem("treadline-seat");
    location.reload();
  };
  $("requestFriend").onclick = () =>
    send({ type: "friendRequest", id: $("friendCode").value });
  let invitation;
  function showInvite(seat) {
    $("roomInvitation").hidden = !invitation;
    if (!invitation) return;
    const who = invitation.account || invitation.id;
    $("inviteFrom").textContent = who + " invited you to room " + invitation.code +
      (seat ? ". Leave your current room first." : "");
    $("reviewRoom").disabled = !!seat;
  }
  function dismissInvite() {
    invitation = null;
    $("roomInvitation").hidden = true;
    $("friends").classList.remove("invited");
  }
  $("dismissRoom").onclick = dismissInvite;
  $("reviewRoom").onclick = () => {
    if (!invitation || $("reviewRoom").disabled || $("setup").hidden) return;
    $("code").value = invitation.code;
    dismissInvite();
    $("friendsDialog").close();
    $("openJoin").click();
  };
  function receive(m, seat) {
    if (m.type === "rating") {
      const p = m.profile;
      $("rankBadge").hidden = $("league").hidden = !p;
      if (m.detail) status(m.detail);
      if (!p) return true;
      $("rankBadge").textContent = p.elo;
      $("elo").textContent = "Ranked · " + p.elo + " Elo";
      const history = $("pilotHistory");
      history.replaceChildren();
      if (!p.history.length) history.textContent = "No ranked matches yet.";
      for (const row of p.history) {
        const li = document.createElement("li"), result = document.createElement("b");
        result.textContent = (row.win ? "Win " : "Loss ") + (row.delta>0?"+":"") + row.delta;
        result.className = row.win ? "rankWin" : "rankLoss";
        const date = new Date(row.date).toLocaleDateString();
        li.append(result," · "+row.elo+" Elo · "+date+" · "+(DuelMap.arenas[row.map]?.title || row.map),
          document.createElement("br"),row.tank+" vs "+row.opponents.join(" + ")+" · "+row.damage+" damage · "+row.reason);
        history.append(li);
      }
      return true;
    }
    if (m.type === "accountStatus") {
      restoring = "";
      status(m.detail);
      return true;
    }
    if (m.type === "accountRestored" && restoring) {
      localStorage.duelIdentity = restoring;
      sessionStorage.removeItem("treadline-seat");
      location.reload();
      return true;
    }
    if (m.type === "socialStatus") {
      $("friendStatus").textContent = m.detail;
      return true;
    }
    if (m.type === "friendInvite") {
      invitation = m;
      showInvite(seat);
      $("friends").classList.add("invited");
      return true;
    }
    if (m.type !== "contacts") return false;
    $("requestFriend").disabled = false;
    $("ownCode").textContent = m.id;
    $("profileGuest").hidden = !!m.account;
    $("profileMember").hidden = !m.account;
    $("profileTitle").textContent = m.account || "Guest pilot";
    $("playerName").readOnly = !!m.account;
    if (m.account) $("playerName").value = m.account;
    else if (!$("profileName").value) $("profileName").value = $("playerName").value;
    if (invitation && (!m.friends.some(f => f.id === invitation.id) || seat?.code === invitation.code))
      dismissInvite();
    showInvite(seat);
    $("friendList").replaceChildren();
    function row(id, account, text, actions) {
      const line = document.createElement("div");
      const identity = document.createElement("span");
      const label = document.createElement("strong");
      const detail = document.createElement("small");
      label.textContent = account || id;
      detail.textContent = (account ? id + " · " : "") + text;
      identity.append(label, detail);
      line.append(identity);
      for (const [label, type] of actions) {
        const b = document.createElement("button");
        b.textContent = label;
        b.setAttribute("aria-label", label + " " + (account || id));
        b.onclick = () => {
          if (!send({type,id})) $("friendStatus").textContent = "Reconnect to manage friends.";
        };
        line.append(b);
      }
      $("friendList").append(line);
    }
    for (const id of m.requests)
      row(id, m.requestNames?.[id], "Request", [
        ["Accept", "friendAccept"],
        ["Dismiss", "friendRemove"],
      ]);
    const ordered = [...m.friends].sort((a,b) => Number(b.online) - Number(a.online) ||
      (a.account || a.id).localeCompare(b.account || b.id));
    for (const f of ordered)
      row(f.id, f.account, f.online ? "Online" : "Offline", [
        ...(f.online && seat && !seat.ranked && !seat.spectator ? [["Invite", "friendInvite"]] : []),
        ["Remove", "friendRemove"],
      ]);
    return true;
  }
  function disconnected() {
    restoring = "";
    hideKey();
    $("requestFriend").disabled = true;
    $("friendList").replaceChildren();
  }
  return { identify, receive, disconnected };
}
