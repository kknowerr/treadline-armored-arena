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
  function receive(m, seat) {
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
      const a = document.createElement("a");
      a.href = "?room=" + encodeURIComponent(m.code);
      a.textContent = "Open room " + m.code + " from " + m.id;
      $("friendStatus").replaceChildren(a);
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
    $("friendList").replaceChildren();
    function row(id, text, actions) {
      const line = document.createElement("div");
      line.textContent = id + " · " + text + " ";
      for (const [label, type] of actions) {
        const b = document.createElement("button");
        b.textContent = label;
        b.onclick = () => send({ type, id });
        line.append(b);
      }
      $("friendList").append(line);
    }
    for (const id of m.requests)
      row(id, "Request", [
        ["Accept", "friendAccept"],
        ["Dismiss", "friendRemove"],
      ]);
    for (const f of m.friends)
      row(f.id, f.online ? "Online" : "Offline", [
        ...(f.online && seat ? [["Invite", "friendInvite"]] : []),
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
