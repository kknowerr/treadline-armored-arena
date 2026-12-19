export function friends(send) {
  const $ = (id) => document.getElementById(id);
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
    window.dispatchEvent(new CustomEvent("treadline:closeFriends"));
    $("openJoin").click();
  };
  let secret = localStorage.duelIdentity;
  if (!secret) {
    secret = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("");
    localStorage.duelIdentity = secret;
  }
  let restoring = "", hideTimer;
  const feedback = text => $("copyFeedback").textContent = text;
  for (const [field, button] of [["profileName","registerPilot"],["restoreKey","restorePilot"],["friendCode","requestFriend"]]) {
    $(field).onkeydown = event => {
      if (event.key !== "Enter" || event.isComposing || event.repeat) return;
      event.preventDefault();
      $(button).click();
    };
  }
  const identify = () => send({ type: "identify", secret });
  const status = text => $("accountStatus").textContent = text;
  $("registerPilot").onclick = () => {
    if (!send({ type: "accountCreate", name: $("profileName").value })) status("Reconnect to create an account.");
  };
  $("restorePilot").onclick = () => {
    if (restoring) return;
    const key = $("restoreKey").value.trim().toLowerCase();
    if (!/^[0-9a-f]{32}$/.test(key)) {
      status(/^[0-9a-f]{12}$/.test(key)
        ? "That is a public friend code. Sign in with your 32-character private key."
        : "Enter the 32-character private sign-in key.");
      return;
    }
    restoring = key;
    $("restoreKey").value = "";
    if (!send({ type: "accountRestore", key: restoring })) {
      restoring = "";
      status("Connect and enter your private key.");
    }
  };
  function hideKey() {
    clearTimeout(hideTimer);
    $("pilotKey").value = $("restoreKey").value = "";
    $("keyHint").hidden = true;
    $("showPilotKey").setAttribute("aria-expanded", "false");
    $("pilotKey").hidden = true;
    $("showPilotKey").textContent = "Show sign-in key";
  }
  $("friendsDialog").addEventListener("close", () => {
    hideKey();
    feedback("");
  });
  document.addEventListener("visibilitychange", () => { if (document.hidden) hideKey(); });
  window.addEventListener("pagehide", hideKey);
  $("showPilotKey").onclick = () => {
    if (!$("pilotKey").hidden) return hideKey();
    $("pilotKey").hidden = $("keyHint").hidden = false;
    $("showPilotKey").setAttribute("aria-expanded", "true");
    hideTimer = setTimeout(hideKey, 30000);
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
  $("copyFriendCode").onclick = async () => {
    const id = $("ownCode").textContent;
    if (!/^[0-9a-f]{12}$/.test(id)) return;
    try {
      await navigator.clipboard.writeText(id);
      feedback("Friend code copied.");
    } catch {
      const range = document.createRange();
      range.selectNodeContents($("ownCode"));
      const selection = window.getSelection();
      selection.removeAllRanges();
      selection.addRange(range);
      feedback("Copy the selected public friend code.");
    }
  };
  // Check before maxlength silently truncates a pasted private key.
  $("friendCode").onpaste = event => {
    const text = event.clipboardData?.getData("text/plain").trim();
    if (!text) return;
    event.preventDefault();
    $("friendCode").value = "";
    if (/^[0-9a-f]{12}$/i.test(text)) {
      $("friendCode").value = text.toLowerCase();
      feedback("");
    } else feedback("Paste only a 12-character public friend code. Keep sign-in keys private.");
  };
  $("requestFriend").onclick = () => {
    const id = $("friendCode").value.trim().toLowerCase();
    if (!/^[0-9a-f]{12}$/.test(id)) return feedback("Enter a 12-character friend code.");
    if (id === $("ownCode").textContent) return feedback("That is your own friend code.");
    feedback("");
    if (!send({type:"friendRequest",id})) feedback("Reconnect to add a friend.");
  };
  function receive(m, seat) {
    if (m.type === "rating") {
      const p = m.profile;
      $("rankBadge").hidden = $("league").hidden = !p;
      if ($("leagueGuestNote")) $("leagueGuestNote").hidden = !!p;
      if (m.detail) status(m.detail);
      if (!p) {
        if ($("hangarElo")) $("hangarElo").textContent = "Unranked";
        return true;
      }
      $("rankBadge").textContent = p.elo;
      $("elo").textContent = "Ranked · " + p.elo + " Elo";
      if ($("hangarElo")) $("hangarElo").textContent = p.elo + " ELO";
      if ($("hangarRankedHint")) $("hangarRankedHint").textContent = "Active rated pilot · Queue 1v1 or 2v2 from Friends · Account.";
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
    $("copyFriendCode").disabled = $("requestFriend").disabled = false;
    $("ownCode").textContent = m.id;
    $("profileGuest").hidden = !!m.account;
    $("profileMember").hidden = !m.account;
    $("profileTitle").textContent = m.account || "Guest pilot";
    $("supporterBadge").hidden = !m.supporter;
    $("paintRack").replaceChildren();
    $("paintHint").textContent = seat ? "Return to the hangar to change paint." : "Team colors stay visible on the trim.";
    for (const id of m.ownedPaints || []) {
      const finish = DuelKit.paints[id];
      if (!finish) continue;
      const b = document.createElement("button");
      const equipped = id === m.paint;
      b.type = "button";
      b.disabled = !!seat;
      b.setAttribute("aria-pressed", String(equipped));
      b.style.setProperty("--band", finish.band);
      b.style.setProperty("--shine", finish.shine);
      b.textContent = finish.name + (equipped ? " ✓" : "");
      b.onclick = () => {
        if (!equipped && !send({type:"equipPaint",paint:id})) status("Reconnect to change paint.");
      };
      $("paintRack").append(b);
    }
    if (m.paint) window.dispatchEvent(new CustomEvent("treadline:paint", { detail: m.paint }));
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
    $("copyFriendCode").disabled = $("requestFriend").disabled = true;
    $("friendList").replaceChildren();
  }
  return { identify, receive, disconnected };
}
