export function friends(send) {
  const $ = (id) => document.getElementById(id);
  let secret = localStorage.duelIdentity;
  if (!secret) {
    secret = Array.from(crypto.getRandomValues(new Uint8Array(16)), (x) =>
      x.toString(16).padStart(2, "0"),
    ).join("");
    localStorage.duelIdentity = secret;
  }
  const identify = () => send({ type: "identify", secret });
  $("requestFriend").onclick = () =>
    send({ type: "friendRequest", id: $("friendCode").value });
  function receive(m, seat) {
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
    $("requestFriend").disabled = true;
    $("friendList").replaceChildren();
  }
  return { identify, receive, disconnected };
}
